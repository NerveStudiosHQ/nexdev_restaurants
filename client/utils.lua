if not lib then return end

local Utils = {}

local ox_inventory = exports.ox_inventory


function Utils.createBlip(settings)
    if not settings then return end

    local blip = AddBlipForCoord(settings.coords.x, settings.coords.y, settings.coords.z)
    SetBlipSprite(blip, settings.id)
    SetBlipAsShortRange(blip, true)
    SetBlipScale(blip, settings.scale)
    SetBlipColour(blip, settings.colour)
    BeginTextCommandSetBlipName("STRING")
    AddTextComponentSubstringPlayerName(settings.name)
    EndTextCommandSetBlipName(blip)

    return blip
end

function Utils.textUi(text)
    lib.showTextUI(text, {
        position = "left-center",
    })
end

function Utils.hideTextUi()
    lib.hideTextUI()
end

function Utils.firstToUpper(str)
    return (str:gsub('^%l', string.upper))
end


local ExecuteCommand = ExecuteCommand
-- If your emote has a different command then change e to your prefix
function Utils.useEmote(emote)
    ExecuteCommand(('e %s'):format(emote))
end

function Utils.openInventory(invType, data)
    -- Crafting no longer opens an ox_inventory bench — it routes to the
    -- standalone React craft panel (client/crafting.lua). Stashes, trays and
    -- shops still go through ox_inventory as before.
    -- NOTE: the parameter must NOT be called `type` — that shadows Lua's
    -- type() builtin and turns the table check below into a crash.
    if invType == 'crafting' then
        local id = type(data) == 'table' and data.id or data
        if rb_openCraftPanel then
            return rb_openCraftPanel(id)
        end
        return false
    end
    return ox_inventory:openInventory(invType, data)
end

return Utils