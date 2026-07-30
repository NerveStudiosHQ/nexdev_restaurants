-- ============================================================================
-- Business zone creator — freecam edition.
--
-- A scripted camera detaches from the player: WASD flies it around (Q/E for
-- down/up, hold SHIFT for speed), the mouse aims it, and a crosshair raycast
-- from the screen center picks the ground point. LMB drops a corner, RMB
-- removes the last one, walls preview live, ENTER submits, X / ESC cancels.
--
-- The saved polygon runs as a normal ox_lib poly zone at runtime (client
-- CZone + the server-side lib.zones.poly containment check) — this file is
-- only the authoring tool.
--
-- Exposes rb_setupRunZoneEditor(business, height); setup_ui.lua calls it.
-- ============================================================================

local active = false

local function notify(msg, ntype)
    lib.notify({ type = ntype or 'inform', description = msg })
end

local function rotToDir(rot)
    local rx = math.rad(rot.x)
    local rz = math.rad(rot.z)
    local cosX = math.abs(math.cos(rx))
    return vec3(-math.sin(rz) * cosX, math.cos(rz) * cosX, math.sin(rx))
end

-- Crosshair raycast, pipelined: try the synchronous probe first; when the
-- engine reports it as still pending (it can, despite the name), fall back
-- to carrying an async probe across frames — the hover point then lags one
-- frame, which is invisible in practice but never leaves us blind.
local pendingRay = nil
local lastHit = nil

local function crosshairGroundHit(camPos, camRot)
    -- Resolve a carried-over async probe first.
    -- NOTE: `hit` comes back as a BOOLEAN in Lua (comparing it to 1 is never
    -- true and made every ray "miss") — hence the truthy/0 check.
    if pendingRay then
        local state, hit, coords = GetShapeTestResult(pendingRay)
        if state == 2 then
            lastHit = (hit and hit ~= 0) and coords or nil
            pendingRay = nil
        else
            return lastHit
        end
    end

    local dir = rotToDir(camRot)
    local dest = camPos + dir * 500.0
    local ped = cache.ped or PlayerPedId()

    local handle = StartExpensiveSynchronousShapeTestLosProbe(
        camPos.x, camPos.y, camPos.z, dest.x, dest.y, dest.z,
        1 + 16, ped, 4
    )
    local state, hit, coords = GetShapeTestResult(handle)
    if state == 2 then
        lastHit = (hit and hit ~= 0) and coords or nil
    else
        -- Sync probe didn't resolve this frame — queue an async one instead.
        pendingRay = StartShapeTestLosProbe(
            camPos.x, camPos.y, camPos.z, dest.x, dest.y, dest.z,
            1 + 16, ped, 4
        )
    end
    return lastHit
end

-- Mouse buttons across every alias the engine may report while all controls
-- are disabled (attack / vehicle-attack / melee variants) — one bind being
-- swallowed no longer kills clicking.
local LMB_CONTROLS = { 24, 69, 92, 106, 142, 257 }
local RMB_CONTROLS = { 25, 70, 114 }

local function justPressed(list)
    for i = 1, #list do
        if IsDisabledControlJustPressed(0, list[i]) or IsControlJustPressed(0, list[i]) then
            return true
        end
    end
    return false
end

-- Same wall language as the runtime zone: floor edge, top edge, mid rail.
local function drawWallEdge(a, b, h, r, g, bl, alpha)
    DrawLine(a.x, a.y, a.z + 0.03, b.x, b.y, b.z + 0.03, r, g, bl, alpha)
    DrawLine(a.x, a.y, a.z + h, b.x, b.y, b.z + h, r, g, bl, alpha)
    DrawLine(a.x, a.y, a.z + h * 0.5, b.x, b.y, b.z + h * 0.5, r, g, bl, math.floor(alpha * 0.5))
end

local function drawCorner(p, h, isLast)
    local r, g, b = 255, 255, 255
    if not isLast then r, g, b = 120, 220, 140 end
    DrawMarker(28, p.x, p.y, p.z + 0.05, 0, 0, 0, 0, 0, 0, 0.22, 0.22, 0.22, r, g, b, 180, false, false, 2, true, nil, nil, false)
    DrawLine(p.x, p.y, p.z + 0.03, p.x, p.y, p.z + h, r, g, b, 130)
end

local LOOK_SENSITIVITY = 6.0
local BASE_SPEED = 0.55

function rb_setupRunZoneEditor(business, height)
    if active then
        return notify('Zone editor already running.', 'error')
    end
    if not business then return end
    height = tonumber(height) or 12.0

    active = true
    local placed = {}
    local ped = cache.ped or PlayerPedId()

    -- Start the freecam slightly above/behind the player, looking their way.
    local startRot = GetGameplayCamRot(2)
    local startPos = GetGameplayCamCoord() + vec3(0, 0, 2.0)
    local cam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA',
        startPos.x, startPos.y, startPos.z, startRot.x, 0.0, startRot.z, 60.0, false, 2)
    SetCamActive(cam, true)
    RenderScriptCams(true, true, 400, true, true)
    FreezeEntityPosition(ped, true)

    local camPos = startPos
    local pitch, yaw = startRot.x, startRot.z

    lib.showTextUI(
        '**Zone editor**  \n' ..
        'WASD — fly · Q/E — down/up · SHIFT — fast  \n' ..
        'Mouse — aim  \n' ..
        'LMB — place corner · RMB — remove last  \n' ..
        'ENTER — confirm (3+ corners)  \n' ..
        'X / ESC — cancel',
        { position = 'left-center' }
    )

    local function teardown()
        active = false
        pendingRay = nil
        lastHit = nil
        lib.hideTextUI()
        ClearFocus()
        RenderScriptCams(false, true, 400, true, true)
        DestroyCam(cam, false)
        FreezeEntityPosition(ped, false)
    end

    CreateThread(function()
        while active do
            DisableAllControlActions(0)
            EnableControlAction(0, 245, true) -- chat

            -- Mouse look (disabled-control normals still carry mouse deltas).
            local lookX = GetDisabledControlNormal(0, 1)
            local lookY = GetDisabledControlNormal(0, 2)
            yaw = yaw - lookX * LOOK_SENSITIVITY
            pitch = math.max(-89.0, math.min(89.0, pitch - lookY * LOOK_SENSITIVITY))

            -- WASD flight relative to where the camera faces.
            local speed = BASE_SPEED * (IsDisabledControlPressed(0, 21) and 3.0 or 1.0) -- shift
            local forward = rotToDir(vec3(pitch, 0.0, yaw))
            local right = rotToDir(vec3(0.0, 0.0, yaw - 90.0))

            if IsDisabledControlPressed(0, 32) then camPos = camPos + forward * speed end -- w
            if IsDisabledControlPressed(0, 33) then camPos = camPos - forward * speed end -- s
            if IsDisabledControlPressed(0, 34) then camPos = camPos - right * speed end   -- a
            if IsDisabledControlPressed(0, 35) then camPos = camPos + right * speed end   -- d
            if IsDisabledControlPressed(0, 44) then camPos = camPos - vec3(0, 0, speed) end -- q down
            if IsDisabledControlPressed(0, 38) then camPos = camPos + vec3(0, 0, speed) end -- e up

            SetCamCoord(cam, camPos.x, camPos.y, camPos.z)
            SetCamRot(cam, pitch, 0.0, yaw, 2)

            -- Stream world collision around the CAMERA, not the frozen ped —
            -- without this, flying away from the player unloads collision and
            -- the crosshair raycast stops hitting anything (clicks go dead).
            SetFocusPosAndVel(camPos.x, camPos.y, camPos.z, 0.0, 0.0, 0.0)

            -- Crosshair dot + ground hit under it.
            DrawRect(0.5, 0.5, 0.0022, 0.0038, 255, 255, 255, 220)
            local hover = crosshairGroundHit(camPos, vec3(pitch, 0.0, yaw))

            -- Placed walls, then the segment chasing the crosshair.
            for i = 1, #placed do
                drawCorner(placed[i], height, i == #placed)
                if i > 1 then
                    drawWallEdge(placed[i - 1], placed[i], height, 120, 220, 140, 190)
                end
            end
            if #placed >= 3 then
                drawWallEdge(placed[#placed], placed[1], height, 120, 220, 140, 70)
            end
            if hover then
                DrawMarker(25, hover.x, hover.y, hover.z + 0.05, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 255, 255, 255, 160, false, false, 2, false, nil, nil, false)
                if #placed > 0 then
                    drawWallEdge(placed[#placed], hover, height, 255, 255, 255, 120)
                end
            end

            if justPressed(LMB_CONTROLS) then -- lmb
                if hover then
                    placed[#placed + 1] = vec3(hover.x, hover.y, hover.z)
                else
                    notify('No surface under the crosshair — aim at the ground.', 'error')
                end
            elseif justPressed(RMB_CONTROLS) then -- rmb
                if #placed > 0 then placed[#placed] = nil end
            elseif IsDisabledControlJustPressed(0, 191) then -- enter
                if #placed < 3 then
                    notify('Place at least 3 corners first.', 'error')
                else
                    teardown()
                    TriggerServerEvent('nexdev_restaurants:server:addPoint', business, 'zone', {
                        points = placed,
                        thickness = height,
                    })
                    notify('Zone submitted.', 'success')
                    return
                end
            elseif IsDisabledControlJustPressed(0, 73) then -- x
                teardown()
                notify('Zone editing cancelled.', 'inform')
                return
            elseif IsDisabledControlJustPressed(0, 200) then -- esc
                SetPauseMenuActive(false)
                teardown()
                notify('Zone editing cancelled.', 'inform')
                return
            end

            Wait(0)
        end
    end)
end

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if active then
        active = false
        lib.hideTextUI()
        ClearFocus()
        RenderScriptCams(false, false, 0, true, true)
        local ped = cache.ped or PlayerPedId()
        if ped and ped ~= 0 then FreezeEntityPosition(ped, false) end
    end
end)
