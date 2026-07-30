itemsLoaded = false

lib.locale()

local inv = exports.ox_inventory
local Utils = require 'modules.utils.server'


--[[
    metadata.image = trashType.image
    metadata.weight = trashType.weight
    metadata.description = trashType.description
]]

local db = require 'modules.db.main'
local Utils = require 'modules.utils.server'

local encode = json.encode
local decode = json.decode

-- Use the shared Points helper (modules/points.lua) — it knows about
-- 'offlineshop' / 'zone' / 'manager' point types. The previous local copy
-- here silently dropped offline-shop rows because the elseif chain ended
-- before reaching them, leaving Config.Businesses[business].shop nil after
-- the boot merge pass.

function log(text)
    print(encode(text, { pretty = true, indent = "  ", align_keys = true }))
end

-- Builds an ox_inventory craft entry from a decoded business_items row.
-- Pure compute (no DB, no caches), so callers can use it during a rebuild
-- pass without coordinating with anything else.
local function buildCraftEntry(item)
    local nutrition = Utils.updateNutrition(item.recipe)
    local computed = item.type ~= 'drinks' and nutrition and nutrition.hunger or nutrition and nutrition.thirst or 0
    -- Boss-set per-item override wins over the recipe-derived default.
    -- Stored 0-100; flows through `calories` so the existing consume path
    -- (Utils.getAmount(data.calories)) yields it back unchanged.
    local amount = type(item.nutrition_amount) == 'number' and item.nutrition_amount or computed

    return {
        name = 'business_tempitem',
        ingredients = item.recipe,
        duration = Utils.caculateCraftTime(item.recipe),
        count = 1,
        metadata = {
            label = item.label,
            weight = Utils.calculateWeight(item.recipe),
            imageurl = item.url,
            description = item.description,
            bId = item.id,
            business = item.business,
            dish = item.type,
            calories = Utils.getCalories(amount),
        },
    }
end

-- Rebuilds a single station's items list directly from `business_items` and
-- re-registers it with ox_inventory. ox_inventory is the only consumer that
-- has to "remember" the items list (it caches at registration time), so we
-- always recompute from SQL and push the fresh list in.
function rebuildStation(business, stationIdx)
    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Job or not cfg.Job.jobName then return end
    local station = cfg.Stations and cfg.Stations[stationIdx]
    if not station then return end

    local items = {}
    local rows = db.getItemsForBusiness(business)
    for _, item in pairs(rows) do
        if item.inuse == 1 and item.station then
            for j = 1, #item.station do
                if item.station[j] == stationIdx then
                    items[#items+1] = buildCraftEntry(item)
                    break
                end
            end
        end
    end

    station.items = items
    station.groups = cfg.Job.jobName
    station.points = { station.coords }
    station.zones = { { coords = station.coords } }
    station.slots = #items

    Utils.registerCraftStation(("Nexdev_Business_%s_%s"):format(business, Points.suffix(station, stationIdx)), station)
end

CreateThread(function()
    -- Wait on the auto-migration so the tables we're about to read from
    -- (business_points, business_items, etc.) are guaranteed to exist
    -- before we hit them. Otherwise a fresh install crashes here on the
    -- first SELECT, exactly the way business_orders crashed before
    -- migrations.lua existed.
    while not schemaReady do Wait(50) end

    -- Merge boss-placed points from DB into Config.Businesses BEFORE
    -- registering stashes / craft stations so they're treated identically.
    -- Two passes: business shells first so subsequent zone/station/etc. rows
    -- have a target to merge into.
    local pointRows = db.getPoints()
    for _, row in pairs(pointRows) do
        if row.point_type == 'business' then
            local ok, decoded = pcall(decode, row.data)
            if ok and decoded then
                Points.mergeRow(row.business, 'business', row.id, decoded)
            end
        end
    end
    for _, row in pairs(pointRows) do
        if row.point_type ~= 'business' then
            local ok, decoded = pcall(decode, row.data)
            if ok and decoded then
                Points.revive(decoded)
                Points.mergeRow(row.business, row.point_type, row.id, decoded)
            end
        end
    end

    -- Register every station / stash / crafting spot. Station items lists are
    -- rebuilt directly from `business_items`; nothing is cached on the script
    -- side, so any future item add/edit/delete just calls rebuildStation again.
    for k, v in pairs(Config.Businesses) do
        if v.Job and v.Job.jobName then
            if v.Stations and #v.Stations > 0 then
                for i = 1, #v.Stations do
                    rebuildStation(k, i)
                end
            end

            if v.Stashes and #v.Stashes > 0 then
                for i = 1, #v.Stashes do
                    local stash = v.Stashes[i]
                    local newId = ("NexdevBusinessStash%s%s"):format(k, Points.suffix(stash, i))
                    inv:RegisterStash(newId, stash.label, stash.slots, stash.weight * 1000, nil, v.Job.jobName, stash.coords)
                end
            end

            if v.Crafting and #v.Crafting > 0 then
                for i = 1, #v.Crafting do
                    local data = v.Crafting[i]

                    if not data.items then data.items = {} end

                    if #data.items > 0 then
                        table.sort(data.items, function(a, b) return a.name < b.name end)
                    end

                    data.groups = v.Job.jobName
                    data.points = { data.coords }
                    data.zones = { { coords = data.coords } }
                    data.slots = #data.items

                    Utils.registerCraftStation(("Nexdev_Crafting_%s_%s"):format(k, Points.suffix(data, i)), data)
                end
            end
        end
    end

    itemsLoaded = true
end)


-- Trays Code --
RegisterNetEvent('nexdev_restaurants:server:openTray', function(inside, tray)
    if not inside or not tray then return end

    local bData = Config.Businesses[inside]
    if not bData then return end

    local tData = bData.Trays and bData.Trays[tray]
    if not tData then return end

    local label = bData.Job.businessName .. ' Tray'

    inv:RegisterStash(('businessTray_%s_%s'):format(inside, Points.suffix(tData, tray)), label, tData.slots, tData.weight * 1000, nil, nil, tData.coords)
end)








-- DUI Stuff --
-- Read-modify-write against `business_data` directly. No in-memory cache;
-- direct SQL edits to `business_data.dui` are picked up next time something
-- reads the DUI for that business.
RegisterNetEvent('nexdev_restaurants:server:SetImage', function(business, id, image)
    local src = source
    if not business or not id or not image then return end

    if not Config.Businesses[business] then return end
    if not Config.Businesses[business].DUI or not Config.Businesses[business].DUI[id] then return end

    if not Utils.ValidUrl(image) then return Utils.notify(src, 'error', locale('invalidUrl')) end

    local duiTable = db.getBusinessDui(business) or {}
    duiTable[id] = image
    db.upsertBusinessDui(business, duiTable)

    TriggerClientEvent('nexdev_restaurants:client:SetDUI', -1, business, id, image)
end)

RegisterNetEvent('nexdev_restaurants:server:ResetImage', function(business, id)
    if not business or not id then return end

    if not Config.Businesses[business] then return end
    if not Config.Businesses[business].DUI or not Config.Businesses[business].DUI[id] then return end

    local duiTable = db.getBusinessDui(business)
    if not duiTable or duiTable[id] == nil then return end

    duiTable[id] = nil
    db.upsertBusinessDui(business, duiTable)

    TriggerClientEvent('nexdev_restaurants:client:ResetDUI', -1, business, id)
end)



-- Registers --
local BusinessRegisters = {}

RegisterNetEvent('nexdev_restaurants:server:createBill', function(business, register, data)
    local src = source
    if not business or not register or not data then return end

    local bData = Config.Businesses[business]
    if not bData then return end
    if not bData.Registers or not bData.Registers[register] then return end

    if not BusinessRegisters[business] then BusinessRegisters[business] = {} end
    if not BusinessRegisters[business][register] then BusinessRegisters[business][register] = {} end

    local id = #BusinessRegisters[business][register] + 1

    local bill = data

    bill.biller = src

    BusinessRegisters[business][register][id] = bill

    TriggerClientEvent('nexdev_restaurants:client:billCreated', -1, business, register, id, bill)
    Utils.notify(src, 'success', locale('bill_created'))
end)


RegisterNetEvent('nexdev_restaurants:server:payBill', function(business, register, id, mType)
    local src = source
    if not business or not register or not id or not mType then return end

    local bData = Config.Businesses[business]
    if not bData then return end
    if not bData.Registers or not bData.Registers[register] then return end

    if not BusinessRegisters[business] or not BusinessRegisters[business][register] or not BusinessRegisters[business][register][id] then return end

    local coords = GetEntityCoords(GetPlayerPed(src))
    local registerCoords = bData.Registers[register].coords

    if #(coords - registerCoords) > 10 then return end

    local bill = BusinessRegisters[business][register][id]

    local reason = ''

    if Config.Society == 'external' then
        if #bill.items > 0 then
            for i = 1, #bill.items do
                local item = bill.items[i]
                reason = reason .. item.label .. ' x' .. item.amount .. ', '
            end
        end
    end

    local success = Utils.removeMoney(src, bill.price, mType, ('Bought %s'):format(reason))

    if not success then return end

    local society = bData.Job.societyAccount

    Utils.addSocietyMoney(business, src, society, bill.price, ('Sold %s'):format(reason), success)

    BusinessRegisters[business][register][id] = nil

    -- Snapshot of the paid bill + payment type + customer name rides along so
    -- every employee inside the business gets a useful "X paid $Y" notify on
    -- the client (the broadcast doubles as state sync + audible cue).
    local customerName = Nex.getCharName(src)
    TriggerClientEvent('nexdev_restaurants:client:billDeleted', -1, business, register, id, bill, mType, customerName)
end)











-- Callbacks --
lib.callback.register('nexdev_restaurants:server:GetBusinessData', function(_, business)
    if not business then return false end
    local duiTable = db.getBusinessDui(business)
    return duiTable or false, BusinessRegisters[business] or false
end)

-- Live read of business_items keyed by id, computed nutrition included so the
-- client manager menu doesn't have to do its own decoding.
lib.callback.register('nexdev_restaurants:server:GetAllBusinessItems', function(_, business)
    if not business then return {} end
    local rows = db.getItemsForBusiness(business)
    local out = {}
    for i = 1, #rows do
        local item = rows[i]
        item.nutrition = Utils.updateNutrition(item.recipe)
        out[item.id] = item
    end
    return out
end)