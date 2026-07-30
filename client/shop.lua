-- ============================================================================
-- Customer-facing shop bridge.
--
-- When a player walks up to an offline ped and triggers
-- `nexdev_restaurants:client:openStore`, business.lua delegates to
-- openCustomerShop() below. We fetch the live shop from the server (one
-- payload: business label, shop label, items[]), push it to React via
-- SendNUIMessage, and hand focus to the UI.
--
-- Buys come back through the customerShopBuy NUI callback, which proxies
-- the server callback and returns the result so React can show a per-row
-- success/failure toast inline. Closes release NUI focus through the same
-- rb_setUiOpen pattern the dashboard / setup tool use.
-- ============================================================================

local SHOP_FOCUS_KEY = 'customerShop'

-- Last business the player opened — needed because the close callback
-- doesn't know the business, but we want to be able to clean up any
-- runtime state if we ever add e.g. a session timer.
local currentShop = nil

local function fetchShopPayload(business)
    return lib.callback.await('nexdev_restaurants:server:fetchCustomerShop', false, business)
end

-- Public — called from business.lua when the offline ped is targeted. The
-- function checks itself out via type() so manager_ui doesn't have to know
-- whether this file even loaded.
function openCustomerShop(business)
    if not business then return end

    local payload, err = fetchShopPayload(business)
    if not payload then
        lib.notify({
            type = 'error',
            title = 'Shop',
            description = err or 'This shop is closed.',
        })
        return
    end

    currentShop = business

    SendNUIMessage({
        action = 'openCustomerShop',
        data = payload,
    })

    rb_setUiOpen(SHOP_FOCUS_KEY, true)
end

-- React side asks for a fresh stock snapshot — used right after a successful
-- buy and on manual refresh.
RegisterNUICallback('customerShopRefresh', function(data, cb)
    local business = data and data.business or currentShop
    if not business then return cb({ ok = false }) end

    CreateThread(function()
        local payload, err = fetchShopPayload(business)
        if not payload then
            return cb({ ok = false, error = err })
        end
        cb({ ok = true, payload = payload })
    end)
end)

-- React submits a buy. We call the server callback and surface the result.
RegisterNUICallback('customerShopBuy', function(data, cb)
    if not data or not data.business or not data.bId then
        return cb({ ok = false, error = 'Invalid request.' })
    end

    CreateThread(function()
        local ok, err = lib.callback.await(
            'nexdev_restaurants:server:buyCustomerShopItem', false,
            data.business,
            tonumber(data.bId),
            tonumber(data.count) or 1,
            data.mType == 'bank' and 'bank' or 'cash'
        )
        cb({ ok = ok and true or false, error = err })
    end)
end)

RegisterNUICallback('customerShopClose', function(_, cb)
    currentShop = nil
    rb_setUiOpen(SHOP_FOCUS_KEY, false)
    cb({ ok = true })
end)
