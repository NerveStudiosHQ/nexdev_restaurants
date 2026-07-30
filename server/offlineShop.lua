-- ============================================================================
-- Offline shop — customer-facing storefront that runs when nobody's on shift.
--
-- Fully custom shop (no longer goes through ox_inventory:RegisterShop). The
-- previous integration kept tripping over ox_inventory's location-based shop
-- internals (`shop.items` vs `shop.inventory`, `shop.id` synthesis, sub-shop
-- caching across `RegisterShop` calls). Instead, the customer interacts with
-- the offline ped → client opens the custom React shop UI → React queries
-- this server for the live SQL stock → customer clicks buy → this server
-- decrements stock, gives the player the item, charges them, deposits the
-- price into the business's society account.
--
-- State:
--   • `business_shop_stock` (SQL) — authoritative list of what's on the
--     shelves for each business, counts per item. Read/written from
--     modules/db/main.lua.
--   • `OffLineShops` (this file, in-memory) — light per-business runtime
--     flag, just `{ isOpen = bool, label = str, coords = vec3 }`. Drives
--     ped visibility and the proximity check for buys. NOT a copy of the
--     stock — that always comes fresh from SQL.
-- ============================================================================

if Config.DisableOfflineShops then return end

local offlineBusiness = {}

-- Per-business runtime state. The shape is intentionally small:
--   isOpen  — is the customer ped visible & accepting buys
--   label   — display name for the shop (boss-set)
--   coords  — vec3 the customer must stand near to buy
--   distance — radius the proximity check uses (default 2.5m)
local OffLineShops = {}

local employees = {}

local Utils = require 'modules.utils.server'
local hasJob = Utils.hasJob
local addSocietyMoney = Utils.addSocietyMoney
local db = require 'modules.db.main'

-- --------------------------------------------------------------------------
-- Employee + customer permission gates.
-- --------------------------------------------------------------------------

local function employeeCheck(src, business)
    if not src or not business then return end
    local data = Config.Businesses[business]
    if not data or not data.shop then return end
    if not data.Job or not data.Job.managerCoords then return end
    if #(GetEntityCoords(GetPlayerPed(src)) - data.Job.managerCoords.coords) > 100.0 then return false end
    return hasJob(src, data.Job.jobName)
end

-- Customer-side proximity check. The customer doesn't need the business's
-- job — anyone walking up to the ped can buy. We still want to verify they
-- are actually near the ped to stop "rcon-fired buy" spoofing.
local function customerProximityCheck(src, business)
    local shop = OffLineShops[business]
    if not shop or not shop.isOpen then return false, 'Shop is closed.' end
    if not shop.coords then return false, 'Shop is not set up.' end
    local ped = GetPlayerPed(src)
    if not ped then return false, 'No player ped.' end
    local dist = #(GetEntityCoords(ped) - shop.coords)
    -- Grace factor — 4× the configured radius so a player who steps back to
    -- pull up the cart UI doesn't get rejected on the buy.
    local allowed = (shop.distance or 2.5) * 4
    if dist > allowed then return false, 'Step closer to the shopkeeper.' end
    return true
end

-- --------------------------------------------------------------------------
-- Open / close — flip the runtime state. No ox_inventory registration; we
-- only broadcast the client event so each player spawns/removes the ped.
-- --------------------------------------------------------------------------

local function openShop(business, data)
    if not offlineBusiness[business] then
        print(('[nexdev_restaurants] openShop skipped for %s (not in offlineBusiness — setupOfflineShop probably bailed earlier)'):format(business))
        return
    end

    local coords = data.shop.shopCoords
    if not coords then return end

    OffLineShops[business] = {
        isOpen = true,
        label = data.shop.shopLabel or 'Store',
        coords = vec3(coords.x, coords.y, coords.z),
        distance = data.shop.distance or 2.5,
    }

    print(('[nexdev_restaurants] openShop: %s is now live at %.2f,%.2f,%.2f'):format(
        business, coords.x, coords.y, coords.z
    ))

    TriggerClientEvent('nexdev_restaurants:client:openOfflineShop', -1, business)
end

RegisterNetEvent('nexdev_restaurants:server:openOfflineShop', function(business)
    if not employeeCheck(source, business) then return end
    openShop(business, Config.Businesses[business])
end)

RegisterNetEvent('nexdev_restaurants:server:closeOfflineShop', function(business)
    if not employeeCheck(source, business) then return end

    local shop = OffLineShops[business]
    if not shop or not shop.isOpen then return end

    shop.isOpen = false
    TriggerClientEvent('nexdev_restaurants:client:closeOfflineShop', -1, business)
end)

-- --------------------------------------------------------------------------
-- Live setup / teardown. Idempotent.
-- --------------------------------------------------------------------------

function setupOfflineShop(business)
    local data = Config.Businesses[business]
    if not data then
        print(('[nexdev_restaurants] setupOfflineShop SKIP %s: Config.Businesses entry missing'):format(business))
        return false
    end
    if not data.Job or not data.Job.jobName then
        print(('[nexdev_restaurants] setupOfflineShop SKIP %s: data.Job.jobName missing'):format(business))
        return false
    end

    local v = data.shop
    if not v then
        print(('[nexdev_restaurants] setupOfflineShop SKIP %s: data.shop is nil — no offline shop point placed yet'):format(business))
        return false
    end

    local missing = {}
    if not v.shopCoords then missing[#missing+1] = 'shopCoords' end
    if not v.shopLabel then missing[#missing+1] = 'shopLabel' end
    if #missing > 0 then
        print(('[nexdev_restaurants] setupOfflineShop SKIP %s: missing shop fields → %s'):format(business, table.concat(missing, ', ')))
        return false
    end

    if v.disabled then
        print(('[nexdev_restaurants] setupOfflineShop: %s marked disabled — leaving customer-facing shop down'):format(business))
        offlineBusiness[business] = false
        return false
    end

    offlineBusiness[business] = true
    openShop(business, data)
    return true
end

function teardownOfflineShop(business)
    local shop = OffLineShops[business]
    if shop and shop.isOpen then
        shop.isOpen = false
        TriggerClientEvent('nexdev_restaurants:client:closeOfflineShop', -1, business)
    end
    OffLineShops[business] = nil
    offlineBusiness[business] = nil
end

function setOfflineShopEnabled(business, enabled)
    local data = Config.Businesses[business]
    if not data or not data.shop then return false end

    data.shop.disabled = not enabled

    if enabled then
        return setupOfflineShop(business)
    else
        teardownOfflineShop(business)
        return true
    end
end

CreateThread(function()
    while not itemsLoaded do Wait(10) end

    for business in pairs(Config.Businesses) do
        setupOfflineShop(business)
    end
end)

-- --------------------------------------------------------------------------
-- Customer-facing: read the live shop, buy an item.
-- --------------------------------------------------------------------------

-- Returns the shop's metadata + the live SQL stock list. Shape matches what
-- the React CustomerShop component expects directly.
lib.callback.register('nexdev_restaurants:server:fetchCustomerShop', function(source, business)
    if not business then return false, 'No shop specified.' end

    local shop = OffLineShops[business]
    if not shop or not shop.isOpen then
        return false, 'This shop is closed.'
    end

    local cfg = Config.Businesses[business]
    if not cfg then return false, 'Shop not configured.' end

    local rows = db.getShopStock(business)
    local items = {}
    for i = 1, #rows do
        local r = rows[i]
        items[i] = {
            bId = r.bId,
            label = r.label,
            image = r.url,
            price = r.price,
            stock = r.count,
        }
    end

    return {
        business = business,
        businessLabel = cfg.Job and cfg.Job.label or business,
        shopLabel = shop.label,
        items = items,
    }
end)

-- Build the metadata that the player's stack should have to match how the
-- existing prep + cook station builds business_tempitem stacks. Mirrors
-- buildCraftEntry in server/global.lua so foodUse / orders logic that
-- inspects metadata.bId / .business keeps working.
local function buildPurchasedMetadata(business, bItem)
    local nutrition = Utils.updateNutrition(bItem.recipe)
    local computed = bItem.type ~= 'drinks'
        and nutrition and nutrition.hunger
        or nutrition and nutrition.thirst
        or 0
    local amount = type(bItem.nutrition_amount) == 'number' and bItem.nutrition_amount or computed

    return {
        label = bItem.label,
        weight = Utils.calculateWeight(bItem.recipe),
        imageurl = bItem.url,
        description = bItem.description,
        bId = bItem.id,
        business = business,
        dish = bItem.type,
        calories = Utils.getCalories(amount),
    }
end

-- Customer purchase. Order of operations matters here — money MUST be taken
-- before the item is given. The previous order (AddItem → RemoveMoney → on
-- fail, RemoveItem-by-metadata) had two bugs that compounded:
--   1. If RemoveMoney returned false, the metadata-filtered RemoveItem
--      silently failed to undo the AddItem (ox_inventory's metadata
--      partial-match semantics rejected the slot because the just-added
--      crafted-style metadata had extra keys the filter didn't list). The
--      player kept the item AND kept their cash.
--   2. The "Not enough cash" message therefore lied — it described the
--      money path's failure, not the actual outcome (free item).
--
-- New flow: stock decrement → CanCarry preflight → RemoveMoney → AddItem
-- (rare to fail after CanCarry, but refundable via Nex.addMoney if it
-- does). The only state changes that happen before the money goes through
-- are the SQL stock decrement and the CanCarry check (no-op). Both unwind
-- cleanly without touching the player's inventory.
--
-- Returns (ok, error). `ok = true` is success; `error` is a short string
-- the React side surfaces in the buy toast.
lib.callback.register('nexdev_restaurants:server:buyCustomerShopItem', function(source, business, bId, count, mType)
    if not business or not bId then return false, 'Invalid request.' end
    bId = tonumber(bId)
    count = math.max(1, tonumber(count) or 1)
    mType = mType == 'bank' and 'bank' or 'cash'

    local ok, reason = customerProximityCheck(source, business)
    if not ok then return false, reason end

    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Job then return false, 'Shop not configured.' end
    local society = cfg.Job.societyAccount or cfg.Job.jobName
    if not society or society == '' then return false, 'Shop has no banking account.' end

    local bItem = db.getItem(bId)
    if not bItem or bItem.business ~= business then
        return false, 'That item is not sold here.'
    end
    local price = tonumber(bItem.price) or 0
    if price <= 0 then return false, 'Price not set on this item.' end
    local total = price * count

    -- 1. Atomic stock decrement. SQL UPDATE with WHERE count >= ? — fails if
    --    another customer bought the last unit a moment ago.
    if not db.removeShopStock(business, bId, count) then
        return false, 'Out of stock.'
    end

    -- 2. CanCarry preflight. Pure read — no state change, refund stock and
    --    bail if the player can't carry the item.
    local metadata = buildPurchasedMetadata(business, bItem)
    local canCarry = exports.ox_inventory:CanCarryItem(source, 'business_tempitem', count, metadata)
    if not canCarry then
        db.addShopStock(business, bId, count)
        return false, 'You can\'t carry that much.'
    end

    -- 3. Take the money. If this fails, the only state change so far is the
    --    SQL stock decrement — refund it and return the right error.
    local reasonText = ('Offline shop · %s ×%s'):format(bItem.label or 'item', count)
    local charged = Utils.removeMoney(source, total, mType, reasonText)
    if not charged then
        db.addShopStock(business, bId, count)
        return false, mType == 'cash' and 'Not enough cash.' or 'Not enough in the bank.'
    end

    -- 4. Give the player the item. CanCarry already passed, so this should
    --    only fail if the player did something weird between calls (e.g.,
    --    picked up a heavy item from the ground). Refund money + stock if
    --    so, using Nex.addMoney directly (Utils has no addMoney helper).
    local added = exports.ox_inventory:AddItem(source, 'business_tempitem', count, metadata)
    if not added then
        Nex.addMoney(source, total, mType, 'Offline shop refund (inventory full)')
        db.addShopStock(business, bId, count)
        return false, 'Inventory full — refunded.'
    end

    -- 5. Deposit the take to the business's society account. Wrapped — a
    --    misconfigured account shouldn't keep the player from buying, but
    --    we log it so the boss notices the deposit didn't land.
    local depositOk = pcall(addSocietyMoney, business, source, society, total, ('Sold %s'):format(reasonText), { trans_id = nil })
    if not depositOk then
        print(('[nexdev_restaurants] buyCustomerShopItem: addSocietyMoney threw for %s — sale completed but deposit failed'):format(business))
    end

    return true, nil, { bId = bId, spent = total }
end)

-- --------------------------------------------------------------------------
-- Employee restocking — unchanged from the previous revision. Customer
-- shopping no longer touches ox_inventory's shop API, but the stocking flow
-- still moves business_tempitem from the player's pockets into the SQL
-- stock table.
-- --------------------------------------------------------------------------

local function gatherStockableItems(source, business)
    if not employeeCheck(source, business) then return {} end

    local inv = exports.ox_inventory:GetInventoryItems(source, false) or {}
    local byId = {}

    for i = 1, #inv do
        local slot = inv[i]
        if slot and slot.name == 'business_tempitem'
            and slot.metadata and slot.metadata.business == business
            and slot.metadata.bId then
            local bId = slot.metadata.bId
            local bucket = byId[bId]
            if not bucket then
                local bItem = db.getItem(bId)
                if bItem and bItem.business == business then
                    bucket = {
                        bId = bId,
                        label = slot.metadata.label or bItem.label,
                        image = slot.metadata.imageurl or slot.metadata.image or bItem.url,
                        price = bItem.price,
                        type = bItem.type,
                        count = 0,
                    }
                    byId[bId] = bucket
                end
            end
            if bucket then
                bucket.count = bucket.count + (slot.count or 0)
            end
        end
    end

    local out = {}
    for _, v in pairs(byId) do out[#out+1] = v end
    table.sort(out, function(a, b) return (a.label or '') < (b.label or '') end)
    return out
end

lib.callback.register('nexdev_restaurants:server:getStockableItems', function(source, business)
    return gatherStockableItems(source, business)
end)

lib.callback.register('nexdev_restaurants:server:stockOfflineShop', function(source, business, bId, count)
    if not employeeCheck(source, business) then
        return false, 'You are not on shift here.'
    end
    bId = tonumber(bId)
    count = tonumber(count)
    if not bId or not count or count <= 0 then
        return false, 'Invalid stock request.'
    end

    local bItem = db.getItem(bId)
    if not bItem or bItem.business ~= business then
        return false, 'That item no longer belongs to this business.'
    end

    -- Walk slots ourselves and remove by slot id; ox_inventory's metadata
    -- partial-match semantics vary across versions.
    local inv = exports.ox_inventory:GetInventoryItems(source, false) or {}
    local matchingSlots, total = {}, 0
    for i = 1, #inv do
        local s = inv[i]
        if s and s.name == 'business_tempitem'
            and s.metadata
            and s.metadata.business == business
            and tonumber(s.metadata.bId) == bId then
            matchingSlots[#matchingSlots+1] = s
            total = total + (s.count or 0)
        end
    end

    if total < count then
        return false, ('You only have %s of this item on you.'):format(total)
    end

    local remaining = count
    local pulled = 0
    for i = 1, #matchingSlots do
        if remaining <= 0 then break end
        local slot = matchingSlots[i]
        local take = math.min(slot.count or 0, remaining)
        if take > 0 then
            local ok = exports.ox_inventory:RemoveItem(source, 'business_tempitem', take, nil, slot.slot)
            if ok then
                pulled = pulled + take
                remaining = remaining - take
            end
        end
    end

    if remaining > 0 then
        if pulled > 0 then
            exports.ox_inventory:AddItem(source, 'business_tempitem', pulled, {
                business = business, bId = bId, label = bItem.label, image = bItem.url,
            })
        end
        return false, 'Could not remove items from your inventory.'
    end

    if not db.addShopStock(business, bId, count) then
        exports.ox_inventory:AddItem(source, 'business_tempitem', count, {
            business = business, bId = bId, label = bItem.label, image = bItem.url,
        })
        return false, 'Database write failed — refunded.'
    end

    return true
end)

-- Wipe every item from the offline shop's shelves. Destructive.
lib.callback.register('nexdev_restaurants:server:clearOfflineShopStock', function(source, business)
    if not employeeCheck(source, business) then
        return false, 'You are not on shift here.'
    end
    if not business then return false, 'Invalid business.' end

    db.clearShopStockBusiness(business)
    print(('[nexdev_restaurants] clearOfflineShopStock: %s wiped by source=%s'):format(business, source))
    return true
end)

-- Employee-facing "what's on the shelves right now" snapshot. Same shape
-- as fetchCustomerShop's items list but skips the customer proximity check
-- and runs the employeeCheck instead. Drives the dashboard's "Take items
-- off the shelves" section.
lib.callback.register('nexdev_restaurants:server:getShelfStock', function(source, business)
    if not employeeCheck(source, business) then return {} end
    if not business then return {} end

    local rows = db.getShopStock(business)
    local out = {}
    for i = 1, #rows do
        local r = rows[i]
        out[i] = {
            bId   = r.bId,
            label = r.label,
            image = r.url,
            price = r.price,
            stock = r.count,
        }
    end
    return out
end)

-- Selective withdraw — opposite of stockOfflineShop. Pulls N units of a
-- single item off the shelves and back into the employee's inventory as
-- a proper crafted business_tempitem stack (label / image / nutrition /
-- alcohol all reconstructed from `business_items`). Used so the boss can
-- adjust the menu without nuking the whole shop and losing the food.
--
-- Ordering mirrors the buy flow: CanCarry preflight → atomic SQL decrement
-- → AddItem. If AddItem fails after the decrement, we refund the stock.
lib.callback.register('nexdev_restaurants:server:withdrawShopStock', function(source, business, bId, count)
    if not employeeCheck(source, business) then
        return false, 'You are not on shift here.'
    end
    bId = tonumber(bId)
    count = tonumber(count)
    if not bId or not count or count <= 0 then
        return false, 'Invalid withdraw request.'
    end

    local bItem = db.getItem(bId)
    if not bItem or bItem.business ~= business then
        return false, 'That item is not stocked here.'
    end

    -- Reuse the same metadata buildPurchasedMetadata stamps onto customer
    -- purchases so the withdrawn stack matches a freshly-crafted one.
    local metadata = buildPurchasedMetadata(business, bItem)

    -- Preflight — don't decrement stock if the player can't carry the
    -- result. Saves a refund round-trip in the common "I'm full" case.
    if not exports.ox_inventory:CanCarryItem(source, 'business_tempitem', count, metadata) then
        return false, 'You can\'t carry that much.'
    end

    -- Atomic decrement floor-at-0 — fails if the shelf had fewer than the
    -- requested count (e.g. a customer bought one just before).
    if not db.removeShopStock(business, bId, count) then
        return false, 'Not enough on the shelves.'
    end

    local added = exports.ox_inventory:AddItem(source, 'business_tempitem', count, metadata)
    if not added then
        -- Refund the SQL decrement since we couldn't actually hand them
        -- the item. Cheap upsert that re-adds to the row.
        db.addShopStock(business, bId, count)
        return false, 'Could not give you the items.'
    end

    return true
end)

-- Legacy callback name — kept because the client used to call this right
-- before opening the ox_inventory shop UI. With the custom React shop, the
-- React side fetches its own data via fetchCustomerShop, but old client
-- bundles in cache might still hit this. Returns trivially.
lib.callback.register('nexdev_restaurants:server:refreshOfflineShop', function(_, _)
    return true
end)

-- Returns the per-business runtime state so connecting players can spawn
-- the right peds. Slimmed-down shape; no longer includes ox_inventory's
-- internal shop tables.
lib.callback.register('nexdev_restaurants:server:getOfflineShops', function(_)
    local out = {}
    for k, v in pairs(OffLineShops) do
        out[k] = { isOpen = v.isOpen, label = v.label }
    end
    return out
end)

-- --------------------------------------------------------------------------
-- Job tracking — bookkeeping for the optional employee-present logic.
-- --------------------------------------------------------------------------

local loggedIn = {}
local Groups = {}

local function addEmployee(source, business)
    if not employees[business] then employees[business] = 0 end
    if loggedIn[source] then return end

    loggedIn[source] = business
    employees[business] = employees[business] + 1
end

local function removeEmployee(source, business)
    if not employees[business] then return end
    if not loggedIn[source] then return end

    loggedIn[source] = nil
    employees[business] = employees[business] - 1
end

RegisterNetEvent('nexdev_restaurants:server:addEmployee', function(business)
    local src = source
    if employeeCheck(src, business) then
        return addEmployee(src, business)
    end
end)

RegisterNetEvent('nexdev_restaurants:server:removeEmployee', function(business)
    local src = source
    if employeeCheck(src, business) then
        return removeEmployee(src, business)
    end
end)

RegisterNetEvent('nexdev_restaurants:server:JobUpdate', function(source, lastjob, newjob)
    if not Groups[lastjob] and not Groups[newjob] then return end

    if Groups[lastjob] and loggedIn[source] then
        removeEmployee(source, Groups[lastjob])
    elseif Groups[newjob] and not loggedIn[source] then
        addEmployee(source, Groups[newjob])
    end
end)

CreateThread(function()
    for k, v in pairs(Config.Businesses) do
        if v.Job and v.Job.jobName then
            Groups[v.Job.jobName] = k
        end
    end
end)
