-- ============================================================================
-- Standalone crafting — server side.
--
-- Replaces ox_inventory's craft benches (which required a modified
-- ox_inventory exposing RegisterCraftStation). Stations and prep areas live
-- in the BusinessCraftStations registry (modules/utils/server.lua); this
-- file serves their recipes to the React craft panel and executes crafts
-- using STOCK ox_inventory exports only:
--   Search('count')  — ingredient checks
--   RemoveItem       — consume ingredients
--   AddItem          — hand over the result (with metadata for menu items,
--                      so custom player-created dishes are real ox items)
--
-- Fractional ingredient quantities (e.g. kitchenknife:0.01) are treated as
-- TOOLS: the player must carry the item but it isn't consumed — mirroring
-- how ox_inventory's crafting treated sub-1 values as durability ticks.
-- ============================================================================

local Utils = require 'modules.utils.server'
local inv = exports.ox_inventory

local MAX_QUANTITY = 25
local MAX_TOTAL_DURATION = 120000

-- Players currently mid-craft; blocks parallel craft spam from one source.
local crafting = {}

local function stationById(id)
    if type(id) ~= 'string' then return nil end
    return BusinessCraftStations and BusinessCraftStations[id] or nil
end

local function authorized(source, point)
    -- Job gate: point.groups carries the business job name.
    if point.groups and not Utils.hasJob(source, point.groups) then
        return false
    end
    -- Proximity gate: generous slack over the interact radius for latency.
    local ped = GetPlayerPed(source)
    if not ped or ped == 0 or not point.coords then return false end
    local dist = #(GetEntityCoords(ped) - vector3(point.coords.x, point.coords.y, point.coords.z))
    return dist <= (tonumber(point.radius) or 0.5) + 6.0
end

-- Normalize one stored entry into what the React panel renders.
local function describeEntry(entry, index, oxItems)
    local isMenuItem = entry.name == 'business_tempitem'
    local meta = entry.metadata

    local ingredients = {}
    for name, qty in pairs(entry.ingredients or {}) do
        local ox = oxItems[name]
        ingredients[#ingredients + 1] = {
            name  = name,
            label = ox and ox.label or name,
            need  = qty,
            tool  = qty < 1,
        }
    end
    table.sort(ingredients, function(a, b) return a.name < b.name end)

    return {
        index       = index,
        label       = isMenuItem and (meta and meta.label or 'Menu item')
                      or (oxItems[entry.name] and oxItems[entry.name].label or entry.name),
        output      = entry.name,
        imageUrl    = isMenuItem and meta and meta.imageurl or nil,
        count       = entry.count or 1,
        duration    = entry.duration or 3000,
        ingredients = ingredients,
    }
end

lib.callback.register('nexdev_restaurants:server:getCraftStation', function(source, id)
    local point = stationById(id)
    if not point then return nil, 'Station is not registered' end
    if not authorized(source, point) then return nil, 'Not authorized' end

    local oxItems = inv:Items() or {}
    local entries = {}
    for i = 1, #(point.items or {}) do
        entries[#entries + 1] = describeEntry(point.items[i], i, oxItems)
    end

    return {
        id      = id,
        label   = point.label or 'Crafting',
        entries = entries,
    }
end)

lib.callback.register('nexdev_restaurants:server:craft', function(source, id, entryIndex, quantity)
    if crafting[source] then return false, 'Already crafting' end

    local point = stationById(id)
    if not point then return false, 'Station is not registered' end
    if not authorized(source, point) then return false, 'Not authorized' end

    local entry = point.items and point.items[tonumber(entryIndex) or -1]
    if not entry then return false, 'Unknown recipe' end

    quantity = math.floor(tonumber(quantity) or 1)
    if quantity < 1 then quantity = 1 elseif quantity > MAX_QUANTITY then quantity = MAX_QUANTITY end

    -- Snapshot the requirements up front (the boss could edit the recipe
    -- mid-craft; the snapshot keeps check and consume consistent).
    local consume, tools = {}, {}
    for name, qty in pairs(entry.ingredients or {}) do
        if qty < 1 then
            tools[#tools + 1] = name
        else
            consume[name] = math.floor(qty * quantity + 0.5)
        end
    end

    local function hasEverything()
        for i = 1, #tools do
            if (inv:Search(source, 'count', tools[i]) or 0) < 1 then
                return false, tools[i]
            end
        end
        for name, need in pairs(consume) do
            if (inv:Search(source, 'count', name) or 0) < need then
                return false, name
            end
        end
        return true
    end

    local ok, missingItem = hasEverything()
    if not ok then
        return false, ('Missing %s'):format(missingItem)
    end

    crafting[source] = true

    -- The craft takes real time; the client renders the same duration as a
    -- progress bar. Re-validate afterwards — the player may have dropped
    -- ingredients or run off mid-craft.
    local duration = math.min((entry.duration or 3000) * quantity, MAX_TOTAL_DURATION)
    Wait(duration)

    local stillOk = false
    if authorized(source, point) then
        stillOk = hasEverything()
    end
    if not stillOk then
        crafting[source] = nil
        return false, 'Craft interrupted'
    end

    -- Consume ingredients.
    local removed = {}
    for name, need in pairs(consume) do
        if inv:RemoveItem(source, name, need) then
            removed[name] = need
        else
            -- Roll back what we already took and bail.
            for rName, rCount in pairs(removed) do
                inv:AddItem(source, rName, rCount)
            end
            crafting[source] = nil
            return false, ('Could not consume %s'):format(name)
        end
    end

    -- Hand over the output. Menu items become business_tempitem with the
    -- boss-designed metadata (label/image/description/calories), so the
    -- custom creation is a real, fully usable ox_inventory item.
    local outputCount = (entry.count or 1) * quantity
    local added
    if entry.name == 'business_tempitem' then
        added = inv:AddItem(source, 'business_tempitem', outputCount, entry.metadata)
    else
        added = inv:AddItem(source, entry.name, outputCount)
    end

    if not added then
        -- Inventory full — refund the ingredients.
        for rName, rCount in pairs(removed) do
            inv:AddItem(source, rName, rCount)
        end
        crafting[source] = nil
        return false, 'Not enough inventory space'
    end

    crafting[source] = nil
    return true
end)

AddEventHandler('playerDropped', function()
    crafting[source] = nil
end)
