-- Boss UI for placing / removing business points in-game.
-- Triggered with /setupbusiness while inside a business zone with the boss grade.

local openSetupMenu
local createBusiness

-- Registered first so the command exists even if a later top-level call
-- in this file throws at load time.
RegisterCommand('setupbusiness', function(...)
    if openSetupMenu then return openSetupMenu(...) end
    print('[nexdev_restaurants] /setupbusiness: setup menu not initialized — check the F8 console for earlier client errors.')
end, false)

-- Admin-only on the server side; client just forwards the input. Boss-grade
-- users use /setupbusiness for everything else.
RegisterCommand('createbusiness', function(...)
    if createBusiness then return createBusiness(...) end
    print('[nexdev_restaurants] /createbusiness: not initialized — check the F8 console for earlier client errors.')
end, false)

lib.locale()

-- Which business is currently being configured. Mirrors `inside` when the
-- player is standing in a zone; otherwise filled by the dropdown picker so
-- bosses can configure (or even create the zone of) a business from anywhere.
local currentSetup

local function getPlayerCoords()
    return GetEntityCoords(cache.ped)
end

local function getPlayerVec4()
    local c = getPlayerCoords()
    return vec4(c.x, c.y, c.z, GetEntityHeading(cache.ped))
end

local function notify(msg, kind)
    lib.notify({ description = msg, type = kind or 'inform' })
end

local function send(pointType, data)
    if not currentSetup then return end
    TriggerServerEvent('nexdev_restaurants:server:addPoint', currentSetup, pointType, data)
end

-- Admin-only: create a new business shell. Boss-grade duties (zone, stations,
-- etc.) are then handled by whoever has the matching job grade via the
-- /setupbusiness menu after creation. Server re-validates admin permission;
-- non-admins running /createbusiness will just get a "not authorized" error.
function createBusiness()
    local input = lib.inputDialog(locale('setup_createBusiness'), {
        { type = 'input', label = locale('setup_createKey'),     required = true, placeholder = 'mydiner' },
        { type = 'input', label = locale('setup_createLabel'),   required = true, placeholder = 'My Diner' },
        { type = 'input', label = locale('setup_createJobName'), required = true, placeholder = 'mydiner' },
        { type = 'input', label = locale('setup_createSociety'), placeholder = 'leave blank to use job code' },
    })
    if not input then return end

    local key = (input[1] or ''):lower():gsub('[^%w_]', '')
    if #key < 2 then return notify(locale('setup_createBadKey'), 'error') end

    -- No grade field — the script auto-resolves the top grade of the job
    -- from ESX at runtime. Whoever holds that grade IS the boss.
    TriggerServerEvent('nexdev_restaurants:server:addPoint', key, 'business', {
        jobName = input[3],
        label = input[2],
        societyAccount = input[4] ~= '' and input[4] or nil,
    })
end

-- Asynchronously prompts the boss to pick which business they're configuring.
-- The list comes from the server (which honors the nexdev_restaurants.admin
-- ace permission as well as job grade), so the picker can't be used to
-- escalate — every addPoint call is re-validated server-side anyway.
-- Resolves with the chosen business key, or nil if cancelled / not allowed.
local function pickBusiness(cb)
    local resp = lib.callback.await('nexdev_restaurants:server:listManageable', false) or {}
    local managed = resp.businesses or {}
    table.sort(managed, function(a, b) return (a.label or '') < (b.label or '') end)

    if #managed == 0 then
        notify(locale('setup_notManager'), 'error')
        return cb(nil)
    end

    if #managed == 1 then
        return cb(managed[1].key)
    end

    local options = {}
    for i = 1, #managed do
        local biz = managed[i]
        options[i] = {
            title = biz.label,
            description = biz.key,
            icon = 'fa-solid fa-store',
            onSelect = function() cb(biz.key) end,
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:setup:pick',
        title = locale('setup_pickBusiness'),
        options = options,
    })
    lib.showContext('nexdev_restaurants:setup:pick')
end

local function addStation()
    local input = lib.inputDialog(locale('setup_addStation'), {
        { type = 'input',  label = locale('setup_label'),  default = 'Station',     required = true },
        { type = 'input',  label = locale('setup_text'),   default = '[E] Cook',    required = true },
        { type = 'number', label = locale('setup_radius'), default = 0.5,           min = 0.1, max = 5.0 },
        { type = 'select', label = locale('setup_stationType'), default = 'food',
            options = {
                { value = 'food',  label = locale('setup_stationFood') },
                { value = 'drink', label = locale('setup_stationDrink') },
                { value = 'both',  label = locale('setup_stationBoth') },
            }
        },
    })
    if not input then return end

    send('station', {
        coords = getPlayerCoords(),
        label = input[1],
        text = input[2],
        radius = input[3],
        stationType = input[4],
    })
end

local function addStash()
    local input = lib.inputDialog(locale('setup_addStash'), {
        { type = 'input',    label = locale('setup_label'),    default = 'Stash',         required = true },
        { type = 'input',    label = locale('setup_text'),     default = '[E] View Stash',required = true },
        { type = 'number',   label = locale('setup_slots'),    default = 50,  min = 1, max = 500 },
        { type = 'number',   label = locale('setup_weight'),   default = 50,  min = 1, max = 1000 },
        { type = 'number',   label = locale('setup_radius'),   default = 0.6, min = 0.1, max = 5.0 },
        { type = 'checkbox', label = locale('setup_useTarget') },
    })
    if not input then return end

    send('stash', {
        coords = getPlayerCoords(),
        label = input[1],
        text = input[2],
        slots = input[3],
        weight = input[4],
        radius = input[5],
        target = input[6] == true,
    })
end

local function addCrafting()
    local input = lib.inputDialog(locale('setup_addCrafting'), {
        { type = 'input',    label = locale('setup_label'),  default = 'Prep Station', required = true },
        { type = 'input',    label = locale('setup_text'),   default = '[E] Prep',     required = true },
        { type = 'number',   label = locale('setup_radius'), default = 0.5, min = 0.1, max = 5.0 },
        { type = 'checkbox', label = locale('setup_useTarget') },
    })
    if not input then return end

    send('crafting', {
        coords = getPlayerCoords(),
        label = input[1],
        text = input[2],
        radius = input[3],
        target = input[4] == true,
    })
end

local function addTray()
    local input = lib.inputDialog(locale('setup_addTray'), {
        { type = 'number', label = locale('setup_slots'),  default = 20,  min = 1, max = 500 },
        { type = 'number', label = locale('setup_weight'), default = 100, min = 1, max = 1000 },
        { type = 'number', label = locale('setup_size'),   default = 0.3, min = 0.1, max = 5.0 },
    })
    if not input then return end

    send('tray', {
        coords = getPlayerCoords(),
        slots = input[1],
        weight = input[2],
        size = input[3],
    })
end

local function addRegister()
    local input = lib.inputDialog(locale('setup_addRegister'), {
        { type = 'input',  label = locale('setup_label'), default = 'Register', required = true },
        { type = 'number', label = locale('setup_size'),  default = 0.22,       min = 0.1, max = 5.0 },
    })
    if not input then return end

    send('register', {
        coords = getPlayerCoords(),
        label = input[1],
        size = input[2],
    })
end

local function addOrderPoint()
    local input = lib.inputDialog(locale('setup_addOrderPoint'), {
        { type = 'input',  label = locale('setup_label'),            default = 'Order Counter', required = true },
        { type = 'number', label = locale('setup_size'),             default = 0.5,  min = 0.1, max = 5.0 },
        { type = 'number', label = locale('setup_orderHandoverDist'), default = 3.0, min = 1.0, max = 10.0 },
    })
    if not input then return end

    send('orderPoint', {
        coords = getPlayerCoords(),
        label = input[1],
        size = input[2],
        handoverDistance = input[3],
    })
end

local function addChair()
    send('chair', {
        pos = getPlayerVec4(),
    })
end

-- Aim-and-pick chair tool. Raycast forward from the gameplay cam, outline
-- the aimed prop with the native entity outline, and on [E] capture its
-- world coords + heading as the chair anchor. Z is bumped +0.5 to cancel
-- the -0.5 adjustment `createChairOne` applies (it exists because the
-- manual addChair flow uses ped entity coords ~0.5 above the seat).
local pickChairActive = false

local function clearOutline(entity)
    if entity and entity ~= 0 and DoesEntityExist(entity) then
        SetEntityDrawOutline(entity, false)
    end
end

local function pickChairProp()
    if pickChairActive then
        return notify(locale('setup_chairAlreadyPicking'), 'error')
    end
    if not currentSetup then return end

    local biz = currentSetup
    pickChairActive = true
    notify(locale('setup_chairPickInstructions'), 'inform')

    CreateThread(function()
        local lastEntity = 0
        SetEntityDrawOutlineColor(0, 255, 90, 220)

        while pickChairActive do
            DisableControlAction(0, 38, true)  -- E
            DisableControlAction(0, 73, true)  -- X

            local ped = cache.ped or PlayerPedId()

            -- Cast forward from the gameplay cam. Use the synchronous-
            -- guaranteed variant so the result is ready THIS frame —
            -- StartShapeTestRay can return status=processing on busy frames
            -- and we'd read a stale "no hit" value otherwise.
            local cam = GetGameplayCamCoord()
            local rot = GetGameplayCamRot(2)
            local rad = math.pi / 180
            local rx, rz = rot.x * rad, rot.z * rad
            local cosRx = math.cos(rx)
            local dir = vec3(
                -math.sin(rz) * math.abs(cosRx),
                 math.cos(rz) * math.abs(cosRx),
                 math.sin(rx)
            )
            local to = cam + dir * 50.0

            local handle = StartExpensiveSynchronousShapeTestLosProbe(
                cam.x, cam.y, cam.z, to.x, to.y, to.z, -1, ped, 0
            )
            local _, didHit, hitCoords, _, entity = GetShapeTestResult(handle)

            local hasEntity = didHit and entity and entity ~= 0 and DoesEntityExist(entity)
            local hitPos = (didHit and hitCoords) or nil

            -- Outline if we have a real entity (works for placeable props).
            -- For map-baked statics we can't outline but we still get hitPos.
            if entity ~= lastEntity then
                clearOutline(lastEntity)
                lastEntity = (hasEntity and entity) or 0
                if hasEntity then
                    SetEntityDrawOutline(entity, true)
                    SetEntityDrawOutlineColor(0, 255, 90, 220)
                end
            end

            -- Always render a pulsing sphere at the hit point so the user
            -- gets feedback even when outline can't apply.
            if hitPos then
                local pulse = 0.4 + (GetGameTimer() % 1200) / 2400
                DrawMarker(28, hitPos.x, hitPos.y, hitPos.z, 0,0,0, 0,0,0,
                    pulse, pulse, pulse, 0, 255, 90, 140, false, false, 2, false, nil, nil, false)

                if IsDisabledControlJustPressed(0, 38) then
                    -- Prefer the entity's coords + heading (real prop). Most
                    -- GTA chair props have their pivot facing AWAY from the
                    -- seat front, so flip by 180° to land the player facing
                    -- the right way. Map-baked hits use player heading
                    -- directly (boss is presumably facing the chair).
                    local anchor, heading
                    if hasEntity then
                        anchor = GetEntityCoords(entity)
                        heading = (GetEntityHeading(entity) + 180.0) % 360.0
                    else
                        anchor = hitPos
                        heading = GetEntityHeading(ped)
                    end

                    -- Z math: chair props' pivot is at the BASE (floor) of
                    -- the model, but the seat sits ~0.5 above that. We bump
                    -- by +1.0 so that after createChairOne's -0.5 offset, the
                    -- sit point lands at base + 0.5 (seat height).
                    clearOutline(entity)
                    pickChairActive = false
                    TriggerServerEvent('nexdev_restaurants:server:addPoint', biz, 'chair', {
                        pos = vec4(anchor.x, anchor.y, anchor.z + 1.0, heading),
                    })
                    notify(locale('setup_chairPicked'), 'success')
                    return
                end
            end

            if IsDisabledControlJustPressed(0, 73) then
                clearOutline(lastEntity)
                pickChairActive = false
                notify(locale('setup_chairCancelled'), 'inform')
                return
            end

            Wait(0)
        end

        clearOutline(lastEntity)
    end)
end

local function setManager()
    local input = lib.inputDialog(locale('setup_setManager'), {
        { type = 'number', label = locale('setup_size'), default = 0.4, min = 0.1, max = 5.0 },
    })
    if not input then return end

    send('manager', {
        coords = getPlayerCoords(),
        size = input[1],
    })
end

-- Player coords land at the pelvis (~1m above the ground), so a raw vec4
-- spawns the ped floating. Drop Z by 1 so the ped stands on the floor where
-- the boss was actually standing.
local function getPedAnchorVec4()
    local c = getPlayerCoords()
    return vec4(c.x, c.y, c.z - 1.0, GetEntityHeading(cache.ped))
end

-- Singleton per business. Re-running this replaces any existing offline shop
-- (server-side cleanup + replace handled in addPoint for 'offlineshop').
local function addOfflineShop()
    local input = lib.inputDialog(locale('setup_addOfflineShop'), {
        { type = 'input',  label = locale('setup_offlineShopLabel'),    default = 'Store',                required = true },
        { type = 'input',  label = locale('setup_offlineShopModel'),    default = 'mp_m_shopkeep_01',     required = true },
        { type = 'input',  label = locale('setup_offlineShopScenario'), default = 'WORLD_HUMAN_AA_COFFEE' },
        { type = 'number', label = locale('setup_slots'),               default = 30,  min = 1,   max = 500 },
        { type = 'number', label = locale('setup_weight'),              default = 50,  min = 1,   max = 1000 },
        { type = 'number', label = locale('setup_radius'),              default = 1.5, min = 0.5, max = 5.0 },
    })
    if not input then return end

    send('offlineshop', {
        coords = getPedAnchorVec4(),
        label = input[1],
        model = input[2],
        scenario = input[3],
        slots = input[4],
        weight = input[5],
        distance = input[6],
        enabled = true,
    })
end

-- Format an ingredients table into the "item:qty,item:qty" string we use
-- for both display and the input dialog default.
local function formatIngredients(t)
    if type(t) ~= 'table' then return '' end
    local parts = {}
    for k, v in pairs(t) do
        parts[#parts+1] = ('%s:%s'):format(k, v)
    end
    table.sort(parts)
    return table.concat(parts, ', ')
end

local managePrepRecipes
local showRecipesForStation
local function addPrepRecipe(stationDbId, stationLabel)
    local input = lib.inputDialog(locale('setup_addPrepRecipe'):format(stationLabel), {
        { type = 'input',  label = locale('setup_prepOutput'),      required = true, placeholder = 'cutstrawberry' },
        { type = 'input',  label = locale('setup_prepIngredients'), required = true, placeholder = 'strawberry:1, kitchenknife:0.01' },
        { type = 'number', label = locale('setup_prepCount'),       default = 1, min = 1, max = 100 },
        { type = 'number', label = locale('setup_prepDuration'),    default = 5000, min = 100, max = 60000 },
    })
    if not input then return end

    TriggerServerEvent('nexdev_restaurants:server:addPrepRecipe', currentSetup, stationDbId, {
        name = input[1],
        ingredients = input[2],
        count = input[3],
        duration = input[4],
    })
end

-- Opens the same input shape as add, prefilled with the current recipe's
-- values so the boss can tweak any field (output / ingredients / count /
-- duration) without retyping the rest. Sends an edit event with the recipe
-- index — the server validates and writes back in place.
local function editPrepRecipe(station, idx, recipe)
    local input = lib.inputDialog(locale('setup_editPrepRecipe'):format(station.label), {
        { type = 'input',  label = locale('setup_prepOutput'),      required = true, default = recipe.name },
        { type = 'input',  label = locale('setup_prepIngredients'), required = true, default = formatIngredients(recipe.ingredients) },
        { type = 'number', label = locale('setup_prepCount'),       default = recipe.count or 1,        min = 1,   max = 100 },
        { type = 'number', label = locale('setup_prepDuration'),    default = recipe.duration or 5000,  min = 100, max = 60000 },
    })
    if not input then return showRecipesForStation(station) end

    TriggerServerEvent('nexdev_restaurants:server:editPrepRecipe', currentSetup, station.dbId, idx, {
        name = input[1],
        ingredients = input[2],
        count = input[3],
        duration = input[4],
    })
    Wait(150)
    managePrepRecipes()
end

-- Per-recipe action sheet. Replaces the previous one-tap delete so the boss
-- can pick Edit or Delete deliberately. Edit prefills, Delete still confirms.
local function showRecipeActions(station, idx, recipe)
    lib.registerContext({
        id = 'nexdev_restaurants:setup:prepRecipeActions',
        title = ('%s ×%s'):format(recipe.name, recipe.count or 1),
        menu = 'nexdev_restaurants:setup:prepRecipes',
        options = {
            {
                title = locale('setup_editPrepRecipe'):format(station.label),
                description = ('%s • %sms'):format(formatIngredients(recipe.ingredients), recipe.duration or '?'),
                icon = 'fa-solid fa-pen-to-square',
                onSelect = function() editPrepRecipe(station, idx, recipe) end,
            },
            {
                title = locale('setup_deletePoint'),
                icon = 'fa-solid fa-trash',
                onSelect = function()
                    local confirm = lib.alertDialog({
                        header = locale('setup_confirmDelete'),
                        content = ('%s ×%s'):format(recipe.name, recipe.count or 1),
                        centered = true,
                        cancel = true,
                    })
                    if confirm ~= 'confirm' then
                        return showRecipesForStation(station)
                    end
                    TriggerServerEvent('nexdev_restaurants:server:removePrepRecipe', currentSetup, station.dbId, idx)
                    Wait(150)
                    managePrepRecipes()
                end,
            },
        },
    })
    lib.showContext('nexdev_restaurants:setup:prepRecipeActions')
end

function showRecipesForStation(station)
    local options = {}

    options[#options+1] = {
        title = locale('setup_addPrepRecipe'):format(station.label),
        icon = 'fa-solid fa-plus',
        onSelect = function() addPrepRecipe(station.dbId, station.label) end,
    }

    for i = 1, #(station.items or {}) do
        local r = station.items[i]
        local idx = i
        options[#options+1] = {
            title = ('%s ×%s'):format(r.name, r.count or 1),
            description = ('%s • %sms'):format(formatIngredients(r.ingredients), r.duration or '?'),
            icon = 'fa-solid fa-mortar-pestle',
            arrow = true,
            onSelect = function() showRecipeActions(station, idx, r) end,
        }
    end

    if #(station.items or {}) == 0 then
        options[#options+1] = { title = locale('setup_prepNoRecipes'), disabled = true }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:setup:prepRecipes',
        title = station.label,
        menu = 'nexdev_restaurants:setup:menu',
        options = options,
    })
    lib.showContext('nexdev_restaurants:setup:prepRecipes')
end

function managePrepRecipes()
    if not currentSetup then return end

    local stations = lib.callback.await('nexdev_restaurants:server:listPrepStations', false, currentSetup) or {}

    if #stations == 0 then
        return notify(locale('setup_prepNoStations'), 'error')
    end

    if #stations == 1 then
        return showRecipesForStation(stations[1])
    end

    local options = {}
    for i = 1, #stations do
        local s = stations[i]
        options[i] = {
            title = s.label,
            description = locale('setup_prepRecipeCount'):format(#(s.items or {})),
            icon = 'fa-solid fa-mortar-pestle',
            onSelect = function() showRecipesForStation(s) end,
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:setup:prepStations',
        title = locale('setup_managePrep'),
        menu = 'nexdev_restaurants:setup:menu',
        options = options,
    })
    lib.showContext('nexdev_restaurants:setup:prepStations')
end

-- Walk-corners workflow for placing / replacing a business polygon zone.
-- The boss runs around the building dropping corners with [E], confirms with
-- [G], or cancels with [X]. Markers render at each placed corner so they can
-- visualize the polygon as they go.
local zoneSetupActive = false
local function setZone()
    if zoneSetupActive then
        return notify(locale('setup_zoneAlreadyActive'), 'error')
    end

    local input = lib.inputDialog(locale('setup_setZone'), {
        { type = 'number', label = locale('setup_zoneThickness'), default = 12.0, min = 1.0, max = 50.0 },
    })
    if not input then return end

    local thickness = tonumber(input[1]) or 12.0
    local biz = currentSetup
    local placed = {}
    zoneSetupActive = true

    notify(locale('setup_zoneInstructions'), 'inform')

    CreateThread(function()
        while zoneSetupActive do
            for i = 1, #placed do
                local p = placed[i]
                DrawMarker(28, p.x, p.y, p.z + 0.1, 0,0,0, 0,0,0, 0.3,0.3,0.3, 0,255,0,150, false, false, 2, true, nil, nil, false)
            end

            DisableControlAction(0, 38, true) -- E
            DisableControlAction(0, 47, true) -- G (weapon select)
            DisableControlAction(0, 73, true) -- X (clear tasks)
            DisableControlAction(0, 178, true)-- BACKSPACE / undo

            if IsDisabledControlJustPressed(0, 38) then
                local c = getPlayerCoords()
                placed[#placed+1] = vec3(c.x, c.y, c.z)
                notify(locale('setup_zoneCornerPlaced'):format(#placed), 'inform')
            elseif IsDisabledControlJustPressed(0, 178) then
                if #placed > 0 then
                    placed[#placed] = nil
                    notify(locale('setup_zoneCornerUndone'):format(#placed), 'inform')
                end
            elseif IsDisabledControlJustPressed(0, 47) then
                if #placed < 3 then
                    notify(locale('setup_zoneNeedCorners'), 'error')
                else
                    zoneSetupActive = false
                    if biz then
                        TriggerServerEvent('nexdev_restaurants:server:addPoint', biz, 'zone', {
                            points = placed,
                            thickness = thickness,
                        })
                        notify(locale('setup_zoneSubmitted'), 'success')
                    end
                    return
                end
            elseif IsDisabledControlJustPressed(0, 73) then
                zoneSetupActive = false
                notify(locale('setup_zoneCancelled'), 'inform')
                return
            end

            Wait(0)
        end
    end)
end

local function pointTitle(pointType, data)
    if pointType == 'station' then
        return locale('setup_pointStation'):format(data.label or '?')
    elseif pointType == 'stash' then
        return locale('setup_pointStash'):format(data.label or '?')
    elseif pointType == 'crafting' then
        return locale('setup_pointCrafting'):format(data.label or '?')
    elseif pointType == 'tray' then
        return locale('setup_pointTray'):format(data.slots or '?')
    elseif pointType == 'register' then
        return locale('setup_pointRegister'):format(data.label or '?')
    elseif pointType == 'orderPoint' then
        return locale('setup_pointOrderPoint'):format(data.label or '?')
    elseif pointType == 'chair' then
        return locale('setup_pointChair')
    elseif pointType == 'manager' then
        return locale('setup_pointManager')
    elseif pointType == 'zone' then
        return locale('setup_pointZone'):format(data.points and #data.points or '?')
    elseif pointType == 'offlineshop' then
        local state = data.enabled == false and locale('setup_offlineDisabled') or locale('setup_offlineEnabled')
        return locale('setup_pointOfflineShop'):format(data.label or '?', state)
    end
    return pointType
end

local DELETABLE = {
    stash = true, crafting = true, tray = true, chair = true, manager = true, zone = true,
    station = true, register = true, orderPoint = true, offlineshop = true,
}

local EDITABLE = {
    station = true, stash = true, crafting = true,
    tray = true, register = true, orderPoint = true, manager = true, zone = true, offlineshop = true,
}

-- Reverse-engineers the friendly stationType ('food'/'drink'/'both') from
-- the type array sanitize stores ({'food'} / {'drink'} / {'food','drink'}).
local function stationTypeOf(t)
    if type(t) ~= 'table' then return 'food' end
    if #t >= 2 then return 'both' end
    return t[1] or 'food'
end

-- Per-type edit dialogs. Each one prompts the fields a boss can change
-- (label, radius, slots, etc.) and forwards a complete, sanitize-shaped data
-- table back to the server. The "Move here" checkbox stamps the boss's
-- current position into coords; if unchecked, the original coords are kept.
-- Zone is the exception — corners stay (re-walk them via setZone if you need
-- a different polygon), only thickness is edited here.
local listPoints

-- Resolve the coords field for a non-chair edit. If `move` is true, use the
-- boss's current position; otherwise reuse the original (which round-trips
-- as a vec3 from the listPoints callback).
local function resolveCoords(originalCoords, move)
    if move then return getPlayerCoords() end
    return originalCoords
end

local function editPoint(row)
    local pt = row.point_type
    local data = row.data or {}

    if pt == 'station' then
        local input = lib.inputDialog(locale('setup_addStation'), {
            { type = 'input',  label = locale('setup_label'),  default = data.label or 'Station',  required = true },
            { type = 'input',  label = locale('setup_text'),   default = data.text or '[E] Cook',  required = true },
            { type = 'number', label = locale('setup_radius'), default = data.radius or 0.5,       min = 0.1, max = 5.0 },
            { type = 'select', label = locale('setup_stationType'), default = stationTypeOf(data.type),
                options = {
                    { value = 'food',  label = locale('setup_stationFood') },
                    { value = 'drink', label = locale('setup_stationDrink') },
                    { value = 'both',  label = locale('setup_stationBoth') },
                }
            },
            { type = 'checkbox', label = locale('setup_moveHere') },
        })
        if not input then return listPoints() end

        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            coords = resolveCoords(data.coords, input[5] == true),
            label = input[1],
            text = input[2],
            radius = input[3],
            stationType = input[4],
        })
    elseif pt == 'stash' then
        local input = lib.inputDialog(locale('setup_addStash'), {
            { type = 'input',    label = locale('setup_label'),  default = data.label or 'Stash',         required = true },
            { type = 'input',    label = locale('setup_text'),   default = data.text or '[E] View Stash', required = true },
            { type = 'number',   label = locale('setup_slots'),  default = data.slots or 50,  min = 1, max = 500 },
            { type = 'number',   label = locale('setup_weight'), default = data.weight or 50, min = 1, max = 1000 },
            { type = 'number',   label = locale('setup_radius'), default = data.radius or 0.6, min = 0.1, max = 5.0 },
            { type = 'checkbox', label = locale('setup_useTarget'), checked = data.target == true },
            { type = 'checkbox', label = locale('setup_moveHere') },
        })
        if not input then return listPoints() end

        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            coords = resolveCoords(data.coords, input[7] == true),
            label = input[1],
            text = input[2],
            slots = input[3],
            weight = input[4],
            radius = input[5],
            target = input[6] == true,
        })
    elseif pt == 'crafting' then
        local input = lib.inputDialog(locale('setup_addCrafting'), {
            { type = 'input',    label = locale('setup_label'),  default = data.label or 'Prep Station', required = true },
            { type = 'input',    label = locale('setup_text'),   default = data.text or '[E] Prep',      required = true },
            { type = 'number',   label = locale('setup_radius'), default = data.radius or 0.5,           min = 0.1, max = 5.0 },
            { type = 'checkbox', label = locale('setup_useTarget'), checked = data.target == true },
            { type = 'checkbox', label = locale('setup_moveHere') },
        })
        if not input then return listPoints() end

        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            coords = resolveCoords(data.coords, input[5] == true),
            label = input[1],
            text = input[2],
            radius = input[3],
            target = input[4] == true,
        })
    elseif pt == 'tray' then
        local input = lib.inputDialog(locale('setup_addTray'), {
            { type = 'number',   label = locale('setup_slots'),  default = data.slots or 20,   min = 1, max = 500 },
            { type = 'number',   label = locale('setup_weight'), default = data.weight or 100, min = 1, max = 1000 },
            { type = 'number',   label = locale('setup_size'),   default = data.size or 0.3,   min = 0.1, max = 5.0 },
            { type = 'checkbox', label = locale('setup_moveHere') },
        })
        if not input then return listPoints() end

        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            coords = resolveCoords(data.coords, input[4] == true),
            slots = input[1],
            weight = input[2],
            size = input[3],
        })
    elseif pt == 'register' then
        local input = lib.inputDialog(locale('setup_addRegister'), {
            { type = 'input',    label = locale('setup_label'), default = data.label or 'Register', required = true },
            { type = 'number',   label = locale('setup_size'),  default = data.size or 0.22,        min = 0.1, max = 5.0 },
            { type = 'checkbox', label = locale('setup_moveHere') },
        })
        if not input then return listPoints() end

        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            coords = resolveCoords(data.coords, input[3] == true),
            label = input[1],
            size = input[2],
        })
    elseif pt == 'orderPoint' then
        local input = lib.inputDialog(locale('setup_addOrderPoint'), {
            { type = 'input',    label = locale('setup_label'),            default = data.label or 'Order Counter', required = true },
            { type = 'number',   label = locale('setup_size'),             default = data.size or 0.5,              min = 0.1, max = 5.0 },
            { type = 'number',   label = locale('setup_orderHandoverDist'), default = data.handoverDistance or 3.0,  min = 1.0, max = 10.0 },
            { type = 'checkbox', label = locale('setup_moveHere') },
        })
        if not input then return listPoints() end

        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            coords = resolveCoords(data.coords, input[4] == true),
            label = input[1],
            size = input[2],
            handoverDistance = input[3],
        })
    elseif pt == 'manager' then
        local input = lib.inputDialog(locale('setup_setManager'), {
            { type = 'number',   label = locale('setup_size'), default = data.size or 0.4, min = 0.1, max = 5.0 },
            { type = 'checkbox', label = locale('setup_moveHere') },
        })
        if not input then return listPoints() end

        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            coords = resolveCoords(data.coords, input[2] == true),
            size = input[1],
        })
    elseif pt == 'zone' then
        local input = lib.inputDialog(locale('setup_setZone'), {
            { type = 'number', label = locale('setup_zoneThickness'), default = data.thickness or 12.0, min = 1.0, max = 50.0 },
        })
        if not input then return listPoints() end

        -- Zone polygon corners stay; only thickness changes here. To change
        -- corners, the boss runs setZone again which writes a fresh row.
        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            points = data.points,
            thickness = input[1],
        })
    elseif pt == 'offlineshop' then
        local input = lib.inputDialog(locale('setup_addOfflineShop'), {
            { type = 'input',    label = locale('setup_offlineShopLabel'),    default = data.label or 'Store',                       required = true },
            { type = 'input',    label = locale('setup_offlineShopModel'),    default = data.model or 'mp_m_shopkeep_01',            required = true },
            { type = 'input',    label = locale('setup_offlineShopScenario'), default = data.scenario or 'WORLD_HUMAN_AA_COFFEE' },
            { type = 'number',   label = locale('setup_slots'),               default = data.slots or 30,    min = 1,   max = 500 },
            { type = 'number',   label = locale('setup_weight'),              default = data.weight or 50,   min = 1,   max = 1000 },
            { type = 'number',   label = locale('setup_radius'),              default = data.distance or 1.5, min = 0.5, max = 5.0 },
            { type = 'checkbox', label = locale('setup_offlineEnabledLabel'), checked = data.enabled ~= false },
            { type = 'checkbox', label = locale('setup_moveHere') },
        })
        if not input then return listPoints() end

        -- Original coords are already a vec4 from listPoints' Points.revive
        -- pass. "Move here" re-anchors with the pelvis-to-floor Z offset
        -- so the new ped doesn't spawn floating.
        local coords = data.coords
        if input[8] == true then
            coords = getPedAnchorVec4()
        end

        TriggerServerEvent('nexdev_restaurants:server:updatePoint', currentSetup, pt, row.id, {
            coords = coords,
            label = input[1],
            model = input[2],
            scenario = input[3],
            slots = input[4],
            weight = input[5],
            distance = input[6],
            enabled = input[7] == true,
        })
    else
        return listPoints()
    end

    -- Server broadcasts client:pointUpdated which re-renders affected zones;
    -- we just bounce back to the list so the boss can see the new value.
    Wait(150)
    listPoints()
end

local function pointSubMenu(row)
    local options = {}

    if EDITABLE[row.point_type] then
        options[#options+1] = {
            title = locale('setup_editPoint'),
            icon = 'fa-solid fa-pen-to-square',
            onSelect = function() editPoint(row) end,
        }
    end

    if DELETABLE[row.point_type] then
        options[#options+1] = {
            title = locale('setup_deletePoint'),
            icon = 'fa-solid fa-trash',
            onSelect = function()
                local confirm = lib.alertDialog({
                    header = locale('setup_confirmDelete'),
                    content = pointTitle(row.point_type, row.data),
                    centered = true,
                    cancel = true,
                })
                if confirm ~= 'confirm' then return listPoints() end
                TriggerServerEvent('nexdev_restaurants:server:removePoint', currentSetup, row.point_type, row.id)
                Wait(150)
                listPoints()
            end,
        }
    end

    if #options == 0 then
        options[1] = { title = locale('setup_pointReadOnly'), disabled = true }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:setup:point',
        title = pointTitle(row.point_type, row.data),
        menu = 'nexdev_restaurants:setup:list',
        options = options,
    })
    lib.showContext('nexdev_restaurants:setup:point')
end

function listPoints()
    if not currentSetup then return end

    local rows = lib.callback.await('nexdev_restaurants:server:listPoints', false, currentSetup) or {}

    local options = {}
    for i = 1, #rows do
        local row = rows[i]
        local canEdit = EDITABLE[row.point_type]
        local canDelete = DELETABLE[row.point_type]
        options[#options+1] = {
            title = pointTitle(row.point_type, row.data),
            description = ('id %s'):format(row.id),
            icon = (canEdit and 'fa-solid fa-pen-to-square')
                or (canDelete and 'fa-solid fa-trash')
                or 'fa-solid fa-lock',
            arrow = canEdit or canDelete,
            disabled = not (canEdit or canDelete),
            onSelect = function() pointSubMenu(row) end,
        }
    end

    if #options == 0 then
        options[1] = { title = locale('setup_noPoints'), disabled = true }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:setup:list',
        title = locale('setup_listPoints'),
        menu = 'nexdev_restaurants:setup:menu',
        options = options,
    })
    lib.showContext('nexdev_restaurants:setup:list')
end

local function showMenu()
    local biz = currentSetup
    local cfg = biz and Config.Businesses[biz]
    local title = cfg and (cfg.Job and cfg.Job.businessName or cfg.Job and cfg.Job.label) or biz or locale('setup_menu_title')

    lib.registerContext({
        id = 'nexdev_restaurants:setup:menu',
        title = title,
        options = {
            { title = locale('setup_setZone'),      icon = 'fa-solid fa-draw-polygon',  onSelect = setZone,      arrow = true },
            { title = locale('setup_addStation'),   icon = 'fa-solid fa-fire',          onSelect = addStation,   arrow = true },
            { title = locale('setup_addStash'),     icon = 'fa-solid fa-box',           onSelect = addStash,     arrow = true },
            { title = locale('setup_addCrafting'),  icon = 'fa-solid fa-mortar-pestle', onSelect = addCrafting,  arrow = true },
            { title = locale('setup_managePrep'),    icon = 'fa-solid fa-flask',         onSelect = managePrepRecipes, arrow = true },
            { title = locale('setup_addTray'),      icon = 'fa-solid fa-inbox',         onSelect = addTray,      arrow = true },
            { title = locale('setup_addRegister'),  icon = 'fa-solid fa-cash-register', onSelect = addRegister,  arrow = true },
            { title = locale('setup_addOrderPoint'), icon = 'fa-solid fa-bell-concierge',onSelect = addOrderPoint,arrow = true },
            { title = locale('setup_addChair'),     icon = 'fa-solid fa-chair',         onSelect = addChair },
            { title = locale('setup_pickChair'),     icon = 'fa-solid fa-crosshairs',    onSelect = pickChairProp },
            { title = locale('setup_setManager'),   icon = 'fa-solid fa-user-tie',      onSelect = setManager,   arrow = true },
            { title = locale('setup_addOfflineShop'),icon = 'fa-solid fa-store-alt',     onSelect = addOfflineShop, arrow = true },
            { title = locale('setup_listPoints'),   icon = 'fa-solid fa-list',          onSelect = listPoints,   arrow = true },
        },
    })
    lib.showContext('nexdev_restaurants:setup:menu')
end

function openSetupMenu()
    -- ALWAYS defer to the server's listManageable callback for authorization.
    -- Don't use the client-side `isManager` flag — it's set when the player
    -- walks into a zone via setJobs() based on the nex framework's client-side
    -- Player.Groups, which can desync from the framework when a custom job
    -- manager doesn't fire `esx:setJob` the way the nex framework expects. The
    -- server reads ESX directly through Utils.hasJob, so it's authoritative.
    --
    -- pickBusiness auto-selects when there's only one match, so the UX for
    -- a boss who's only in one business is unchanged.
    pickBusiness(function(key)
        if not key then return end
        currentSetup = key
        -- Prefer the React SetupTool when its bridge has been loaded
        -- (setup_ui.lua sets `openSetupTool` as a global). Falls back to the
        -- legacy ox_lib context menu if the bridge isn't present.
        if openSetupTool then
            return openSetupTool(key)
        end
        showMenu()
    end)
end

-- --------------------------------------------------------------------------
-- Setup-tool hooks. setup_ui.lua calls these globals when the React side
-- requests an action that needs the player free in the world (no NUI focus).
-- --------------------------------------------------------------------------

function rb_setupRunChairPicker(business)
    currentSetup = business or currentSetup
    pickChairProp()
end

function rb_setupRunZoneWalker(business, thickness)
    if zoneSetupActive then
        return notify(locale('setup_zoneAlreadyActive'), 'error')
    end
    currentSetup = business or currentSetup
    thickness = tonumber(thickness) or 12.0

    local biz = currentSetup
    local placed = {}
    zoneSetupActive = true

    notify(locale('setup_zoneInstructions'), 'inform')

    CreateThread(function()
        while zoneSetupActive do
            for i = 1, #placed do
                local p = placed[i]
                DrawMarker(28, p.x, p.y, p.z + 0.1, 0,0,0, 0,0,0, 0.3,0.3,0.3, 0,255,0,150, false, false, 2, true, nil, nil, false)
            end

            DisableControlAction(0, 38, true)  -- E
            DisableControlAction(0, 47, true)  -- G
            DisableControlAction(0, 73, true)  -- X
            DisableControlAction(0, 178, true) -- BACKSPACE

            if IsDisabledControlJustPressed(0, 38) then
                local c = getPlayerCoords()
                placed[#placed+1] = vec3(c.x, c.y, c.z)
                notify(locale('setup_zoneCornerPlaced'):format(#placed), 'inform')
            elseif IsDisabledControlJustPressed(0, 178) then
                if #placed > 0 then
                    placed[#placed] = nil
                    notify(locale('setup_zoneCornerUndone'):format(#placed), 'inform')
                end
            elseif IsDisabledControlJustPressed(0, 47) then
                if #placed < 3 then
                    notify(locale('setup_zoneNeedCorners'), 'error')
                else
                    zoneSetupActive = false
                    if biz then
                        TriggerServerEvent('nexdev_restaurants:server:addPoint', biz, 'zone', {
                            points = placed, thickness = thickness,
                        })
                        notify(locale('setup_zoneSubmitted'), 'success')
                    end
                    return
                end
            elseif IsDisabledControlJustPressed(0, 73) then
                zoneSetupActive = false
                notify(locale('setup_zoneCancelled'), 'inform')
                return
            end

            Wait(0)
        end
    end)
end
