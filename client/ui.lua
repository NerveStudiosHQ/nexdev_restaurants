-- ============================================================================
-- Custom NUI shim — replaces ox_lib's context menu, input dialog, and alert
-- dialog with our React UI (web/dist). Loaded BEFORE every other client
-- script in fxmanifest.lua so the `lib.*` overrides exist before any call site
-- references them.
--
-- Notifications are intentionally NOT touched — `lib.notify` is still the
-- ox_lib implementation, exactly as the user asked.
--
-- This file owns:
--   • lib.registerContext / lib.showContext / lib.hideContext
--   • lib.inputDialog  (yields until the user submits / cancels)
--   • lib.alertDialog  (yields, returns 'confirm' or 'cancel')
--   • broadcasting Config.Accent to the NUI on first load and on every
--     theme refresh.
-- ============================================================================

local RESOURCE = GetCurrentResourceName()

-- --------------------------------------------------------------------------
-- NUI focus management
--
-- FiveM's SetNuiFocus is global — if we toggle it false while another UI
-- (input / alert) is open, the user loses keyboard input. So we centralize
-- focus into one function that reads "is anything open?" and applies the
-- correct state. Defer the OFF transition by one tick so synchronous
-- onSelect → openContext chains don't blink the cursor / game input.
-- --------------------------------------------------------------------------

local currentContextId = nil
local registeredContexts = {}        -- [id] = { title, menu, onBack, options, actions }
local contextStack = {}              -- breadcrumb of context ids (for Back)
local currentInputPromise = nil
local currentAlertPromise = nil
local settingsOpen = false

-- Extra open flags registered by other modules (manager_ui.lua etc.). When
-- any of them is true, anyOpen() returns true and NUI focus stays grabbed.
-- This is what stops the dashboard from losing the cursor when the player
-- pops Settings on top of it and then closes Settings.
local extraOpen = {}

local focusUpdatePending = false

local function anyOpen()
    if currentContextId ~= nil
        or currentInputPromise ~= nil
        or currentAlertPromise ~= nil
        or settingsOpen then
        return true
    end
    for _ in pairs(extraOpen) do return true end
    return false
end

local function applyFocusNow()
    local on = anyOpen()
    SetNuiFocus(on, on)
end

local function scheduleFocusUpdate()
    if focusUpdatePending then return end
    focusUpdatePending = true
    SetTimeout(0, function()
        focusUpdatePending = false
        applyFocusNow()
    end)
end

-- Shared focus tracker for modules outside this file. Call with `true` when
-- your panel mounts and `false` when it unmounts. We apply focus on mount
-- immediately and defer the release one tick so a synchronous close→open
-- chain doesn't flicker the cursor or unblock game input.
function rb_setUiOpen(key, value)
    if not key then return end
    if value then
        extraOpen[key] = true
        applyFocusNow()
    else
        extraOpen[key] = nil
        scheduleFocusUpdate()
    end
end

-- --------------------------------------------------------------------------
-- Theme sync — push the accent colour to the React side once the NUI document
-- is ready. The React side derives its hover and label-on-accent shades from
-- this one value; nothing else about the palette is configurable.
-- --------------------------------------------------------------------------

local themeSent = false

local function sendTheme()
    if not Config then return end
    SendNUIMessage({
        action = 'setTheme',
        data = {
            accent = Config.Accent,
            dispatch = Config.Dispatch,
        },
    })
    themeSent = true
end

-- NUI is ready once the React app mounts. The bridge fires an empty `init`
-- callback for that handshake. Until then, the very first theme push could
-- race the page load; resend on init.
RegisterNUICallback('init', function(_, cb)
    cb({})
    sendTheme()
end)

CreateThread(function()
    -- Give the page a beat to mount before the first push. The init callback
    -- above also re-sends so a slower page still gets the theme.
    Wait(500)
    sendTheme()
end)

-- --------------------------------------------------------------------------
-- Context menu — strips function values before sending to NUI and stores
-- them in a parallel `actions` array keyed by 1-based index, matching how
-- the NUI emits `index` back through contextSelect.
-- --------------------------------------------------------------------------

local function sanitizeOptions(options)
    local clean, actions = {}, {}
    if type(options) ~= 'table' then return clean, actions end
    for i = 1, #options do
        local o = options[i] or {}
        clean[i] = {
            title       = o.title,
            description = o.description,
            icon        = o.icon,
            image       = o.image,
            arrow       = o.arrow,
            disabled    = o.disabled,
            metadata    = o.metadata,
            -- Options without an onSelect are read-only summaries (the "info"
            -- rows the register / order flows put at the top of a menu). The
            -- NUI needs to know, or clicking one fires contextSelect, the shim
            -- closes the menu and nothing re-opens it -- the menu just vanishes.
            hasAction   = type(o.onSelect) == 'function',
        }
        actions[i] = o.onSelect
    end
    return clean, actions
end

local _lib_registerContext = lib.registerContext
function lib.registerContext(opts)
    if type(opts) ~= 'table' or not opts.id then
        return _lib_registerContext and _lib_registerContext(opts) or nil
    end
    local clean, actions = sanitizeOptions(opts.options)
    registeredContexts[opts.id] = {
        id      = opts.id,
        title   = opts.title or opts.id,
        menu    = opts.menu,
        onBack  = opts.onBack,
        options = clean,
        actions = actions,
    }
end

local _lib_showContext = lib.showContext
function lib.showContext(id)
    local ctx = registeredContexts[id]
    if not ctx then
        -- Fallback to ox_lib (shouldn't happen if registerContext was used,
        -- but keep the safety net in case third-party code calls in).
        return _lib_showContext and _lib_showContext(id) or nil
    end

    -- Track stack for "Back" — only push when navigating into a NEW menu,
    -- not when re-showing the same one (which is common after edits refresh).
    if currentContextId ~= id then
        if currentContextId then
            contextStack[#contextStack + 1] = currentContextId
        end
    end
    currentContextId = id

    SendNUIMessage({
        action = 'openContext',
        data = {
            id      = ctx.id,
            title   = ctx.title,
            hasBack = ctx.menu ~= nil or ctx.onBack ~= nil or #contextStack > 0,
            options = ctx.options,
        },
    })
    applyFocusNow()
end

local _lib_hideContext = lib.hideContext
function lib.hideContext(onExit)
    currentContextId = nil
    contextStack = {}
    SendNUIMessage({ action = 'closeContext' })
    scheduleFocusUpdate()
    if onExit and _lib_hideContext then
        -- Preserve any side effects ox_lib's hideContext may have had.
        pcall(_lib_hideContext, onExit)
    end
end

RegisterNUICallback('contextSelect', function(data, cb)
    cb({})
    local id = currentContextId
    local ctx = id and registeredContexts[id]
    if not ctx then return end

    local idx = tonumber(data and data.index) or 0
    local action = ctx.actions[idx]

    -- Close UI side immediately; if onSelect calls showContext synchronously
    -- the openContext message replaces it with no visible gap.
    currentContextId = nil
    SendNUIMessage({ action = 'closeContext' })
    scheduleFocusUpdate()

    if type(action) == 'function' then
        CreateThread(function()
            local ok, err = pcall(action)
            if not ok then
                print(('[nexdev_restaurants] context onSelect error: %s'):format(err))
            end
        end)
    end
end)

RegisterNUICallback('contextBack', function(data, cb)
    cb({})
    local id = currentContextId
    local ctx = id and registeredContexts[id]
    if not ctx then
        scheduleFocusUpdate()
        return
    end

    currentContextId = nil
    SendNUIMessage({ action = 'closeContext' })

    -- Priority: explicit onBack > registered `menu` parent > breadcrumb stack
    if type(ctx.onBack) == 'function' then
        CreateThread(function()
            local ok, err = pcall(ctx.onBack)
            if not ok then
                print(('[nexdev_restaurants] context onBack error: %s'):format(err))
            end
        end)
    elseif ctx.menu and registeredContexts[ctx.menu] then
        lib.showContext(ctx.menu)
    elseif #contextStack > 0 then
        local parentId = contextStack[#contextStack]
        contextStack[#contextStack] = nil
        lib.showContext(parentId)
    else
        scheduleFocusUpdate()
    end
end)

RegisterNUICallback('contextClose', function(_, cb)
    cb({})
    currentContextId = nil
    contextStack = {}
    SendNUIMessage({ action = 'closeContext' })
    scheduleFocusUpdate()
end)

-- --------------------------------------------------------------------------
-- Input dialog — yields via promise until the user submits or cancels.
-- Mirrors ox_lib's return contract: array of values on submit, nil on cancel.
-- --------------------------------------------------------------------------

function lib.inputDialog(title, fields, options)
    -- Defensive cancellation of any prior promise (shouldn't ever exist —
    -- inputDialog is always awaited — but guard against runaway state).
    if currentInputPromise then
        local stale = currentInputPromise
        currentInputPromise = nil
        pcall(function() stale:resolve(nil) end)
    end

    local p = promise.new()
    currentInputPromise = p

    -- Normalize fields so the React side never has to guess. `default` and
    -- `checked` are passed through as-is; React handles the per-type coercion.
    local clean = {}
    if type(fields) == 'table' then
        for i = 1, #fields do
            local f = fields[i] or {}
            clean[i] = {
                type        = f.type or 'input',
                label       = f.label,
                description = f.description,
                default     = f.default,
                placeholder = f.placeholder,
                required    = f.required,
                min         = f.min,
                max         = f.max,
                options     = f.options,
                checked     = f.checked,
            }
        end
    end

    SendNUIMessage({
        action = 'openInput',
        data = {
            title  = title or 'Input',
            fields = clean,
            options = options,
        },
    })
    applyFocusNow()

    return Citizen.Await(p)
end

RegisterNUICallback('inputSubmit', function(data, cb)
    cb({})
    local p = currentInputPromise
    currentInputPromise = nil
    SendNUIMessage({ action = 'closeInput' })
    scheduleFocusUpdate()
    if p then
        local values = data and data.values or {}
        p:resolve(values)
    end
end)

RegisterNUICallback('inputCancel', function(_, cb)
    cb({})
    local p = currentInputPromise
    currentInputPromise = nil
    SendNUIMessage({ action = 'closeInput' })
    scheduleFocusUpdate()
    if p then p:resolve(nil) end
end)

-- --------------------------------------------------------------------------
-- Alert dialog — yields, returns 'confirm' or 'cancel'.
-- --------------------------------------------------------------------------

function lib.alertDialog(opts)
    opts = opts or {}

    if currentAlertPromise then
        local stale = currentAlertPromise
        currentAlertPromise = nil
        pcall(function() stale:resolve('cancel') end)
    end

    local p = promise.new()
    currentAlertPromise = p

    SendNUIMessage({
        action = 'openAlert',
        data = {
            header       = opts.header,
            content      = opts.content,
            centered     = opts.centered,
            cancel       = opts.cancel,
            confirmLabel = opts.labels and opts.labels.confirm or 'Confirm',
            cancelLabel  = opts.labels and opts.labels.cancel or 'Cancel',
        },
    })
    applyFocusNow()

    return Citizen.Await(p)
end

RegisterNUICallback('alertConfirm', function(_, cb)
    cb({})
    local p = currentAlertPromise
    currentAlertPromise = nil
    SendNUIMessage({ action = 'closeAlert' })
    scheduleFocusUpdate()
    if p then p:resolve('confirm') end
end)

RegisterNUICallback('alertCancel', function(_, cb)
    cb({})
    local p = currentAlertPromise
    currentAlertPromise = nil
    SendNUIMessage({ action = 'closeAlert' })
    scheduleFocusUpdate()
    if p then p:resolve('cancel') end
end)

-- --------------------------------------------------------------------------
-- Settings panel — opened via a keybind (default F7, configurable via
-- Config.SettingsKey). The React side owns the scale /
-- position / sound / animation knobs and persists them in localStorage.
-- --------------------------------------------------------------------------

local function openSettings()
    if settingsOpen then return end
    settingsOpen = true
    SendNUIMessage({ action = 'openSettings' })
    applyFocusNow()
end

local function closeSettings()
    settingsOpen = false
    SendNUIMessage({ action = 'closeSettings' })
    scheduleFocusUpdate()
end

-- Inverse of settingsClose. React fires this when Settings was opened via
-- the cog button inside a context menu (rather than the F7 keybind), so the
-- Lua focus tracker matches what's actually on screen.
RegisterNUICallback('settingsOpen', function(_, cb)
    cb({})
    settingsOpen = true
    applyFocusNow()
end)

RegisterNUICallback('settingsClose', function(_, cb)
    cb({})
    settingsOpen = false
    scheduleFocusUpdate()
end)

RegisterCommand('nexdev_restaurants_settings', function()
    if settingsOpen then
        closeSettings()
    else
        openSettings()
    end
end, false)

CreateThread(function()
    local key = Config and Config.SettingsKey or 'F7'
    RegisterKeyMapping('nexdev_restaurants_settings',
        'Open NEXDEV Businesses UI preferences', 'KEYBOARD', key)
end)

-- --------------------------------------------------------------------------
-- Cleanup on resource stop. If the player /restarts this resource mid-menu,
-- release focus so they're not stuck with their cursor locked.
-- --------------------------------------------------------------------------

AddEventHandler('onResourceStop', function(res)
    if res ~= RESOURCE then return end
    SetNuiFocus(false, false)
end)
