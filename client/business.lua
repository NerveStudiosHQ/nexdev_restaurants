local Utils = require 'modules.utils.client'

lib.locale()


local IsControlJustPressed = IsControlJustPressed
local CreateThread = CreateThread
local Wait = Wait

-- Tracks zones per (business, kind, suffix) so we can remove them live when
-- a boss deletes a point. ref is either an ox_target numeric zone id or a
-- lib.zones CZone object. Exposed as globals so registers.lua / manager.lua
-- can share the same registry.
local pointZones = {}

function trackBusinessPointZone(business, kind, suffix, ref)
    if not ref then return end
    pointZones[business] = pointZones[business] or {}
    pointZones[business][kind] = pointZones[business][kind] or {}
    pointZones[business][kind][suffix] = ref
end

function removeBusinessPointZone(business, kind, suffix)
    local biz = pointZones[business]
    if not biz or not biz[kind] then return end
    local ref = biz[kind][suffix]
    if not ref then return end
    if type(ref) == 'number' then
        exports.ox_target:removeZone(ref)
    elseif type(ref) == 'table' and ref.remove then
        ref:remove()
    end
    biz[kind][suffix] = nil
end

local trackZone = trackBusinessPointZone

local listening = false
local function listen4keypress(_type, data)
    if listening then return end
    listening = true
    CreateThread(function()
        while listening do
            if IsControlJustPressed(0, 38) then
                if _type == "stash" then
                    Utils.openInventory('stash', data)
                else
                    Utils.openInventory('crafting', data)
                end
            end
            Wait(0)
        end
    end)
end

function createStashOne(business, stash, i)
    if not stash or not stash.coords then return end

    local suffix = Points.suffix(stash, i)

    if stash.target then
        local dist = stash.distance or 2.0

        local zoneId = exports.ox_target:addSphereZone({
            coords = stash.coords,
            radius = stash.radius,
            debug = Config.debugPoly,
            options = {
                {
                    name = ('business_stash_%s_%s'):format(business, suffix),
                    icon = 'fa-solid fa-box',
                    label = stash.text,
                    onSelect = function()
                        Utils.openInventory('stash', ("NexdevBusinessStash%s%s"):format(business, suffix))
                    end,
                    canInteract = function(_, distance)
                        if not isJob then return false end
                        return distance < dist
                    end
                }
            }
        })
        trackZone(business, 'stash', suffix, zoneId)
    else
        local zone = lib.zones.sphere({
            coords = stash.coords,
            radius = stash.radius or 0.60,
            debug = Config.debugPoly,
            onEnter = function()
                if not isJob then return end

                Utils.textUi(stash.text)
                listen4keypress('stash', ("NexdevBusinessStash%s%s"):format(business, suffix))
            end,
            onExit = function()
                if not isJob or not listening then return end
                listening = false
                Utils.hideTextUi()
            end,
        })
        trackZone(business, 'stash', suffix, zone)
    end
end

function createStashes(business, stashes)
    if not stashes or #stashes == 0 then return end

    for i = 1, #stashes do
        createStashOne(business, stashes[i], i)
    end
end

function createStationOne(business, station, i)
    if not station or not station.coords then return end

    local suffix = Points.suffix(station, i)

    if station.target then
        local dist = station.distance or 2.0
        local zoneId = exports.ox_target:addSphereZone({
            coords = station.coords,
            radius = station.radius,
            debug = Config.debugPoly,
            options = {
                {
                    name = ('business_station_%s_%s'):format(business, suffix),
                    icon = 'fa-regular fa-circle',
                    label = station.text,
                    onSelect = function()
                        Utils.openInventory('crafting', { id = ("Nexdev_Business_%s_%s"):format(business, suffix), index = 1 })
                    end,
                    canInteract = function(_, distance)
                        if not isJob then return false end
                        return distance < dist
                    end
                }
            }
        })
        trackZone(business, 'station', suffix, zoneId)
    else
        local zone = lib.zones.sphere({
            coords = station.coords,
            radius = station.radius,
            debug = Config.debugPoly,
            onEnter = function()
                if not isJob then return end

                Utils.textUi(station.text)
                listen4keypress("station", { id = ("Nexdev_Business_%s_%s"):format(business, suffix), index = 1 })
            end,
            onExit = function()
                if not isJob or not listening then return end
                listening = false
                Utils.hideTextUi()
            end,
        })
        trackZone(business, 'station', suffix, zone)
    end
end

function createStation(business, stations)
    if not stations or #stations == 0 then return end

    for i = 1, #stations do
        createStationOne(business, stations[i], i)
    end
end

function createCraftingOne(business, station, i)
    if not station or not station.coords then return end

    local suffix = Points.suffix(station, i)

    if station.target then
        local dist = station.distance or 2.0
        local zoneId = exports.ox_target:addSphereZone({
            coords = station.coords,
            radius = station.radius,
            debug = Config.debugPoly,
            options = {
                {
                    name = ('business_crafting_%s_%s'):format(business, suffix),
                    icon = 'fa-regular fa-circle',
                    label = station.text,
                    onSelect = function()
                        Utils.openInventory('crafting', { id = ('Nexdev_Crafting_%s_%s'):format(business, suffix), index = 1 })
                    end,
                    canInteract = function(_, distance)
                        if not isJob then return false end
                        return distance < dist
                    end
                }
            }
        })
        trackZone(business, 'crafting', suffix, zoneId)
    else
        local zone = lib.zones.sphere({
            coords = station.coords,
            radius = station.radius,
            debug = Config.debugPoly,
            onEnter = function()
                if not isJob then return end

                Utils.textUi(station.text)
                listen4keypress("station", { id = ('Nexdev_Crafting_%s_%s'):format(business, suffix), index = 1 })
            end,
            onExit = function()
                if not isJob or not listening then return end
                listening = false
                Utils.hideTextUi()
            end,
        })
        trackZone(business, 'crafting', suffix, zone)
    end
end

function createCrafting(business, stations)
    if not stations or #stations == 0 then return end

    for i = 1, #stations do
        createCraftingOne(business, stations[i], i)
    end
end

function createTrayOne(business, tray, i)
    if not tray or not tray.coords then return end

    local suffix = Points.suffix(tray, i)
    local dist = tray.distance or 2.0

    local zoneId = exports.ox_target:addSphereZone({
        coords = tray.coords,
        radius = tray.size,
        debug = Config.debugPoly,
        options = {
            {
                name = ('businessTray_view_%s_%s'):format(business, suffix),
                icon = 'fa-solid fa-circle',
                label = locale('manager_viewTray'),
                onSelect = function()
                    if not inside then return end

                    if Utils.openInventory('stash', ('businessTray_%s_%s'):format(inside, suffix)) == false then
                        TriggerServerEvent('nexdev_restaurants:server:openTray', inside, i)
                        Utils.openInventory('stash', ('businessTray_%s_%s'):format(inside, suffix))
                    end
                end,
                canInteract = function(_, distance)
                    return distance < dist
                end
            },
        }
    })
    trackZone(business, 'tray', suffix, zoneId)
end

function createTrays(business, trays)
    if not trays or #trays == 0 then return end

    for i = 1, #trays do
        createTrayOne(business, trays[i], i)
    end
end


-- Customer-facing order counter. Used to also expose "View Orders" for
-- employees, but the place + view targets have since been split into two
-- separate point types so bosses can put the customer counter and the
-- back-of-house queue terminal in different rooms.
--
-- Backward-compatibility: if a business has NO viewOrders points configured,
-- this zone still surfaces "View Orders" so older businesses without the
-- new point keep working. As soon as the boss places a viewOrders point,
-- the option disappears from the customer counter (canInteract re-reads
-- Config.Businesses[business].ViewOrders every frame).
function createOrderPointOne(business, point, i)
    if not point or not point.coords then return end

    local suffix = Points.suffix(point, i)
    local dist = (point.size or 0.5) + 1.0

    local function noSeparateViewPoint()
        local b = Config.Businesses[business]
        if not b then return true end
        local vp = b.ViewOrders
        return not vp or #vp == 0
    end

    local zoneId = exports.ox_target:addSphereZone({
        coords = point.coords,
        radius = point.size or 0.5,
        debug = Config.debugPoly,
        options = {
            {
                name = ('orderPoint_place_%s_%s'):format(business, suffix),
                icon = 'fa-solid fa-bell-concierge',
                label = locale('order_place'),
                onSelect = function()
                    if openCustomerOrderMenu then
                        openCustomerOrderMenu(business, i)
                    end
                end,
                canInteract = function(_, distance)
                    return distance < dist
                end
            },
            {
                name = ('orderPoint_view_%s_%s'):format(business, suffix),
                icon = 'fa-solid fa-clipboard-list',
                label = locale('order_view'),
                onSelect = function()
                    if openEmployeeOrderQueue then
                        openEmployeeOrderQueue(business, i)
                    end
                end,
                canInteract = function(_, distance)
                    if not inside or inside ~= business then return false end
                    if not isJob then return false end
                    -- Suppress when a dedicated viewOrders point exists.
                    if not noSeparateViewPoint() then return false end
                    return distance < dist
                end
            },
        }
    })
    trackZone(business, 'orderPoint', suffix, zoneId)
end

function createOrderPoints(business, points)
    if not points or #points == 0 then return end

    for i = 1, #points do
        createOrderPointOne(business, points[i], i)
    end
end

-- Employee-only ticket queue. Sibling to orderPoint — bosses place this in
-- the kitchen/back so staff can pull up the queue without standing on the
-- customer counter. The orderPoint customer counter still keeps its own
-- "View Orders" option as a fallback only when zero viewOrders are placed.
function createViewOrdersOne(business, point, i)
    if not point or not point.coords then return end

    local suffix = Points.suffix(point, i)
    local dist = (point.size or 0.5) + 1.0

    local zoneId = exports.ox_target:addSphereZone({
        coords = point.coords,
        radius = point.size or 0.5,
        debug = Config.debugPoly,
        options = {
            {
                name = ('viewOrders_%s_%s'):format(business, suffix),
                icon = 'fa-solid fa-clipboard-list',
                label = locale('order_view'),
                onSelect = function()
                    if openEmployeeOrderQueue then
                        -- Index passed through to the queue UI is the
                        -- viewOrders index, not an orderPoint — the UI
                        -- doesn't actually need it (it lists everything
                        -- for the business), but we keep the arg shape
                        -- consistent with the orderPoint call site.
                        openEmployeeOrderQueue(business, i)
                    end
                end,
                canInteract = function(_, distance)
                    if not inside or inside ~= business then return false end
                    if not isJob then return false end
                    return distance < dist
                end
            },
        }
    })
    trackZone(business, 'viewOrders', suffix, zoneId)
end

function createViewOrders(business, points)
    if not points or #points == 0 then return end

    for i = 1, #points do
        createViewOrdersOne(business, points[i], i)
    end
end






-- CHAIRS --
local sittingChair = false
local textUi = Config.chairsTextUi
local tpCoords = vector3(0.0, 0.0, 0.0)

local GetEntityCoords = GetEntityCoords
local TaskStartScenarioAtPosition = TaskStartScenarioAtPosition
local IsPedUsingScenario = IsPedUsingScenario
local ClearPedTasks = ClearPedTasks
local SetEntityCoords = SetEntityCoords

local function sittingCounter()
	if not sittingChair then return end

	if textUi then
		Wait(1000) -- We add a wait here because we don't want the text to show up instantly
		Utils.textUi(locale('manager_textSitUp'))
		CreateThread(function()
			while sittingChair do
				if IsControlJustPressed(0, 38) then
					ClearPedTasks(cache.ped)
					SetEntityCoords(cache.ped, tpCoords.x, tpCoords.y, tpCoords.z-0.3)
					Utils.hideTextUi()
					sittingChair = false
				end
				Wait(0)
			end
		end)
	else
		lib.addRadialItem({
			id = 'businesses_sitdown',
			icon = 'chair',
			label = locale('manager_radialSitUp'),
			onSelect = function()
				ClearPedTasks(cache.ped)
				SetEntityCoords(cache.ped, tpCoords.x, tpCoords.y, tpCoords.z-0.3)
				lib.removeRadialItem('businesses_sitdown')
				sittingChair = false
			end
		})
	end
end

local function sitDown(coords)
	if sittingChair then return end

	sittingChair = true
	tpCoords = GetEntityCoords(cache.ped)
	TaskStartScenarioAtPosition(cache.ped, 'PROP_HUMAN_SEAT_CHAIR_MP_PLAYER', coords.x, coords.y, coords.z, coords.w, 0, 1, true)

	sittingCounter()

	Wait(100)

	CreateThread(function()
		while sittingChair do
			Wait(100)
			if not IsPedUsingScenario(cache.ped, 'PROP_HUMAN_SEAT_CHAIR_MP_PLAYER') then
				break
			end
		end

		sittingChair = false
		if textUi then Utils.hideTextUi() end
        if not textUi then lib.removeRadialItem('businesses_sitdown') end
	end)
end

local function chairPos(entry)
    -- Config-defined chairs are bare vec4. DB-defined chairs are tables {pos = vec4, _dbId = id}.
    if type(entry) == 'vector4' then return entry end
    if type(entry) == 'table' then return entry.pos end
end

function createChairOne(business, entry, i)
    if not Config.useChairs then return end
    if not entry then return end

    local pos = chairPos(entry)
    if not pos then return end

    local suffix = Points.suffix(entry, i)
    local coords = pos + vec4(0.0, 0.0, -0.5, 0.0)

    local zoneId = exports.ox_target:addSphereZone({
        coords = vec3(coords.x, coords.y, coords.z),
        radius = 0.5,
        debug = Config.debugPoly,
        options = {
            {
                name = ('Chair_%s_%s'):format(business, suffix),
                icon = 'fas fa-chair',
                label = locale('manager_useChair'),
                onSelect = function()
                    sitDown(coords)
                end,
                canInteract = function(_, distance)
                    if distance > 2.0 then return false end
                    return not sittingChair
                end
            }
        }
    })
    trackZone(business, 'chair', suffix, zoneId)
end

function createChairs(business, Chair)
    if not Config.useChairs then return end
    if not Chair or #Chair == 0 then return end

    for i = 1, #Chair do
        createChairOne(business, Chair[i], i)
    end
end



-- INGREDIENTS SHOPS --
-- Visible to all players. (Previously gated on the player's job matching a
-- registered business; gate removed.)
if not Config.DisabledIngredientShop then
    CreateThread(function()
        for k, v in pairs(Config.IngredientShops) do
            for i = 1, #v.locations do
                local blip = v.blip

                local pedModule = type(v.pedModel) == 'string' and joaat(v.pedModel) or v.pedModel
                local dist = v.distance or 1.5
                local pedId = ('business_ingredient_%s_%s'):format(k, i)

                Nex.addPed({
                    model = pedModule,
                    dist = 300,
                    coords = vec3(v.locations[i].x, v.locations[i].y, v.locations[i].z),
                    heading = v.locations[i].w,
                    scenario = v.scenario,
                    freeze = true,
                    invincible = true,
                    tempevents = true,
                    id = pedId,
                    target = {
                        {
                            name = pedId,
                            icon = 'fas fa-shopping-basket',
                            label = locale('manager_viewShop'),
                            event = 'nexdev_restaurants:client:openStore',
                            canInteract = function(_, distance)
                                return distance < dist
                            end,
                            id = ('NexdevIngredients%s'):format(k),
                            shopId = i
                        }
                    }
                })

                if blip then
                    blip.coords = v.locations[i]
                    blip.name = v.name
                    Utils.createBlip(blip)
                end
            end
        end
    end)
end




-- OFFLINE SHOPS --
--
-- IMPORTANT: this function is idempotent. Three independent paths can fire
-- it for the same business (server-broadcast `openOfflineShop`, the
-- `PlayerLoaded` getOfflineShops sweep, and `onResourceStart`), and they can
-- arrive in any order — even simultaneously on a connecting / restarting
-- client. The old check `if left.shop.inuse then return end` happened
-- BEFORE we set the flag, so two threads racing both passed the guard and
-- both called `Nex.addPed`, producing two peds at the same coords.
--
-- The fix: every call removes any existing ped for this business FIRST,
-- then spawns a fresh one. addPed always converges to exactly one ped.
local function offlinePed(business)
    local left = Config.Businesses[business]

    if not left or not left.shop then return end

    local pedId = ('business_offlineshop_%s'):format(business)

    -- Defensive nuke — covers prior session leftovers AND in-flight duplicate
    -- spawn races. removePed is a no-op when nothing's there.
    Nex.removePed(pedId)

    local data = left.shop
    local coords = data.shopCoords
    if not coords then return end

    local dist = data.distance or 1.5

    -- Boss-typed model names arrive as strings (e.g., "mp_m_shopkeep_01");
    -- legacy Lua-config models are already hashes (backtick syntax). Coerce
    -- both to a hash so Nex.addPed can request and apply the model.
    local pedModel = type(data.model) == 'string' and joaat(data.model) or data.model

    -- Mark inuse BEFORE the spawn call so a concurrent thread checking this
    -- flag bails out of its own re-entry instead of stacking another ped.
    left.shop.inuse = true

    Nex.addPed({
        model = pedModel,
        dist = 300,
        coords = vec3(coords.x, coords.y, coords.z),
        heading = coords.w,
        scenario = data.scenario,
        freeze = true,
        invincible = true,
        tempevents = true,
        id = pedId,
        target = {
            {
                name = pedId,
                icon = 'fas fa-shopping-basket',
                label = locale('manager_viewShop'),
                event = 'nexdev_restaurants:client:openStore',
                id = ('NexdevShop%s'):format(business),
                canInteract = function(_, distance)
                    return distance < dist
                end,
                shopId = 1
            }
        }
    })
end

-- Block until the merge thread in client/global.lua has populated
-- Config.Businesses with the boss-placed points (zone, manager spot,
-- offline shop, etc.). Nothing here can spawn a ped before that — the
-- ped's model + coords come from Config.Businesses[business].shop.
local function waitForMerge()
    -- 5s ceiling to avoid wedging if something upstream silently failed.
    local deadline = GetGameTimer() + 5000
    while not BusinessesMerged and GetGameTimer() < deadline do
        Wait(50)
    end
end

RegisterNetEvent('nexdev_restaurants:client:openOfflineShop', function(business)
    waitForMerge()

    local data = Config.Businesses[business]
    -- Only bail when there's literally nothing to spawn — the `inuse`
    -- guard that used to live here caused the open event to no-op on
    -- the second arrival of a server re-broadcast, which left the
    -- dashboard's state out of sync with the actual ped. offlinePed is
    -- idempotent now (it nukes any prior ped before spawning), so it's
    -- safe to always run.
    if not data or not data.shop then return end

    offlinePed(business)
end)

AddEventHandler('nexdev_restaurants:client:PlayerLoaded', function()
    if Config.DisableOfflineShops then return end

    waitForMerge()

    local shops = lib.callback.await('nexdev_restaurants:server:getOfflineShops', false)

    for k, v in pairs(shops) do
        if v.isOpen then
            offlinePed(k)
        end
    end
end)

RegisterNetEvent('nexdev_restaurants:client:closeOfflineShop', function(business)
    if not Config.Businesses[business] or not Config.Businesses[business].shop then return end

    -- Always remove — same idempotency rationale as offlinePed above. The
    -- old `if not inuse then return end` guard caused close re-broadcasts
    -- (e.g. boss flips the master switch off while one client missed the
    -- prior open) to silently no-op and leave a ghost ped behind.
    Nex.removePed(('business_offlineshop_%s'):format(business))
    Config.Businesses[business].shop.inuse = false
end)

RegisterNetEvent('nexdev_restaurants:client:openStore', function(data)
    local id = data.id
    local index = data.shopId

    if not id then return end

    -- Offline shops use the NexdevShop<business> prefix → route them to
    -- the custom React shop UI (see openCustomerShop in client/manager_ui.lua).
    -- Anything else (ingredient shops with NexdevIngredients prefix) falls
    -- through to the ox_inventory shop UI as before.
    local business = id:match('^NexdevShop(.+)$')
    if business then
        if type(openCustomerShop) == 'function' then
            openCustomerShop(business)
        else
            print('[nexdev_restaurants] openCustomerShop not loaded — bundle may be stale')
        end
        return
    end

    if not index then return end
    Utils.openInventory('shop', { type = id, id = index })
end)

AddEventHandler('onResourceStart', function(resource)
   if resource == GetCurrentResourceName() then
    if Config.DisableOfflineShops then return end

    waitForMerge()
    local shops = lib.callback.await('nexdev_restaurants:server:getOfflineShops', false)

    for k, v in pairs(shops) do
        if v.isOpen then
            offlinePed(k)
        end
    end
   end
end)
