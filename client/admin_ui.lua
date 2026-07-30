-- ============================================================================
-- Admin panel bridge — /businessadmin.
--
-- React AdminPanel for server admins: list every business, edit label / job
-- binding / society, delete DB-created businesses, create new ones, and
-- curate the allowed-item registry — all without touching SQL or restarting.
--
-- The server re-validates every action (ACE nexdev_restaurants.admin, legacy
-- nexdev_restaurants.admin, or `command`); this file is purely transport.
-- ============================================================================

local adminOpen = false

local function buildPayload()
    local businesses = lib.callback.await('nexdev_restaurants:server:adminGetBusinesses', false)
    if businesses == nil then return nil end -- not an admin

    local registry = lib.callback.await('nexdev_restaurants:server:adminListAllowedItems', false) or {}

    return {
        businesses = businesses,
        registry   = registry,
    }
end

local function refreshAdminPanel()
    if not adminOpen then return end
    local payload = buildPayload()
    if payload then
        SendNUIMessage({ action = 'updateAdminPanel', data = payload })
    end
end

local function closeAdminPanel()
    adminOpen = false
    SendNUIMessage({ action = 'closeAdminPanel' })
    if rb_setUiOpen then rb_setUiOpen('adminPanel', false) end
    if rb_clearLineTargets then rb_clearLineTargets() end
end

RegisterCommand('businessadmin', function()
    if adminOpen then return end

    CreateThread(function()
        local payload = buildPayload()
        if not payload then
            lib.notify({ type = 'error', description = 'You are not authorized to use this.' })
            return
        end

        adminOpen = true
        SendNUIMessage({ action = 'openAdminPanel', data = payload })
        if rb_setUiOpen then rb_setUiOpen('adminPanel', true) end
    end)
end, false)

RegisterNUICallback('adminClose', function(_, cb)
    cb({})
    closeAdminPanel()
end)

-- Single dispatcher, mirroring dashboardAction / setupAction. Handlers run
-- in a fresh thread so callbacks can yield, and every mutation ends with a
-- payload refresh so the panel re-renders current state.
local handlers = {}

handlers.createBusiness = function(p)
    -- Reuses the existing admin-only addPoint('business') path: validation,
    -- job-exists check, broadcast and notifies all live there.
    TriggerServerEvent('nexdev_restaurants:server:addPoint', p.key, 'business', {
        jobName        = p.jobName,
        label          = p.label,
        societyAccount = p.societyAccount,
    })
end

handlers.updateBusiness = function(p)
    local ok, err = lib.callback.await(
        'nexdev_restaurants:server:adminUpdateBusiness', false, p.key, {
            label          = p.label,
            jobName        = p.jobName,
            grade          = p.grade,
            societyAccount = p.societyAccount,
        })
    if not ok and err then
        lib.notify({ type = 'error', description = err })
    end
end

handlers.deleteBusiness = function(p)
    local ok, err = lib.callback.await(
        'nexdev_restaurants:server:adminDeleteBusiness', false, p.key)
    if not ok and err then
        lib.notify({ type = 'error', description = err })
    end
end

handlers.addAllowedItem = function(p)
    local ok, err = lib.callback.await(
        'nexdev_restaurants:server:adminAddAllowedItem', false, {
            name = p.name, category = p.category,
        })
    if not ok and err then
        lib.notify({ type = 'error', description = err })
    end
end

handlers.removeAllowedItem = function(p)
    local ok, err = lib.callback.await(
        'nexdev_restaurants:server:adminRemoveAllowedItem', false, p.name)
    if not ok and err then
        lib.notify({ type = 'error', description = err })
    end
end

handlers.refresh = function() end

RegisterNUICallback('adminAction', function(data, cb)
    cb({})
    if not adminOpen then return end
    local fn = handlers[data and data.type]
    if not fn then
        print(('[nexdev_restaurants] unknown admin action: %s'):format(tostring(data and data.type)))
        return
    end
    CreateThread(function()
        local ok, err = pcall(function() fn(data.payload or {}) end)
        if not ok then
            print(('[nexdev_restaurants] admin action %s error: %s'):format(data.type, tostring(err)))
        end
        Wait(200) -- let fire-and-forget server events land before re-reading
        refreshAdminPanel()
    end)
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if adminOpen then
        if rb_setUiOpen then rb_setUiOpen('adminPanel', false) end
        adminOpen = false
    end
end)
