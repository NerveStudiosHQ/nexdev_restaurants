local recipeItems = {}
local businessItems = {}
local MenuTypes = {}

-- Stations Tables --
local Stations = {}
local Paintings = {}
local foodStations = {}
local drinkStations = {}


local Emotes = {}

local firstToUpper = require 'modules.utils.client'.firstToUpper
local openInventory = require 'modules.utils.client'.openInventory


function log(text)
    print(json.encode(text, { pretty = true, indent = "  ", align_keys = true }))
end

local table = lib.table


local function getRecipeItems(recipeType)
    local items = {
        {
            label = locale('no_ingredient'),
            value = ''
        }
    }
    local num = 1


    for i = 1, #recipeItems do
        if recipeItems[i].type == recipeType then
            num += 1
            items[num] = {
                label = recipeItems[i].label,
                value = recipeItems[i].name
            }
        end
    end

    return items
end

local function createRecipe(item)
    local type = item.type == "drink" and "drink" or "food"
    local rItems = getRecipeItems(type)

    if #rItems == 0 then return end

    local final = {}
    local num = 0


    if next(item.recipe) then
        for k, v in pairs(item.recipe) do
            for _ = 1, v do
                num += 1
                final[num] = { type = 'select', label = locale('select_item'), options = rItems, default = k }
            end
        end
    end

    local missing = Config.Businesses[inside].MenuTypes[item.type] - num

    if missing > 0 then
        for _ = 1, missing do
            num += 1
            final[num] = { type = 'select', label = locale('select_item'), options = rItems }
        end
    end

    local input = lib.inputDialog(locale('manager_changeRecipe'), final)

    if not input then return end

    return input
end

local function createItem()
    -- MenuTypes is populated by businessIngredients from Config.Businesses[].MenuTypes.
    -- A freshly-created business has none until the boss configures them, so guard
    -- the indexing instead of letting MenuTypes[1].value crash.
    if not MenuTypes or #MenuTypes == 0 then
        lib.notify({ type = 'error', description = locale('manager_noMenuTypes') })
        return
    end

    local input = lib.inputDialog(locale('manager_createItem'), {
        { type = 'input', label = locale('manager_itemName'), required = true},
        { type = 'input', label = locale('manager_itemDesc'), required = true},
        { type = 'input', label = locale('manager_itemImage'), required = true},
        { type = 'select', label = locale('manager_dishType'), options = MenuTypes, default = MenuTypes[1].value, required = true }
    })

    if not input or not input[1] or not input[2] or not input[3] or not input[4] then return lib.showContext('nexdev_restaurants:client:MangerMenu') end

    local data = {
        business = inside,
        name = input[1],
        desc = input[2],
        image = input[3],
        type = input[4],
    }

    TriggerServerEvent('nexdev_restaurants:server:CreatItem', data)
end

local function MangageItem(id, menuType, inUse, station)
    local item = businessItems[id]
    if not item then return end

    local options = {
        {
            title = locale('manager_make'):format(item.inuse == 1 and locale('unavailable') or locale('available')),
            onSelect = function()
                if not inside or not id then return end

                local success, newValue = lib.callback.await('nexdev_restaurants:server:ToggleAvailability', false, inside, id)

                if not success then return MangageItem(id, menuType, inUse, station) end

                item.inuse = newValue
                MangageItem(id, menuType, inUse, station)
            end,
            -- Recipe is optional; items with no ingredients are allowed
            -- (boss may want a "free" item like tap water). Toggle stays
            -- enabled as long as a station and emote are set.
            disabled = (#item.station == 0) or (not item.emote) or false,
            icon = item.inuse == 1 and "fa-solid fa-thumbs-down" or "fa-solid fa-thumbs-up",
        },
        {
            title = locale('manager_editItem'),
            description = locale('manager_editItemDesc'),
            onSelect = function()
                local placeHolders = {
                    name = item.label or "",
                    desc = item.description or "",
                    image = item.url or "",
                }

                local input = lib.inputDialog(locale('manager_createItem'), {
                    { type = 'input', label = locale('manager_itemName'), default = placeHolders.name },
                    { type = 'input', label = locale('manager_itemDesc'), default = placeHolders.desc },
                    { type = 'input', label = locale('manager_itemImage'), default = placeHolders.image },
                })

                if not input or not input[1] or not input[2] or not input[3] then return MangageItem(id, menuType, inUse, station) end

                local data = {
                    id = item.id,
                    business = inside,
                    name = input[1],
                    desc = input[2],
                    image = input[3],
                }

                local success, newItem = lib.callback.await('nexdev_restaurants:server:editItem', false, data)

                if not success then return MangageItem(id, menuType, inUse, station) end

                businessItems[id] = newItem
                MangageItem(id, menuType, inUse, station)
            end,
            icon = 'fa-solid fa-edit',
            arrow = true,
        },
        {
            title = locale('manager_changeRecipe'),
            description = locale('manager_changeRecipeDesc'):format(next(item.recipe) and 'Set' or locale('na')),
            onSelect = function()
                local recipe = createRecipe(item)

                if not recipe then return MangageItem(id, menuType, inUse, station) end

                local success, newValue, newInuse = lib.callback.await('nexdev_restaurants:server:SetRecipe', false, inside, id, recipe)

                if not success then return MangageItem(id, menuType, inUse, station) end

                item.recipe = newValue
                if newInuse ~= nil then item.inuse = newInuse end
                MangageItem(id, menuType, inUse, station)
            end,
            icon = 'fa-regular fa-rectangle-list',
            arrow = true,
        },
        {
            title = locale('manager_changeStation'),
            description = locale('manager_changeStationDesc'):format(#item.station > 0 and 'Set' or locale('na')),
            onSelect = function()

                local newTable = item.type == "drink" and drinkStations or foodStations
                local input = lib.inputDialog(locale('select_station'), {
                    { type = 'multi-select', label = locale('station'), options = newTable, default = #item.station > 0 and item.station or false },
                })

                if not input or not input[1] then return MangageItem(id, menuType, inUse, station) end

                local isSame = table.matches(item.station, input[1])

                if isSame then return MangageItem(id, menuType, inUse, station) end

                local success, newValue, newInuse = lib.callback.await('nexdev_restaurants:server:setStation', false, inside, id, input[1])
                if not success then return MangageItem(id, menuType, inUse, station) end

                item.station = newValue
                if newInuse ~= nil then item.inuse = newInuse end
                MangageItem(id, menuType, inUse, station)
            end,
            icon = 'fa-solid fa-fire-burner',
            arrow = true,
        },
        {
            title = locale('manager_changeEmote'),
            description = locale('manager_changeEmoteDesc'):format(item.emote or locale('na')),
            onSelect = function()
                local input = lib.inputDialog(locale('manager_changeEmote'), {
                    { type = 'select', label = locale('manager_selectEmote'), options = Emotes, default = item.emote or Emotes[1].value },
                })

                if not input or not input[1] then return MangageItem(id, menuType, inUse, station) end

                local success, newValue, newInuse = lib.callback.await('nexdev_restaurants:server:SetEmote', false, inside, id, input[1])

                if not success then return MangageItem(id, menuType, inUse, station) end

                item.emote = newValue
                if newInuse ~= nil then item.inuse = newInuse end
                MangageItem(id, menuType, inUse, station)
            end,
            icon = 'fa-solid fa-burger',
            arrow = true,
        },
        {
            title = locale('manager_changePrice'),
            description = locale('manager_changePriceDesc'):format(item.price or 0),
            onSelect = function()
                local input = lib.inputDialog(locale('manager_changePrice'), {
                    { type = 'number', label = locale('manager_itemPrice')},
                })

                if not input or not input[1] then return MangageItem(id, menuType, inUse, station) end

                local success, newPrice = lib.callback.await('nexdev_restaurants:server:changePrice', false, inside, id, input[1])

                if not success then return MangageItem(id, menuType, inUse, station) end

                item.price = newPrice
                MangageItem(id, menuType, inUse, station)
            end,
            icon = 'fa-solid fa-dollar-sign',
            arrow = true,
        },
        {
            -- Per-item hunger / thirst override. Drinks fill thirst,
            -- everything else fills hunger (server-side `isFood = dish ~= 'drink'`).
            -- Empty input clears the override and falls back to the recipe-derived
            -- default.
            title = item.type == 'drink' and locale('manager_changeThirst') or locale('manager_changeHunger'),
            description = locale('manager_changeAmountDesc'):format(
                item.nutrition_amount and tostring(item.nutrition_amount) or locale('manager_amountAuto')
            ),
            onSelect = function()
                local promptLabel = item.type == 'drink' and locale('manager_thirstAmount') or locale('manager_hungerAmount')
                local input = lib.inputDialog(
                    item.type == 'drink' and locale('manager_changeThirst') or locale('manager_changeHunger'),
                    {
                        {
                            type = 'number',
                            label = promptLabel,
                            description = locale('manager_amountHint'),
                            default = item.nutrition_amount,
                            min = 0,
                            max = 100,
                        },
                    }
                )

                if not input then return MangageItem(id, menuType, inUse, station) end

                -- Empty number field comes back as nil. Send `false` as an
                -- explicit "clear override" sentinel so a trailing nil isn't
                -- dropped by the callback's arg packing.
                local payload = input[1]
                if payload == nil then payload = false end

                local success, savedAmount = lib.callback.await('nexdev_restaurants:server:setNutritionAmount', false, inside, id, payload)

                if not success then return MangageItem(id, menuType, inUse, station) end

                -- Server returns `false` to mean "override cleared" (so the
                -- trailing arg isn't dropped); coerce that back to nil.
                item.nutrition_amount = savedAmount or nil
                MangageItem(id, menuType, inUse, station)
            end,
            icon = item.type == 'drink' and 'fa-solid fa-droplet' or 'fa-solid fa-utensils',
            arrow = true,
        },
        {
            -- Per-item alcohol override. When set, REPLACES recipe-derived
            -- alcohol on consumption (server short-circuits the recipe path
            -- when this is non-nil). Empty input clears the override and the
            -- item falls back to whatever alcohol the recipe ingredients have.
            title = locale('manager_changeAlcohol'),
            description = locale('manager_changeAlcoholDesc'):format(
                item.alcohol_amount and tostring(item.alcohol_amount) or locale('manager_alcoholNone')
            ),
            onSelect = function()
                local input = lib.inputDialog(locale('manager_changeAlcohol'), {
                    {
                        type = 'number',
                        label = locale('manager_alcoholAmount'),
                        description = locale('manager_alcoholHint'),
                        default = item.alcohol_amount,
                        min = 0,
                        max = 100,
                    },
                })

                if not input then return MangageItem(id, menuType, inUse, station) end

                local payload = input[1]
                if payload == nil then payload = false end

                local success, savedAmount = lib.callback.await('nexdev_restaurants:server:setAlcoholAmount', false, inside, id, payload)

                if not success then return MangageItem(id, menuType, inUse, station) end

                item.alcohol_amount = savedAmount or nil
                MangageItem(id, menuType, inUse, station)
            end,
            icon = 'fa-solid fa-wine-glass',
            arrow = true,
        },
        {
            title = locale('manager_manageDelete'),
            description = locale('manager_manageDeleteDesc'),
            onSelect = function()
                local success = lib.callback.await('nexdev_restaurants:server:deleteItem', false, inside, id)

                if not success then return MangageItem(id, menuType, inUse, station) end

                businessItems[id] = nil
                ManageTwo(menuType, inUse, station)
            end,
            icon = 'fa-solid fa-trash',
        },
    }



    lib.registerContext({
        id = 'nexdev_restaurants:client:ManageItem',
        title = locale('manager_manageItems'),
        menu = 'nexdev_restaurants:client:ManageMenuItems',
        onBack = function()
            ManageTwo(menuType, inUse, station)
        end,
        options = options
    })

    lib.showContext('nexdev_restaurants:client:ManageItem')
end

RegisterNetEvent('nexdev_restaurants:client:AddItem', function(business, id, itemData)
    if not business or not id or not itemData then return end
    if not inside or inside ~= business then return end

    businessItems[id] = itemData
    -- The dashboard handles its own refresh on this event (see
    -- manager_ui.lua). Auto-popping the per-item context editor here would
    -- stack a legacy menu on top of the dashboard, so we skip it.
end)

local function getItems(menuType, inUse, station)
    local options = {}
    local num = 0

    if not businessItems or businessItems == {} then return options end

    for k, v in pairs(businessItems) do
        if (not menuType or v.type == menuType) and (not inUse or v.inuse == inUse) then
            local stationCheck = false

            if station then
                for i = 1, #v.station do
                    if v.station[i] == station then
                        stationCheck = true
                        break
                    end
                end

                if not stationCheck then goto skip end
            end

            num += 1
            local metadata = {
                locale('manager_inUse'):format(v.inuse == 1 and '✅' or '❌'),
                locale('manager_recipe'):format(v.recipe and next(v.recipe) and '✅' or '❌'),
                locale('manager_emote'):format(v.emote or locale('na')),
                locale('manager_station'):format(#v.station > 0 and 'Set' or locale('na')),
                locale('manager_dishtypes'):format(firstToUpper(v.type)),
                locale('manager_price'):format(v.price or 0),
            }

            options[num] = {
                title = v.label,
                onSelect = function()
                    MangageItem(k, menuType, inUse, station)
                end,
                icon = v.url,
                metadata = metadata,
                arrow = true,
            }
        end

        ::skip::
    end

    return options
end

function ManageTwo(menuType, inUse, station)
    local options = getItems(menuType, inUse, station)

    if #options == 0 then
        options[#options+1] = {
            title = locale('manager_noItems'),
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:client:ManageMenuItems',
        title = locale('manager_manageItems'),
        menu = 'nexdev_restaurants:client:ManagerMenuOne',
        options = options
    })

    lib.showContext('nexdev_restaurants:client:ManageMenuItems')
end

local function ManageOne(ignore)
    if not ignore then
        businessItems = lib.callback.await('nexdev_restaurants:server:GetAllBusinessItems', false, inside)
    end

    lib.showContext('nexdev_restaurants:client:ManagerMenuOne')
end

-- Register Menus that do NOT change --
lib.registerContext({
    id = 'nexdev_restaurants:client:ManagerMenuOne',
    title = locale('manager_manageItems'),
    menu = 'nexdev_restaurants:client:MangerMenu',
    options = {
        {
            title = locale('manager_sortList'),
            description = locale('manager_sortListDesc'),
            onSelect = function()
                if not MenuTypes or #MenuTypes == 0 then
                    lib.notify({ type = 'error', description = locale('manager_noMenuTypes') })
                    return ManageOne(true)
                end

                local newStations = table.deepclone(Stations)

                newStations[#newStations+1] = {value = 0, label = locale('na')}

                local input = lib.inputDialog(locale('manager_sortList'), {
                    { type = 'select', label = locale('manager_dishType'), options = MenuTypes, default = MenuTypes[1].value },
                    { type = 'select', label = locale('manager_disInuse'), options = {
                        {value = 1, label = locale('yes')},
                        {value = 0, label = locale('no')},
                    }, default = 1},
                    { type = 'select', label = locale('station'), options = newStations, default = newStations[1].value },
                })

                if not input then return ManageOne(true) end

                ManageTwo(input[1], input[2], input[3])
            end,
            icon = 'fa-solid fa-list-check',
            arrow = true,
        },
        {
            title = locale('manager_viewAll'),
            description = locale('manager_viewAllDesc'),
            icon = 'fa-solid fa-list-ul',
            onSelect = ManageTwo,
            arrow = true,
        },
    }
})


local function ManagePainting(id)
    local data = Config.Businesses[inside].DUI[id]

    if not data then return end

    local options = {
        {
            title = locale('manager_manageChangePainting'),
            onSelect = function()
                local input = lib.inputDialog(locale('manager_manageChangePainting'), {
                    { type = 'input', label = ('Image URL (%sx%s)'):format(data.width, data.height), default = data.url or '', required = true},
                })

                if not input or not input[1] then return ManagePainting(id) end
                TriggerServerEvent('nexdev_restaurants:server:SetImage', inside, id, input[1])
            end,
            arrow = true,
            icon = 'fa-solid fa-edit',
        },
    }

    if data.url then
        options[#options+1] = {
            title = locale('manager_manageResetPainting'),
            onSelect = function()
                TriggerServerEvent('nexdev_restaurants:server:ResetImage', inside, id)
                data.url = nil
                ManagePainting(id)
            end,
            icon = 'fa-solid fa-circle-xmark',
        }

        options[#options+1] = {
            title = locale('manager_previewCurrent'),
            icon = 'fa-solid fa-eye',
            image = data.url,
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:client:ManagePainting',
        title = locale('manager_managePaintings'),
        menu = 'nexdev_restaurants:client:PaintingMenu',
        options = options
    })

    lib.showContext('nexdev_restaurants:client:ManagePainting')
end

local function manageOfflineShop()
    local shop = Config.Businesses[inside].shop
    local inuse = shop and shop.inuse
    -- Master switch: persisted on the offlineshop point (`disabled`).
    -- Distinct from the temporary Open/Close-while-staff-present toggle.
    local enabled = shop and shop.disabled ~= true
    local Options = {
        {
            title = locale('manager_manageShopInv'),
            description = locale('manager_manageShopInvDesc'),
            onSelect = function()
                openInventory('stash', ("NexdevShop%s"):format(inside))
            end
        },
        -- Note: the legacy "View shop funds" option opened a now-removed
        -- NexdevMoneyStash. Offline-shop revenue lands directly in the
        -- business's society account (qb-management, esx_society, or
        -- whatever resource you bind via Config.BankingExport);
        -- withdrawals go through whichever banking script the server
        -- runs, not through this menu.
        {
            title = locale('manager_offlineShopToggle'):format(enabled and locale('disable') or locale('enable')),
            description = locale('manager_offlineShopToggleDesc'),
            icon = enabled and 'fa-solid fa-toggle-on' or 'fa-solid fa-toggle-off',
            onSelect = function()
                local success = lib.callback.await('nexdev_restaurants:server:setOfflineShopEnabled', false, inside, not enabled)
                if success then
                    -- Mirror immediately so the menu reopens with the right
                    -- label; pointUpdated will land shortly with the same
                    -- value from the server.
                    if shop then shop.disabled = enabled end
                end
                Wait(100)
                manageOfflineShop()
            end
        },
        {
            title = locale('manager_shop'):format(inuse and locale('close') or locale('open')),
            description = locale('manager_closeopenShop'):format(inuse and locale('close') or locale('open')),
            disabled = not enabled,
            onSelect = function()
                if inuse then
                    TriggerServerEvent('nexdev_restaurants:server:closeOfflineShop', inside)
                else
                    TriggerServerEvent('nexdev_restaurants:server:openOfflineShop', inside)
                end

                Wait(100)
                manageOfflineShop()
            end
        }
    }


    lib.registerContext({
        id = 'nexdev_restaurants:client:ManageOfShop',
        title = locale('manager_managerMenu'),
        menu = 'nexdev_restaurants:client:MangerMenu',
        options = Options
    })

    lib.showContext('nexdev_restaurants:client:ManageOfShop')
end

local function openManagerMenu()
    if not inside or not Config.Businesses[inside] then return end

    local option = {
        {
            title = locale('manager_createItem'),
            onSelect = createItem,
            icon = 'fa-solid fa-circle-plus',
            arrow = true,
        },
        {
            title = locale('manager_manageMenuitems'),
            onSelect = ManageOne,
            metadata = {
                locale('manager_manageMenuitems'),
                locale('manager_changeRecipe'),
                locale('manager_changePrice'),
                locale('manager_manageMenuDesc')
            },
            icon = 'fa-solid fa-people-roof',
            arrow = true,
        },
    }

    if not Config.DisableOfflineShops and Config.Businesses[inside].shop then
        option[#option+1] = {
            title = locale('manager_manageShop'),
            arrow = true,
            icon = 'fa-solid fa-store',
            onSelect = manageOfflineShop,
            metadata = {
                locale('manager_manageShopInv'),
            }
        }
    end

    if Paintings and #Paintings > 0 then
        option[#option+1] = {
            title = locale('manager_managePaintings'),
            metadata = {
                locale('manager_manageChangePainting'),
                locale('manager_manageResetPainting')
            },
            onSelect = function()
                lib.registerContext({
                    id = 'nexdev_restaurants:client:PaintingMenu',
                    title = locale('manager_managePaintings'),
                    menu = 'nexdev_restaurants:client:MangerMenu',
                    options = Paintings
                })

                lib.showContext('nexdev_restaurants:client:PaintingMenu')
            end,
            icon = 'fa-solid fa-bars',
            arrow = true,
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:client:MangerMenu',
        title = locale('manager_managerMenu'),
        options = option
    })

    lib.showContext('nexdev_restaurants:client:MangerMenu')
end

local avaiable = {
    ["main"] = true,
    ["side"] = true,
    ["drink"] = true,
    ["dessert"] = true,
}

function businessIngredients()
    if not inside then return end

    local biz = Config.Businesses[inside]
    if not biz then return end

    -- Recompute from scratch every open. No client-side cache that can go
    -- stale when the boss adds/edits/removes stations or menu types via
    -- /setupbusiness. Wipe the existing entries first so we don't stack
    -- stale rows from a previous business or an older config snapshot.
    table.wipe(recipeItems)
    table.wipe(Stations)
    table.wipe(foodStations)
    table.wipe(drinkStations)
    table.wipe(MenuTypes)
    table.wipe(Paintings)

    local banned = biz.bannedIngredients or {}
    local num = 0
    -- Curated allowed-item registry (install/items.lua seed + in-game admin
    -- additions) instead of the old foodType scan over all of ox_inventory.
    local allowed = lib.callback.await('nexdev_restaurants:server:getAllowedItems', false) or {}
    local oxItems = exports.ox_inventory:Items()
    for i = 1, #allowed do
        local it = allowed[i]
        if not banned[it.name] then
            local ox = oxItems[it.name]
            num += 1
            recipeItems[num] = {
                nutrition = ox and ox.nutrition or {},
                label = it.label,
                name = it.name,
                type = it.type,
            }
        end
    end

    table.sort(recipeItems, function(a, b) return a.label < b.label end)

    -- Stations / menu types / paintings are all optional at this stage; a
    -- freshly-created business legitimately has none of them yet, and the
    -- boss needs to be able to open the manager menu first to set them up.
    -- Empty tables here just mean the dependent sub-menus (createItem,
    -- ManageOne, paintings) stay unavailable until the data exists.
    local bStations = biz.Stations
    if bStations then
        for k, v in pairs(bStations) do
            local types = table.type(v.type) == 'array' and v.type or { v.type }
            for i = 1, #types do
                if types[i] == 'food' then
                    foodStations[#foodStations+1] = { label = v.label, value = k }
                end
                if types[i] == 'drink' then
                    drinkStations[#drinkStations+1] = { label = v.label, value = k }
                end
            end

            Stations[k] = { label = v.label, value = k }
        end
    end

    local bTypes = biz.MenuTypes
    if bTypes then
        local mtNum = 0
        for k, v in pairs(bTypes) do
            if avaiable[k] then
                mtNum += 1
                MenuTypes[mtNum] = {
                    label = firstToUpper(locale(k)),
                    value = k,
                    amount = v
                }
            end
        end
        table.sort(MenuTypes, function(a, b) return a.amount > b.amount end)
    end

    local pMenus = biz.DUI
    if pMenus and next(pMenus) then
        for i = 1, #pMenus do
            local v = pMenus[i]
            Paintings[i] = {
                title = v.label,
                onSelect = function()
                    ManagePainting(i)
                end,
                icon = 'fa-regular fa-image',
                arrow = true,
            }
        end
    end
end

CreateThread(function()
    for i = 1, #Config.Emotes do
        local v = Config.Emotes[i]
        Emotes[i] = {
            label = v.label,
            value = v.command,
        }
    end
end)

function registerManager(business, data)
    if not data then return end
    if not data.managerCoords then return end

    local coords = data.managerCoords.coords
    local size = data.managerCoords.size
    -- DB-set manager spots get stamped with _managerDbId; use that as the
    -- removal key so a future delete maps to the right zone.
    local suffix = data._managerDbId and ('db%s'):format(data._managerDbId) or 'cfg'

    local zoneId = exports.ox_target:addSphereZone({
        coords = coords,
        radius = size,
        debug = Config.debugPoly,
        options = {
            {
                name = ('register_view_%s_%s'):format(business, suffix),
                icon = 'fa-solid fa-cash-register',
                label = locale('manager_targetView'),
                onSelect = function()
                    -- Re-populate the local recipe / station tables (still
                    -- used by the legacy callbacks like createRecipe) before
                    -- handing off to the React dashboard.
                    businessIngredients()
                    if openBusinessDashboard then
                        openBusinessDashboard()
                    else
                        -- manager_ui.lua not loaded — keep the old menu so
                        -- the manager isn't left without any UI.
                        openManagerMenu()
                    end
                end,
                canInteract = function(_, distance)
                    if not isManager then return end
                    if not inside then return end
                    return distance < 2.0
                end
            }
        }
    })

    trackBusinessPointZone(business, 'manager', suffix, zoneId)
end