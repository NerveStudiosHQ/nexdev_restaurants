-- ============================================================================
-- Business zone creator — a poly-only port of ox_lib's built-in zone creator
-- (resource/zoneCreator/client.lua, © Linden, LGPL-3.0), with the save step
-- redirected into nexdev_businesses' addPoint('zone') event instead of
-- ox_lib's file dump. ox_lib exposes no export for its creator, hence the
-- port — the controls and visuals are identical to /zone poly:
--
--   WASD             move the active point (grid or camera aligned)
--   R / F            raise / lower the working Z
--   Scroll           change step size
--   Shift + Scroll   change wall height
--   Space            drop the active point as a corner
--   Backspace        pick the last corner back up
--   G                cycle display mode (basic / walls / axes / full)
--   C                toggle grid vs camera-aligned movement
--   X                toggle controls (free the mouse for the camera)
--   ENTER            save (3+ corners)
--   ESC              cancel
--
-- Exposes rb_setupRunZoneEditor(business, height) — called by setup_ui.lua.
-- ============================================================================

local creatorActive = false
local controlsActive = false
local step, xCoord, yCoord, zCoord, height
local steps = {{0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25, 50, 100}, {0.25, 0.5, 1, 2.5, 5, 15, 30, 45, 60, 90, 180}}
local points = {}
local displayModes = {'basic', 'walls', 'axes', 'full'}
local displayMode = 2
local minCheck = steps[1][1] / 2
local alignMovementWithCamera = false

local function notify(msg, ntype)
    lib.notify({ type = ntype or 'inform', description = msg })
end

local function firstToUpper(str)
    return (str:gsub('^%l', string.upper))
end

local function updateText()
    local text = {
        '------ Creating Business Zone ------  \n',
        ('Step size [Scroll]: %sm  \n'):format(steps[1][step]),
        ('X coord [A/D]: %s  \n'):format(xCoord),
        ('Y coord [W/S]: %s  \n'):format(yCoord),
        ('Z coord [R/F]: %s  \n'):format(zCoord),
        ('Height [Shift + Scroll]: %s  \n'):format(height),
        ('Corners placed: %s (3 minimum)  \n'):format(#points),
        ('Cycle display mode [G]: %s  \n'):format(firstToUpper(displayModes[displayMode])),
        ('Toggle Axis mode [C]: %s  \n'):format(alignMovementWithCamera and 'Camera' or 'Grid'),
        'Create new point - [Space]  \n',
        'Edit last point - [Backspace]  \n',
        'Toggle controls - [X]  \n',
        'Save - [Enter]  \n',
        'Cancel - [Esc]',
    }

    lib.showTextUI(table.concat(text))
end

local function round(number)
    return number >= 0 and math.floor(number + 0.5) or math.ceil(number - 0.5)
end

local function drawRectangle(rec)
    DrawPoly(rec[1].x, rec[1].y, rec[1].z, rec[2].x, rec[2].y, rec[2].z, rec[3].x, rec[3].y, rec[3].z, 255, 42, 24, 100)
    DrawPoly(rec[2].x, rec[2].y, rec[2].z, rec[1].x, rec[1].y, rec[1].z, rec[3].x, rec[3].y, rec[3].z, 255, 42, 24, 100)
    DrawPoly(rec[1].x, rec[1].y, rec[1].z, rec[4].x, rec[4].y, rec[4].z, rec[3].x, rec[3].y, rec[3].z, 255, 42, 24, 100)
    DrawPoly(rec[4].x, rec[4].y, rec[4].z, rec[1].x, rec[1].y, rec[1].z, rec[3].x, rec[3].y, rec[3].z, 255, 42, 24, 100)
end

local function drawLines()
    local thickness = vec(0, 0, height / 2)
    local activeA, activeB = vec(xCoord, yCoord, zCoord) + thickness, vec(xCoord, yCoord, zCoord) - thickness

    DrawLine(activeA.x, activeA.y, activeA.z, activeB.x, activeB.y, activeB.z, 255, 42, 24, 225)

    for i = 1, #points do
        points[i] = vec(points[i].x, points[i].y, zCoord)
        local a = points[i] + thickness
        local b = points[i] - thickness
        local c = (points[i + 1] and vec(points[i + 1].x, points[i + 1].y, zCoord) or points[1]) + thickness
        local d = (points[i + 1] and vec(points[i + 1].x, points[i + 1].y, zCoord) or points[1]) - thickness
        local e = points[i]
        local f = (points[i + 1] and vec(points[i + 1].x, points[i + 1].y, zCoord) or points[1])

        if i == #points then
            DrawLine(a.x, a.y, a.z, b.x, b.y, b.z, 255, 42, 24, 225)
            DrawLine(activeA.x, activeA.y, activeA.z, c.x, c.y, c.z, 255, 42, 24, 225)
            DrawLine(activeB.x, activeB.y, activeB.z, d.x, d.y, d.z, 255, 42, 24, 225)
            DrawLine(a.x, a.y, a.z, activeA.x, activeA.y, activeA.z, 255, 42, 24, 225)
            DrawLine(b.x, b.y, b.z, activeB.x, activeB.y, activeB.z, 255, 42, 24, 225)
            DrawLine(xCoord, yCoord, zCoord, f.x, f.y, f.z, 255, 42, 24, 225)
            DrawLine(e.x, e.y, e.z, xCoord, yCoord, zCoord, 255, 42, 24, 225)
        else
            DrawLine(a.x, a.y, a.z, b.x, b.y, b.z, 255, 42, 24, 225)
            DrawLine(a.x, a.y, a.z, c.x, c.y, c.z, 255, 42, 24, 225)
            DrawLine(b.x, b.y, b.z, d.x, d.y, d.z, 255, 42, 24, 225)
            DrawLine(e.x, e.y, e.z, f.x, f.y, f.z, 255, 42, 24, 225)
        end

        if displayMode == 2 or displayMode == 4 then
            if i == #points then
                drawRectangle({a, b, activeB, activeA})
                drawRectangle({activeA, activeB, d, c})
            else
                drawRectangle({a, b, d, c})
            end
        end
    end
end

local function getRelativePos(origin, point, theta)
    if theta == 0.0 then return point.x, point.y end
    local p = point - origin
    local pX, pY = p.x, p.y
    theta = math.rad(theta)
    local cosTheta = math.cos(theta)
    local sinTheta = math.sin(theta)
    local x = math.floor(((pX * cosTheta - pY * sinTheta) + origin.x) * 100 + 0.0) / 100
    local y = math.floor(((pX * sinTheta + pY * cosTheta) + origin.y) * 100 + 0.0) / 100
    return x, y
end

-- Finish: hand the polygon to the existing server path. Returns false when
-- the polygon isn't valid yet so the loop keeps running.
local function saveZone(business)
    -- The active point becomes the final corner, exactly like ox_lib.
    local final = {}
    for i = 1, #points do
        final[i] = vec3(points[i].x, points[i].y, zCoord)
    end
    final[#final + 1] = vec3(xCoord, yCoord, zCoord)

    if #final < 3 then
        notify('Place at least 3 corners first (Space).', 'error')
        return false
    end

    TriggerServerEvent('nexdev_businesses:server:addPoint', business, 'zone', {
        points = final,
        thickness = height,
    })
    notify('Zone submitted.', 'success')
    return true
end

function rb_setupRunZoneEditor(business, initialHeight)
    if creatorActive then
        return notify('Zone creator already running.', 'error')
    end
    if not business then return end

    creatorActive = true
    controlsActive = true

    step = 5
    local coords = GetEntityCoords(cache.ped or PlayerPedId())
    xCoord = round(coords.x) + 0.0
    yCoord = round(coords.y) + 0.0
    zCoord = round(coords.z) + 0.0
    height = tonumber(initialHeight) or 12.0
    points = {}

    updateText()

    CreateThread(function()
        while creatorActive do
            Wait(0)

            if IsDisabledControlJustReleased(0, 73) then -- x
                controlsActive = not controlsActive
            end

            if displayMode == 3 or displayMode == 4 then
                if alignMovementWithCamera then
                    local rightX, rightY = getRelativePos(vec2(xCoord, yCoord), vec2(xCoord + 2, yCoord), GetGameplayCamRot(2).z)
                    local forwardX, forwardY = getRelativePos(vec2(xCoord, yCoord), vec2(xCoord, yCoord + 2), GetGameplayCamRot(2).z)

                    DrawLine(xCoord, yCoord, zCoord, rightX, rightY or 0, zCoord, 0, 255, 0, 225)
                    DrawLine(xCoord, yCoord, zCoord, forwardX, forwardY or 0, zCoord, 0, 255, 0, 225)
                end

                DrawLine(xCoord, yCoord, zCoord, xCoord + 2, yCoord, zCoord, 0, 0, 255, 225)
                DrawLine(xCoord, yCoord, zCoord, xCoord, yCoord + 2, zCoord, 0, 0, 255, 225)
                DrawLine(xCoord, yCoord, zCoord, xCoord, yCoord, zCoord + 2, 0, 0, 255, 225)
            end

            drawLines()

            if controlsActive then
                DisableAllControlActions(0)
                EnableControlAction(0, 1, true)   -- look lr
                EnableControlAction(0, 2, true)   -- look ud
                EnableControlAction(0, 245, true) -- chat

                local change = false
                local lStep = steps[1][step]

                if IsDisabledControlJustReleased(0, 17) then -- scroll up
                    if IsDisabledControlPressed(0, 21) then -- shift held down
                        change = true
                        height += lStep
                    elseif step < 11 then
                        change = true
                        step += 1
                    end
                elseif IsDisabledControlJustReleased(0, 16) then -- scroll down
                    if IsDisabledControlPressed(0, 21) then -- shift held down
                        change = true

                        if height - lStep > lStep then
                            height -= lStep
                        elseif height - lStep > 0 then
                            height = lStep
                        end
                    elseif step > 1 then
                        change = true
                        step -= 1
                    end
                elseif IsDisabledControlJustReleased(0, 32) then -- w
                    change = true

                    if alignMovementWithCamera then
                        local newX, newY = getRelativePos(vec2(xCoord, yCoord), vec2(xCoord, yCoord + lStep), GetGameplayCamRot(2).z)
                        if math.abs(newX) < minCheck then newX = 0.0 end
                        if math.abs(newY or 0) < minCheck then newY = 0.0 end
                        xCoord = newX
                        yCoord = newY
                    else
                        local newValue = yCoord + lStep
                        if math.abs(newValue) < minCheck then newValue = 0.0 end
                        yCoord = newValue
                    end
                elseif IsDisabledControlJustReleased(0, 33) then -- s
                    change = true

                    if alignMovementWithCamera then
                        local newX, newY = getRelativePos(vec2(xCoord, yCoord), vec2(xCoord, yCoord - lStep), GetGameplayCamRot(2).z)
                        if math.abs(newX) < minCheck then newX = 0.0 end
                        if math.abs(newY or 0) < minCheck then newY = 0.0 end
                        xCoord = newX
                        yCoord = newY
                    else
                        local newValue = yCoord - lStep
                        if math.abs(newValue) < minCheck then newValue = 0.0 end
                        yCoord = newValue
                    end
                elseif IsDisabledControlJustReleased(0, 35) then -- d
                    change = true

                    if alignMovementWithCamera then
                        local newX, newY = getRelativePos(vec2(xCoord, yCoord), vec2(xCoord + lStep, yCoord), GetGameplayCamRot(2).z)
                        if math.abs(newX) < minCheck then newX = 0.0 end
                        if math.abs(newY or 0) < minCheck then newY = 0.0 end
                        xCoord = newX
                        yCoord = newY
                    else
                        local newValue = xCoord + lStep
                        if math.abs(newValue) < minCheck then newValue = 0.0 end
                        xCoord = newValue
                    end
                elseif IsDisabledControlJustReleased(0, 34) then -- a
                    change = true

                    if alignMovementWithCamera then
                        local newX, newY = getRelativePos(vec2(xCoord, yCoord), vec2(xCoord - lStep, yCoord), GetGameplayCamRot(2).z)
                        if math.abs(newX) < minCheck then newX = 0.0 end
                        if math.abs(newY or 0) < minCheck then newY = 0.0 end
                        xCoord = newX
                        yCoord = newY
                    else
                        local newValue = xCoord - lStep
                        if math.abs(newValue) < minCheck then newValue = 0.0 end
                        xCoord = newValue
                    end
                elseif IsDisabledControlJustReleased(0, 45) then -- r
                    change = true
                    local newValue = zCoord + lStep
                    if math.abs(newValue) < minCheck then newValue = 0.0 end
                    zCoord = newValue
                elseif IsDisabledControlJustReleased(0, 23) then -- f
                    change = true
                    local newValue = zCoord - lStep
                    if math.abs(newValue) < minCheck then newValue = 0.0 end
                    zCoord = newValue
                elseif IsDisabledControlJustReleased(0, 47) then -- g
                    change = true

                    if displayMode == #displayModes then
                        displayMode = 1
                    else
                        displayMode += 1
                    end
                elseif IsDisabledControlJustReleased(0, 26) then -- c
                    change = true
                    alignMovementWithCamera = not alignMovementWithCamera
                elseif IsDisabledControlJustReleased(0, 22) then -- space
                    change = true
                    points[#points + 1] = vec2(xCoord, yCoord)

                    coords = GetEntityCoords(cache.ped or PlayerPedId())
                    xCoord = round(coords.x) + 0.0
                    yCoord = round(coords.y) + 0.0
                elseif IsDisabledControlJustReleased(0, 201) then -- enter
                    if saveZone(business) then
                        creatorActive = false
                        controlsActive = false
                        lib.hideTextUI()
                        return
                    end
                elseif IsDisabledControlJustReleased(0, 194) then -- backspace
                    change = true

                    if #points > 0 then
                        xCoord = points[#points].x
                        yCoord = points[#points].y
                        points[#points] = nil
                    end
                elseif IsDisabledControlJustReleased(0, 200) then -- esc
                    SetPauseMenuActive(false)
                    creatorActive = false
                    controlsActive = false
                    lib.hideTextUI()
                    notify('Zone editing cancelled.', 'inform')
                    return
                end

                if change then
                    updateText()
                end
            end
        end

        lib.hideTextUI()
    end)
end

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if creatorActive then
        creatorActive = false
        lib.hideTextUI()
    end
end)
