-- ============================================================================
-- Business Manager Dashboard bridge.
--
-- Replaces the old `openManagerMenu()` ox_lib context chain with a single
-- React dashboard. Gathers every piece of data the manager needs (items,
-- prep recipes, paintings, shop state, ingredient pool, stations, emotes,
-- menu types, capabilities) and ships it as one `openManagerDashboard`
-- payload. Subsequent mutations refresh the payload via
-- `updateManagerDashboard` so the UI re-renders without losing the active
-- tab / drawer / scroll position.
--
-- All server events / callbacks used here already exist in the script —
-- this file is purely a transport layer. We do NOT touch lib.notify (still
-- ox_lib) or any other behaviour outside the manager flow.
-- ============================================================================

local Utils = require 'modules.utils.client'
local firstToUpper = Utils.firstToUpper
local openInventory = Utils.openInventory

-- Categories considered "menu types" downstream. Mirrors the same gate
-- manager.lua uses (the `avaiable` table).
local AVAILABLE_MENU_TYPES = {
    main = true, side = true, drink = true, dessert = true,
}

-- Dashboard open / focus state.
local dashboardOpen = false

-- Lightweight per-business stat tally + history accumulated from the order
-- events. All session-scoped (resets on resource restart, persists across
-- menu opens). The dashboard reads these for KPI cards, the revenue chart,
-- the top-sellers leaderboard, and the activity feed.
local stats = {}         -- stats[business] = { todayOrders, todayRevenue }
local hourly = {}        -- hourly[business][0..23] = { orders, revenue }
local sellers = {}       -- sellers[business][label] = { bId, count, revenue }
local activity = {}      -- activity[business] = ring buffer, newest last

local ACTIVITY_MAX = 24

local function statsFor(business)
    stats[business] = stats[business] or { todayOrders = 0, todayRevenue = 0 }
    return stats[business]
end

-- FiveM client sandbox doesn't expose `os`, so we can't use os.time / os.date.
-- GetGameTimer returns ms since the game started — monotonic, never wraps in
-- a session. We only use it as an INTERNAL clock; the values never leak to
-- React (we convert to ageMs at payload-build time).
local function nowMs()
    return GetGameTimer()
end

-- Real-world local hour (0..23). GetLocalTime returns
-- year, month, day, dayOfWeek, hour, minute, second.
local function currentHour()
    local _, _, _, _, hour = GetLocalTime()
    return hour or 0
end

local function hourBucket(business, hr)
    hourly[business] = hourly[business] or {}
    hourly[business][hr] = hourly[business][hr] or { orders = 0, revenue = 0 }
    return hourly[business][hr]
end

local function recordCompletion(business, snapshot)
    local total = snapshot.total or 0
    local items = snapshot.items or {}

    -- Per-hour bucket
    local b = hourBucket(business, currentHour())
    b.orders = b.orders + 1
    b.revenue = b.revenue + total

    -- Top sellers (by item label, since bId/label is what the dashboard shows)
    sellers[business] = sellers[business] or {}
    for i = 1, #items do
        local it = items[i]
        local key = it.label or it.name or '?'
        sellers[business][key] = sellers[business][key] or {
            bId = it.bId, label = key, count = 0, revenue = 0,
        }
        local s = sellers[business][key]
        s.count = s.count + (it.amount or 0)
        s.revenue = s.revenue + ((it.price or 0) * (it.amount or 0))
    end
end

local function pushActivity(business, entry)
    activity[business] = activity[business] or {}
    local list = activity[business]
    entry.ts = entry.ts or nowMs()
    list[#list+1] = entry
    -- Trim from the front so older entries fall off.
    while #list > ACTIVITY_MAX do
        table.remove(list, 1)
    end
end

local function gatherHourly(business)
    local out = {}
    local hr = currentHour()
    local map = hourly[business] or {}
    for i = 0, hr do
        local b = map[i] or { orders = 0, revenue = 0 }
        out[#out+1] = { hour = i, orders = b.orders, revenue = b.revenue }
    end
    return out
end

local function gatherTopSellers(business)
    local out = {}
    for _, s in pairs(sellers[business] or {}) do
        out[#out+1] = s
    end
    table.sort(out, function(a, b)
        if a.count == b.count then return a.revenue > b.revenue end
        return a.count > b.count
    end)
    -- Cap to top 5 — leaderboard, not a full ledger.
    while #out > 5 do out[#out] = nil end
    return out
end

local function gatherActivity(business)
    local src = activity[business] or {}
    local out = {}
    local now = nowMs()
    -- Reverse so newest is first. Also compute age relative to "now" so the
    -- React side can render "X seconds ago" relative to its own Date.now()
    -- without needing a wall-clock timestamp from Lua.
    for i = #src, 1, -1 do
        local e = src[i]
        out[#out+1] = {
            type      = e.type,
            ageMs     = math.max(0, now - (e.ts or now)),
            orderId   = e.orderId,
            customer  = e.customer,
            total     = e.total,
            itemLabel = e.itemLabel,
        }
    end
    return out
end

local function peakHour(business)
    local map = hourly[business] or {}
    local best, bestVal = nil, -1
    for hr, b in pairs(map) do
        if b.revenue > bestVal then bestVal = b.revenue; best = hr end
    end
    return best
end

-- --------------------------------------------------------------------------
-- Data gathering — pulls together items, ingredients, stations, etc. Self-
-- contained: doesn't read manager.lua's locals so file load order is flexible.
-- --------------------------------------------------------------------------

-- Ingredient pool now comes from the curated allowed-item registry
-- (business_allowed_items, seeded from install/items.lua and editable by
-- admins in game) instead of scanning ox_inventory for foodType metadata.
-- The payload shape ({ name, label, type }) is unchanged.
local function gatherIngredients(banned)
    banned = banned or {}
    local out = {}
    local allowed = lib.callback.await('nexdev_restaurants:server:getAllowedItems', false) or {}
    for i = 1, #allowed do
        local it = allowed[i]
        if not banned[it.name] then
            out[#out+1] = { name = it.name, label = it.label, type = it.type }
        end
    end
    return out
end

local function gatherStations(biz)
    local out = {}
    if not biz or not biz.Stations then return out end
    for key, s in pairs(biz.Stations) do
        local stationTypes = (type(s.type) == 'table') and s.type or { s.type }
        out[#out+1] = {
            value = key,
            label = s.label,
            type  = stationTypes,
        }
    end
    table.sort(out, function(a, b) return (a.label or '') < (b.label or '') end)
    return out
end

local function gatherMenuTypes(biz)
    local out = {}
    if not biz or not biz.MenuTypes then return out end
    for k, v in pairs(biz.MenuTypes) do
        if AVAILABLE_MENU_TYPES[k] then
            out[#out+1] = {
                value  = k,
                label  = firstToUpper(k),
                amount = v,
            }
        end
    end
    table.sort(out, function(a, b) return (a.amount or 0) > (b.amount or 0) end)
    return out
end

local function gatherEmotes()
    local out = {}
    if not Config or not Config.Emotes then return out end
    for i = 1, #Config.Emotes do
        local e = Config.Emotes[i]
        out[i] = { value = e.command, label = e.label }
    end
    return out
end

local function gatherPaintings(biz)
    local out = {}
    if not biz or not biz.DUI then return out end
    for i = 1, #biz.DUI do
        local d = biz.DUI[i]
        out[i] = {
            id     = i,
            label  = d.label,
            url    = d.url,
            width  = d.width or 0,
            height = d.height or 0,
        }
    end
    return out
end

-- Read the authoritative live-shop state from the server. Without this,
-- `shop.open` was derived from a client-side `inuse` flag that only flipped
-- true when the ped-spawn broadcast was received, and `shopConfigured` was
-- "the point row exists in SQL" — neither of which tells the truth about
-- whether the shop is actually running. The server owns OffLineShops[bus],
-- so we ask it. Returns:
--   { exists = bool, isOpen = bool }
-- exists is true when setupOfflineShop succeeded for this business.
local function fetchServerShopState(business)
    local shops = lib.callback.await('nexdev_restaurants:server:getOfflineShops', false) or {}
    local s = shops[business]
    return {
        exists = s ~= nil,
        isOpen = s ~= nil and s.isOpen == true,
    }
end

local function gatherShop(biz, serverState)
    if not biz or not biz.shop then return nil end
    return {
        -- `enabled` is the master-switch flag the boss flips. Independent of
        -- whether setup actually succeeded.
        enabled = biz.shop.disabled ~= true,
        -- `open` is the SERVER's truth: customers can actually buy right
        -- now. Was previously the client `inuse` flag that lied half the
        -- time when the broadcast didn't land cleanly.
        open    = serverState and serverState.isOpen or false,
    }
end

local function gatherCapabilities(biz)
    return {
        isManager          = isManager == true,
        isJob              = isJob == true,
        canManagePaintings = biz and biz.DUI and #biz.DUI > 0 or false,
        canManagePrep      = isManager == true,
        canManageShop      = (Config and Config.DisableOfflineShops ~= true) and (biz and biz.shop ~= nil),
        hasOfflineShop     = biz and biz.shop ~= nil,
    }
end

-- Items + prep stations land via server callbacks. Both are quick enough to
-- await synchronously from within a NUI handler thread.
local function fetchItems(business)
    return lib.callback.await(
        'nexdev_restaurants:server:GetAllBusinessItems', false, business
    ) or {}
end

local function fetchPrepStations(business)
    if not isManager then return {} end
    return lib.callback.await(
        'nexdev_restaurants:server:listPrepStations', false, business
    ) or {}
end

-- Flatten the items map into an array for React (preserving server-given ids
-- as a stable card key). Also normalize recipe so the React drawer can read
-- it as either a `{ name = qty }` map or an array.
local function normalizeItems(itemsMap)
    local out = {}
    if type(itemsMap) ~= 'table' then return out end
    for id, item in pairs(itemsMap) do
        out[#out+1] = {
            id              = tonumber(id) or id,
            label           = item.label,
            description     = item.description,
            url             = item.url,
            type            = item.type,
            price           = item.price or 0,
            inuse           = item.inuse or 0,
            station         = item.station or {},
            emote           = item.emote,
            recipe          = item.recipe or {},
            nutrition_amount = item.nutrition_amount,
            alcohol_amount  = item.alcohol_amount,
        }
    end
    table.sort(out, function(a, b) return (a.label or '') < (b.label or '') end)
    return out
end

-- Cache the freshest gathered items snapshot per business so action handlers
-- can read it without forcing another server round-trip just to apply an
-- optimistic update.
local lastItemsByBusiness = {}

local function buildPayload(business)
    local biz = Config and Config.Businesses and Config.Businesses[business]
    if not biz then return nil end

    local rawItems = fetchItems(business)
    lastItemsByBusiness[business] = rawItems
    local items = normalizeItems(rawItems)

    local activeCount = 0
    for i = 1, #items do
        if items[i].inuse == 1 then activeCount = activeCount + 1 end
    end

    local s = statsFor(business)
    local label = (biz.Job and (biz.Job.businessName or biz.Job.label)) or business

    -- Pull the live shop state from the server BEFORE composing the payload
    -- so both `shop.open` and the new `shopConfigured` field reflect what's
    -- actually registered with ox_inventory.
    local serverShopState = fetchServerShopState(business)

    return {
        business      = business,
        businessLabel = label,
        jobName       = biz.Job and biz.Job.jobName or nil,
        capabilities  = gatherCapabilities(biz),

        items        = items,
        ingredients  = gatherIngredients(biz.bannedIngredients),
        stations     = gatherStations(biz),
        menuTypes    = gatherMenuTypes(biz),
        emotes       = gatherEmotes(),
        paintings    = gatherPaintings(biz),
        prepStations = fetchPrepStations(business),
        -- Boss-placed points for the dashboard's Points tab — lets managers
        -- reposition / delete gear from /managebusiness without re-adding.
        -- Server callback is isBoss-gated, same auth as the setup tool.
        points         = (isManager and lib.callback.await('nexdev_restaurants:server:listPoints', false, business)) or {},
        gizmoAvailable = GetResourceState('object_gizmo') == 'started',
        shop         = gatherShop(biz, serverShopState),
        -- Tri-state shop status — replaces the old "any offlineshop point
        -- row exists?" check. React badges read this to show Live / Offline /
        -- Disabled / Not set on the Hub tile. Stays minimal: the rest is
        -- derived in the React side from this + `shop.enabled` + `shop.open`.
        shopStatus = (function()
            if not biz.shop then return 'none' end             -- no point placed
            if biz.shop.disabled then return 'disabled' end    -- master off
            if serverShopState.isOpen then return 'live' end   -- running
            return 'broken'                                    -- placed & enabled but setup failed
        end)(),

        stats = {
            todayOrders   = s.todayOrders,
            todayRevenue  = s.todayRevenue,
            activeItems   = activeCount,
            totalItems    = #items,
        },

        history = {
            hourly     = gatherHourly(business),
            topSellers = gatherTopSellers(business),
            activity   = gatherActivity(business),
            peakHour   = peakHour(business),
        },
    }
end

-- --------------------------------------------------------------------------
-- Open / close / refresh
-- --------------------------------------------------------------------------

local function refreshDashboard(business)
    if not dashboardOpen then return end
    local payload = buildPayload(business)
    if payload then
        SendNUIMessage({ action = 'updateManagerDashboard', data = payload })
    end
end

-- Global entry point — manager.lua's "Manage Business" target onSelect
-- delegates to this. Keeping it global avoids the ordering dance of getting
-- a local reference across files.
function openBusinessDashboard()
    if not inside then return end
    if not Config or not Config.Businesses or not Config.Businesses[inside] then return end

    local payload = buildPayload(inside)
    if not payload then return end

    dashboardOpen = true
    SendNUIMessage({ action = 'openManagerDashboard', data = payload })

    -- Use the shared focus tracker (nui.lua) instead of toggling SetNuiFocus
    -- directly. This way if the player pops Settings on top of the dashboard
    -- and closes Settings, the dashboard keeps focus (anyOpen() still sees
    -- the dashboard registered).
    if rb_setUiOpen then rb_setUiOpen('managerDashboard', true) end
end

RegisterNUICallback('dashboardClose', function(_, cb)
    cb({})
    dashboardOpen = false
    if rb_setUiOpen then rb_setUiOpen('managerDashboard', false) end
    if rb_clearLineTargets then rb_clearLineTargets() end
end)

-- /managebusiness — open the dashboard without walking to the manager target zone.
-- Gated on the same conditions the ped target uses: player must be inside a
-- business zone AND have manager grade. The server is still authoritative
-- on every mutation, so this is purely a UX shortcut.
RegisterCommand('managebusiness', function()
    if not inside then
        lib.notify({ type = 'error', description = 'You are not inside a business.' })
        return
    end
    if not isManager then
        lib.notify({ type = 'error', description = 'You are not a manager of this business.' })
        return
    end
    -- Re-populate manager.lua's local tables (still used by legacy callbacks
    -- and by businessItems cache) before the dashboard pulls data.
    if businessIngredients then businessIngredients() end
    openBusinessDashboard()
end, false)

-- --------------------------------------------------------------------------
-- Action dispatcher — React fires a single endpoint with { type, payload }.
-- We translate each into the existing server event / callback and refresh.
-- --------------------------------------------------------------------------

local function inferBusinessJobName(business)
    local biz = Config.Businesses[business]
    return biz and biz.Job and biz.Job.jobName or nil
end

local handlers = {}

handlers.toggleAvailability = function(business, p)
    local _, _ = lib.callback.await(
        'nexdev_restaurants:server:ToggleAvailability', false, business, p.id
    )
    refreshDashboard(business)
end

handlers.editItem = function(business, p)
    local data = {
        id       = p.id,
        business = business,
        name     = p.name,
        desc     = p.desc,
        image    = p.image,
    }
    lib.callback.await('nexdev_restaurants:server:editItem', false, data)
    refreshDashboard(business)
end

handlers.setRecipe = function(business, p)
    -- React sends a per-slot array of ingredient names (or empty strings),
    -- matching the array shape lib.inputDialog used to return.
    lib.callback.await('nexdev_restaurants:server:SetRecipe', false, business, p.id, p.recipe)
    refreshDashboard(business)
end

handlers.setStation = function(business, p)
    lib.callback.await('nexdev_restaurants:server:setStation', false, business, p.id, p.stations)
    refreshDashboard(business)
end

handlers.setEmote = function(business, p)
    lib.callback.await('nexdev_restaurants:server:SetEmote', false, business, p.id, p.emote)
    refreshDashboard(business)
end

handlers.setPrice = function(business, p)
    lib.callback.await('nexdev_restaurants:server:changePrice', false, business, p.id, p.price)
    refreshDashboard(business)
end

handlers.setNutrition = function(business, p)
    -- The server uses `false` as a sentinel for "clear override" (so a
    -- trailing nil isn't dropped by callback arg packing). Match it.
    local payload = p.amount
    if payload == nil then payload = false end
    lib.callback.await('nexdev_restaurants:server:setNutritionAmount', false, business, p.id, payload)
    refreshDashboard(business)
end

handlers.setAlcohol = function(business, p)
    local payload = p.amount
    if payload == nil then payload = false end
    lib.callback.await('nexdev_restaurants:server:setAlcoholAmount', false, business, p.id, payload)
    refreshDashboard(business)
end

handlers.deleteItem = function(business, p)
    lib.callback.await('nexdev_restaurants:server:deleteItem', false, business, p.id)
    refreshDashboard(business)
end

handlers.createItem = function(business, p)
    TriggerServerEvent('nexdev_restaurants:server:CreatItem', {
        business = business,
        name     = p.name,
        desc     = p.desc,
        image    = p.image,
        type     = p.type,
    })
    -- Server broadcasts client:AddItem; give it a beat to land before refresh.
    Wait(200)
    refreshDashboard(business)
end

handlers.setPaintingUrl = function(business, p)
    TriggerServerEvent('nexdev_restaurants:server:SetImage', business, p.id, p.url)
    Wait(150)
    refreshDashboard(business)
end

handlers.resetPainting = function(business, p)
    TriggerServerEvent('nexdev_restaurants:server:ResetImage', business, p.id)
    Wait(150)
    refreshDashboard(business)
end

-- Closes the dashboard NUI + releases focus so ox_inventory (or any other
-- external NUI) can grab the cursor for its own UI. The dashboard stays
-- closed afterwards — the player re-targets the manager zone to come
-- back in. Same behaviour as the legacy context-menu chain, which closed on
-- option select.
local function closeDashboardForExternalUi()
    dashboardOpen = false
    SendNUIMessage({ action = 'closeManagerDashboard' })
    if rb_setUiOpen then rb_setUiOpen('managerDashboard', false) end
    Wait(50) -- let the focus release settle before the next UI opens
end

handlers.shopMasterToggle = function(business, p)
    local success = lib.callback.await(
        'nexdev_restaurants:server:setOfflineShopEnabled', false, business,
        p.enabled and true or false
    )
    -- Mirror the change locally so the dashboard reflects it instantly even
    -- before the server's pointUpdated broadcast lands. Matches the legacy
    -- manageOfflineShop flow.
    if success then
        local biz = Config.Businesses[business]
        if biz and biz.shop then biz.shop.disabled = not p.enabled end
    end
    Wait(120)
    refreshDashboard(business)
end

handlers.shopOpenToggle = function(business, p)
    -- Optimistic local mirror — flip inuse right away so the dashboard
    -- doesn't show "Open shop" for a beat after the player just opened it.
    local biz = Config.Businesses[business]
    if biz and biz.shop then biz.shop.inuse = p.open and true or false end

    if p.open then
        TriggerServerEvent('nexdev_restaurants:server:openOfflineShop', business)
    else
        TriggerServerEvent('nexdev_restaurants:server:closeOfflineShop', business)
    end
    Wait(150)
    refreshDashboard(business)
end

-- `shopInventory` used to open the legacy NexdevShop stash. The stash is
-- gone — stocking happens via the React "Stock items" panel which calls the
-- shopFetchStockable + shopStock NUI callbacks below. Kept as a no-op so a
-- stale bundle firing this action doesn't crash the action dispatcher.
handlers.shopInventory = function() end

-- `shopFunds` was removed — society balance is handled by an external
-- banking script (qb-management, esx society, or whatever resource you
-- bind via Config.BankingExport). The action type is left in the React
-- DashboardAction union for now as a no-op so older bundles pointing at
-- this entrypoint don't crash.

handlers.addPrepRecipe = function(business, p)
    TriggerServerEvent('nexdev_restaurants:server:addPrepRecipe', business, p.stationDbId, {
        name        = p.name,
        ingredients = p.ingredients,
        count       = p.count,
        duration    = p.duration,
    })
    Wait(150)
    refreshDashboard(business)
end

handlers.editPrepRecipe = function(business, p)
    TriggerServerEvent('nexdev_restaurants:server:editPrepRecipe', business, p.stationDbId, p.idx, {
        name        = p.name,
        ingredients = p.ingredients,
        count       = p.count,
        duration    = p.duration,
    })
    Wait(150)
    refreshDashboard(business)
end

handlers.deletePrepRecipe = function(business, p)
    TriggerServerEvent('nexdev_restaurants:server:removePrepRecipe', business, p.stationDbId, p.idx)
    Wait(150)
    refreshDashboard(business)
end

-- Reposition a boss-placed point straight from the dashboard — no more
-- delete + re-add. Delegates to setup_ui.lua's shared resolver:
--   p.moveHere → snap to the player's current position
--   p.useGizmo → close the dashboard (gizmo needs game input), fine-tune
-- Any other field edits ride along in p.data.
handlers.movePoint = function(business, p)
    if p.useGizmo then
        closeDashboardForExternalUi()
    end
    if rb_pointEditSend then rb_pointEditSend(business, p) end
    Wait(200)
    refreshDashboard(business)
end

handlers.deletePoint = function(business, p)
    if not p.type or not p.id then return end
    TriggerServerEvent('nexdev_restaurants:server:removePoint', business, p.type, p.id)
    Wait(200)
    refreshDashboard(business)
end

handlers.refresh = function(business)
    refreshDashboard(business)
end

RegisterNUICallback('dashboardAction', function(data, cb)
    cb({})
    if not dashboardOpen then return end
    if not inside then return end
    local fn = handlers[data and data.type]
    if not fn then
        print(('[nexdev_restaurants] unknown dashboard action: %s'):format(tostring(data and data.type)))
        return
    end

    -- Run inside a fresh thread so server callbacks can yield without
    -- blocking the NUI callback runner.
    CreateThread(function()
        local ok, err = pcall(function()
            fn(inside, data.payload or {})
        end)
        if not ok then
            print(('[nexdev_restaurants] dashboard action %s error: %s'):format(data.type, tostring(err)))
        end
    end)
end)

-- --------------------------------------------------------------------------
-- Offline shop stocking — request/response style. The dashboard's React UI
-- needs to read the player's stockable items AND submit individual stock
-- requests; both want a real response, not the fire-and-forget pattern
-- `dashboardAction` uses. These callbacks bridge into the server-side
-- lib.callbacks declared in server/offlineShop.lua.
-- --------------------------------------------------------------------------

RegisterNUICallback('shopFetchStockable', function(data, cb)
    local business = data and data.business or inside
    if not business then return cb({ items = {} }) end

    CreateThread(function()
        local items = lib.callback.await(
            'nexdev_restaurants:server:getStockableItems', false, business
        ) or {}
        cb({ items = items })
    end)
end)

RegisterNUICallback('shopStock', function(data, cb)
    if not data or not data.business or not data.bId or not data.count then
        return cb({ ok = false, error = 'invalid request' })
    end

    CreateThread(function()
        local ok, err = lib.callback.await(
            'nexdev_restaurants:server:stockOfflineShop', false,
            data.business, data.bId, data.count
        )
        cb({ ok = ok and true or false, error = err })
        -- Push the updated KPIs to anyone watching the dashboard, but only
        -- if the stocking actually succeeded.
        if ok then refreshDashboard(data.business) end
    end)
end)

RegisterNUICallback('shopClearStock', function(data, cb)
    local business = data and data.business or inside
    if not business then return cb({ ok = false, error = 'invalid request' }) end

    CreateThread(function()
        local ok, err = lib.callback.await(
            'nexdev_restaurants:server:clearOfflineShopStock', false, business
        )
        cb({ ok = ok and true or false, error = err })
        if ok then refreshDashboard(business) end
    end)
end)

-- Live snapshot of what's currently on the shelves for the "Take items off
-- the shelves" panel in the dashboard. Same callback shape as the customer
-- shop fetch but employee-gated server-side.
RegisterNUICallback('shopFetchShelves', function(data, cb)
    local business = data and data.business or inside
    if not business then return cb({ items = {} }) end

    CreateThread(function()
        local items = lib.callback.await(
            'nexdev_restaurants:server:getShelfStock', false, business
        ) or {}
        cb({ items = items })
    end)
end)

-- Withdraw N units of one shelf item back into the employee's inventory.
-- Mirrors shopStock but in the reverse direction. Refreshes the dashboard
-- payload on success so the KPI cards stay accurate.
RegisterNUICallback('shopWithdraw', function(data, cb)
    if not data or not data.business or not data.bId or not data.count then
        return cb({ ok = false, error = 'invalid request' })
    end

    CreateThread(function()
        local ok, err = lib.callback.await(
            'nexdev_restaurants:server:withdrawShopStock', false,
            data.business, data.bId, data.count
        )
        cb({ ok = ok and true or false, error = err })
        if ok then refreshDashboard(data.business) end
    end)
end)

-- --------------------------------------------------------------------------
-- Live stats — count completed orders + revenue for the open dashboard.
-- Listens for the same orderRemoved event the in-store queue does. We use
-- the snapshot the server sends so we read `total` even after the order has
-- been wiped from the active queue.
-- --------------------------------------------------------------------------

RegisterNetEvent('nexdev_restaurants:client:orderRemoved', function(business, orderId, reason, snapshot)
    if not snapshot then return end

    if reason == 'completed' then
        local s = statsFor(business)
        s.todayOrders  = s.todayOrders + 1
        s.todayRevenue = s.todayRevenue + (snapshot.total or 0)
        recordCompletion(business, snapshot)
        pushActivity(business, {
            type     = 'order_completed',
            orderId  = orderId,
            customer = snapshot.customerName,
            total    = snapshot.total,
        })
    elseif reason == 'cancelled' then
        pushActivity(business, {
            type     = 'order_cancelled',
            orderId  = orderId,
            customer = snapshot.customerName,
            total    = snapshot.total,
        })
    end

    refreshDashboard(business)
end)

-- Two more activity sources — order placed and order ready. Mirrors the
-- same gating dispatch.lua uses (must be the player's business + on shift).
RegisterNetEvent('nexdev_restaurants:client:orderCreated', function(business, orderId, order)
    if inside ~= business then return end
    pushActivity(business, {
        type     = 'order_placed',
        orderId  = orderId,
        customer = order and order.customerName,
        total    = order and order.total,
    })
    refreshDashboard(business)
end)

RegisterNetEvent('nexdev_restaurants:client:orderUpdated', function(business, orderId, order)
    if inside ~= business then return end
    if order and order.status == 'ready' then
        pushActivity(business, {
            type     = 'order_ready',
            orderId  = orderId,
            customer = order.customerName,
            total    = order.total,
        })
        refreshDashboard(business)
    end
end)

-- Refresh when an item is created server-side (the CreatItem flow above
-- triggers a server event, server broadcasts client:AddItem). Without this
-- the new item wouldn't show up until the next manual refresh.
RegisterNetEvent('nexdev_restaurants:client:AddItem', function(business, _id, itemData)
    if business ~= inside then return end
    if itemData then
        pushActivity(business, {
            type      = 'item_created',
            itemLabel = itemData.label,
        })
    end
    refreshDashboard(business)
end)

-- Cleanup on resource stop.
AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if dashboardOpen then
        SetNuiFocus(false, false)
        dashboardOpen = false
    end
end)
