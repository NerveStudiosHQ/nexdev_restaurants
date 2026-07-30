-- Shared helper for boss-placed business points.
-- Loaded as the first entry in client_scripts and server_scripts so the
-- global is set in each context before anything consumes it.

Points = Points or {}

-- Stable suffix for stash / station / crafting / tray IDs.
-- DB-defined points use 'db<id>' so deleting/reordering doesn't reuse IDs
-- and clobber inventory. Config-defined points keep their array index.
function Points.suffix(point, i)
    if type(point) == 'table' and point._dbId then
        return ('db%s'):format(point._dbId)
    end
    return tostring(i)
end

-- Merges a single DB row into Config.Businesses[businessKey] so the existing
-- registration loops on both client and server see it as if it were configured.
function Points.mergeRow(businessKey, pointType, dbId, data)
    -- Admin-created business shell. Has to run BEFORE the existence check
    -- below since the whole point is that this business doesn't exist yet.
    -- Skip if a config-defined business with the same key already exists, to
    -- avoid a malicious / stale DB row clobbering shipped config.
    if pointType == 'business' then
        if Config and Config.Businesses and Config.Businesses[businessKey] then
            return false
        end
        Config.Businesses = Config.Businesses or {}
        Config.Businesses[businessKey] = {
            Job = {
                jobName = data.jobName,
                grade = data.grade,
                label = data.label,
                businessName = data.label,
                societyAccount = data.societyAccount,
            },
            -- Sensible defaults so the manager menu doesn't crash before the
            -- boss has had a chance to customize. Editable via /setupbusiness
            -- → "Set Menu Types".
            MenuTypes = data.menuTypes or { main = 10, side = 4, dessert = 4, drink = 4 },
            _businessDbId = dbId,
        }
        return true
    end

    local b = Config and Config.Businesses and Config.Businesses[businessKey]
    if not b then return false end

    if type(data) == 'table' then
        data._dbId = dbId
    end

    if pointType == 'station' then
        b.Stations = b.Stations or {}
        b.Stations[#b.Stations+1] = data
    elseif pointType == 'stash' then
        b.Stashes = b.Stashes or {}
        b.Stashes[#b.Stashes+1] = data
    elseif pointType == 'crafting' then
        b.Crafting = b.Crafting or {}
        b.Crafting[#b.Crafting+1] = data
    elseif pointType == 'tray' then
        b.Trays = b.Trays or {}
        b.Trays[#b.Trays+1] = data
    elseif pointType == 'register' then
        b.Registers = b.Registers or {}
        b.Registers[#b.Registers+1] = data
    elseif pointType == 'orderPoint' then
        b.OrderPoints = b.OrderPoints or {}
        b.OrderPoints[#b.OrderPoints+1] = data
    elseif pointType == 'viewOrders' then
        b.ViewOrders = b.ViewOrders or {}
        b.ViewOrders[#b.ViewOrders+1] = data
    elseif pointType == 'chair' then
        b.Chairs = b.Chairs or {}
        b.Chairs[#b.Chairs+1] = data
    elseif pointType == 'manager' then
        if b.Job then
            -- Preserve the config-defined original on first override so we can
            -- fall back to it if the boss later deletes their custom spot.
            if not b.Job._managerDbId and b.Job._origManagerCoords == nil then
                b.Job._origManagerCoords = b.Job.managerCoords or false
            end
            b.Job.managerCoords = data
            b.Job._managerDbId = dbId
        end
    elseif pointType == 'zone' then
        -- Zone is a singleton per business, like manager. Preserve the original
        -- on first override so we can fall back to it if the boss deletes theirs.
        if b._zoneDbId == nil and b._origZone == nil then
            b._origZone = b.Zone or false
        end
        b.Zone = { points = data.points, thickness = data.thickness }
        b._zoneDbId = dbId
    elseif pointType == 'offlineshop' then
        -- Singleton per business, mirrored into b.shop in the shape that
        -- offlineShop.lua / client business.lua already consume. `disabled`
        -- is the boss's master switch (defaults to enabled).
        if b._shopDbId == nil and b._origShop == nil then
            b._origShop = b.shop or false
        end
        b.shop = {
            shopCoords = data.coords,
            model = data.model,
            scenario = data.scenario,
            shopLabel = data.label,
            shopSlots = data.slots,
            shopWeight = data.weight,
            distance = data.distance or 1.5,
            disabled = data.enabled == false,
        }
        b._shopDbId = dbId
    else
        return false
    end

    return true
end

-- Replaces the data of an existing DB-stored point in place. Used by the
-- live-edit flow so editing label / radius / etc. doesn't shift the array
-- index (which would invalidate ox_inventory IDs that use Points.suffix).
-- Singletons (manager, zone) are special-cased because they aren't stored
-- in an indexed list.
function Points.replaceRow(businessKey, pointType, dbId, data)
    local b = Config and Config.Businesses and Config.Businesses[businessKey]
    if not b then return false end

    if type(data) == 'table' then
        data._dbId = dbId
    end

    if pointType == 'manager' then
        if b.Job and b.Job._managerDbId == dbId then
            b.Job.managerCoords = data
            return true
        end
        return false
    end

    if pointType == 'zone' then
        if b._zoneDbId == dbId then
            b.Zone = { points = data.points, thickness = data.thickness }
            return true
        end
        return false
    end

    if pointType == 'offlineshop' then
        if b._shopDbId == dbId then
            b.shop = {
                shopCoords = data.coords,
                model = data.model,
                scenario = data.scenario,
                shopLabel = data.label,
                shopSlots = data.slots,
                shopWeight = data.weight,
                distance = data.distance or 1.5,
                disabled = data.enabled == false,
            }
            return true
        end
        return false
    end

    local list
    if pointType == 'station' then list = b.Stations
    elseif pointType == 'stash' then list = b.Stashes
    elseif pointType == 'crafting' then list = b.Crafting
    elseif pointType == 'tray' then list = b.Trays
    elseif pointType == 'register' then list = b.Registers
    elseif pointType == 'orderPoint' then list = b.OrderPoints
    elseif pointType == 'viewOrders' then list = b.ViewOrders
    elseif pointType == 'chair' then list = b.Chairs
    end

    if not list then return false end

    for i = 1, #list do
        local entry = list[i]
        if type(entry) == 'table' and entry._dbId == dbId then
            list[i] = data
            return true, i
        end
    end

    return false
end

-- Find the array index of a point by its DB id within the right list.
-- Returns nil if not found. Used when removing live.
function Points.findIndexByDbId(businessKey, pointType, dbId)
    local b = Config and Config.Businesses and Config.Businesses[businessKey]
    if not b then return nil end

    local list
    if pointType == 'station' then list = b.Stations
    elseif pointType == 'stash' then list = b.Stashes
    elseif pointType == 'crafting' then list = b.Crafting
    elseif pointType == 'tray' then list = b.Trays
    elseif pointType == 'register' then list = b.Registers
    elseif pointType == 'orderPoint' then list = b.OrderPoints
    elseif pointType == 'viewOrders' then list = b.ViewOrders
    elseif pointType == 'chair' then list = b.Chairs
    end

    if not list then return nil end

    for i = 1, #list do
        local entry = list[i]
        if type(entry) == 'table' and entry._dbId == dbId then
            return i
        end
    end

    return nil
end

-- FiveM vec3/vec4 don't survive json.encode as-is; convert to plain tables
-- before persisting and convert back on read. We keep this purely in memory
-- as vec3/vec4 (so existing code that calls coords.x etc. keeps working) and
-- only flatten at the JSON boundary.
function Points.serialize(point)
    if type(point) ~= 'table' then return point end
    local out = {}
    for k, v in pairs(point) do
        if k == '_dbId' or k == '_managerDbId' or k == '_zoneDbId' or k == '_origZone' then
            -- transient runtime markers — never persist
        elseif type(v) == 'vector3' then
            out[k] = { x = v.x, y = v.y, z = v.z }
        elseif type(v) == 'vector4' then
            out[k] = { x = v.x, y = v.y, z = v.z, w = v.w }
        elseif type(v) == 'table' and #v > 0 and (type(v[1]) == 'vector3' or type(v[1]) == 'vector4') then
            -- Array of vectors (e.g., zone polygon corners) — flatten each.
            local arr = {}
            for i = 1, #v do
                local p = v[i]
                if type(p) == 'vector4' then
                    arr[i] = { x = p.x, y = p.y, z = p.z, w = p.w }
                else
                    arr[i] = { x = p.x, y = p.y, z = p.z }
                end
            end
            out[k] = arr
        else
            out[k] = v
        end
    end
    return out
end

function Points.revive(point)
    if type(point) ~= 'table' then return point end
    if type(point.coords) == 'table' and point.coords.x and point.coords.y and point.coords.z then
        if point.coords.w then
            point.coords = vec4(point.coords.x, point.coords.y, point.coords.z, point.coords.w)
        else
            point.coords = vec3(point.coords.x, point.coords.y, point.coords.z)
        end
    end
    if type(point.pos) == 'table' and point.pos.x and point.pos.y and point.pos.z and point.pos.w then
        point.pos = vec4(point.pos.x, point.pos.y, point.pos.z, point.pos.w)
    end
    -- Zone polygon corners: array of {x,y,z} → array of vec3
    if type(point.points) == 'table' and #point.points > 0 then
        for i = 1, #point.points do
            local p = point.points[i]
            if type(p) == 'table' and p.x and p.y and p.z and not p.w then
                point.points[i] = vec3(p.x, p.y, p.z)
            end
        end
    end
    return point
end

-- Pulls a point out of its list by DB id. Used when removing live.
function Points.removeByDbId(businessKey, pointType, dbId)
    local b = Config and Config.Businesses and Config.Businesses[businessKey]
    if not b then return nil end

    if pointType == 'manager' then
        if b.Job and b.Job._managerDbId == dbId then
            local prev = b.Job.managerCoords
            -- Restore the preserved config original (or nil if there wasn't one).
            local restored = b.Job._origManagerCoords
            if restored == false then restored = nil end
            b.Job.managerCoords = restored
            b.Job._managerDbId = nil
            b.Job._origManagerCoords = nil
            return prev
        end
        return nil
    end

    if pointType == 'zone' then
        if b._zoneDbId == dbId then
            local prev = b.Zone
            local restored = b._origZone
            if restored == false then restored = nil end
            b.Zone = restored
            b._zoneDbId = nil
            b._origZone = nil
            return prev
        end
        return nil
    end

    if pointType == 'offlineshop' then
        if b._shopDbId == dbId then
            local prev = b.shop
            local restored = b._origShop
            if restored == false then restored = nil end
            b.shop = restored
            b._shopDbId = nil
            b._origShop = nil
            return prev
        end
        return nil
    end

    local idx = Points.findIndexByDbId(businessKey, pointType, dbId)
    if not idx then return nil end

    local list
    if pointType == 'station' then list = b.Stations
    elseif pointType == 'stash' then list = b.Stashes
    elseif pointType == 'crafting' then list = b.Crafting
    elseif pointType == 'tray' then list = b.Trays
    elseif pointType == 'register' then list = b.Registers
    elseif pointType == 'orderPoint' then list = b.OrderPoints
    elseif pointType == 'viewOrders' then list = b.ViewOrders
    elseif pointType == 'chair' then list = b.Chairs
    end

    if not list then return nil end

    local removed = list[idx]
    table.remove(list, idx)
    return removed
end

return Points
