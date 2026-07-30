-- Customer + employee UIs for the order counter (orderPoint zones placed via
-- /setupbusiness). createOrderPointOne in client/business.lua wires these as
-- the two ox_target onSelect handlers.
--
-- Customer flow:
--   ox_target "Place Order" -> openCustomerOrderMenu(business, idx)
--   Pick items by category, set amounts, choose Cash / Card, submit.
--
-- Employee flow:
--   ox_target "View Orders" -> openEmployeeOrderQueue(business, idx)
--   Server broadcasts orderCreated / orderUpdated / orderRemoved so the queue
--   stays live; opening the menu also triggers a fresh fetch via callback.

lib.locale()

local firstToUpper = require 'modules.utils.client'.firstToUpper

local menuTypes = {
    { label = locale('main'),    value = 'main'    },
    { label = locale('side'),    value = 'side'    },
    { label = locale('drink'),   value = 'drink'   },
    { label = locale('dessert'), value = 'dessert' },
}

local payTypes = {
    { label = locale('cash'), value = 'cash' },
    { label = locale('card'), value = 'bank' },
}

-- activeOrders[business][orderId] = order. Hydrated on demand (employee opens
-- the queue) and kept live via the server broadcasts below. Customers never
-- read this; they only ever submit a new order.
local activeOrders = {}

-- One transient cart per customer interaction. Reset whenever the customer
-- opens a fresh menu so leftover items from a previous session don't sneak in.
-- Shape: { business, orderPointIdx, items = { [bId] = { amount, price, label, name, dish } }, total }
local cart = nil

local function resetCart(business, orderPointIdx)
    cart = {
        business = business,
        orderPointIdx = orderPointIdx,
        items = {},
        total = 0,
    }
end

-- ============================================================================
-- Customer side
-- ============================================================================

local openCart
local openItemMenu

local function refreshCartTotal()
    local total = 0
    for _, it in pairs(cart.items) do
        total = total + (it.price * it.amount)
    end
    cart.total = total
end

-- Browse one dish category (main/side/drink/dessert) or all items if menuType
-- is nil. Adds picked items into `cart` and bounces back to the cart screen.
function openItemMenu(menuType)
    local items = lib.callback.await('nexdev_restaurants:server:GetAllBusinessItems', false, cart.business)
    local options = {}

    for _, item in pairs(items or {}) do
        if item.inuse == 1 and (not menuType or item.type == menuType) then
            options[#options+1] = {
                title = item.label,
                description = locale('order_priceDish'):format(item.price, firstToUpper(item.type)),
                icon = item.url,
                arrow = true,
                onSelect = function()
                    local input = lib.inputDialog(locale('order_addItem'):format(item.label), {
                        { type = 'number', label = locale('order_itemAmount'), default = 1, min = 1, max = 99 },
                    })
                    if not input or not input[1] then return openItemMenu(menuType) end

                    local existing = cart.items[item.id]
                    local amount = (existing and existing.amount or 0) + input[1]
                    if amount > 99 then amount = 99 end

                    cart.items[item.id] = {
                        bId = item.id,
                        name = item.label,
                        label = item.label,
                        amount = amount,
                        price = item.price,
                        dish = item.type,
                    }

                    refreshCartTotal()
                    openCart()
                end,
            }
        end
    end

    if #options == 0 then
        options[1] = {
            title = locale('order_noItems'),
            icon = 'fa-solid fa-exclamation-triangle',
            disabled = true,
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:order:itemMenu',
        title = locale('order_pickItem'),
        menu = 'nexdev_restaurants:order:cart',
        options = options,
    })
    lib.showContext('nexdev_restaurants:order:itemMenu')
end

local function browseCategories()
    local options = {}
    for i = 1, #menuTypes do
        local mt = menuTypes[i]
        options[i] = {
            title = mt.label,
            icon = 'fa-solid fa-utensils',
            arrow = true,
            onSelect = function() openItemMenu(mt.value) end,
        }
    end
    options[#options+1] = {
        title = locale('manager_viewAll'),
        icon = 'fa-solid fa-list',
        arrow = true,
        onSelect = function() openItemMenu(nil) end,
    }

    lib.registerContext({
        id = 'nexdev_restaurants:order:categories',
        title = locale('order_browseMenu'),
        menu = 'nexdev_restaurants:order:cart',
        options = options,
    })
    lib.showContext('nexdev_restaurants:order:categories')
end

-- Per-row "remove from cart" so a customer can drop a mis-added item without
-- starting over. The whole-cart wipe lives at the top level for the same reason.
local function showRemoveAction(bId)
    local it = cart.items[bId]
    if not it then return openCart() end

    lib.registerContext({
        id = 'nexdev_restaurants:order:removeItem',
        title = ('%s ×%s'):format(it.label, it.amount),
        menu = 'nexdev_restaurants:order:cart',
        options = {
            {
                title = locale('order_removeItem'),
                icon = 'fa-solid fa-trash',
                onSelect = function()
                    cart.items[bId] = nil
                    refreshCartTotal()
                    openCart()
                end,
            },
        },
    })
    lib.showContext('nexdev_restaurants:order:removeItem')
end

local function submitOrder()
    if not cart or cart.total <= 0 then return end

    local input = lib.inputDialog(locale('order_pay'):format(cart.total), {
        { type = 'select', label = locale('payment_type'), options = payTypes, default = payTypes[1].value },
    })
    if not input or not input[1] then return openCart() end

    -- Flatten cart into the {bId, amount} array the server expects. We don't
    -- send price client-side — server re-prices from business_items so a
    -- doctored client can't underpay.
    local items = {}
    for _, it in pairs(cart.items) do
        items[#items+1] = { bId = it.bId, amount = it.amount }
    end

    TriggerServerEvent('nexdev_restaurants:server:placeOrder',
        cart.business, cart.orderPointIdx, items, input[1])

    cart = nil
end

function openCart()
    if not cart then return end

    local options = {}

    options[#options+1] = {
        title = locale('order_addItem_plain'),
        icon = 'fa-solid fa-plus',
        arrow = true,
        onSelect = browseCategories,
    }

    -- One row per item already in the cart. Click to drop.
    local rowCount = 0
    for bId, it in pairs(cart.items) do
        rowCount = rowCount + 1
        options[#options+1] = {
            title = ('%s ×%s'):format(it.label, it.amount),
            description = locale('order_lineItem'):format(it.price * it.amount, firstToUpper(it.dish or '?')),
            icon = 'fa-solid fa-utensils',
            arrow = true,
            onSelect = function() showRemoveAction(bId) end,
        }
    end

    if rowCount == 0 then
        options[#options+1] = {
            title = locale('order_emptyCart'),
            icon = 'fa-solid fa-circle-info',
            disabled = true,
        }
    else
        options[#options+1] = {
            title = locale('order_submit'),
            description = locale('order_submitDesc'):format(cart.total),
            icon = 'fa-solid fa-check',
            onSelect = submitOrder,
        }
        options[#options+1] = {
            title = locale('order_clearCart'),
            icon = 'fa-solid fa-eraser',
            onSelect = function()
                cart.items = {}
                cart.total = 0
                openCart()
            end,
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:order:cart',
        title = locale('order_cart_title'):format(cart.total),
        options = options,
    })
    lib.showContext('nexdev_restaurants:order:cart')
end

function openCustomerOrderMenu(business, orderPointIdx)
    resetCart(business, orderPointIdx)
    openCart()
end

-- ============================================================================
-- Employee side
-- ============================================================================

local openOrderActions

local function statusLabel(order)
    if order.status == 'pending' then return locale('order_status_pending') end
    if order.status == 'ready' then return locale('order_status_ready') end
    return order.status or '?'
end

local function buildMetadata(order)
    local meta = {
        { label = locale('order_customer'), value = order.customerName or ('#' .. tostring(order.customerSrc)) },
        { label = locale('order_total'),    value = ('$%s'):format(order.total) },
        { label = locale('order_status'),   value = statusLabel(order) },
    }
    for i = 1, #order.items do
        local it = order.items[i]
        meta[#meta+1] = {
            label = it.label,
            value = ('×%s ($%s)'):format(it.amount, it.price),
        }
    end
    return meta
end

local function openEmployeeQueueMenu(business)
    local set = activeOrders[business] or {}

    -- Sort by id ascending so the oldest order is at the top — first-come,
    -- first-served. Pairs() order is undefined so we materialize + sort.
    local ordered = {}
    for _, order in pairs(set) do
        ordered[#ordered+1] = order
    end
    table.sort(ordered, function(a, b) return a.id < b.id end)

    local options = {}
    for i = 1, #ordered do
        local order = ordered[i]
        options[i] = {
            title = locale('order_row'):format(order.id, order.customerName or ('#' .. order.customerSrc), order.total),
            description = locale('order_rowDesc'):format(statusLabel(order), #order.items),
            metadata = buildMetadata(order),
            icon = order.status == 'ready' and 'fa-solid fa-bell' or 'fa-solid fa-hourglass-half',
            arrow = true,
            onSelect = function() openOrderActions(business, order.id) end,
        }
    end

    if #options == 0 then
        options[1] = {
            title = locale('order_queueEmpty'),
            icon = 'fa-solid fa-mug-saucer',
            disabled = true,
        }
    end

    lib.registerContext({
        id = 'nexdev_restaurants:order:queue',
        title = locale('order_queueTitle'),
        options = options,
    })
    lib.showContext('nexdev_restaurants:order:queue')
end

function openOrderActions(business, orderId)
    local order = activeOrders[business] and activeOrders[business][orderId]
    if not order then return openEmployeeQueueMenu(business) end

    local options = {}

    if order.status == 'pending' then
        options[#options+1] = {
            title = locale('order_markReady'),
            description = locale('order_markReadyDesc'),
            icon = 'fa-solid fa-circle-check',
            onSelect = function()
                TriggerServerEvent('nexdev_restaurants:server:markOrderReady', business, orderId)
            end,
        }
    end

    if order.status == 'ready' then
        options[#options+1] = {
            title = locale('order_handOver'),
            description = locale('order_handOverDesc'),
            icon = 'fa-solid fa-hand-holding',
            onSelect = function()
                TriggerServerEvent('nexdev_restaurants:server:handOverOrder', business, orderId)
            end,
        }
    end

    -- Always available — bypasses the tray entirely for in-person hand-offs.
    -- Works on pending and ready orders since the cashier is trusted to have
    -- the food in hand already.
    options[#options+1] = {
        title = locale('order_handOverDirect'),
        description = locale('order_handOverDirectDesc'),
        icon = 'fa-solid fa-handshake',
        onSelect = function()
            TriggerServerEvent('nexdev_restaurants:server:handOverDirect', business, orderId)
        end,
    }

    options[#options+1] = {
        title = locale('order_cancel'),
        description = locale('order_cancelDesc'),
        icon = 'fa-solid fa-xmark',
        onSelect = function()
            local input = lib.inputDialog(locale('order_cancel'), {
                { type = 'input', label = locale('order_cancelReason') },
            })
            if not input then return openOrderActions(business, orderId) end
            TriggerServerEvent('nexdev_restaurants:server:cancelOrder', business, orderId, input[1] or '')
        end,
    }

    lib.registerContext({
        id = 'nexdev_restaurants:order:actions',
        title = locale('order_actionsTitle'):format(orderId, order.total),
        menu = 'nexdev_restaurants:order:queue',
        options = options,
    })
    lib.showContext('nexdev_restaurants:order:actions')
end

function openEmployeeOrderQueue(business, _orderPointIdx)
    local fetched = lib.callback.await('nexdev_restaurants:server:getOrders', false, business)
    activeOrders[business] = fetched or {}
    openEmployeeQueueMenu(business)
end

-- ============================================================================
-- Live updates from server
-- ============================================================================

RegisterNetEvent('nexdev_restaurants:client:orderCreated', function(business, orderId, order)
    activeOrders[business] = activeOrders[business] or {}
    activeOrders[business][orderId] = order

    -- Only employees inside this business get the audible "new order" cue.
    -- Customers are off-business so `inside` will be nil or another key.
    if inside == business and isJob then
        lib.notify({
            type = 'inform',
            description = locale('order_newNotify'):format(order.customerName or '?', order.total),
        })
    end
end)

RegisterNetEvent('nexdev_restaurants:client:orderUpdated', function(business, orderId, order)
    activeOrders[business] = activeOrders[business] or {}
    activeOrders[business][orderId] = order

    -- Tell every employee inside the business when an order flips to "ready"
    -- — this is the cue for the cashier to grab it from the tray and bring
    -- it to the counter for hand-over.
    if inside == business and isJob and order.status == 'ready' then
        lib.notify({
            type = 'inform',
            description = locale('order_readyNotify'):format(orderId, order.customerName or '?'),
        })
    end
end)

RegisterNetEvent('nexdev_restaurants:client:orderRemoved', function(business, orderId, reason, snapshot)
    if not activeOrders[business] then activeOrders[business] = {} end
    activeOrders[business][orderId] = nil

    if inside ~= business or not isJob or not snapshot then return end

    local customerName = snapshot.customerName or '?'
    if reason == 'completed' then
        lib.notify({
            type = 'success',
            description = locale('order_completedNotify'):format(orderId, customerName, snapshot.total or 0),
        })
    elseif reason == 'cancelled' then
        lib.notify({
            type = 'inform',
            description = locale('order_cancelledNotify'):format(orderId, customerName),
        })
    end
end)

-- When the local player loads in (fresh connect OR resource restart), ask
-- the server to re-push any SQL-persisted orders that belong to them. The
-- server walks its in-memory queue (already hydrated from `business_orders`
-- on startup) and re-broadcasts the matching orderCreated events. Result:
-- a customer who placed an order before a restart sees "you have N pending
-- orders waiting" and can walk back to the counter to collect their food.
AddEventHandler('nexdev_restaurants:client:PlayerLoaded', function()
    TriggerServerEvent('nexdev_restaurants:server:claimPendingOrders')
end)

-- Same hook for resource restart while already in-game.
AddEventHandler('onClientResourceStart', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    -- Wait a beat so the server's hydration thread has had time to run.
    SetTimeout(2000, function()
        TriggerServerEvent('nexdev_restaurants:server:claimPendingOrders')
    end)
end)
