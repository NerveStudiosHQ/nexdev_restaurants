local Utils = require 'modules.utils.server'
local db = require 'modules.db.main'

-- Here you can add custom buffs for your stuff
local function buffs(source, nutritions, alcoholOverride)
    local citizenId = Utils.getCharId(source) -- This will return QBCore CitizenID or ESX character Identifier depending on what framework you use

    -- Boss-set alcohol override REPLACES recipe alcohol. We apply it here
    -- and short-circuit the recipe-alcohol branch below so the two never
    -- stack. `alcoholOverride` is a number (0-100) when set, nil otherwise.
    --
    -- Sent as a one-shot NetEvent instead of a state bag. State bags
    -- replicate on resync (respawn / scope re-entry), and the client
    -- handler used `alcohol += value`, so every resync re-stacked the
    -- last drink's value — that's what was leaving players drunk for
    -- an hour off a single drink. An event fires exactly once.
    if alcoholOverride and alcoholOverride > 0 then
        TriggerClientEvent('nexdev_restaurants:client:addAlcohol', source, alcoholOverride)
    end

    if nutritions.sugar then
        local amount = nutritions.sugar
        -- add stuff if sugary
    end

    if nutritions.salt then
        local amount = nutritions.salt
        -- add stuff if salty
    end

    if nutritions.fat then
        local amount = nutritions.fat
        -- add stuff if fatty
    end

    if nutritions.protein then
        local amount = nutritions.protein
        -- add stuff if protein
    end

    if nutritions.carbs then
        local amount = nutritions.carbs
        -- add stuff if carbs
    end

    if nutritions.fiber then
        local amount = nutritions.fiber
        -- add stuff if fiber
    end

    if nutritions.water then
        local amount = nutritions.water
        -- add stuff if water
    end

    -- Skip recipe alcohol when an override was applied above so the two
    -- don't double up. `alcoholOverride` of nil/0 lets the recipe value
    -- through unchanged.
    if nutritions.alcohol and not (alcoholOverride and alcoholOverride > 0) then
        TriggerClientEvent('nexdev_restaurants:client:addAlcohol', source, nutritions.alcohol)
    end
end

local function useItem(_, _, inventory, slot)
    local source = inventory.id
    local item = source and exports.ox_inventory:GetSlot(source, slot)

    if not item then return end

    local data = item.metadata

    if not data or not data.business or not data.bId then return end

    -- Live read from `business_items`; emote / nutrition reflect whatever the
    -- boss has set right now, no script-side cache.
    local bItem = db.getItem(data.bId)
    if bItem and bItem.business ~= data.business then bItem = nil end

    local emote = bItem and bItem.emote or 'burger'
    local nutrition = bItem and Utils.updateNutrition(bItem.recipe) or false

    local success = lib.callback.await('nexdev_restaurants:client:eatFood', source, data.label, 5000, emote, data.dish)

    if success and exports.ox_inventory:RemoveItem(source, 'business_tempitem', 1, data, slot) then
        local isFood = data.dish ~= 'drink'

        local amount = Utils.getAmount(data.calories)
        local hunger, thirst = isFood and amount or 0, not isFood and amount or 0

        Utils.addNeeds(source, hunger, thirst)

        local alcoholOverride = bItem and bItem.alcohol_amount or nil

        if nutrition or alcoholOverride then
            buffs(source, nutrition or {}, alcoholOverride)
        end
    end
end exports("useItem", useItem)