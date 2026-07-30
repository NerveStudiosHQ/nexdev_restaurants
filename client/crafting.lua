-- ============================================================================
-- Standalone crafting — client bridge.
--
-- rb_openCraftPanel(id) replaces opening an ox_inventory craft bench:
-- fetches the station's recipes from the server, pairs them with the
-- player's live ingredient counts (client-side ox_inventory Search), and
-- hands everything to the React CraftPanel. Craft requests round-trip
-- through the server callback, which owns timing and item movement.
-- ============================================================================

local craftOpen = false
local currentStation = nil

-- Client-side "how many do I carry" counts for every ingredient the panel
-- shows — cheap, and refreshed after every craft.
local function gatherCounts(payload)
    local counts = {}
    for i = 1, #(payload.entries or {}) do
        local entry = payload.entries[i]
        for j = 1, #(entry.ingredients or {}) do
            local name = entry.ingredients[j].name
            if counts[name] == nil then
                counts[name] = exports.ox_inventory:Search('count', name) or 0
            end
        end
    end
    return counts
end

function rb_openCraftPanel(id)
    if craftOpen then return end
    if type(id) ~= 'string' then return end

    CreateThread(function()
        local payload, err = lib.callback.await('nexdev_restaurants:server:getCraftStation', false, id)
        if not payload then
            lib.notify({ type = 'error', description = err or 'This station is unavailable.' })
            return
        end

        currentStation = id
        craftOpen = true
        payload.counts = gatherCounts(payload)

        SendNUIMessage({ action = 'openCraftPanel', data = payload })
        if rb_setUiOpen then rb_setUiOpen('craftPanel', true) end
    end)

    return true
end

local function closeCraftPanel()
    craftOpen = false
    currentStation = nil
    SendNUIMessage({ action = 'closeCraftPanel' })
    if rb_setUiOpen then rb_setUiOpen('craftPanel', false) end
end

RegisterNUICallback('craftClose', function(_, cb)
    cb({})
    closeCraftPanel()
end)

-- Fresh carry-counts (after crafts, or manual refresh from the panel).
RegisterNUICallback('craftCounts', function(data, cb)
    local names = data and data.names
    local counts = {}
    if type(names) == 'table' then
        for i = 1, #names do
            counts[names[i]] = exports.ox_inventory:Search('count', names[i]) or 0
        end
    end
    cb({ counts = counts })
end)

-- Run one craft. The cb is held until the server finishes (or fails), so the
-- React side just awaits the fetch and animates its own progress bar with
-- the entry's known duration.
RegisterNUICallback('craftItem', function(data, cb)
    if not craftOpen or not currentStation or not data or not data.index then
        return cb({ ok = false, error = 'Panel is not open' })
    end

    local station = currentStation
    CreateThread(function()
        local ok, err = lib.callback.await(
            'nexdev_restaurants:server:craft', false,
            station, tonumber(data.index), tonumber(data.quantity) or 1
        )
        cb({ ok = ok and true or false, error = err })
    end)
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if craftOpen then
        craftOpen = false
        if rb_setUiOpen then rb_setUiOpen('craftPanel', false) end
    end
end)
