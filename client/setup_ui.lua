-- ============================================================================
-- Setup Tool bridge.
--
-- Replaces the old `openSetupMenu` ox_lib context chain with the React
-- SetupTool. Gathers the setup payload (existing points, prep stations,
-- ingredient pool, capabilities) and routes every NUI action back to the
-- existing server events. No server-side changes required.
--
-- Coord-bearing actions (addStation / addStash / …) capture the player's
-- current position on the Lua side instead of trusting the React payload —
-- the player is standing where they want the gear, full stop.
-- ============================================================================

local Utils = require 'modules.utils.client'
local firstToUpper = Utils.firstToUpper

local setupOpen = false
local currentBusiness = nil  -- which business the open tool is configuring

-- --------------------------------------------------------------------------
-- Local helpers
-- --------------------------------------------------------------------------

local function getPlayerCoords()
    return GetEntityCoords(cache.ped or PlayerPedId())
end

local function getPlayerVec4()
    local c = getPlayerCoords()
    return vec4(c.x, c.y, c.z, GetEntityHeading(cache.ped or PlayerPedId()))
end

-- Pelvis → floor adjust for ped-bearing points (the offline shopkeeper ped).
local function getPedAnchorVec4()
    local c = getPlayerCoords()
    return vec4(c.x, c.y, c.z - 1.0, GetEntityHeading(cache.ped or PlayerPedId()))
end

-- Ingredient pool — same source as manager_ui.lua: the curated allowed-item
-- registry (seeded from install/items.lua, admin-editable in game).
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

local function gatherMenuTypes(biz)
    local out = {}
    local avail = { main = true, side = true, drink = true, dessert = true }
    if not biz or not biz.MenuTypes then return out end
    for k, v in pairs(biz.MenuTypes) do
        if avail[k] then
            out[#out+1] = { value = k, label = firstToUpper(k), amount = v }
        end
    end
    table.sort(out, function(a, b) return (a.amount or 0) > (b.amount or 0) end)
    return out
end

-- Is the player allowed to manage this business?
local function isAdmin()
    -- Mirrors the server-side ACE check used by /createbusiness. We don't
    -- enforce here — the server re-validates every action — but we surface
    -- the badge in the UI as a hint.
    return IsAceAllowed and IsAceAllowed('nexdev_restaurants.admin') or false
end

-- --------------------------------------------------------------------------
-- Build the SetupPayload for React.
-- --------------------------------------------------------------------------

local function buildPayload(business)
    local biz = Config and Config.Businesses and Config.Businesses[business]
    -- The picker is allowed for businesses the player can manage but that
    -- haven't been merged into Config.Businesses yet (fresh /createbusiness).
    -- Provide a minimal payload in that case.
    local bizLabel = biz and biz.Job and (biz.Job.businessName or biz.Job.label) or business
    local jobName  = biz and biz.Job and biz.Job.jobName or nil

    local pointsRes  = lib.callback.await('nexdev_restaurants:server:listPoints', false, business) or {}
    local prepStations = lib.callback.await('nexdev_restaurants:server:listPrepStations', false, business) or {}

    local hasZone, hasShop = false, false
    for i = 1, #pointsRes do
        local row = pointsRes[i]
        if row.point_type == 'zone' then hasZone = true end
        if row.point_type == 'offlineshop' then hasShop = true end
    end

    -- Ask the server whether the offline shop is actually running. The bare
    -- "is there a row in business_points" check was lying — a point row can
    -- exist while setupOfflineShop has bailed out (missing field, master
    -- switch off, etc.). The badge on the Hub should reflect reality.
    local serverShops = lib.callback.await('nexdev_restaurants:server:getOfflineShops', false) or {}
    local serverShop = serverShops[business]
    local shopLive = serverShop ~= nil and serverShop.isOpen == true

    -- Tri-state for the Hub badge + header subtitle.
    --   none     → no point placed yet
    --   disabled → point exists but master switch is off
    --   broken   → point exists, enabled, but setupOfflineShop bailed
    --              (probably a missing field — server console explains why)
    --   live     → point exists, setup succeeded, ped is up
    local shopStatus = 'none'
    if hasShop then
        if biz and biz.shop and biz.shop.disabled then
            shopStatus = 'disabled'
        elseif shopLive then
            shopStatus = 'live'
        else
            shopStatus = 'broken'
        end
    end

    return {
        business      = business,
        businessLabel = bizLabel,
        jobName       = jobName,
        capabilities  = {
            isManager = (inside == business and isManager == true) or false,
            isAdmin   = isAdmin(),
        },

        points        = pointsRes,
        prepStations  = prepStations,
        ingredients   = gatherIngredients(biz and biz.bannedIngredients),
        menuTypes     = gatherMenuTypes(biz),
        -- Kept for back-compat: `shopConfigured` is the old boolean badge.
        -- Now means "actually live" — true only when the server has a
        -- registered, running shop for this business. The richer
        -- `shopStatus` enum below is what new UI should read.
        shopConfigured = shopLive,
        shopStatus     = shopStatus,
        zoneConfigured = hasZone,
        gizmoAvailable = GetResourceState('object_gizmo') == 'started',
    }
end

local function refresh()
    if not setupOpen or not currentBusiness then return end
    local payload = buildPayload(currentBusiness)
    SendNUIMessage({ action = 'updateSetupTool', data = payload })
end

-- --------------------------------------------------------------------------
-- Open / close
-- --------------------------------------------------------------------------

function openSetupTool(business)
    if not business then return end
    currentBusiness = business
    setupOpen = true
    local payload = buildPayload(business)
    SendNUIMessage({ action = 'openSetupTool', data = payload })
    if rb_setUiOpen then rb_setUiOpen('setupTool', true) end
end

local function closeSetupTool()
    setupOpen = false
    currentBusiness = nil
    SendNUIMessage({ action = 'closeSetupTool' })
    if rb_setUiOpen then rb_setUiOpen('setupTool', false) end
    if rb_clearLineTargets then rb_clearLineTargets() end
end

RegisterNUICallback('setupClose', function(_, cb)
    cb({})
    closeSetupTool()
end)

-- --------------------------------------------------------------------------
-- object_gizmo integration (optional).
--
-- When the player ticks "Fine-tune position", we close the setup tool to
-- release NUI focus, spawn a marker prop at the player's current position,
-- and hand the prop to `exports.object_gizmo:useGizmo`. That call blocks
-- until the player presses Enter, then returns the final coords + rotation.
-- We capture the coords, delete the marker, and use them as the point's
-- anchor instead of the player's feet position.
--
-- Universal placeholder model — `prop_box_wood02a` is part of the base game
-- and visible against most surfaces. The form fields tell the manager what
-- they're actually configuring, so the marker doesn't need a per-type shape.
-- --------------------------------------------------------------------------

local GIZMO_MARKER = `prop_box_wood02a`

local function gizmoAvailable()
    return GetResourceState('object_gizmo') == 'started'
end

local function closeSetupForExternalUi()
    if not setupOpen then return end
    setupOpen = false
    SendNUIMessage({ action = 'closeSetupTool' })
    if rb_setUiOpen then rb_setUiOpen('setupTool', false) end
    Wait(50) -- let CEF release focus before the gizmo grabs game input
end

-- Spawns the marker, hands it to object_gizmo, waits for the player to
-- confirm, then deletes the marker. Returns the final coords (vec3) and
-- heading (number, degrees) the player picked, or nil if the gizmo isn't
-- available / the call failed.
local function runGizmoFrom(anchor)
    if not gizmoAvailable() then return nil end

    closeSetupForExternalUi()

    -- Load the model. lib.requestModel is from ox_lib and yields until ready.
    if not lib.requestModel(GIZMO_MARKER, 5000) then
        return nil
    end

    local prop = CreateObject(GIZMO_MARKER, anchor.x, anchor.y, anchor.z, false, false, false)
    SetEntityCollision(prop, false, false)
    SetEntityInvincible(prop, true)
    FreezeEntityPosition(prop, true)

    local ok, result = pcall(function()
        return exports.object_gizmo:useGizmo(prop)
    end)

    -- Always clean up the marker regardless of whether the gizmo call threw.
    if DoesEntityExist(prop) then
        DeleteObject(prop)
    end
    SetModelAsNoLongerNeeded(GIZMO_MARKER)

    if not ok or type(result) ~= 'table' then return nil end

    local pos = result.position or result.coords
    local rot = result.rotation
    if not pos then return nil end

    return vec3(pos.x, pos.y, pos.z),
        rot and (rot.z or rot.heading or rot.yaw) or nil
end

-- Resolve where the new point should sit. Reads `useGizmo` off the action
-- payload and falls back to the player's current coords (the original
-- "drop at my feet" flow) when the toggle is off or the gizmo isn't running.
local function resolvePlacement(p, fallback)
    if p and p.useGizmo and gizmoAvailable() then
        local coords = runGizmoFrom(fallback)
        if coords then return coords end
    end
    return fallback
end

-- --------------------------------------------------------------------------
-- Action handlers — one per SetupAction.type.
-- --------------------------------------------------------------------------

local function send(pointType, data)
    if not currentBusiness then return end
    TriggerServerEvent('nexdev_restaurants:server:addPoint', currentBusiness, pointType, data)
end

local handlers = {}

handlers.addStation = function(p)
    local coords = resolvePlacement(p, getPlayerCoords())
    send('station', {
        coords = coords,
        label = p.label, text = p.text,
        radius = p.radius, stationType = p.stationType,
    })
end

handlers.addStash = function(p)
    local coords = resolvePlacement(p, getPlayerCoords())
    send('stash', {
        coords = coords,
        label = p.label, text = p.text,
        slots = p.slots, weight = p.weight, radius = p.radius,
        target = p.target == true,
    })
end

handlers.addCrafting = function(p)
    local coords = resolvePlacement(p, getPlayerCoords())
    send('crafting', {
        coords = coords,
        label = p.label, text = p.text,
        radius = p.radius, target = p.target == true,
    })
end

handlers.addTray = function(p)
    local coords = resolvePlacement(p, getPlayerCoords())
    send('tray', {
        coords = coords,
        slots = p.slots, weight = p.weight, size = p.size,
    })
end

handlers.addRegister = function(p)
    local coords = resolvePlacement(p, getPlayerCoords())
    send('register', {
        coords = coords,
        label = p.label, size = p.size,
    })
end

handlers.addOrderPoint = function(p)
    local coords = resolvePlacement(p, getPlayerCoords())
    send('orderPoint', {
        coords = coords,
        label = p.label, size = p.size, handoverDistance = p.handoverDistance,
    })
end

handlers.addViewOrders = function(p)
    local coords = resolvePlacement(p, getPlayerCoords())
    send('viewOrders', {
        coords = coords,
        label = p.label, size = p.size,
    })
end

handlers.addChair = function()
    send('chair', { pos = getPlayerVec4() })
end

handlers.pickChairProp = function()
    -- This tool requires the player to be free in the world (no NUI focus).
    -- Close the setup tool, then defer to the legacy raycast picker from
    -- setup.lua via the global hook we expose down below.
    closeSetupTool()
    if rb_setupRunChairPicker then
        Wait(50) -- give NUI a frame to release focus
        rb_setupRunChairPicker(currentBusiness)
    end
end

handlers.setManager = function(p)
    local coords = resolvePlacement(p, getPlayerCoords())
    send('manager', { coords = coords, size = p.size })
end

handlers.addOfflineShop = function(p)
    -- Shop anchors include heading so the ped faces a sensible direction. If
    -- the gizmo is used we still draw heading from the player; the gizmo's
    -- rotation handle could supply it later if the user wants a follow-up.
    local placedCoords = p.useGizmo and gizmoAvailable() and resolvePlacement(p, getPlayerCoords()) or nil
    local anchor = placedCoords
        and vec4(placedCoords.x, placedCoords.y, placedCoords.z - 1.0, GetEntityHeading(cache.ped or PlayerPedId()))
        or getPedAnchorVec4()

    send('offlineshop', {
        coords   = anchor,
        label    = p.label,
        model    = p.model,
        scenario = p.scenario,
        slots    = p.slots,
        weight   = p.weight,
        distance = p.distance,
        enabled  = true,
    })
end

handlers.setZone = function(p)
    local business = currentBusiness
    closeSetupTool()
    Wait(50) -- give CEF a frame to release focus before the editor grabs input
    -- Mouse-driven zone editor (click corners, ENTER to confirm); the legacy
    -- walk-the-corners flow stays as a fallback if the editor didn't load.
    if rb_setupRunZoneEditor then
        rb_setupRunZoneEditor(business, tonumber(p.thickness) or 12.0)
    elseif rb_setupRunZoneWalker then
        rb_setupRunZoneWalker(business, tonumber(p.thickness) or 12.0)
    end
end

-- Generic edit/delete. `p.type` is the point_type string, `p.id` is the
-- server row id, `p.data` is the new data table.
--
-- When `p.useGizmo` is true and the optional resource is running, we hand
-- the point to object_gizmo for re-positioning instead of using the player
-- feet position. Anchor for the gizmo session is the player's current
-- position so the marker starts somewhere visible regardless of where the
-- original point was — keeps the math simple for now.
-- Resolve the edited point's new coords (gizmo / move-here / untouched) and
-- fire the update. Global on purpose: manager_ui.lua's Points tab reuses it
-- so bosses can reposition gear from /managebusiness without deleting and
-- re-adding. When called with the setup tool closed, runGizmoFrom's
-- close-for-external-UI step is a no-op — the caller releases its own focus.
function rb_pointEditSend(business, p)
    if not business or not p or not p.type or not p.id then return end
    local data = p.data or {}

    if p.useGizmo == true and p.type ~= 'zone' and gizmoAvailable() then
        local placed = runGizmoFrom(getPlayerCoords())
        if placed then
            if p.type == 'offlineshop' then
                data.coords = vec4(placed.x, placed.y, placed.z - 1.0, GetEntityHeading(cache.ped or PlayerPedId()))
            else
                data.coords = placed
            end
        end
    elseif p.moveHere == true and p.type ~= 'zone' then
        if p.type == 'offlineshop' then
            data.coords = getPedAnchorVec4()
        else
            data.coords = getPlayerCoords()
        end
    end

    TriggerServerEvent('nexdev_restaurants:server:updatePoint', business, p.type, p.id, data)
end

handlers.editPoint = function(p)
    rb_pointEditSend(currentBusiness, p)
end

handlers.deletePoint = function(p)
    if not currentBusiness or not p.type or not p.id then return end
    TriggerServerEvent('nexdev_restaurants:server:removePoint', currentBusiness, p.type, p.id)
end

handlers.addPrepRecipe = function(p)
    if not currentBusiness or not p.stationDbId then return end
    TriggerServerEvent('nexdev_restaurants:server:addPrepRecipe', currentBusiness, p.stationDbId, {
        name = p.name, ingredients = p.ingredients,
        count = p.count, duration = p.duration,
    })
end

handlers.editPrepRecipe = function(p)
    if not currentBusiness or not p.stationDbId or not p.idx then return end
    TriggerServerEvent('nexdev_restaurants:server:editPrepRecipe', currentBusiness, p.stationDbId, p.idx, {
        name = p.name, ingredients = p.ingredients,
        count = p.count, duration = p.duration,
    })
end

handlers.deletePrepRecipe = function(p)
    if not currentBusiness or not p.stationDbId or not p.idx then return end
    TriggerServerEvent('nexdev_restaurants:server:removePrepRecipe', currentBusiness, p.stationDbId, p.idx)
end

handlers.refresh = function() end

RegisterNUICallback('setupAction', function(data, cb)
    cb({})
    if not setupOpen then return end
    local fn = handlers[data and data.type]
    if not fn then
        print(('[nexdev_restaurants] unknown setup action: %s'):format(tostring(data and data.type)))
        return
    end
    CreateThread(function()
        local ok, err = pcall(function() fn(data.payload or {}) end)
        if not ok then
            print(('[nexdev_restaurants] setup action %s error: %s'):format(data.type, tostring(err)))
        end
        Wait(150) -- give the server event a moment to land before re-fetching
        refresh()
    end)
end)

-- Cleanup on resource stop.
AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if setupOpen then
        if rb_setUiOpen then rb_setUiOpen('setupTool', false) end
        setupOpen = false
    end
end)
