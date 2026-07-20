-- ============================================================================
-- Mouse-driven zone editor.
--
-- Replaces the walk-the-corners flow for the React setup tool: the player
-- stays put, gets a free mouse cursor, and clicks corners anywhere they can
-- see. A raycast from the cursor into the world picks the ground position;
-- the polygon and its walls preview live as corners are placed.
--
-- Controls (shown via lib.showTextUI while active):
--   LMB        place a corner at the cursor
--   ENTER      confirm (3+ corners)
--   BACKSPACE  undo last corner
--   X          cancel
--   hold RMB   temporarily control the camera to look around
--
-- Exposes the global rb_setupRunZoneEditor(business, thickness); setup_ui.lua
-- prefers it over the legacy walker.
-- ============================================================================

local active = false

local function notify(msg, ntype)
    lib.notify({ type = ntype or 'inform', description = msg })
end

-- --------------------------------------------------------------------------
-- Screen → world ray. The classic calibration approach: project two known
-- world points back to screen space and scale the camera right/up vectors so
-- the ray passes exactly through the cursor. No FOV trigonometry to get
-- subtly wrong across aspect ratios.
-- --------------------------------------------------------------------------

local function rotationToDirection(rot)
    local rx = math.rad(rot.x)
    local rz = math.rad(rot.z)
    local cosX = math.abs(math.cos(rx))
    return vec3(-math.sin(rz) * cosX, math.cos(rz) * cosX, math.sin(rx))
end

local function screenToWorldRay(sx, sy)
    local camPos = GetGameplayCamCoord()
    local camRot = GetGameplayCamRot(2)

    local forward = rotationToDirection(camRot)
    local right = rotationToDirection(vec3(camRot.x, camRot.y, camRot.z + 10.0))
        - rotationToDirection(vec3(camRot.x, camRot.y, camRot.z - 10.0))
    local up = rotationToDirection(vec3(camRot.x + 10.0, camRot.y, camRot.z))
        - rotationToDirection(vec3(camRot.x - 10.0, camRot.y, camRot.z))

    local rollRad = -math.rad(camRot.y)
    local rightRoll = right * math.cos(rollRad) - up * math.sin(rollRad)
    local upRoll = right * math.sin(rollRad) + up * math.cos(rollRad)

    local center = camPos + forward * 10.0
    local offset = center + rightRoll + upRoll

    local okC, cX, cY = GetScreenCoordFromWorldCoord(center.x, center.y, center.z)
    local okO, oX, oY = GetScreenCoordFromWorldCoord(offset.x, offset.y, offset.z)
    if not okC or not okO then return camPos, forward end

    local dX = oX - cX
    local dY = oY - cY
    if math.abs(dX) < 0.0001 or math.abs(dY) < 0.0001 then return camPos, forward end

    local scaleX = (sx - cX) / dX
    local scaleY = (sy - cY) / dY

    local target = camPos + forward * 10.0 + rightRoll * scaleX + upRoll * scaleY
    local dir = target - camPos
    local len = #(dir)
    if len < 0.0001 then return camPos, forward end
    return camPos, dir / len
end

-- Raycast the cursor into the world; returns hit coords or nil.
--
-- MUST be the synchronous probe: this runs every frame inside the editor
-- loop, and the async variant needs frames to resolve — waiting on it here
-- starves the loop, which kills the cursor (SetMouseCursorActiveThisFrame
-- has to be re-asserted every single frame), makes the preview flicker and
-- drops clicks.
local function cursorGroundHit()
    local sx = GetControlNormal(0, 239) -- INPUT_CURSOR_X
    local sy = GetControlNormal(0, 240) -- INPUT_CURSOR_Y
    if sx ~= sx or sy ~= sy then return nil end -- NaN guard

    local origin, dir = screenToWorldRay(sx, sy)
    local dest = origin + dir * 500.0

    -- 1 = world geometry, 16 = objects. Ignore the player ped.
    local handle = StartExpensiveSynchronousShapeTestLosProbe(
        origin.x, origin.y, origin.z, dest.x, dest.y, dest.z,
        1 + 16, cache.ped or PlayerPedId(), 4
    )
    local _, hit, coords = GetShapeTestResult(handle)
    if hit == 1 then return coords end
    return nil
end

-- --------------------------------------------------------------------------
-- Drawing
-- --------------------------------------------------------------------------

local function drawWallEdge(a, b, h, r, g, bl, alpha)
    DrawLine(a.x, a.y, a.z + 0.03, b.x, b.y, b.z + 0.03, r, g, bl, alpha)          -- floor edge
    DrawLine(a.x, a.y, a.z + h, b.x, b.y, b.z + h, r, g, bl, alpha)                -- top edge
    -- Mid rail so tall walls read as surfaces, not just outlines.
    DrawLine(a.x, a.y, a.z + h * 0.5, b.x, b.y, b.z + h * 0.5, r, g, bl, math.floor(alpha * 0.5))
end

local function drawCorner(p, h, isLast)
    local r, g, b = 255, 255, 255
    if not isLast then r, g, b = 120, 220, 140 end
    DrawMarker(28, p.x, p.y, p.z + 0.05, 0, 0, 0, 0, 0, 0, 0.22, 0.22, 0.22, r, g, b, 180, false, false, 2, true, nil, nil, false)
    DrawLine(p.x, p.y, p.z + 0.03, p.x, p.y, p.z + h, r, g, b, 130) -- corner post
end

-- --------------------------------------------------------------------------
-- Editor loop
-- --------------------------------------------------------------------------

function rb_setupRunZoneEditor(business, thickness)
    if active then
        return notify('Zone editor already running.', 'error')
    end
    if not business then return end
    thickness = tonumber(thickness) or 12.0

    active = true
    local placed = {}

    lib.showTextUI(
        '**Zone editor**  \n' ..
        'LMB — place corner  \n' ..
        'ENTER — confirm (3+ corners)  \n' ..
        'BACKSPACE — undo · X — cancel  \n' ..
        'Hold RMB — look around',
        { position = 'left-center' }
    )

    CreateThread(function()
        while active do
            -- RMB held = hand the mouse back to the camera for a moment.
            -- While the cursor is active RMB reports as INPUT_CURSOR_CANCEL
            -- (238) rather than aim (25), so check both.
            local looking = IsControlPressed(0, 25) or IsDisabledControlPressed(0, 25)
                or IsControlPressed(0, 238) or IsDisabledControlPressed(0, 238)

            if not looking then
                SetMouseCursorActiveThisFrame()
                DisableControlAction(0, 1, true)   -- look lr
                DisableControlAction(0, 2, true)   -- look ud
            end
            DisableControlAction(0, 24, true)      -- attack (LMB)
            DisableControlAction(0, 257, true)     -- attack 2
            DisableControlAction(0, 140, true)     -- melee
            DisableControlAction(0, 141, true)
            DisableControlAction(0, 142, true)
            DisableControlAction(0, 37, true)      -- weapon wheel
            DisableControlAction(0, 44, true)      -- cover (Q)
            DisableControlAction(0, 73, true)      -- X
            DisableControlAction(0, 178, true)     -- BACKSPACE
            DisableControlAction(0, 191, true)     -- ENTER

            local hover = (not looking) and cursorGroundHit() or nil

            -- Live preview: existing walls, then the segment chasing the cursor.
            for i = 1, #placed do
                drawCorner(placed[i], thickness, i == #placed)
                if i > 1 then
                    drawWallEdge(placed[i - 1], placed[i], thickness, 120, 220, 140, 190)
                end
            end
            if #placed >= 3 then
                -- Closing edge preview back to the first corner.
                drawWallEdge(placed[#placed], placed[1], thickness, 120, 220, 140, 70)
            end
            if hover then
                DrawMarker(25, hover.x, hover.y, hover.z + 0.05, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 255, 255, 255, 160, false, false, 2, false, nil, nil, false)
                if #placed > 0 then
                    drawWallEdge(placed[#placed], hover, thickness, 255, 255, 255, 120)
                end
            end

            -- LMB (cursor accept fires 237; the disabled attack covers rebinds).
            if hover and (IsControlJustPressed(0, 237) or IsDisabledControlJustPressed(0, 24)) then
                placed[#placed + 1] = vec3(hover.x, hover.y, hover.z)
            elseif IsDisabledControlJustPressed(0, 178) then
                if #placed > 0 then placed[#placed] = nil end
            elseif IsDisabledControlJustPressed(0, 191) then
                if #placed < 3 then
                    notify('Place at least 3 corners first.', 'error')
                else
                    active = false
                    lib.hideTextUI()
                    TriggerServerEvent('nexdev_businesses:server:addPoint', business, 'zone', {
                        points = placed,
                        thickness = thickness,
                    })
                    notify('Zone submitted.', 'success')
                    return
                end
            elseif IsDisabledControlJustPressed(0, 73) then
                active = false
                lib.hideTextUI()
                notify('Zone editing cancelled.', 'inform')
                return
            end

            Wait(0)
        end
        lib.hideTextUI()
    end)
end

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if active then
        active = false
        lib.hideTextUI()
    end
end)
