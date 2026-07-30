inside = nil
isJob, isManager = false, false

-- Set true once the boss-points DB merge has fully run. Anything that reads
-- Config.Businesses[business].shop / Stashes / etc. on resource start has to
-- wait on this flag — otherwise the merge thread hasn't finished and the
-- consumer sees a half-populated business config.
BusinessesMerged = false

local Groups = Nex.getPlayerGroup()

local Utils = require 'modules.utils.client'

local CachedDuis = {}
local table = lib.table

-- Since we only use Createblips on this section from the Utils I broke the sub module into another sub module so it dosnt load the entire file but only the function we need.
local function setJobs(v)
    if not v or not v.jobName or not inside then
        isJob, isManager = false, false
        return
    end

    -- Defer the entire employment lookup to the server. The server checks
    -- ESX directly when the nex framework's Player.Groups cache isn't populated
    -- (which happens with custom job managers that don't fire the events
    -- Nex framework hooks). This way isJob/isManager are correct even if
    -- our own client-side the nex framework cache is empty.
    local hasJobAny, isBossOf = lib.callback.await('nexdev_restaurants:server:getEmploymentStatus', false, inside)
    isJob = hasJobAny and true or false
    isManager = isBossOf and true or false

    if isJob and not Config.DisableOfflineShops then
        TriggerServerEvent('nexdev_restaurants:server:addEmployee', inside)
    end
end



local function createDui(business, id, url)
    if not Config.Businesses[business] or not Config.Businesses[business].DUI[id] then return false end

    local DUI = Config.Businesses[business].DUI[id]

    if not DUI then return false end

    local newDui = CreateDui(url, DUI.width, DUI.height)

    local dictObject = CreateRuntimeTxd(DUI.dict)
    local duiHandle = GetDuiHandle(newDui)
    CreateRuntimeTextureFromDuiHandle(dictObject, DUI.texture, duiHandle)
    AddReplaceTexture(DUI.ytd, DUI.ytdname, DUI.dict, DUI.texture)

    DUI.obj = newDui
    DUI.url = url

    return true
end

local function destroyDui(business, id)
    if not Config.Businesses[business] or not Config.Businesses[business].DUI[id] then return end

    local DUI = Config.Businesses[business].DUI[id]
    if not DUI or not DUI.obj then return end

    SetDuiUrl(DUI.obj, 'about:blank')
    DestroyDui(DUI.obj)
    RemoveReplaceTexture(DUI.ytd, DUI.ytdname)
    DUI.dui = nil
    DUI.url = nil
end

for k, v in pairs(Config.Businesses) do
    if v.DUI then
        for id, dui in pairs(v.DUI) do
            dui.dict = ("%s-%s-dict"):format(k, id)
            dui.texture  = ("%s-%s-txt"):format(k, id)
        end
    end
end

-- Tracks the active polygon CZone object per business so we can tear it
-- down when a boss replaces / removes the zone live.
local businessZones = {}

-- Shared enter/exit logic — both the lib.zones callbacks AND the teleport
-- reconciler (further down) call these. The reconciler bypasses lib.zones
-- entirely because lib.zones polygon detection misses the enter transition
-- when a player teleports straight inside a zone (its internal poll thread
-- only fires onEnter on outside→inside transitions, and a teleport can land
-- between two ticks where the player is "inside" both times — no transition,
-- no callback). Both sides are idempotent so they can fire concurrently
-- without double-entering or double-exiting.
local function enterBusiness(k, v)
    if not k or not v then return end
    if inside == k then return end

    inside = k
    setJobs(v.Job)

    local DUIs, registers = lib.callback.await('nexdev_restaurants:server:GetBusinessData', false, inside)

    if registers then
        addRegisters(registers)
    end

    if DUIs then
        for id, link in pairs(DUIs) do
            if id and link then
                local success = createDui(k, id, link)

                if success then
                    CachedDuis[#CachedDuis+1] = id
                end
            end
        end
    end
end

local function exitBusiness(k)
    if not inside then return end
    -- `k` is a sanity check from lib.zones onExit (it'll always pass its own
    -- business key). The reconciler passes `inside` itself. If they don't
    -- match, something raced — bail rather than tearing down state for the
    -- wrong business.
    if k and inside ~= k then return end

    local prev = inside

    if isJob and not Config.DisableOfflineShops then
        TriggerServerEvent('nexdev_restaurants:server:removeEmployee', prev)
    end

    isJob, isManager = false, false
    inside = nil

    resetRegisters()

    if #CachedDuis == 0 then return end

    for i = 1, #CachedDuis do
        destroyDui(prev, CachedDuis[i])
    end

    table.wipe(CachedDuis)
end

local function buildBusinessZone(k, v)
    local zone = v.Zone
    if not zone or type(zone.points) ~= 'table' or #zone.points < 3 then return end

    businessZones[k] = lib.zones.poly({
        points = zone.points,
        thickness = zone.thickness,
        debug = Config.debugPoly,
        onEnter = function() enterBusiness(k, v) end,
        onExit = function() exitBusiness(k) end,
    })
end

local function destroyBusinessZone(k)
    local z = businessZones[k]
    if not z then return end
    if z.remove then z:remove() end
    businessZones[k] = nil
end

CreateThread(function()
    Wait(150)

    -- Fetch DB-stored boss-placed points and merge into Config.Businesses
    -- so the registration loop below treats them identically to config points.
    -- Two passes: business shells first so subsequent rows have a target.
    local dbPoints = lib.callback.await('nexdev_restaurants:server:getPoints', false) or {}
    for _, row in pairs(dbPoints) do
        if row.point_type == 'business' then
            Points.mergeRow(row.business, 'business', row.id, row.data)
        end
    end
    for _, row in pairs(dbPoints) do
        if row.point_type ~= 'business' then
            Points.mergeRow(row.business, row.point_type, row.id, row.data)
        end
    end

    for k, v in pairs(Config.Businesses) do
        buildBusinessZone(k, v)

        createStashes(k, v.Stashes)
        createCrafting(k, v.Crafting)
        createStation(k, v.Stations)
        createRegisters(k, v.Registers)
        createOrderPoints(k, v.OrderPoints)
        createViewOrders(k, v.ViewOrders)
        createTrays(k, v.Trays)
        createChairs(k, v.Chairs)
        registerManager(k, v.Job)

        Utils.createBlip(v.blip)
    end

    BusinessesMerged = true
end)

-- Teleport reconciler. lib.zones polygon entry/exit detection is poll-based
-- and can miss the transition when a player teleports straight into (or out
-- of) a zone — the poll either runs while the player is mid-jump or sees the
-- player as "already inside" both before and after the teleport, producing
-- no callback. Symptom: the user has to walk out and back in to "wake up"
-- the business state.
--
-- Fix: every 500ms, ask each zone whether it actually contains the player
-- (lib.zones exposes `:contains()`), then reconcile against the `inside`
-- global. This is the source of truth — if reality and `inside` disagree,
-- we force enter/exit through the shared helpers (which are idempotent, so
-- a concurrent lib.zones callback won't cause a double-fire).
CreateThread(function()
    while not BusinessesMerged do Wait(100) end

    while true do
        Wait(500)

        local ped = cache and cache.ped
        if ped and ped ~= 0 then
            local pCoords = GetEntityCoords(ped)
            local containingKey

            for k, z in pairs(businessZones) do
                if z and z.contains and z:contains(pCoords) then
                    containingKey = k
                    break
                end
            end

            if containingKey then
                if inside ~= containingKey then
                    -- Player is physically in zone B but `inside` is nil or
                    -- some stale zone A — exit A first (if any), then enter B.
                    if inside then exitBusiness(inside) end
                    enterBusiness(containingKey, Config.Businesses[containingKey])
                end
            elseif inside then
                -- No zone contains the player but `inside` is still set —
                -- they teleported out and lib.zones missed it.
                exitBusiness(inside)
            end
        end
    end
end)

-- Boss added a new point in-game; merge it and create the zone live.
RegisterNetEvent('nexdev_restaurants:client:pointAdded', function(business, pointType, dbId, data)
    -- New business shell — has to merge BEFORE the existence check below
    -- since a freshly-created business doesn't yet live in Config.Businesses.
    if pointType == 'business' then
        Points.mergeRow(business, 'business', dbId, data)
        return
    end

    local b = Config.Businesses[business]
    if not b then return end

    -- Manager replaces (not appends), so tear down the old zone before merging.
    if pointType == 'manager' then
        removeBusinessPointZone(business, 'manager', 'cfg')
        if b.Job and b.Job._managerDbId then
            removeBusinessPointZone(business, 'manager', ('db%s'):format(b.Job._managerDbId))
        end
    end

    -- Zone is also a singleton — destroy the existing polygon before swapping.
    if pointType == 'zone' then
        destroyBusinessZone(business)
    end

    -- Offline shop is a singleton too. The actual ped spawn / despawn is
    -- driven by the openOfflineShop / closeOfflineShop broadcasts that the
    -- server fires from setupOfflineShop / teardownOfflineShop, so all we
    -- have to do here is keep Config.Businesses[business].shop in sync via
    -- mergeRow below.
    if pointType == 'offlineshop' then
        if b._shopDbId then
            -- mergeRow only preserves _origShop on first override; clear the
            -- existing DB ID so the merge below treats the new row as the
            -- current source of truth without losing the original config.
            b._shopDbId = nil
        end
    end

    if not Points.mergeRow(business, pointType, dbId, data) then return end

    -- Find the index it landed at so suffix lookups match.
    local idx = Points.findIndexByDbId(business, pointType, dbId)

    if pointType == 'station' and idx then
        createStationOne(business, b.Stations[idx], idx)
    elseif pointType == 'stash' and idx then
        createStashOne(business, b.Stashes[idx], idx)
    elseif pointType == 'crafting' and idx then
        createCraftingOne(business, b.Crafting[idx], idx)
    elseif pointType == 'tray' and idx then
        createTrayOne(business, b.Trays[idx], idx)
    elseif pointType == 'register' and idx then
        createRegisterOne(business, b.Registers[idx], idx)
    elseif pointType == 'orderPoint' and idx then
        createOrderPointOne(business, b.OrderPoints[idx], idx)
    elseif pointType == 'viewOrders' and idx then
        createViewOrdersOne(business, b.ViewOrders[idx], idx)
    elseif pointType == 'chair' and idx then
        createChairOne(business, b.Chairs[idx], idx)
    elseif pointType == 'manager' then
        registerManager(business, b.Job)
    elseif pointType == 'zone' then
        buildBusinessZone(business, b)
    end
end)

-- Server pushed a prep-recipe change; mirror it into the local Config so
-- the manage-prep-recipes UI shows an up-to-date list. ox_inventory's craft
-- station re-registration is server-side, no client work needed there.
RegisterNetEvent('nexdev_restaurants:client:prepRecipesChanged', function(business, craftingDbId, items)
    local b = Config.Businesses[business]
    if not b or not b.Crafting then return end
    local idx = Points.findIndexByDbId(business, 'crafting', craftingDbId)
    if not idx then return end
    b.Crafting[idx].items = items or {}
end)

-- Boss edited a point; replace the entry in Config.Businesses and rebuild the
-- corresponding zone / ox_target so the new label / radius / etc. take effect
-- live without a relog. Index stays stable (Points.replaceRow), so the suffix
-- ('db<id>') we use to find the old zone is the same one used for the new.
RegisterNetEvent('nexdev_restaurants:client:pointUpdated', function(business, pointType, dbId, data)
    if not Config.Businesses[business] then return end

    -- Restore vec3/vec4 types in case the network round-trip flattened them
    -- to {x,y,z} tables; ox_target/lib.zones expect real vector types.
    if type(data) == 'table' then Points.revive(data) end

    local suffix = ('db%s'):format(dbId)

    if pointType == 'manager' then
        removeBusinessPointZone(business, 'manager', suffix)
        Points.replaceRow(business, 'manager', dbId, data)
        local b = Config.Businesses[business]
        if b and b.Job then registerManager(business, b.Job) end
        return
    end

    if pointType == 'zone' then
        destroyBusinessZone(business)
        Points.replaceRow(business, 'zone', dbId, data)
        local b = Config.Businesses[business]
        if b and b.Zone then buildBusinessZone(business, b) end
        return
    end

    -- Offline shop: just mirror the new shop config into b.shop. The ped
    -- itself respawns on the next openOfflineShop broadcast that the
    -- server fires from teardown / setup.
    if pointType == 'offlineshop' then
        Points.replaceRow(business, 'offlineshop', dbId, data)
        return
    end

    -- Indexed lists: tear down the old zone/target, swap the entry in place,
    -- recreate at the same index.
    removeBusinessPointZone(business, pointType, suffix)
    if not Points.replaceRow(business, pointType, dbId, data) then return end

    local idx = Points.findIndexByDbId(business, pointType, dbId)
    if not idx then return end

    local b = Config.Businesses[business]
    if pointType == 'station' and b.Stations then
        createStationOne(business, b.Stations[idx], idx)
    elseif pointType == 'stash' and b.Stashes then
        createStashOne(business, b.Stashes[idx], idx)
    elseif pointType == 'crafting' and b.Crafting then
        createCraftingOne(business, b.Crafting[idx], idx)
    elseif pointType == 'tray' and b.Trays then
        createTrayOne(business, b.Trays[idx], idx)
    elseif pointType == 'register' and b.Registers then
        createRegisterOne(business, b.Registers[idx], idx)
    elseif pointType == 'orderPoint' and b.OrderPoints then
        createOrderPointOne(business, b.OrderPoints[idx], idx)
    elseif pointType == 'viewOrders' and b.ViewOrders then
        createViewOrdersOne(business, b.ViewOrders[idx], idx)
    elseif pointType == 'chair' and b.Chairs then
        createChairOne(business, b.Chairs[idx], idx)
    end
end)

-- Boss removed a point; tear down the zone and drop it from Config.Businesses.
RegisterNetEvent('nexdev_restaurants:client:pointRemoved', function(business, pointType, dbId)
    local suffix = ('db%s'):format(dbId)

    if pointType == 'manager' then
        removeBusinessPointZone(business, 'manager', suffix)
        Points.removeByDbId(business, 'manager', dbId)
        -- If the config defined an original manager spot, restore that zone.
        local b = Config.Businesses[business]
        if b and b.Job and b.Job.managerCoords then
            registerManager(business, b.Job)
        end
        return
    end

    if pointType == 'zone' then
        destroyBusinessZone(business)
        Points.removeByDbId(business, pointType, dbId)
        local b = Config.Businesses[business]
        if b and b.Zone then
            buildBusinessZone(business, b)
        end
        return
    end

    if pointType == 'offlineshop' then
        Points.removeByDbId(business, 'offlineshop', dbId)
        return
    end

    Points.removeByDbId(business, pointType, dbId)
    removeBusinessPointZone(business, pointType, suffix)
end)

if Config.debugConfig then
    CreateThread(function()
        for k, v in pairs(Config.Businesses) do
            if not v.Zone then print(('BUSINESS %s HAS NO ZONE'):format(k)) end
            if not v.Job then print(('BUSINESS %s HAS NO JOB'):format(k)) end
            if not v.Stashes then print(('BUSINESS %s HAS NO STASHES'):format(k)) end
            if not v.Registers then print(('BUSINESS %s HAS NO REGISTERS'):format(k)) end
            if not v.Trays then print(('BUSINESS %s HAS NO TRAYS'):format(k)) end

            if v.Job then
                if not v.Job.jobName then print(('BUSINESS %s HAS NO JOB NAME'):format(k)) end
                if not v.Job.grade then print(('BUSINESS %s HAS NO JOB GRADE'):format(k)) end
                if not v.Job.businessName then print(('BUSINESS %s HAS NO BUSINESS NAME'):format(k)) end
                if not v.Job.societyAccount then print(('BUSINESS %s HAS NO SOCIETY ACCOUNT'):format(k)) end
                if not v.Job.managerCoords then print(('BUSINESS %s HAS NO MANAGER COORDS'):format(k)) end
                if not v.Job.managerCoords.coords then print(('BUSINESS %s HAS NO MANAGER COORDS'):format(k)) end
            end
        end
    end)
end

AddEventHandler('nexdev_restaurants:client:UpdateGroup', function(newGroups)
    Groups = newGroups

    if not inside then return end

    setJobs(Config.Businesses[inside].Job)
end)

AddEventHandler('nexdev_restaurants:client:PlayerLoaded', function(Player)
    Groups = Player?.Groups

    if not inside then return end

    setJobs(Config.Businesses[inside].Job)
end)

RegisterNetEvent('nexdev_restaurants:client:SetDUI', function(business, id, image)
    if not business or not id or not image or not inside then return end
    if inside ~= business then return end

    local success = createDui(business, id, image)

    if not success then return end

    CachedDuis[#CachedDuis+1] = id
end)

RegisterNetEvent('nexdev_restaurants:client:ResetDUI', function(business, id)
    if not business or not id or not inside then return end

    if inside ~= business then return end

    destroyDui(business, id)

    for i = 1, #CachedDuis do
        if CachedDuis[i] == id then
            table.remove(CachedDuis, i)
            break
        end
    end
end)


AddEventHandler('onResourceStop', function(resource)
   if resource == GetCurrentResourceName() then
    if not inside then return end

    for i = 1, #CachedDuis do
        destroyDui(inside, CachedDuis[i])
    end
   end
end)

-- Admin edited a business shell (label / job / society) via /businessadmin.
-- Mirror the new job binding and re-evaluate employment if we're inside.
RegisterNetEvent('nexdev_restaurants:client:businessUpdated', function(business, jobData)
    local b = Config.Businesses[business]
    if not b or type(jobData) ~= 'table' then return end

    b.Job = b.Job or {}
    if jobData.jobName then b.Job.jobName = jobData.jobName end
    if jobData.label then
        b.Job.label = jobData.label
        b.Job.businessName = jobData.label
    end
    b.Job.grade = jobData.grade
    if jobData.societyAccount then b.Job.societyAccount = jobData.societyAccount end

    if inside == business then setJobs(b.Job) end
end)

-- Admin deleted a business. Every point zone/target was already torn down by
-- the per-point pointRemoved broadcasts the server fired first; all that's
-- left is the shell itself and (if we're standing in it) the zone state.
RegisterNetEvent('nexdev_restaurants:client:businessRemoved', function(business)
    if inside == business then exitBusiness(business) end
    destroyBusinessZone(business)
    Config.Businesses[business] = nil
end)