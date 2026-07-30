-- ============================================================================
-- Order dispatch widget (left-side panel).
--
-- Listens to the same RegisterNetEvent broadcasts as client/orders.lua and
-- mirrors every order into the React `OrderDispatch` component. The component
-- is keyboard-driven:
--   • U / I        → toggle the panel visible / hidden
--   • LEFT / RIGHT → cycle through orders when the panel is visible
--
-- All four keys go through RegisterKeyMapping so the player can rebind them
-- in FiveM's settings menu. Defaults come from Config.UI.dispatch.
--
-- Visibility rules:
--   • Player must be inside this business (`inside == business`)
--   • Player must be on-the-job at that business (`isJob` global)
--   • When the player walks out of the zone we hide the panel and clear the
--     local cache. Walking back in re-fetches via the existing flow.
-- ============================================================================

if not Config or not Config.UI or not Config.UI.dispatch or Config.UI.dispatch.enabled == false then
    return
end

local DISPATCH = Config.UI.dispatch

-- Local mirror of live orders, scoped per-business. Each entry is the order
-- payload the server hands us via orderCreated. The keys are order ids so
-- updates are O(1).
local active = {}  -- active[business][id] = order

local visible = false

-- --------------------------------------------------------------------------
-- NUI push helpers
-- --------------------------------------------------------------------------

local function nowMs()
    -- FiveM client sandbox doesn't expose `os` — use GetCloudTimeAsInt (Unix
    -- seconds via the cloud, available client-side) so the value still
    -- aligns with React's Date.now() millisecond scale. Only used as a
    -- fallback when the server didn't stamp `order.ts`, which is rare.
    return (GetCloudTimeAsInt() or 0) * 1000
end

local function businessLabel(business)
    local cfg = Config.Businesses and Config.Businesses[business]
    if cfg and cfg.Job then
        return cfg.Job.businessName or cfg.Job.label or business
    end
    return business
end

local function orderCreatedAt(order)
    -- Server stamps `ts` (Unix seconds) on placeOrder. Prefer it so the
    -- relative timestamp is consistent across clients; fall back to client
    -- time if for some reason ts is missing (older orders, custom flows).
    if order.ts then return order.ts * 1000 end
    return order.createdAt or nowMs()
end

local function pushOrder(action, business, order)
    SendNUIMessage({
        action = action,
        data = {
            id            = order.id,
            business      = business,
            businessLabel = businessLabel(business),
            customerName  = order.customerName,
            customerSrc   = order.customerSrc,
            total         = order.total or 0,
            status        = order.status or 'pending',
            items         = order.items or {},
            createdAt     = orderCreatedAt(order),
            paymentType   = order.paymentType,
        },
    })
end

local function pushRemove(business, id)
    SendNUIMessage({
        action = 'dispatchRemove',
        data = { id = id, business = business },
    })
end

local function pushReset()
    SendNUIMessage({ action = 'dispatchReset' })
end

local function pushVisibility(state)
    visible = state and true or false
    SendNUIMessage({
        action = 'dispatchSetVisible',
        data = { visible = visible },
    })
end

-- --------------------------------------------------------------------------
-- Employee gate: only the on-the-job player in this business gets dispatch.
-- `inside` and `isJob` are globals owned by client/global.lua and updated
-- as the player enters / leaves business zones.
-- --------------------------------------------------------------------------

local function shouldReceive(business)
    return inside == business and isJob == true
end

-- --------------------------------------------------------------------------
-- Order event handlers (parallel to the ones in client/orders.lua —
-- RegisterNetEvent allows multiple subscribers per event name).
-- --------------------------------------------------------------------------

RegisterNetEvent('nexdev_restaurants:client:orderCreated', function(business, orderId, order)
    if not shouldReceive(business) then return end

    active[business] = active[business] or {}
    active[business][orderId] = order

    pushOrder('dispatchAdd', business, order)

    if DISPATCH.autoShowOnNewOrder and not visible then
        pushVisibility(true)
    end
end)

RegisterNetEvent('nexdev_restaurants:client:orderUpdated', function(business, orderId, order)
    if not shouldReceive(business) then return end

    active[business] = active[business] or {}
    active[business][orderId] = order

    pushOrder('dispatchUpdate', business, order)
end)

RegisterNetEvent('nexdev_restaurants:client:orderRemoved', function(business, orderId)
    if not shouldReceive(business) then return end

    if active[business] then active[business][orderId] = nil end
    pushRemove(business, orderId)
end)

-- --------------------------------------------------------------------------
-- Zone enter / leave — flush the local cache and hide on leave.
--
-- We piggyback on the existing pattern: setJobs() in client/global.lua sets
-- `inside` and `isJob` based on the player's current zone + ESX state. We
-- don't directly hook those; instead we poll a cheap state change on a
-- coarse interval. The polling cost is one comparison per second.
-- --------------------------------------------------------------------------

local lastInside, lastIsJob = nil, false

CreateThread(function()
    while true do
        Wait(500)
        if inside ~= lastInside or isJob ~= lastIsJob then
            -- Transition: either entered a new zone, left a zone, or job
            -- status flipped (e.g. /reloadjob).
            lastInside = inside
            lastIsJob = isJob

            -- Reset NUI state, then re-hydrate for the current business if
            -- the player is an employee.
            pushReset()
            if visible then pushVisibility(false) end

            if inside and isJob then
                local fetched = lib.callback.await(
                    'nexdev_restaurants:server:getOrders', false, inside
                ) or {}
                active[inside] = {}
                for id, order in pairs(fetched) do
                    active[inside][id] = order
                    pushOrder('dispatchAdd', inside, order)
                end
            end
        end
    end
end)

-- --------------------------------------------------------------------------
-- Keybinds
--
-- All four are wired via RegisterKeyMapping so the player can rebind them in
-- FiveM's "Key Bindings → FiveM" menu. The defaults come from Config.UI.
-- Prev / next are no-ops while the panel is hidden so binding arrows doesn't
-- swallow input the player needs elsewhere.
-- --------------------------------------------------------------------------

local function canActOnDispatch()
    return inside and isJob and active[inside] and next(active[inside]) ~= nil
end

local function toggleDispatch()
    if not canActOnDispatch() then return end
    pushVisibility(not visible)
end

local function nudgeOrder(direction)
    if not visible then return end
    SendNUIMessage({
        action = 'dispatchNudge',
        data = { delta = direction },
    })
end

RegisterCommand('nexdev_restaurants_dispatch_toggle', function()
    toggleDispatch()
end, false)

RegisterCommand('nexdev_restaurants_dispatch_toggle_alt', function()
    toggleDispatch()
end, false)

RegisterCommand('nexdev_restaurants_dispatch_prev', function()
    nudgeOrder(-1)
end, false)

RegisterCommand('nexdev_restaurants_dispatch_next', function()
    nudgeOrder(1)
end, false)

RegisterKeyMapping('nexdev_restaurants_dispatch_toggle',
    'Toggle order tickets panel', 'KEYBOARD', DISPATCH.toggleKey or 'U')
RegisterKeyMapping('nexdev_restaurants_dispatch_toggle_alt',
    'Toggle order tickets panel (alt)', 'KEYBOARD', DISPATCH.altToggleKey or 'I')
RegisterKeyMapping('nexdev_restaurants_dispatch_prev',
    'Previous order ticket', 'KEYBOARD', DISPATCH.prevKey or 'LEFT')
RegisterKeyMapping('nexdev_restaurants_dispatch_next',
    'Next order ticket', 'KEYBOARD', DISPATCH.nextKey or 'RIGHT')

-- Cleanup on resource stop — drop everything so a /restart doesn't leave a
-- stale panel rendered behind a dead UI bridge.
AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    pushReset()
end)
