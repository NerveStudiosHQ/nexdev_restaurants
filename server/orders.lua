-- Customer order system.
--
-- Lifecycle:
--   1. Customer interacts with an orderPoint (ox_target zone) and picks items
--      from the in-use `business_items` rows.
--   2. Server validates, charges them up-front (cash/card), deposits the net
--      to the society account, and broadcasts the order to employees who are
--      currently inside the business zone.
--   3. Employee marks the order "ready" after placing the food in a tray.
--   4. Employee triggers handover. Server pulls the ordered items out of the
--      business's trays (any tray that has them — first one wins per item),
--      adds them to the customer's inventory, and removes the order. The
--      customer must be online and standing within `handoverDistance` of the
--      counter.
--
-- State is hydrated from `business_orders` (SQL) on resource start, kept
-- in memory for the lifetime of the resource, and persisted on every state
-- change (place, ready, handover, cancel). This way a paid order survives
-- a server restart / `ensure` cycle — the customer no longer loses their
-- money to a restart since employees can still complete the order, and on
-- the rare DB-insert-fail case we refund the customer up-front.

local Utils = require 'modules.utils.server'
local db = require 'modules.db.main'
local inv = exports.ox_inventory
local encode = json.encode

-- Orders[business] = { [orderId] = order }
-- Order shape:
--   { id, customerSrc, customerCID, customerName, orderPointIdx,
--     items = { { bId, label, amount, price (per unit), dish } }, total,
--     paymentType, status = 'pending'|'ready', ts }
-- `id` IS the SQL primary key. customerSrc is re-resolved from customerCID
-- on every handler call (since it changes across reconnects / restarts).
local Orders = {}

-- Re-resolve a player's current session source from their character id.
-- Lets us hand over / refund / notify after a customer reconnects under a
-- new src. O(n) on player count, only called inside event handlers.
local function resolveSrcByCid(cid)
    if not cid then return nil end
    cid = tostring(cid)
    for _, sid in ipairs(GetPlayers()) do
        local s = tonumber(sid)
        if s and tostring(Nex.getCharId(s)) == cid then
            return s
        end
    end
    return nil
end

-- Refresh order.customerSrc in place against the current player list.
-- Returns the resolved src (or nil if the customer is offline right now).
local function refreshCustomerSrc(order)
    if not order then return nil end
    local src = resolveSrcByCid(order.customerCID)
    order.customerSrc = src
    return src
end

-- Broadcasts use TriggerClientEvent(-1) — clients filter on their own `inside`
-- + `isJob` flags. Matches the existing `billCreated` / `billDeleted`
-- broadcast pattern in server/global.lua so we don't introduce a second
-- tracking mechanism. Customer-facing events go to the specific customerSrc.

-- Pull the full live item map for a business once per order so we can look
-- each requested item up by bId (the auto-incrementing `business_items.id`).
-- Mirrors the snapshot the customer client sees via GetAllBusinessItems.
local function getItemMap(business)
    local out = {}
    local rows = db.getItemsForBusiness(business)
    for i = 1, #rows do
        local row = rows[i]
        out[row.id] = row
    end
    return out
end

-- Returns true if the customer is close enough to the counter for handover.
-- Configurable per-orderPoint via the boss setup ("handoverDistance"). Default
-- 3m matches the typical counter-to-customer range.
local function withinHandover(customerSrc, counterCoords, maxDist)
    local ped = GetPlayerPed(customerSrc)
    if not ped or ped == 0 then return false end
    local pCoords = GetEntityCoords(ped)
    return #(pCoords - counterCoords) <= (maxDist or 3.0)
end

-- Aggregates an order's items by bId. Crafted food in ox_inventory is always
-- stored as item name `business_tempitem` with metadata.bId distinguishing
-- the actual dish — see buildCraftEntry in server/global.lua. We aggregate
-- on bId so two lines of the same dish merge correctly.
local function flattenByBid(order)
    local out = {} -- { [bId] = { qty = N, label = '...' } }
    for i = 1, #order.items do
        local it = order.items[i]
        out[it.bId] = out[it.bId] or { qty = 0, label = it.label }
        out[it.bId].qty = out[it.bId].qty + it.amount
    end
    return out
end

-- Plans tray drains for an order. For each bId we need, walks every tray of
-- the business (registering lazily — same pattern as server/global.lua's
-- openTray), tallying business_tempitem stacks whose metadata.bId matches.
-- Returns plan + nil on success, or nil + the missing item's label on failure.
--
-- plan shape: { [bId] = { perStash = { [stashId] = count }, metadata, totalNeeded, label } }
-- The metadata captured here is reused for the AddItem on the customer side
-- so the dish keeps its label / image / nutrition exactly as crafted.
local function planTrayDrains(business, neededByBid)
    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Trays or #cfg.Trays == 0 then
        return nil, 'no_trays'
    end

    local stashIds = {}
    for i = 1, #cfg.Trays do
        local tray = cfg.Trays[i]
        local stashId = ('businessTray_%s_%s'):format(business, Points.suffix(tray, i))
        inv:RegisterStash(stashId, (cfg.Job.businessName or business) .. ' Tray',
            tray.slots, tray.weight * 1000, nil, nil, tray.coords)
        stashIds[#stashIds+1] = stashId
    end

    local plan = {}

    for bId, info in pairs(neededByBid) do
        local remaining = info.qty
        local perStash = {}
        local meta = nil

        for _, stashId in ipairs(stashIds) do
            if remaining <= 0 then break end
            local items = inv:GetInventoryItems(stashId, false) or {}
            local stashSum = 0
            for i = 1, #items do
                local it = items[i]
                if it.name == 'business_tempitem' and it.metadata and it.metadata.bId == bId then
                    stashSum = stashSum + it.count
                    meta = meta or it.metadata
                end
            end
            if stashSum > 0 then
                local take = math.min(stashSum, remaining)
                perStash[stashId] = take
                remaining = remaining - take
            end
        end

        if remaining > 0 then
            return nil, info.label or ('bId#' .. tostring(bId))
        end

        plan[bId] = {
            perStash = perStash,
            metadata = meta,
            totalNeeded = info.qty,
            label = info.label,
        }
    end

    return plan
end

-- Validates customer-submitted items against the live business_items rows and
-- builds the normalized order item list + total. Rejects anything the customer
-- shouldn't be able to order (not in this business, not inuse, missing item).
local function buildOrderItems(business, rawItems)
    if type(rawItems) ~= 'table' or #rawItems == 0 then return nil, 'empty' end
    if #rawItems > 50 then return nil, 'too_many' end

    local itemMap = getItemMap(business)
    local items = {}
    local total = 0

    for i = 1, #rawItems do
        local raw = rawItems[i]
        local bId = tonumber(raw.bId)
        local amount = math.floor(tonumber(raw.amount) or 0)
        if not bId or amount < 1 or amount > 99 then return nil, 'bad_item' end

        local row = itemMap[bId]
        if not row or row.inuse ~= 1 then return nil, 'not_available' end

        local price = tonumber(row.price) or 0
        if price < 0 then price = 0 end

        -- The actual ox_inventory item name is always `business_tempitem`;
        -- the dish identity lives in metadata.bId. We only need to remember
        -- the bId + label here so the queue UI and handover can resolve back
        -- to the same metadata that buildCraftEntry stamped on the stack.
        items[#items+1] = {
            bId = bId,
            label = row.label,
            amount = amount,
            price = price,           -- per-unit; UI multiplies for line totals
            dish = row.type,
        }
        total = total + (price * amount)
    end

    return items, total
end

RegisterNetEvent('nexdev_restaurants:server:placeOrder', function(business, orderPointIdx, rawItems, paymentType)
    local src = source
    if not business or not orderPointIdx then return end
    if paymentType ~= 'cash' and paymentType ~= 'bank' then paymentType = 'cash' end

    local cfg = Config.Businesses[business]
    if not cfg then return Utils.notify(src, 'error', locale('order_invalidBusiness')) end

    local op = cfg.OrderPoints and cfg.OrderPoints[orderPointIdx]
    if not op then return Utils.notify(src, 'error', locale('order_invalidCounter')) end

    -- Customer must be physically standing next to the order counter — same
    -- range gate registers use, so we don't accept menus opened then walked
    -- away from. 10m is generous but blocks remote orders from across the map.
    local ped = GetPlayerPed(src)
    if not ped or ped == 0 then return end
    if #(GetEntityCoords(ped) - op.coords) > 10.0 then
        return Utils.notify(src, 'error', locale('order_tooFar'))
    end

    local items, total = buildOrderItems(business, rawItems)
    if not items then
        return Utils.notify(src, 'error', locale('order_invalidItems'))
    end
    if total <= 0 then
        return Utils.notify(src, 'error', locale('order_invalidItems'))
    end

    local labels = {}
    for i = 1, #items do
        labels[i] = ('%sx %s'):format(items[i].amount, items[i].label)
    end
    local reason = table.concat(labels, ', ')

    local success = Utils.removeMoney(src, total, paymentType, ('Order: %s'):format(reason))
    if not success then
        return Utils.notify(src, 'error', locale('order_paymentFailed'))
    end

    -- Persist BEFORE the society deposit. If the INSERT fails, we still
    -- need to refund the customer their cash/bank — they paid for an order
    -- that the server couldn't durably record. Society deposit happens
    -- only after we know the row is safely on disk.
    local customerCID = Nex.getCharId(src)
    local customerName = Nex.getCharName(src) or ''
    local ok, newId = pcall(db.insertOrder,
        business, orderPointIdx, customerCID, customerName,
        paymentType, total, encode(items), 'pending'
    )
    if not ok or not newId then
        print(('[nexdev_restaurants] placeOrder: DB insert failed for %s — refunding %s'):format(business, total))
        Nex.addMoney(src, total, paymentType, 'Order refund (DB error)')
        return Utils.notify(src, 'error', locale('order_paymentFailed'))
    end

    Utils.addSocietyMoney(business, src, cfg.Job.societyAccount, total,
        ('Order: %s'):format(reason), success)

    local id = newId

    local order = {
        id = id,
        customerSrc = src,
        customerCID = customerCID,
        customerName = customerName,
        orderPointIdx = orderPointIdx,
        items = items,
        total = total,
        paymentType = paymentType,
        status = 'pending',
        ts = os.time(),
    }

    Orders[business] = Orders[business] or {}
    Orders[business][id] = order

    Utils.notify(src, 'success', locale('order_placed'):format(total))
    TriggerClientEvent('nexdev_restaurants:client:orderCreated', -1, business, id, order)
end)

RegisterNetEvent('nexdev_restaurants:server:markOrderReady', function(business, orderId)
    local src = source
    orderId = tonumber(orderId)
    if not business or not orderId then return end

    local cfg = Config.Businesses[business]
    if not cfg then return end
    if not Utils.hasJob(src, cfg.Job.jobName) then
        return Utils.notify(src, 'error', locale('order_notEmployee'))
    end

    local order = Orders[business] and Orders[business][orderId]
    if not order then return Utils.notify(src, 'error', locale('order_notFound')) end
    if order.status ~= 'pending' then return end

    order.status = 'ready'
    db.updateOrderStatus(order.id, 'ready')

    -- Broadcast both updates the local cache and triggers the in-restaurant
    -- "Order #N ready" notify on every employee inside (the actor included).
    TriggerClientEvent('nexdev_restaurants:client:orderUpdated', -1, business, orderId, order)
    local customerSrc = refreshCustomerSrc(order)
    if customerSrc then
        Utils.notify(customerSrc, 'inform', locale('order_isReady'))
    end
end)

RegisterNetEvent('nexdev_restaurants:server:handOverOrder', function(business, orderId)
    local src = source
    orderId = tonumber(orderId)
    if not business or not orderId then return end

    local cfg = Config.Businesses[business]
    if not cfg then return end
    if not Utils.hasJob(src, cfg.Job.jobName) then
        return Utils.notify(src, 'error', locale('order_notEmployee'))
    end

    local order = Orders[business] and Orders[business][orderId]
    if not order then return Utils.notify(src, 'error', locale('order_notFound')) end

    local op = cfg.OrderPoints and cfg.OrderPoints[order.orderPointIdx]
    if not op then return Utils.notify(src, 'error', locale('order_invalidCounter')) end

    -- Re-resolve in case the customer reconnected after the order was
    -- placed / the server was restarted. customerSrc on disk is stale.
    local customerSrc = refreshCustomerSrc(order)
    if not customerSrc then
        return Utils.notify(src, 'error', locale('order_customerOffline'))
    end
    if not withinHandover(customerSrc, op.coords, op.handoverDistance) then
        return Utils.notify(src, 'error', locale('order_customerNotHere'))
    end

    local needs = flattenByBid(order)
    local plan, missingLabel = planTrayDrains(business, needs)
    if not plan then
        if missingLabel == 'no_trays' then
            return Utils.notify(src, 'error', locale('order_noTrays'))
        end
        return Utils.notify(src, 'error', locale('order_missingItem'):format(missingLabel))
    end

    -- Verify the customer can carry every dish BEFORE we touch any tray. Use
    -- the captured metadata so CanCarryItem evaluates weight via the crafted
    -- stack's actual metadata.weight (set by buildCraftEntry).
    for _, info in pairs(plan) do
        if not inv:CanCarryItem(customerSrc, 'business_tempitem', info.totalNeeded, info.metadata) then
            return Utils.notify(src, 'error', locale('order_customerFull'))
        end
    end

    -- All checks passed — drain trays and add to customer. A failed RemoveItem
    -- means someone yanked the item out between the plan and now; bail with a
    -- specific error so the employee can re-prep that dish.
    for _, info in pairs(plan) do
        for stashId, count in pairs(info.perStash) do
            local removed = inv:RemoveItem(stashId, 'business_tempitem', count, info.metadata)
            if not removed then
                return Utils.notify(src, 'error', locale('order_handoverRace'):format(info.label or '?'))
            end
            inv:AddItem(customerSrc, 'business_tempitem', count, info.metadata)
        end
    end

    -- Drop from SQL FIRST so a crash between in-memory delete and broadcast
    -- doesn't leave a phantom row that'd re-load next restart.
    db.deleteOrder(order.id)
    Orders[business][orderId] = nil

    -- 'completed' + order snapshot let client/orders.lua render a useful
    -- "Order #N handed over to <customer> for $<total>" notify to every
    -- employee inside the business. Actor sees the same broadcast — no
    -- separate per-actor notify needed.
    TriggerClientEvent('nexdev_restaurants:client:orderRemoved', -1, business, orderId, 'completed', order)
    Utils.notify(customerSrc, 'success', locale('order_handedOver'))
end)

-- In-person / hand-to-hand close-out. Force-closes the ticket without any
-- tray drain, inventory transfer, or proximity check — the employee is
-- trusted to have delivered the food however they did it (counter, parking
-- lot, drive-by, delivery run). Works whether the customer is online or
-- not; food was already paid for and the money is in the society account.
RegisterNetEvent('nexdev_restaurants:server:handOverDirect', function(business, orderId)
    local src = source
    orderId = tonumber(orderId)
    if not business or not orderId then return end

    local cfg = Config.Businesses[business]
    if not cfg then return end
    if not Utils.hasJob(src, cfg.Job.jobName) then
        return Utils.notify(src, 'error', locale('order_notEmployee'))
    end

    local order = Orders[business] and Orders[business][orderId]
    if not order then return Utils.notify(src, 'error', locale('order_notFound')) end

    local customerSrc = refreshCustomerSrc(order)

    db.deleteOrder(order.id)
    Orders[business][orderId] = nil

    TriggerClientEvent('nexdev_restaurants:client:orderRemoved', -1, business, orderId, 'completed', order)
    if customerSrc then
        Utils.notify(customerSrc, 'success', locale('order_handedOver'))
    end
end)

RegisterNetEvent('nexdev_restaurants:server:cancelOrder', function(business, orderId, reason)
    local src = source
    orderId = tonumber(orderId)
    if not business or not orderId then return end

    local cfg = Config.Businesses[business]
    if not cfg then return end
    if not Utils.hasJob(src, cfg.Job.jobName) then
        return Utils.notify(src, 'error', locale('order_notEmployee'))
    end

    local order = Orders[business] and Orders[business][orderId]
    if not order then return Utils.notify(src, 'error', locale('order_notFound')) end

    -- Refund the customer in full. Society balance goes down by the same
    -- amount via removeAccountMoney when an external banking export is
    -- configured; for esx / qb we just give the player their cash/card
    -- back and accept that the society fund has the extra (matches how a
    -- real "void this order" would behave with no separate refund flow
    -- on the society side).
    --
    -- Block cancel if the customer is currently offline — without an offline
    -- money write we can't safely refund, and silently deleting the order
    -- would burn the customer. Employee can retry once they reconnect.
    local customerSrc = refreshCustomerSrc(order)
    if not customerSrc then
        return Utils.notify(src, 'error', locale('order_customerOffline'))
    end

    Nex.addMoney(customerSrc, order.total, order.paymentType == 'cash' and 'cash' or 'bank', 'Order refund')
    Utils.notify(customerSrc, 'inform',
        locale('order_refunded'):format(order.total, reason or ''))

    db.deleteOrder(order.id)
    Orders[business][orderId] = nil
    -- 'cancelled' branch — see the handover comment above. Actor included.
    TriggerClientEvent('nexdev_restaurants:client:orderRemoved', -1, business, orderId, 'cancelled', order)
end)

lib.callback.register('nexdev_restaurants:server:getOrders', function(source, business)
    if not business then return {} end
    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Job then return {} end
    if not Utils.hasJob(source, cfg.Job.jobName) then return {} end
    return Orders[business] or {}
end)

-- --------------------------------------------------------------------------
-- Restart-safe hydration. Loads every active order from SQL into the
-- in-memory queue and broadcasts a fresh dispatch ticket for each one so
-- any employee already in-game when the resource restarts sees the queue
-- repopulate without having to reopen the menu.
-- --------------------------------------------------------------------------
CreateThread(function()
    -- Wait for migrations to finish so `business_orders` exists before
    -- we query it, AND for itemsLoaded so businesses are merged from
    -- `business_points` first (otherwise we'd broadcast orderCreated for
    -- a business the client hasn't registered yet).
    while not schemaReady do Wait(50) end
    while not itemsLoaded do Wait(50) end

    local rows = db.getActiveOrders() or {}
    local restored = 0

    for i = 1, #rows do
        local r = rows[i]
        local items = r.items
        if type(items) ~= 'table' then items = {} end

        local order = {
            id = r.id,
            customerSrc = nil, -- resolved lazily from CID per-event
            customerCID = r.customer_cid,
            customerName = r.customer_name,
            orderPointIdx = tonumber(r.order_point_idx) or 1,
            items = items,
            total = tonumber(r.total) or 0,
            paymentType = r.payment_type == 'bank' and 'bank' or 'cash',
            status = r.status == 'ready' and 'ready' or 'pending',
            ts = tonumber(r.created_at) or os.time(),
        }

        Orders[r.business] = Orders[r.business] or {}
        Orders[r.business][order.id] = order
        restored = restored + 1

        -- Push to anyone already in-game so the ticket queue shows it
        -- without a manual refresh. The client filters by their own
        -- `inside` + `isJob` flags.
        TriggerClientEvent('nexdev_restaurants:client:orderCreated', -1, r.business, order.id, order)
    end

    if restored > 0 then
        print(('[nexdev_restaurants] orders: restored %s active orders from SQL'):format(restored))
    end
end)

-- Customer-driven "do I have any pending orders?" check. The client fires
-- this on its own PlayerLoaded hook (the nex framework only fires client-side, so
-- we can't subscribe directly server-side). The handler walks Orders for
-- the requesting player's CID and re-broadcasts the orderCreated event +
-- a friendly notify so the customer knows their food survived the restart.
RegisterNetEvent('nexdev_restaurants:server:claimPendingOrders', function()
    local src = source
    if not src then return end
    local cid = tostring(Nex.getCharId(src))
    if not cid or cid == '' then return end

    local found = 0
    for business, queue in pairs(Orders) do
        for orderId, order in pairs(queue) do
            if tostring(order.customerCID) == cid then
                found = found + 1
                TriggerClientEvent('nexdev_restaurants:client:orderCreated', src, business, orderId, order)
            end
        end
    end

    if found > 0 then
        Utils.notify(src, 'inform',
            ('You have %s pending order%s waiting at restaurant counters.'):format(found, found == 1 and '' or 's'))
    end
end)
