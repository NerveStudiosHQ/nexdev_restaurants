local db = require 'modules.db.main'
local Utils = require 'modules.utils.server'

local table = lib.table

local bad_words = Config.BannedWords

-- Live check: a business is ready for item ops as soon as it has a job binding
-- and a manager menu spot. Live-evaluated so businesses created or finished
-- mid-session don't have to wait for a server restart to start adding items.
local function isReady(business)
    local v = Config.Businesses[business]
    if not v or not v.Job or not v.Job.jobName then return false end
    if not v.Job.managerCoords or not v.Job.managerCoords.coords then return false end
    return true
end

local GetEntityCoords = GetEntityCoords
local GetPlayerPed = GetPlayerPed

local function bannedWrd(name, desc, url)
    name = type(name) == "string" and string.lower(name) or ""
    desc = type(desc) == "string" and string.lower(desc) or ""
    url = type(url) == "string" and string.lower(url) or ""

    for i = 1, #bad_words do
        local word = bad_words[i]
        if string.match(name, word) or string.match(desc, word) or string.match(url, word) then
            return true
        end
    end

    return false
end

local function dropPlayer(src)
    DropPlayer(src, "Tried to create/edit an item with slurs / profanity")
end

-- Touch the affected stations after any item add / edit / availability /
-- recipe / delete. rebuildStation rereads `business_items` from SQL and
-- re-registers the station with ox_inventory, so we never carry a stale
-- in-memory items list.
local function refreshStations(business, stations)
    if not stations then return end
    for i = 1, #stations do
        rebuildStation(business, stations[i])
    end
end


local function itemChecks(src, name, desc, image)
    if not name or not desc or not image
        or name == "" or desc == "" or image == "" then
        return Utils.notify(src, 'error', 'Name, description and image URL are all required.')
    end

    if #name > 40 then return Utils.notify(src, 'error', locale('imageNameLong')) end
    if #desc > 200 then return Utils.notify(src, 'error', locale('imageDescLong')) end
    if #image > 120 then return Utils.notify(src, 'error', locale('imageUrlLong')) end

    if not Utils.ValidUrl(image) then return Utils.notify(src, 'error', locale('invalidUrl')) end
    if bannedWrd(name, desc, image) then return dropPlayer(src) end

    return true
end

-- Boss grade + physically at the business. The old check demanded the
-- player stand within 10m of the manager SPOT, which silently rejected
-- every dashboard action once /managebusiness could be opened from
-- anywhere in the zone — now the zone itself is the boundary.
local function secureChecks(src, business)
    if not Utils.isInsideBusiness(src, business) then
        Utils.notify(src, 'error', 'You need to be at the business to do that.')
        return false
    end

    -- Top grade for this business's job is resolved live from ESX, not
    -- whatever was typed at /createbusiness time.
    local cfg = Config.Businesses[business]
    if not Utils.isBusinessBoss(src, cfg.Job.jobName, cfg.Job.grade) then
        Utils.notify(src, 'error', "You aren't authorized to manage items.")
        return false
    end

    return true
end

-- Pulls one item from SQL and tacks on computed nutrition. Replaces every
-- old `businessItems[business][id]` lookup. Returns nil if no row matches OR
-- if the row's `business` column doesn't match the caller's expected business
-- (defends against id-mixing between businesses).
local function fetchItem(business, id)
    local item = db.getItem(id)
    if not item or item.business ~= business then return nil end
    item.nutrition = Utils.updateNutrition(item.recipe)
    return item
end

-- Auto-availability: an item is "live" the moment it has a station and an
-- emote. Recipe is OPTIONAL — items with no ingredients (free crafts like
-- a tap water glass) are valid; ox_inventory just produces them without
-- consuming anything. Called after every setStation / SetRecipe / SetEmote
-- so the boss never needs to flip "Make Available" manually. Returns the
-- resulting inuse value (0 or 1).
local function autoAvailability(business, id)
    local item = fetchItem(business, id)
    if not item then return 0 end

    local hasStations = type(item.station) == 'table' and #item.station > 0
    local hasEmote = item.emote and item.emote ~= ''
    local target = (hasStations and hasEmote) and 1 or 0

    if target == item.inuse then return item.inuse end

    db.updateAvailability(id, target)
    return target
end

RegisterNetEvent('nexdev_restaurants:server:CreatItem', function(data)
    local src = source
    if not data then return end

    if not data.type or not data.business then return end

    if not isReady(data.business) then
        return Utils.notify(src, 'error', 'Business not fully set up — run /setupbusiness and place a Manager Menu Spot first.')
    end

    if itemChecks(src, data.name, data.desc, data.image) ~= true then return end
    if not secureChecks(src, data.business) then return end

    local id = db.insertItem(data.business, data.name, data.desc, data.image, '{}', data.type)

    if not id then return end

    -- Round-trip through the DB so the client gets exactly what's persisted.
    local itemData = fetchItem(data.business, id)
    if not itemData then return end

    -- Sent only to the creator because the client handler auto-opens the
    -- new item's edit screen. Coworkers pick it up on their next manager
    -- menu open (which always re-fetches from SQL).
    TriggerClientEvent('nexdev_restaurants:client:AddItem', src, data.business, id, itemData)
    Utils.notify(src, 'success', ('Item "%s" created'):format(itemData.label or data.name))
end)

lib.callback.register('nexdev_restaurants:server:setStation', function(source, business, id, station)
    if not business or not id or not station or type(station) ~= 'table' then return false end

    if not isReady(business) then return false end

    if not secureChecks(source, business) then return false end

    local item = fetchItem(business, id)
    if not item then return false end

    if table.matches(item.station, station) then return false end

    local oldStations = item.station

    db.updateStation(id, json.encode(station))

    -- Auto-flip inuse based on whether the item now has all the minimum
    -- pieces (station + recipe + emote). Boss assigning stations to a
    -- fully-configured item is enough to make it live; clearing all
    -- stations also disables it automatically.
    local newInuse = autoAvailability(business, id)

    -- Old stations: drop the entry (it was live there but no longer assigned).
    -- New stations: pick it up (if newInuse == 1).
    -- rebuildStation reads fresh state from DB so both passes are correct.
    refreshStations(business, oldStations)
    refreshStations(business, station)

    return true, station, newInuse
end)

lib.callback.register('nexdev_restaurants:server:editItem', function(source, data)
    local id = data and data.id

    if not data or not id or not data.business then return false end

    if not isReady(data.business) then return false end

    if itemChecks(source, data.name, data.desc, data.image) ~= true then return false end
    if not secureChecks(source, data.business) then return false end

    local current = fetchItem(data.business, id)
    if not current then return false end

    db.updateItem(id, data.name, data.desc, data.image)

    local newData = fetchItem(data.business, id)
    if not newData then return false end

    -- Re-register affected stations so the live craft entries reflect the
    -- new label / description / image immediately.
    if newData.inuse == 1 then
        refreshStations(data.business, newData.station)
    end

    return true, newData
end)

lib.callback.register('nexdev_restaurants:server:SetEmote', function(source, business, id, emote)
    if not business or not id or not emote then return false end

    if not isReady(business) then return false end

    if not secureChecks(source, business) then return false end

    local item = fetchItem(business, id)
    if not item then return false end

    if item.emote == emote then return false end

    db.updateEmote(id, emote)

    -- Setting the emote may complete the requirements (station + recipe +
    -- emote) and flip inuse 0 → 1. If so, the entry needs to appear at the
    -- assigned stations now.
    local newInuse = autoAvailability(business, id)
    if newInuse ~= item.inuse then
        local current = fetchItem(business, id)
        if current and current.station then
            refreshStations(business, current.station)
        end
    end

    return true, emote, newInuse
end)

lib.callback.register('nexdev_restaurants:server:ToggleAvailability', function(source, business, id)
    if not business or not id then return false end
    if not isReady(business) then return false end

    if not secureChecks(source, business) then return false end

    local item = fetchItem(business, id)
    if not item then return false end

    local newInuse = item.inuse == 0 and 1 or 0
    db.updateAvailability(id, newInuse)

    refreshStations(business, item.station)

    return true, newInuse
end)

lib.callback.register('nexdev_restaurants:server:SetRecipe', function(source, business, id, recipe)
    if not id or not business or not recipe then return false end
    if not isReady(business) then return false end

    if not secureChecks(source, business) then return false end

    local item = fetchItem(business, id)
    if not item then return false end

    recipe = Utils.reformatRecipe(recipe)

    if table.matches(recipe, item.recipe) then
        return false
    end

    db.updateRecipe(id, json.encode(recipe))

    -- Recipe is part of the craft entry's ingredients/duration, so live
    -- entries need a refresh anytime it changes. autoAvailability also flips
    -- inuse if the recipe transitioning to/from empty just made the item
    -- newly viable / unviable.
    local newInuse = autoAvailability(business, id)
    local current = fetchItem(business, id)
    if current and current.station and (item.inuse == 1 or newInuse == 1) then
        refreshStations(business, current.station)
    end

    return true, recipe, newInuse
end)

-- Boss-set hunger/thirst override. `amount` of nil clears the override and
-- falls back to the recipe-derived value; otherwise it's clamped to 0-100.
-- Stations are refreshed only when the item is live, since craft entries
-- bake the value in at register time.
lib.callback.register('nexdev_restaurants:server:setNutritionAmount', function(source, business, id, amount)
    if not id or not business then return false end
    if not isReady(business) then return false end

    if not secureChecks(source, business) then return false end

    local item = fetchItem(business, id)
    if not item then return false end

    -- `false` from the client means "clear override". Anything else gets
    -- coerced to a number and clamped to 0-100.
    if amount == false or amount == nil then
        amount = nil
    else
        amount = tonumber(amount)
        if not amount then return false end
        if amount < 0 then amount = 0 end
        if amount > 100 then amount = 100 end
        amount = math.floor(amount)
    end

    if amount == item.nutrition_amount then return false end

    db.updateNutritionAmount(id, amount)

    if item.inuse == 1 then
        refreshStations(business, item.station)
    end

    -- Return `false` for a cleared override so a trailing nil doesn't get
    -- dropped on the way back to the client.
    return true, amount or false
end)

-- Boss-set alcohol level. Same semantics as setNutritionAmount: nil/false
-- clears the override (item falls back to recipe alcohol), any 0-100 value
-- REPLACES recipe-derived alcohol on consumption. No station refresh needed
-- because alcohol isn't baked into ox_inventory craft entries — it's read
-- live in foodUse.lua from the item row.
lib.callback.register('nexdev_restaurants:server:setAlcoholAmount', function(source, business, id, amount)
    if not id or not business then return false end
    if not isReady(business) then return false end

    if not secureChecks(source, business) then return false end

    local item = fetchItem(business, id)
    if not item then return false end

    if amount == false or amount == nil then
        amount = nil
    else
        amount = tonumber(amount)
        if not amount then return false end
        if amount < 0 then amount = 0 end
        if amount > 100 then amount = 100 end
        amount = math.floor(amount)
    end

    if amount == item.alcohol_amount then return false end

    db.updateAlcoholAmount(id, amount)

    return true, amount or false
end)

lib.callback.register('nexdev_restaurants:server:changePrice', function(source, business, id, price)
    if not id or not business or not price then return false end

    if not isReady(business) then return false end

    if not secureChecks(source, business) then return false end

    local item = fetchItem(business, id)
    if not item then return false end

    if price > 99999 then price = 99999 end

    if price == item.price then return false end

    db.updatePrice(id, price)

    return true, price
end)


lib.callback.register('nexdev_restaurants:server:deleteItem', function(source, business, id)
    if not business or not id then return false end
    if not isReady(business) then return false end

    if not secureChecks(source, business) then return false end

    local item = fetchItem(business, id)
    if not item then return false end

    db.deleteItem(id)

    -- Drop the entry from any station it was on. Only matters if it was live.
    if item.inuse == 1 then
        refreshStations(business, item.station)
    end

    return true
end)

