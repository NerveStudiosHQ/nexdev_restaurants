-- Alcohol Effect(s)

-- Change this if you want to change the way driving behaves, i tested a lot of them some of them crash you some of them just dont give the correct effects.
local VehicleActions = {
    7, -- Turn left and accelerate
    8, -- Turn right and accelerate
    10, -- Turn left + restore wheel pos to center in the end
    11, -- Turn right + restore wheel pos to center in the end
    23, -- Acceleration quic
    32, -- Accelerate very strongly
}

local alcohol = 0
local drunkeffectActive = false
local drainActive = false

local function setDrunk(bool)
    if bool then
        AnimpostfxPlay('DrugsDrivingIn', 10000, false)
        SetTimecycleModifier('spectator5')
        SetPedMotionBlur(cache.ped, true)
        lib.requestAnimSet('MOVE_M@DRUNK@VERYDRUNK', 1000)
        SetPedMovementClipset(cache.ped, 'MOVE_M@DRUNK@VERYDRUNK', true)
        SetPedIsDrunk(cache.ped, true)
        SetRunSprintMultiplierForPlayer(cache.PlayerId, 0.70)
        ShakeGameplayCam('DRUNK_SHAKE', 3.0)
    else
        SetRunSprintMultiplierForPlayer(cache.PlayerId, 1.0)
        SetPedIsDrunk(cache.ped, false)
        SetPedMotionBlur(cache.ped, false)
        ResetPedMovementClipset(cache.ped)
        AnimpostfxStop('DrugsDrivingIn')
        AnimpostfxStop('DrugsDrivingOut')
        AnimpostfxStopAll()
        -- ShakeGameplayCam with 0.0 amp doesn't kill the handle; this does.
        StopGameplayCamShaking(true)
        ClearTimecycleModifier()
    end

    drunkeffectActive = bool
end

-- One-shot event from server on consumption. Replaces a previous
-- state-bag-based pulse that re-fired on every resync (respawn /
-- scope re-entry), restacking the last drink's value each time and
-- leaving players drunk for hours off one drink.
--
-- Tolerance model: `alcohol` accumulates with every drink and drains in
-- the background regardless of whether effects are showing. Effects only
-- turn on once accumulation crosses Config.DrunkThreshold, so a single
-- beer doesn't drunk-blur the screen — you need to pound a few in close
-- succession (drain runs 1/tick = 1/10s, so spaced sipping never crosses
-- the line).
RegisterNetEvent('nexdev_restaurants:client:addAlcohol', function(amount)
    amount = tonumber(amount)
    if not amount or amount <= 0 then return end

    alcohol += amount

    -- A drain loop is already running; it'll pick up the new value on its
    -- next iteration. Don't spawn a second one.
    if drainActive then return end
    drainActive = true

    CreateThread(function()
        Wait(math.random(1000,3500))

        local threshold = Config.DrunkThreshold or 45

        while alcohol >= 1 do
            local shouldBeDrunk = alcohol >= threshold

            if shouldBeDrunk and not drunkeffectActive then
                setDrunk(true)
            elseif not shouldBeDrunk and drunkeffectActive then
                setDrunk(false)
            end

            alcohol = alcohol - 1

            if drunkeffectActive then
                if math.random() <= 0.75 then -- 75% chance to trigger this
                    if cache.vehicle then
                        local action = VehicleActions[math.random(1, #VehicleActions)]
                        TaskVehicleTempAction(cache.ped, cache.vehicle, action, math.random(2500,3500))
                    end
                end

                if math.random() == 1 then -- 1% chance to trigger this
                    SetPedToRagdoll(cache.ped, 1000, 1000, 0, 0, 0, 0)
                end
            end
            Wait(10000)
        end

        if drunkeffectActive then setDrunk(false) end
        drainActive = false
    end)
end)

-- Manual escape hatch for players whose screen is still wobbling after a
-- crash / resource restart / lingering effect. Hard-resets regardless of
-- what the `drunkeffectActive` flag thinks — the flag can drift out of
-- sync with actual screen state, which was why a conditional reset was
-- failing for the boss. Sleeping drain loop exits on its next tick once
-- `alcohol` hits 0.
RegisterCommand('stopeffect', function()
    alcohol = 0

    local ped = PlayerPedId()
    local playerId = PlayerId()

    SetRunSprintMultiplierForPlayer(playerId, 1.0)
    SetPedIsDrunk(ped, false)
    SetPedMotionBlur(ped, false)
    ResetPedMovementClipset(ped)
    AnimpostfxStop('DrugsDrivingIn')
    AnimpostfxStop('DrugsDrivingOut')
    AnimpostfxStopAll()
    StopGameplayCamShaking(true)
    ClearTimecycleModifier()
    ClearExtraTimecycleModifier()

    drunkeffectActive = false

    lib.notify({ type = 'success', description = 'Drunk effect cleared.' })
end, false)
TriggerEvent('chat:addSuggestion', '/stopeffect', 'Clear the drunk effect on your screen')






local useEmote = require 'modules.utils.client'.useEmote

-- Robust emote stop. prism-emotemenu (the emote menu this script ships with)
-- exposes a CancelEmote export that properly tears down both the animation
-- AND the attached prop — `/e c` was leaving props stuck on the player's
-- hand, so we go through the export instead. Native task clears stay as a
-- defensive fallback for scenarios the menu doesn't track. ClearPedTasks is
-- skipped while in a vehicle so we don't kick the player out of the seat.
local function stopEmote()
    pcall(function() exports['prism-emotemenu']:CancelEmote() end)

    local ped = cache and cache.ped or PlayerPedId()
    if ped and ped ~= 0 then
        ClearPedSecondaryTask(ped)
        if not (cache and cache.vehicle) then
            ClearPedTasks(ped)
        end
    end
end

-- EATING FOOD --
lib.callback.register('nexdev_restaurants:client:eatFood', function(label, duration, emote, fType)
    duration = duration or 5000

    -- Kick off the emote and keep it alive across the progress bar. Some
    -- emotes are one-shot animations that finish before the bar does;
    -- restarting them on a short cadence keeps the animation visible for
    -- the full duration without the player seeing a noticeable seam.
    useEmote(emote)
    local emoteAlive = true
    CreateThread(function()
        while emoteAlive do
            Wait(2500)
            if emoteAlive then useEmote(emote) end
        end
    end)

    local text = fType == 'drink' and locale('foodDrink') or locale('foodEat')

    local success = lib.progressCircle({
        label = text:format(label),
        duration = duration,
        position = 'bottom',
        useWhileDead = false,
        allowCuffed = false,
        allowFalling = false,
        canCancel = true,
    })

    -- Stop the loop-keeper FIRST, then clear the active emote. Otherwise
    -- the next loop tick could re-trigger the emote right after we cancel.
    emoteAlive = false
    stopEmote()

    return success
end) exports.ox_inventory:displayMetadata('calories', locale('calories'))