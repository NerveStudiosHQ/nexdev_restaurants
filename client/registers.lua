-- This file calls locale() at file scope, so it has to load the locale table
-- itself rather than relying on an earlier script having done it. ox_lib only
-- defines the `locale` global once lib.locale() has run, so without this any
-- load-order change (or an earlier script erroring out) makes line 1 crash.
lib.locale()

local menuTypes = {
    {
        label = locale('main'),
        value = 'main',
    },
    {
        label = locale('side'),
        value = 'side',
    },
    {
        label = locale('drink'),
        value = 'drink',
    },
    {
        label = locale('dessert'),
        value = 'dessert',
    },
}

local payTypes = {
    {
        label = locale('cash'),
        value = 'cash',
    },
    {
        label = locale('card'),
        value = 'bank',
    },
}


local cachedBill = {}
local customerBills = {}
local items = {}

local currentRegister

local firstToUpper = require 'client.utils'.firstToUpper

local function getIndex(name)
    for k, v in pairs(cachedBill.items) do
        if v.label == name then
            return k, v.amount
        end
    end

    return #cachedBill.items+1, 0
end

local function getItems(menuType)
    local options = {}
    local num = 0

    if not items or items == {} or not next(items) then return options end

    for _, v in pairs(items) do
        if (not menuType or v.type == menuType) and v.inuse == 1 then
            num += 1

            options[num] = {
                title = v.label,
                description = locale('register_priceDish'):format(v.price, firstToUpper(v.type)),
                onSelect = function()
                    local input = lib.inputDialog(locale('register_addItem'), {
                        { type = 'number', label = locale('register_itemAmount')},
                    })

                    if not input or not input[1] then return TriggerEvent('nexdev_restaurants:client:ViewItems', menuType) end

                    cachedBill.price += (v.price * input[1])

                    local index, amount = getIndex(v.label)

                    cachedBill.items[index] = {
                        label = v.label,
                        amount = amount + input[1],
                        price = (amount + input[1]) * v.price,
                    }

                    CreateBill()
                end,
                icon = v.url,
                arrow = true,
            }
        end
    end


    return options
end

local function viewItems(dishType)
    local Options = getItems(dishType)

    if #Options == 0 then
        Options = {
            {
                title = locale('register_noItems'),
                description = locale('manager_noItems'),
                icon = 'fa-solid fa-exclamation-triangle',
            },
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:client:RegisterViewItems',
        title = locale('reigster_bill'):format(cachedBill.name, cachedBill.price),
        menu = 'nexdev_restaurants:client:RegisterSearch',
        options = Options
    })

    lib.showContext('nexdev_restaurants:client:RegisterViewItems')
end

RegisterNetEvent('nexdev_restaurants:client:ViewItems', viewItems)

local function searchParameters()
    items = lib.callback.await('nexdev_restaurants:server:GetAllBusinessItems', false, inside)

    lib.registerContext({
        id = 'nexdev_restaurants:client:RegisterSearch',
        title = locale('reigster_bill'):format(cachedBill.name, cachedBill.price),
        menu = 'nexdev_restaurants:client:CreateBill',
        onBack = CreateBill,
        options = {
            {
                title = locale('manager_sortList'),
                metadata = {locale('manager_sortListDesc')},
                icon = 'fa-solid fa-sort',
                onSelect = function()
                    local input = lib.inputDialog(locale('manager_sortList'), {
                        { type = 'select', label = locale('manager_dishType'), options = menuTypes, default = menuTypes[1].value },
                    })

                    if not input or not input[1] then return lib.showContext('nexdev_restaurants:client:RegisterSearch') end

                    viewItems(input[1])
                end,
                arrow = true
            },
            {
                title = locale('manager_viewAll'),
                metadata = {locale('manager_viewAllDesc')},
                icon = 'fa-solid fa-plus',
                onSelect = viewItems,
                arrow = true,
            }
        }
    })

    lib.showContext('nexdev_restaurants:client:RegisterSearch')
end


function CreateBill(name)
    if name then
        cachedBill = {
            name = name,
            items = {},
            price = 0,
        }
    end

    if not cachedBill.name or not cachedBill.price then return end

    local metadata = {}

    if #cachedBill.items > 0 then
        local num = 0
        for i = 1, #cachedBill.items do
            num += 1
            metadata[num] = locale('reigster_metadataDesc'):format(num, cachedBill.items[i].label, cachedBill.items[i].amount, cachedBill.items[i].price)
        end
    end

    local Options = {
        {
            title = locale('info'),
            description = locale('reigster_bill'):format(cachedBill.name, cachedBill.price),
            icon = 'fa-solid fa-info-circle',
            metadata = #metadata > 0 and metadata or {locale('register_noItemsAdded')},
        },
        {
            title = locale('register_addItem'),
            description = locale('register_addItemDesc'),
            icon = 'fa-solid fa-plus',
            onSelect = searchParameters,
            arrow = true,
        }
    }

    if cachedBill.price > 0 then
        Options[#Options+1] = {
            title = locale('finish_bill'),
            description = locale('finish_billDesc'),
            icon = 'fa-solid fa-dollar-sign',
            onSelect = function()
                TriggerServerEvent('nexdev_restaurants:server:createBill', inside, currentRegister, cachedBill)
                table.wipe(cachedBill)
            end,
            arrow = true,
        }
    end


    lib.registerContext({
        id = 'nexdev_restaurants:client:CreateBill',
        title = locale('reigster_bill'):format(cachedBill.name, cachedBill.price),
        options = Options
    })

    lib.showContext('nexdev_restaurants:client:CreateBill')
end

local function viewBills(index)
    if not inside or not Config.Businesses[inside] then return end

    if not Config.Businesses[inside].Registers[index] then return end

    local register = customerBills[index]
    if not register or not next(register) then return end

    local Options = {}
    local num = 0

    for k, v in pairs(register) do
        local metadata = {}

        if #v.items > 0 then
            for i = 1, #v.items do
                metadata[#metadata+1] = locale('register_metadata'):format(v.items[i].label, v.items[i].amount, v.items[i].price)
            end
        end

        num += 1
        Options[num] = {
            title = locale('reigster_bill'):format(v.name, v.price),
            icon = 'fa-solid fa-file-invoice-dollar',
            metadata = #metadata > 0 and metadata,
            onSelect = function()
                local input = lib.inputDialog(locale('register_pay'):format(v.name), {
                    { type = 'select', label = locale('payment_type'), options = payTypes, default = payTypes[1].value },
                })

                if not input or not input[1] then return end

                TriggerServerEvent('nexdev_restaurants:server:payBill', inside, index, k, input[1])
            end,
            arrow = true,
        }
    end

    if num == 0 then
        num += 1
        Options[num] = {
            title = locale('no_bills'),
            icon = 'fa-solid fa-file-invoice-dollar',
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:client:viewCustomBills',
        title = Config.Businesses[inside].Registers[index].label,
        options = Options
    })

    lib.showContext('nexdev_restaurants:client:viewCustomBills')
end

function createRegisterOne(business, v, i)
    if Config.DisabledRegisters then return end
    if not v or not v.coords then return end

    local suffix = Points.suffix(v, i)
    local dist = v.distance or 2.0

    local zoneId = exports.ox_target:addSphereZone({
        coords = v.coords,
        radius = v.size,
        debug = Config.debugPoly,
        options = {
            {
                name = ('register_view_%s_%s'):format(business, suffix),
                icon = 'fa-solid fa-cash-register',
                label = locale('register_view'),
                onSelect = function()
                    viewBills(i)
                end,
                canInteract = function(_, distance)
                    if not customerBills[i] or not next(customerBills[i]) then return end
                    return distance < dist
                end
            },
            {
                name = ('register_create_%s_%s'):format(business, suffix),
                icon = 'fa-solid fa-cash-register',
                label = locale('create_bill'),
                onSelect = function()
                    local input = lib.inputDialog(locale('create_bill'), {
                        { type = 'input', label = locale('bill_name')},
                    })

                    if not input or not input[1] then return end

                    currentRegister = i
                    CreateBill(input[1])
                end,
                canInteract = function(_, distance)
                    if not isJob then return end
                    if next(cachedBill) then return end
                    return distance < dist
                end
            },
            {
                name = ('register_edit_%s_%s'):format(business, suffix),
                icon = 'fa-solid fa-pen-to-square',
                label = locale('bill_edit'),
                onSelect = function()
                    currentRegister = i
                    CreateBill()
                end,
                canInteract = function(_, distance)
                    if not isJob then return end
                    if not next(cachedBill) then return end
                    return distance < dist
                end
            }
        }
    })

    -- trackBusinessPointZone is a global defined in client/business.lua
    trackBusinessPointZone(business, 'register', suffix, zoneId)
end

function createRegisters(business, registers)
    if not registers or #registers == 0 then return end
    if Config.DisabledRegisters then return end

    for i = 1, #registers do
        createRegisterOne(business, registers[i], i)
    end
end

function addRegisters(registers)
    if not registers then return end
    for k, v in pairs(registers) do
        customerBills[k] = v
    end
end

function resetRegisters()
    table.wipe(customerBills)
end




RegisterNetEvent('nexdev_restaurants:client:billCreated', function(business, register, id, data)
    if not inside or inside ~= business then return end

    if not customerBills[register] then customerBills[register] = {} end

    customerBills[register][id] = data
end)

RegisterNetEvent('nexdev_restaurants:client:billDeleted', function(business, register, id, paidBill, mType, customerName)
    if not inside or inside ~= business then return end

    if customerBills[register] and customerBills[register][id] then
        customerBills[register][id] = nil
    end

    -- Show every employee inside the business an in-game cue when a customer
    -- actually pays. Without this the bill just silently disappears from the
    -- queue and the cashier has to watch their UI like a hawk to notice.
    if isJob and paidBill then
        local payLabel = mType == 'bank' and locale('card') or locale('cash')
        lib.notify({
            type = 'success',
            description = locale('bill_paidNotify'):format(
                customerName or '?', paidBill.name or '?', paidBill.price or 0, payLabel),
        })
    end
end)