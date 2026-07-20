-- ============================================================================
-- Point line visualization.
--
-- While a points list / crafting-station picker is on screen in the React
-- UI, the UI streams the world positions it is showing through the
-- `setLineTargets` NUI callback. We draw a per-frame 3D line from the player
-- to every target so the boss can see exactly which crafting area / station
-- / stash each row refers to — the highlighted (hovered/selected) one gets a
-- bright line and a floating marker.
--
-- Coords come from the same server payloads the UI renders (listPoints /
-- listPrepStations), so trusting them for drawing is harmless — this is
-- purely cosmetic and never fed back to the server.
-- ============================================================================

local targets = nil
local drawing = false

local function startDrawing()
    if drawing then return end
    drawing = true
    CreateThread(function()
        while targets do
            local ped = cache.ped or PlayerPedId()
            local pc = GetEntityCoords(ped)
            for i = 1, #targets do
                local t = targets[i]
                if t.active then
                    DrawLine(pc.x, pc.y, pc.z + 0.25, t.x, t.y, t.z + 0.05, 255, 255, 255, 240)
                    -- Rotating chevron above the highlighted point.
                    DrawMarker(2, t.x, t.y, t.z + 0.55, 0.0, 0.0, 0.0, 0.0, 180.0, 0.0,
                        0.25, 0.25, 0.25, 255, 255, 255, 210, false, true, 2, true, nil, nil, false)
                else
                    DrawLine(pc.x, pc.y, pc.z + 0.25, t.x, t.y, t.z + 0.05, 168, 130, 255, 120)
                end
            end
            Wait(0)
        end
        drawing = false
    end)
end

-- Global so the manager / setup / admin close callbacks can hard-clear the
-- lines even if the React side missed its unmount cleanup.
function rb_clearLineTargets()
    targets = nil
end

RegisterNUICallback('setLineTargets', function(data, cb)
    cb({})

    local pts = data and data.points
    if type(pts) ~= 'table' or #pts == 0 then
        targets = nil
        return
    end

    local clean = {}
    for i = 1, #pts do
        local p = pts[i]
        local x, y, z = tonumber(p and p.x), tonumber(p and p.y), tonumber(p and p.z)
        if x and y and z then
            clean[#clean+1] = { x = x, y = y, z = z, active = p.active == true }
        end
    end

    targets = #clean > 0 and clean or nil
    if targets then startDrawing() end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    targets = nil
end)
