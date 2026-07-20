-- Station / crafting / tray world indicators.
--
-- Visibility is gated on `inside == business AND isJob` — non-employees and
-- off-duty players see nothing, even if they walk into the business zone.
-- Off-duty / wrong-job players see nothing, period; this is intentional so
-- you don't get random civilians spotting markers above a rival shop's
-- prep stations.

local DrawMarker = DrawMarker
local GetEntityCoords = GetEntityCoords
local CreateThread = CreateThread
local Wait = Wait

-- Render distance (m). Stations farther than this skip the DrawMarker call so
-- a busy multi-station business doesn't spam markers across the whole map.
local RENDER_DIST = 25.0

-- Marker tuning. Downward-pointing 3D arrow that bobs and faces the camera
-- so it reads as an indicator regardless of player angle. Z offset lifts it
-- a bit above the station coord so it sits above the prop, not inside it.
local MARKER_TYPE = 2
local MARKER_SCALE = 0.30
local MARKER_Z_OFFSET = 0.50
local MARKER_ALPHA = 160

-- Per-kind color so employees can tell at a glance which prep spot is which.
local COLORS = {
    station  = { 255, 160, 0   }, -- cooking station — orange
    crafting = { 0,   160, 255 }, -- prep / crafting — blue
    tray     = { 220, 220, 220 }, -- tray            — light gray
}

local function drawList(list, color, pCoords)
    if not list then return end
    for i = 1, #list do
        local p = list[i]
        local c = p and p.coords
        if c then
            local d = #(pCoords - c)
            if d < RENDER_DIST then
                DrawMarker(
                    MARKER_TYPE,
                    c.x, c.y, c.z + MARKER_Z_OFFSET,
                    0.0, 0.0, 0.0,
                    0.0, 180.0, 0.0,
                    MARKER_SCALE, MARKER_SCALE, MARKER_SCALE,
                    color[1], color[2], color[3], MARKER_ALPHA,
                    true,   -- bobUpAndDown
                    true,   -- faceCamera
                    2,
                    false,  -- rotate
                    nil, nil,
                    false   -- drawOnEnts
                )
            end
        end
    end
end

CreateThread(function()
    while true do
        local sleep = 1000

        if Config.StationIndicators ~= false and inside and isJob then
            local b = Config.Businesses[inside]
            if b then
                sleep = 0
                local pCoords = GetEntityCoords(cache.ped)
                drawList(b.Stations, COLORS.station,  pCoords)
                drawList(b.Crafting, COLORS.crafting, pCoords)
                drawList(b.Trays,    COLORS.tray,     pCoords)
            end
        end

        Wait(sleep)
    end
end)
