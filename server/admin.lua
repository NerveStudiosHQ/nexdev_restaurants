-- ============================================================================
-- Admin business editor — server side of /businessadmin.
--
-- Lets admins list every business, edit a shell's label / job binding /
-- society account, and delete a DB-created business outright — all in game,
-- without touching SQL by hand. Config-defined businesses (cfg.lua) are
-- listed read-only: their source of truth is the file, not the DB.
--
-- Creation still goes through the existing addPoint('business') path so the
-- validation + broadcast logic stays in one place.
-- ============================================================================

local db = require 'modules.db.main'
local Utils = require 'modules.utils.server'
local encode = json.encode

local function isAdmin(source)
    return IsPlayerAceAllowed(source, 'nexdev_businesses.admin')
        or IsPlayerAceAllowed(source, 'nex_businesses.admin') -- legacy ACE
        or IsPlayerAceAllowed(source, 'command')
end

-- Same check server/setup.lua uses for /createbusiness (local there, so
-- duplicated — the framework adapters make it cheap).
local function jobExistsInFramework(jobName)
    local core = Framework.getCore()
    if Framework.name == 'esx' then
        if core and core.Jobs and core.Jobs[jobName] then return true end
        local row = MySQL.single.await('SELECT 1 FROM jobs WHERE name = ? LIMIT 1', { jobName })
        return row ~= nil
    elseif Framework.name == 'qb' then
        if core and core.Shared and core.Shared.Jobs and core.Shared.Jobs[jobName] then return true end
        return false
    elseif Framework.name == 'qbox' then
        local ok, jobs = pcall(function() return exports.qbx_core:GetJobs() end)
        return ok and jobs and jobs[jobName] ~= nil or false
    end
    return true
end

-- Returns nil (not {}) when the caller isn't an admin so the client can
-- tell "no permission" apart from "no businesses yet".
lib.callback.register('nexdev_businesses:server:adminGetBusinesses', function(source)
    if not isAdmin(source) then return nil end

    local pointCounts = {}
    for _, row in pairs(db.getPoints() or {}) do
        if row.point_type ~= 'business' then
            pointCounts[row.business] = (pointCounts[row.business] or 0) + 1
        end
    end

    local itemCounts = {}
    local itemRows = db.GetBusinessItems()
    for i = 1, #itemRows do
        local b = itemRows[i].business
        itemCounts[b] = (itemCounts[b] or 0) + 1
    end

    local out = {}
    for key, cfg in pairs(Config.Businesses) do
        local job = cfg.Job or {}
        out[#out+1] = {
            key      = key,
            label    = job.businessName or job.label or key,
            jobName  = job.jobName,
            grade    = job.grade,
            society  = job.societyAccount,
            isConfig = cfg._businessDbId == nil,
            points   = pointCounts[key] or 0,
            items    = itemCounts[key] or 0,
            hasZone  = cfg.Zone ~= nil,
            hasManager = job.managerCoords ~= nil,
        }
    end
    table.sort(out, function(a, b) return a.key < b.key end)
    return out
end)

lib.callback.register('nexdev_businesses:server:adminUpdateBusiness', function(source, key, data)
    if not isAdmin(source) then return false, 'Not authorized' end

    local cfg = Config.Businesses[key]
    if not cfg then return false, 'Unknown business' end
    if not cfg._businessDbId then
        return false, 'This business is defined in cfg.lua — edit it there'
    end
    if type(data) ~= 'table' then return false, 'Invalid data' end

    local row = MySQL.single.await('SELECT data FROM business_points WHERE id = ?', { cfg._businessDbId })
    if not row then return false, 'Business row missing from DB' end
    local current = json.decode(row.data) or {}

    if type(data.label) == 'string' and data.label ~= '' then
        current.label = data.label:sub(1, 50)
    end

    if type(data.jobName) == 'string' and data.jobName ~= '' then
        -- Case preserved on purpose — see the sanitize('business') comment in
        -- server/setup.lua. Frameworks key jobs by the exact string.
        local jobName = data.jobName:gsub('[^%w_]', '')
        if jobName == '' then return false, 'Invalid job name' end
        if not jobExistsInFramework(jobName) then
            return false, ('Job "%s" doesn\'t exist in your framework'):format(jobName)
        end
        current.jobName = jobName
    end

    if data.grade ~= nil then
        local g = tonumber(data.grade)
        if g then
            g = math.floor(g)
            if g < 0 then g = 0 elseif g > 99 then g = 99 end
            current.grade = g
        else
            current.grade = nil
        end
    end

    if type(data.societyAccount) == 'string' and data.societyAccount ~= '' then
        local society = data.societyAccount:gsub('[^%w_-]', ''):gsub('^society_', '')
        if society ~= '' then current.societyAccount = society end
    end

    db.updatePointData(cfg._businessDbId, encode(current))

    -- Mirror into the live server config the same way Points.mergeRow shaped it.
    cfg.Job = cfg.Job or {}
    cfg.Job.jobName = current.jobName
    cfg.Job.label = current.label
    cfg.Job.businessName = current.label
    cfg.Job.grade = current.grade
    cfg.Job.societyAccount = current.societyAccount

    TriggerClientEvent('nexdev_businesses:client:businessUpdated', -1, key, {
        jobName        = current.jobName,
        label          = current.label,
        grade          = current.grade,
        societyAccount = current.societyAccount,
    })

    Utils.notify(source, 'success', 'Business updated')
    return true
end)

lib.callback.register('nexdev_businesses:server:adminDeleteBusiness', function(source, key)
    if not isAdmin(source) then return false, 'Not authorized' end

    local cfg = Config.Businesses[key]
    if not cfg then return false, 'Unknown business' end
    if not cfg._businessDbId then
        return false, 'This business is defined in cfg.lua — remove it there'
    end

    if teardownOfflineShop then teardownOfflineShop(key) end

    -- Broadcast pointRemoved per row FIRST so every client tears down zones,
    -- targets and props through the existing live-removal path, then drop the
    -- rows wholesale. In-memory pending orders for the business die with the
    -- broadcast; their DB rows are wiped below (customers were already
    -- notified/refunded by the normal cancel path if one was running).
    for _, row in pairs(db.getPoints() or {}) do
        if row.business == key and row.point_type ~= 'business' then
            Points.removeByDbId(key, row.point_type, row.id)
            TriggerClientEvent('nexdev_businesses:client:pointRemoved', -1, key, row.point_type, row.id)
        end
    end

    db.deleteBusinessPoints(key)
    db.deleteBusinessItems(key)
    db.deleteBusinessData(key)
    db.deleteBusinessOrders(key)
    db.clearShopStockBusiness(key)

    Config.Businesses[key] = nil
    TriggerClientEvent('nexdev_businesses:client:businessRemoved', -1, key)

    Utils.notify(source, 'success', ('Business "%s" deleted'):format(key))
    return true
end)
