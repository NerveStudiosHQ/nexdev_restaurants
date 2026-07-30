-- Server side of the boss-driven business setup.
-- Handles INSERT/DELETE of business_points rows and live registration
-- with ox_inventory + broadcasting to clients.

local db = require 'modules.db.main'
local Utils = require 'modules.utils.server'

local inv = exports.ox_inventory
local encode = json.encode

-- Allowed point types and which can be deleted in v1. Stations and registers
-- are add-only because items / pending bills reference them by array index;
-- deleting would shift indexes and corrupt that state.
local ADDABLE = {
    station = true,
    stash = true,
    crafting = true,
    tray = true,
    register = true,
    orderPoint = true,
    viewOrders = true,
    chair = true,
    manager = true,
    zone = true,
    business = true,
    offlineshop = true,
}

local DELETABLE = {
    stash = true,
    crafting = true,
    tray = true,
    chair = true,
    manager = true,
    zone = true,
    station = true,
    register = true,
    orderPoint = true,
    viewOrders = true,
    offlineshop = true,
}

-- Point types that the boss can edit live via /setupbusiness → "List My Points".
-- Chairs are intentionally excluded because their only field is the seat
-- vector; editing means re-placing, which is the existing pickChair flow.
-- Business shells are excluded because changing the job binding mid-life
-- would orphan everything keyed on the old job.
local EDITABLE = {
    station = true,
    stash = true,
    crafting = true,
    tray = true,
    register = true,
    orderPoint = true,
    viewOrders = true,
    manager = true,
    zone = true,
    offlineshop = true,
}

-- Admin permission is ONLY consulted by /createbusiness. Configuring an
-- existing business (zone, stations, stashes, etc.) is strictly gated by
-- the matching ESX job + manager grade — admins do not bypass.
local function isAdmin(source)
    return IsPlayerAceAllowed(source, 'nexdev_restaurants.admin') or IsPlayerAceAllowed(source, 'command')
end

-- The user manages their own jobs / grades via their own job manager script
-- (esx_jobsmanager, qb-jobs, etc). /createbusiness just LINKS an existing
-- framework job to a business shell — it does not create or modify the
-- framework's job tables. We validate only that the job exists; the boss
-- grade is auto-resolved at runtime via Utils.getRequiredGrade so admins
-- don't have to know it ahead of time.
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

local function isBoss(source, business)
    if not business then return false end
    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Job or not cfg.Job.jobName then return false end

    -- Pull the actual top grade from ESX rather than trusting the value
    -- that was typed at /createbusiness time. cfg.Job.grade is only used
    -- as a last-resort fallback (e.g., framework export missing).
    return Utils.isBusinessBoss(source, cfg.Job.jobName, cfg.Job.grade)
end

-- Server-validated picker source. Admins see every business; everyone else
-- sees only those they have the manager grade for. Used by the client setup
-- menu so a boss can pick which business to configure when not standing in
-- one (no zone yet, etc.).
-- Dumps the full authorization picture for one player so you can SEE why
-- isBoss is failing. Prints what's in Config.Businesses, what the nex framework
-- thinks the player's groups are, what ESX reports directly, what the
-- top grade is for each business's job, and whether the player meets it.
local function diagnose(source, prefix)
    prefix = prefix or '[nexdev_restaurants][diag]'

    local groups = exports[GetCurrentResourceName()]:getGroups(source) or {}
    local groupKeys = 0
    for _ in pairs(groups) do groupKeys = groupKeys + 1 end

    print(('%s src=%s'):format(prefix, tostring(source)))

    print(('  framework: %s'):format(tostring(Framework.name)))

    if groupKeys == 0 then
        print("  Player.Groups (adapter view): EMPTY")
        print("  → the framework adapter has not populated this player. Either the")
        print("    framework lifecycle hooks did not fire, or a different framework")
        print("    is loaded than the adapter expects.")
    else
        print("  Player.Groups (adapter view):")
        for k, v in pairs(groups) do
            print(('    %q = %s (%s)'):format(k, tostring(v), type(v)))
        end
    end

    -- Direct framework view (bypasses the adapter cache).
    local core = Framework.getCore()
    if not core then
        print(('  %s direct: core export unreachable.'):format(tostring(Framework.name)))
    elseif Framework.name == 'esx' then
        local xP = core.GetPlayerFromId(source)
        if xP and xP.job then
            print(('  ESX direct: job.name=%q job.grade=%s'):format(
                tostring(xP.job.name), tostring(xP.job.grade)))
        else
            print('  ESX direct: GetPlayerFromId returned nil — player not in ESX.')
        end
    elseif Framework.name == 'qb' then
        local p = core.Functions.GetPlayer(source)
        if p and p.PlayerData and p.PlayerData.job then
            print(('  QB direct: job.name=%q job.grade.level=%s'):format(
                tostring(p.PlayerData.job.name),
                tostring(p.PlayerData.job.grade and p.PlayerData.job.grade.level)))
        else
            print('  QB direct: GetPlayer returned nil — player not loaded in QBCore.')
        end
    elseif Framework.name == 'qbox' then
        local p = exports.qbx_core:GetPlayer(source)
        if p and p.PlayerData and p.PlayerData.job then
            print(('  QBox direct: job.name=%q job.grade.level=%s'):format(
                tostring(p.PlayerData.job.name),
                tostring(p.PlayerData.job.grade and p.PlayerData.job.grade.level)))
        else
            print('  QBox direct: GetPlayer returned nil — player not loaded in qbx_core.')
        end
    end

    -- Config.Businesses snapshot
    local count = 0
    for _ in pairs(Config.Businesses) do count = count + 1 end
    print(('  Config.Businesses count: %s'):format(count))
    for k, cfg in pairs(Config.Businesses) do
        local j = cfg.Job or {}
        local maxGrade = j.jobName and Utils.getRequiredGrade(j.jobName) or nil
        local playerGrade = j.jobName and groups[j.jobName] or nil
        local pass = (maxGrade and playerGrade and playerGrade >= maxGrade) and 'PASS' or 'FAIL'
        print(('    [%s] jobName=%q storedGrade=%s topGrade=%s playerGrade=%s → %s'):format(
            k, tostring(j.jobName), tostring(j.grade), tostring(maxGrade), tostring(playerGrade), pass))
    end
end

-- Live boss check used by the client setJobs() to drive isManager. Resolves
-- the top grade of the bound job from ESX so the client doesn't have to
-- know any "magic grade number".
lib.callback.register('nexdev_restaurants:server:checkBoss', function(source, business)
    local ok = isBoss(source, business)
    if not ok then
        diagnose(source, ('[nexdev_restaurants][checkBoss FAIL] business=%s'):format(tostring(business)))
    end
    return ok
end)

-- One-shot employment lookup the client uses to set both `isJob` (any
-- grade for this business's job) and `isManager` (top grade) on zone
-- enter. Server-side check goes through Utils.hasJob / Utils.isBusinessBoss
-- which both fall back to a direct ESX lookup if the nex framework's cache
-- isn't populated for this player. Returns: hasJob, isBoss.
lib.callback.register('nexdev_restaurants:server:getEmploymentStatus', function(source, business)
    if not business then return false, false end
    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Job or not cfg.Job.jobName then return false, false end

    local jobName = cfg.Job.jobName
    local hasJobAny = Utils.hasJob(source, jobName) and true or false
    local isBossOf = Utils.isBusinessBoss(source, jobName, cfg.Job.grade) and true or false
    return hasJobAny, isBossOf
end)

lib.callback.register('nexdev_restaurants:server:listManageable', function(source)
    local list = {}
    for k, cfg in pairs(Config.Businesses) do
        if cfg.Job and cfg.Job.jobName
           and Utils.isBusinessBoss(source, cfg.Job.jobName, cfg.Job.grade) then
            list[#list+1] = {
                key = k,
                label = (cfg.Job.businessName or cfg.Job.label) or k,
            }
        end
    end

    if #list == 0 then
        diagnose(source, '[nexdev_restaurants][listManageable EMPTY]')
    end

    return { businesses = list }
end)

-- Admin / console command to dump the same diagnostic on demand. Usage:
--   server console: whybossfail <playerSource>
--   in-game admin:  /whybossfail   (uses your own source)
RegisterCommand('whybossfail', function(source, args)
    local target = source
    if source == 0 then
        target = tonumber(args and args[1]) or 0
        if target == 0 then
            print('Usage: whybossfail <playerSource>')
            return
        end
    elseif not isAdmin(source) then
        return
    end
    diagnose(target, '[nexdev_restaurants][whybossfail]')
end, true)

-- Validate / normalize the data table we accept from the boss client.
-- We keep this strict so a malicious client can't shove arbitrary JSON in.
local function sanitize(pointType, data)
    if type(data) ~= 'table' then return nil end

    local out = {}

    if pointType == 'station' then
        if type(data.coords) ~= 'vector3' then return nil end
        out.coords = data.coords
        out.label = tostring(data.label or 'Station')
        out.text = tostring(data.text or '[E] Use')
        out.radius = tonumber(data.radius) or 0.5
        local t = tostring(data.stationType or 'food')
        if t ~= 'food' and t ~= 'drink' and t ~= 'both' then t = 'food' end
        out.type = t == 'both' and { 'food', 'drink' } or { t }
        out.items = {}
    elseif pointType == 'stash' then
        if type(data.coords) ~= 'vector3' then return nil end
        out.coords = data.coords
        out.label = tostring(data.label or 'Stash')
        out.text = tostring(data.text or '[E] View Stash')
        out.slots = math.floor(tonumber(data.slots) or 50)
        out.weight = math.floor(tonumber(data.weight) or 50)
        out.radius = tonumber(data.radius) or 0.6
        out.target = data.target == true
    elseif pointType == 'crafting' then
        if type(data.coords) ~= 'vector3' then return nil end
        out.coords = data.coords
        out.label = tostring(data.label or 'Crafting')
        out.text = tostring(data.text or '[E] Craft')
        out.radius = tonumber(data.radius) or 0.5
        out.target = data.target == true
        out.items = {}
    elseif pointType == 'tray' then
        if type(data.coords) ~= 'vector3' then return nil end
        out.coords = data.coords
        out.slots = math.floor(tonumber(data.slots) or 20)
        out.weight = math.floor(tonumber(data.weight) or 100)
        out.size = tonumber(data.size) or 0.3
    elseif pointType == 'register' then
        if type(data.coords) ~= 'vector3' then return nil end
        out.coords = data.coords
        out.label = tostring(data.label or 'Register')
        out.size = tonumber(data.size) or 0.22
    elseif pointType == 'orderPoint' then
        if type(data.coords) ~= 'vector3' then return nil end
        out.coords = data.coords
        out.label = tostring(data.label or 'Order Counter')
        out.size = tonumber(data.size) or 0.5
        out.handoverDistance = tonumber(data.handoverDistance) or 3.0
    elseif pointType == 'viewOrders' then
        -- Employee-only ticket queue zone. Sibling to orderPoint — bosses
        -- place this in the kitchen / back-of-house so staff can pull up the
        -- queue away from the customer counter.
        if type(data.coords) ~= 'vector3' then return nil end
        out.coords = data.coords
        out.label = tostring(data.label or 'Order Queue')
        out.size = tonumber(data.size) or 0.5
    elseif pointType == 'chair' then
        if type(data.pos) ~= 'vector4' then return nil end
        out.pos = data.pos
    elseif pointType == 'manager' then
        if type(data.coords) ~= 'vector3' then return nil end
        out.coords = data.coords
        out.size = tonumber(data.size) or 0.4
    elseif pointType == 'zone' then
        if type(data.points) ~= 'table' or #data.points < 3 then return nil end
        local pts = {}
        for i = 1, #data.points do
            local p = data.points[i]
            if type(p) ~= 'vector3' then return nil end
            pts[i] = p
        end
        out.points = pts
        local t = tonumber(data.thickness) or 12.0
        if t < 1.0 then t = 1.0 elseif t > 50.0 then t = 50.0 end
        out.thickness = t
    elseif pointType == 'offlineshop' then
        -- Singleton per business. Coords carry heading (vec4) so we know
        -- which way the ped should face. Master-disable is persisted on the
        -- row so a server restart preserves the boss's choice.
        if type(data.coords) ~= 'vector4' then return nil end
        out.coords = data.coords

        local model = type(data.model) == 'string' and data.model:gsub('[^%w_]', '') or ''
        if #model < 1 or #model > 32 then return nil end
        out.model = model

        local scenario = type(data.scenario) == 'string' and data.scenario:gsub('[^%w_]', '') or ''
        out.scenario = #scenario > 0 and scenario or nil

        out.label = tostring(data.label or 'Store')
        if #out.label > 50 then out.label = out.label:sub(1, 50) end

        local slots = math.floor(tonumber(data.slots) or 30)
        if slots < 1 then slots = 1 elseif slots > 500 then slots = 500 end
        out.slots = slots

        local weight = math.floor(tonumber(data.weight) or 50)
        if weight < 1 then weight = 1 elseif weight > 1000 then weight = 1000 end
        out.weight = weight

        local distance = tonumber(data.distance) or 1.5
        if distance < 0.5 then distance = 0.5 elseif distance > 5.0 then distance = 5.0 end
        out.distance = distance

        -- Default to enabled. Only the manager-menu toggle / explicit edit
        -- flips this; sanitize accepts whatever the client passed.
        out.enabled = data.enabled ~= false
    elseif pointType == 'business' then
        -- IMPORTANT: jobName is preserved exactly as the admin typed it
        -- (after stripping non-word chars for safety). ESX is case-sensitive
        -- on `jobs.name`, and the nex framework keys Player.Groups by the literal
        -- string ESX returns, so any case-folding here makes hasGroup miss
        -- and produces "You aren't authorized" forever. Match what your
        -- esx_jobsmanager wrote into the `jobs` table exactly.
        local jobName = type(data.jobName) == 'string' and data.jobName:gsub('[^%w_]', '') or ''
        if jobName == '' then return nil end
        out.jobName = jobName
        out.label = tostring(data.label or jobName)
        -- Grade is optional. Utils.getRequiredGrade will resolve the actual
        -- top grade of `jobName` from ESX at every authorization check, so
        -- whoever holds the highest grade IS the boss without anyone having
        -- to type a number that has to match. We still accept and persist a
        -- value if provided — purely as a fallback for setups where ESX's
        -- export isn't reachable from this resource.
        local rawGrade = tonumber(data.grade)
        if rawGrade then
            local g = math.floor(rawGrade)
            if g < 0 then g = 0 elseif g > 99 then g = 99 end
            out.grade = g
        end
        -- Society account: defaults to the job code (so the addon_account
        -- ends up as 'society_<jobcode>', which is what the boss menu
        -- reads from). If the admin typed it explicitly, normalize by
        -- stripping any leading 'society_' so we don't double-prefix
        -- when addSocietyMoney prepends it later.
        local rawSociety = (type(data.societyAccount) == 'string' and data.societyAccount or ''):gsub('[^%w_-]', '')
        rawSociety = rawSociety:gsub('^society_', '')
        if rawSociety == '' then rawSociety = out.jobName end
        out.societyAccount = rawSociety
    else
        return nil
    end

    return out
end

-- Live-register a newly added point with ox_inventory where applicable so
-- bosses don't have to restart the resource for it to be usable.
local function liveRegister(business, pointType, dbId, point)
    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Job then return end

    local suffixedId = ('db%s'):format(dbId)

    if pointType == 'station' then
        point.groups = cfg.Job.jobName
        point.points = { point.coords }
        point.zones = { { coords = point.coords } }
        point.slots = #point.items
        Utils.registerCraftStation(("Nexdev_Business_%s_%s"):format(business, suffixedId), point)
    elseif pointType == 'crafting' then
        point.groups = cfg.Job.jobName
        point.points = { point.coords }
        point.zones = { { coords = point.coords } }
        point.slots = #point.items
        Utils.registerCraftStation(("Nexdev_Crafting_%s_%s"):format(business, suffixedId), point)
    elseif pointType == 'stash' then
        local newId = ("NexdevBusinessStash%s%s"):format(business, suffixedId)
        inv:RegisterStash(newId, point.label, point.slots, point.weight * 1000, nil, cfg.Job.jobName, point.coords)
    elseif pointType == 'offlineshop' then
        -- mergeRow has already populated cfg.shop in the shape setupOfflineShop
        -- expects. setupOfflineShop is a no-op when shop.disabled is true.
        if setupOfflineShop then setupOfflineShop(business) end
    end
    -- trays register lazily on first open; registers/chairs/manager are pure ox_target zones.
end

RegisterNetEvent('nexdev_restaurants:server:addPoint', function(business, pointType, data)
    local src = source

    if not ADDABLE[pointType] then
        return Utils.notify(src, 'error', 'Invalid point type')
    end

    -- Business creation is its own animal: admin-only, target key must NOT
    -- yet exist (otherwise we'd clobber config-defined or live data).
    if pointType == 'business' then
        if not isAdmin(src) then
            return Utils.notify(src, 'error', "You aren't authorized")
        end

        local key = type(business) == 'string' and business:lower():gsub('[^%w_]', '') or ''
        if #key < 2 then
            return Utils.notify(src, 'error', 'Invalid business key')
        end
        if Config.Businesses[key] then
            return Utils.notify(src, 'error', 'A business with that key already exists')
        end

        local clean = sanitize('business', data)
        if not clean then
            return Utils.notify(src, 'error', 'Invalid business data')
        end

        -- The job must already exist in ESX (created via your job manager).
        -- We don't care which grade is the boss — the script auto-resolves
        -- the top grade at every authorization check.
        if not jobExistsInFramework(clean.jobName) then
            return Utils.notify(src, 'error',
                ('Job "%s" doesn\'t exist in your framework. Create it first via your job manager, then run /createbusiness.')
                :format(clean.jobName))
        end

        local id = db.insertPoint(key, 'business', encode(clean))
        if not id then
            return Utils.notify(src, 'error', 'DB insert failed')
        end

        Points.mergeRow(key, 'business', id, clean)

        TriggerClientEvent('nexdev_restaurants:client:pointAdded', -1, key, 'business', id, clean)
        Utils.notify(src, 'success', 'Business created')
        return
    end

    if not Config.Businesses[business] then
        return Utils.notify(src, 'error', 'Unknown business')
    end

    if not isBoss(src, business) then
        return Utils.notify(src, 'error', "You aren't authorized")
    end

    local clean = sanitize(pointType, data)
    if not clean then
        return Utils.notify(src, 'error', 'Invalid point data')
    end

    -- Manager spots are singletons per business; clear any previous DB rows
    -- and the in-memory marker so we don't accumulate orphaned rows.
    if pointType == 'manager' then
        db.deletePointType(business, 'manager')
        local cfg = Config.Businesses[business]
        if cfg and cfg.Job then
            cfg.Job._managerDbId = nil
        end
    end

    -- Zone is a singleton per business too — same treatment.
    if pointType == 'zone' then
        db.deletePointType(business, 'zone')
        local cfg = Config.Businesses[business]
        if cfg then
            cfg._zoneDbId = nil
        end
    end

    -- Offline shop is also a singleton. Tear down any existing instance
    -- (close ped on clients, drop server-side caches) before the row swap
    -- so the new config takes over cleanly.
    if pointType == 'offlineshop' then
        if teardownOfflineShop then teardownOfflineShop(business) end
        db.deletePointType(business, 'offlineshop')
        local cfg = Config.Businesses[business]
        if cfg then
            cfg._shopDbId = nil
            cfg._origShop = nil
            cfg.shop = nil
        end
    end

    local id = db.insertPoint(business, pointType, encode(Points.serialize(clean)))
    if not id then
        return Utils.notify(src, 'error', 'DB insert failed')
    end

    -- Mirror the merge into the server's Config.Businesses so subsequent
    -- ox_inventory lookups (e.g., openTray) see the new point.
    Points.mergeRow(business, pointType, id, clean)

    -- Broadcast BEFORE live registration: liveRegister for `offlineshop`
    -- triggers an openOfflineShop client event, and clients need their
    -- Config.Businesses[business].shop populated by the pointAdded merge
    -- before they can spawn the ped from that broadcast.
    TriggerClientEvent('nexdev_restaurants:client:pointAdded', -1, business, pointType, id, clean)

    liveRegister(business, pointType, id, clean)

    Utils.notify(src, 'success', 'Point added')
end)

RegisterNetEvent('nexdev_restaurants:server:removePoint', function(business, pointType, dbId)
    local src = source

    if not DELETABLE[pointType] then
        return Utils.notify(src, 'error', 'This point type cannot be deleted')
    end

    if not Config.Businesses[business] then return end

    if not isBoss(src, business) then
        return Utils.notify(src, 'error', "You aren't authorized")
    end

    dbId = tonumber(dbId)
    if not dbId then return end

    -- Offline shop: tear the running ped + cached shop down BEFORE we drop
    -- the row, so the close broadcast fires while Config.Businesses still
    -- has the shop mapping clients use to find their ped.
    if pointType == 'offlineshop' and teardownOfflineShop then
        teardownOfflineShop(business)
    end

    db.deletePoint(dbId, business)
    Points.removeByDbId(business, pointType, dbId)

    TriggerClientEvent('nexdev_restaurants:client:pointRemoved', -1, business, pointType, dbId)
    Utils.notify(src, 'success', 'Point removed')
end)

-- Live-edit an existing boss-placed point. Client sends the COMPLETE point
-- payload (with original coords/pos preserved); we sanitize it the same way
-- as addPoint. In-place replace via Points.replaceRow keeps the array index
-- stable, which preserves the ox_inventory id (NexdevBusinessStash<key>db<id>
-- etc.) so existing inventories don't orphan.
RegisterNetEvent('nexdev_restaurants:server:updatePoint', function(business, pointType, dbId, data)
    local src = source

    if not EDITABLE[pointType] then
        return Utils.notify(src, 'error', 'This point type cannot be edited')
    end

    if not Config.Businesses[business] then
        return Utils.notify(src, 'error', 'Unknown business')
    end

    if not isBoss(src, business) then
        return Utils.notify(src, 'error', "You aren't authorized")
    end

    dbId = tonumber(dbId)
    if not dbId then return end

    -- Network round-trip can drop the vec3/vec4 type and leave plain {x,y,z}
    -- tables; sanitize requires real vector types so re-hydrate first.
    if type(data) == 'table' then Points.revive(data) end

    local clean = sanitize(pointType, data)
    if not clean then
        return Utils.notify(src, 'error', 'Invalid point data')
    end

    -- Offline shop: tear down BEFORE replacing the row so the close
    -- broadcast hits clients while the old shop config is still live.
    -- liveRegister will set it back up after replaceRow.
    if pointType == 'offlineshop' and teardownOfflineShop then
        teardownOfflineShop(business)
    end

    db.updatePointData(dbId, encode(Points.serialize(clean)))

    if not Points.replaceRow(business, pointType, dbId, clean) then
        return Utils.notify(src, 'error', 'Point not found')
    end

    -- Broadcast BEFORE re-registering: liveRegister for `offlineshop` may
    -- emit an openOfflineShop event and clients need the new shop config
    -- mirrored into Config.Businesses[business].shop first.
    TriggerClientEvent('nexdev_restaurants:client:pointUpdated', -1, business, pointType, dbId, clean)

    -- Re-register with ox_inventory / re-rebuild stations as appropriate.
    -- liveRegister handles station/stash/crafting; for stations specifically
    -- we follow up with rebuildStation so menu items (which live in
    -- business_items, not business_points) are reattached after the replace
    -- — sanitize wipes station.items to {}.
    liveRegister(business, pointType, dbId, clean)
    if pointType == 'station' then
        local idx = Points.findIndexByDbId(business, pointType, dbId)
        if idx and rebuildStation then
            rebuildStation(business, idx)
        end
    end

    Utils.notify(src, 'success', 'Point updated')
end)

-- Master enable/disable toggle for the offline shop. Called from the boss
-- manager menu. Updates the persisted `enabled` flag on the offlineshop
-- row, then runs the corresponding setup or teardown so the change is live.
lib.callback.register('nexdev_restaurants:server:setOfflineShopEnabled', function(source, business, enabled)
    if not business then return false end
    if not Config.Businesses[business] then return false end

    if not isBoss(source, business) then
        Utils.notify(source, 'error', "You aren't authorized")
        return false
    end

    local cfg = Config.Businesses[business]
    if not cfg.shop or not cfg._shopDbId then
        Utils.notify(source, 'error', 'No offline shop configured for this business')
        return false
    end

    enabled = enabled and true or false

    -- Read current row, flip `enabled`, write back. Keeps the rest of the
    -- shop config untouched so we don't accidentally clobber model/coords/etc.
    local row = MySQL.single.await('SELECT data FROM business_points WHERE id = ? AND business = ?',
        { cfg._shopDbId, business })
    if not row then return false end

    local rowData = json.decode(row.data) or {}
    rowData.enabled = enabled
    db.updatePointData(cfg._shopDbId, encode(rowData))

    if setOfflineShopEnabled then
        setOfflineShopEnabled(business, enabled)
    end

    -- Broadcast so every client mirrors `cfg.shop.disabled` for any UI that
    -- reads it (the manager menu's toggle label).
    Points.revive(rowData)
    TriggerClientEvent('nexdev_restaurants:client:pointUpdated', -1, business, 'offlineshop', cfg._shopDbId, rowData)

    return true, enabled
end)

-- List boss-placed points for a business, used by the boss UI for delete.
lib.callback.register('nexdev_restaurants:server:listPoints', function(source, business)
    if not isBoss(source, business) then return {} end

    local out = {}
    local rows = db.getPoints()
    for _, row in pairs(rows) do
        if row.business == business then
            local ok, decoded = pcall(json.decode, row.data)
            if ok then
                Points.revive(decoded)
                out[#out+1] = {
                    id = row.id,
                    point_type = row.point_type,
                    data = decoded,
                }
            end
        end
    end
    return out
end)

-- Initial fetch by clients on resource load so they merge the same DB rows
-- the server already merged into its own Config.Businesses.
lib.callback.register('nexdev_restaurants:server:getPoints', function(_source)
    local rows = db.getPoints()
    local out = {}
    for _, row in pairs(rows) do
        local ok, decoded = pcall(json.decode, row.data)
        if ok then
            Points.revive(decoded)
            out[#out+1] = {
                id = row.id,
                business = row.business,
                point_type = row.point_type,
                data = decoded,
            }
        end
    end
    return out
end)

-- Server-console / admin repair command. The previous version of sanitize()
-- lowercased jobName, so businesses created before the case-preservation fix
-- have a wrong-case jobName persisted in `business_points` that no /setjob
-- can ever match (Player.Groups is keyed by ESX's exact string). Run:
--     repairbusinessjob <businessKey> <correctJobName> [bossGrade]
-- in the server console (or as an admin in-game) to rewrite the existing
-- shell with the correct case + grade. After this, /setjob the boss into
-- the matching ESX job and /setupbusiness will recognize them.
RegisterCommand('repairbusinessjob', function(source, args)
    if source ~= 0 and not isAdmin(source) then
        if source ~= 0 then Utils.notify(source, 'error', "You aren't authorized") end
        return
    end

    local key = args and args[1]
    local newJob = args and args[2]
    local newGrade = args and tonumber(args[3])

    if not key or not newJob then
        local msg = 'Usage: repairbusinessjob <businessKey> <correctJobName> [bossGrade]'
        if source == 0 then print(msg) else Utils.notify(source, 'error', msg) end
        return
    end

    local cfg = Config.Businesses[key]
    if not cfg or not cfg._businessDbId then
        local msg = ('No DB-backed business found with key "%s"'):format(key)
        if source == 0 then print(msg) else Utils.notify(source, 'error', msg) end
        return
    end

    -- Read existing data, swap jobName / grade, write back, mirror in memory.
    local row = MySQL.single.await('SELECT data FROM business_points WHERE id = ?', { cfg._businessDbId })
    if not row then return end

    local data = json.decode(row.data) or {}
    data.jobName = newJob:gsub('[^%w_]', '')
    if newGrade then
        local g = math.floor(newGrade)
        if g < 0 then g = 0 elseif g > 99 then g = 99 end
        data.grade = g
    end

    db.updatePointData(cfg._businessDbId, json.encode(data))

    cfg.Job = cfg.Job or {}
    cfg.Job.jobName = data.jobName
    if data.grade then cfg.Job.grade = data.grade end

    local out = ('Repaired business "%s" → jobName="%s" grade=%s'):format(
        key, cfg.Job.jobName, tostring(cfg.Job.grade))
    if source == 0 then print(out) else Utils.notify(source, 'success', out) end
end, true)

-- ============================================================================
-- Prep recipes (point_type='crafting' sub-recipes)
-- ============================================================================
-- Each prep station has its own list of recipes. In config-defined businesses
-- these recipes live in Lua. For live-created businesses we persist them
-- inside the same `business_points` row (column `data.items`) so the existing
-- mergeRow / liveRegister path handles them automatically on restart.

-- Parses a "item:qty,item:qty" ingredient string into a { item = qty } table.
-- Returns nil on any parse error; second return carries the offending item
-- name when the failure was a registry rejection. Whitespace tolerated.
-- Every ingredient must be in the curated allowed-item registry — the UI
-- only offers registry items, so a miss here means a stale/forged payload.
local function parseIngredients(str)
    if type(str) ~= 'string' then return nil end
    local out = {}
    for pair in str:gmatch('[^,]+') do
        local name, qty = pair:match('^%s*([%w_-]+)%s*:%s*([%d.]+)%s*$')
        if not name or not qty then return nil end
        local q = tonumber(qty)
        if not q or q <= 0 then return nil end
        if IsAllowedBusinessItem and not IsAllowedBusinessItem(name) then
            return nil, name
        end
        out[name] = q
    end
    if not next(out) then return nil end
    return out
end

-- Re-encode the live state of a crafting point and push it back to the DB,
-- then re-register the ox_inventory craft station so the new recipe list is
-- live without a restart.
local function persistAndReregisterCrafting(business, dbId)
    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Crafting then return false end

    local idx = Points.findIndexByDbId(business, 'crafting', dbId)
    if not idx then return false end

    local point = cfg.Crafting[idx]
    if not point then return false end

    db.updatePointData(dbId, encode(Points.serialize(point)))

    point.groups = cfg.Job and cfg.Job.jobName
    point.points = { point.coords }
    point.zones = { { coords = point.coords } }
    point.slots = #(point.items or {})
    Utils.registerCraftStation(("Nexdev_Crafting_%s_%s"):format(business, ('db%s'):format(dbId)), point)

    return true
end

RegisterNetEvent('nexdev_restaurants:server:addPrepRecipe', function(business, craftingDbId, recipe)
    local src = source
    if not isBoss(src, business) then
        return Utils.notify(src, 'error', "You aren't authorized")
    end

    craftingDbId = tonumber(craftingDbId)
    if not craftingDbId then return end

    if type(recipe) ~= 'table' then
        return Utils.notify(src, 'error', 'Invalid recipe')
    end

    local name = type(recipe.name) == 'string' and recipe.name:match('^[%w_-]+$') or nil
    if not name then
        return Utils.notify(src, 'error', 'Invalid output item name')
    end
    -- Output must be a curated item too — the picker only offers registry
    -- entries, so anything else is a stale bundle or a forged payload.
    if IsAllowedBusinessItem and not IsAllowedBusinessItem(name) then
        return Utils.notify(src, 'error', ('"%s" is not in the allowed item list'):format(name))
    end

    local ingredients, badItem = parseIngredients(recipe.ingredients)
    if not ingredients then
        if badItem then
            return Utils.notify(src, 'error', ('"%s" is not in the allowed item list'):format(badItem))
        end
        return Utils.notify(src, 'error', 'Bad ingredients format. Use: item:qty,item:qty')
    end

    local count = math.floor(tonumber(recipe.count) or 1)
    if count < 1 then count = 1 elseif count > 100 then count = 100 end

    local duration = math.floor(tonumber(recipe.duration) or 5000)
    if duration < 100 then duration = 100 elseif duration > 60000 then duration = 60000 end

    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Crafting then
        return Utils.notify(src, 'error', 'Business has no prep stations')
    end

    local idx = Points.findIndexByDbId(business, 'crafting', craftingDbId)
    if not idx then
        return Utils.notify(src, 'error', 'Prep station not found')
    end

    local point = cfg.Crafting[idx]
    point.items = point.items or {}
    point.items[#point.items + 1] = {
        name = name,
        ingredients = ingredients,
        count = count,
        duration = duration,
    }

    if not persistAndReregisterCrafting(business, craftingDbId) then
        return Utils.notify(src, 'error', 'Failed to update prep station')
    end

    TriggerClientEvent('nexdev_restaurants:client:prepRecipesChanged', -1, business, craftingDbId, point.items)
    Utils.notify(src, 'success', 'Prep recipe added')
end)

-- Edits an existing prep recipe in place. Same validation as add; the index
-- has to point at an existing entry. Falls back with a notify if the index
-- has shifted (e.g., another boss deleted a recipe between menu refreshes).
RegisterNetEvent('nexdev_restaurants:server:editPrepRecipe', function(business, craftingDbId, recipeIndex, recipe)
    local src = source
    if not isBoss(src, business) then
        return Utils.notify(src, 'error', "You aren't authorized")
    end

    craftingDbId = tonumber(craftingDbId)
    recipeIndex = tonumber(recipeIndex)
    if not craftingDbId or not recipeIndex then return end

    if type(recipe) ~= 'table' then
        return Utils.notify(src, 'error', 'Invalid recipe')
    end

    local name = type(recipe.name) == 'string' and recipe.name:match('^[%w_-]+$') or nil
    if not name then
        return Utils.notify(src, 'error', 'Invalid output item name')
    end
    -- Output must be a curated item too — the picker only offers registry
    -- entries, so anything else is a stale bundle or a forged payload.
    if IsAllowedBusinessItem and not IsAllowedBusinessItem(name) then
        return Utils.notify(src, 'error', ('"%s" is not in the allowed item list'):format(name))
    end

    local ingredients, badItem = parseIngredients(recipe.ingredients)
    if not ingredients then
        if badItem then
            return Utils.notify(src, 'error', ('"%s" is not in the allowed item list'):format(badItem))
        end
        return Utils.notify(src, 'error', 'Bad ingredients format. Use: item:qty,item:qty')
    end

    local count = math.floor(tonumber(recipe.count) or 1)
    if count < 1 then count = 1 elseif count > 100 then count = 100 end

    local duration = math.floor(tonumber(recipe.duration) or 5000)
    if duration < 100 then duration = 100 elseif duration > 60000 then duration = 60000 end

    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Crafting then
        return Utils.notify(src, 'error', 'Business has no prep stations')
    end

    local idx = Points.findIndexByDbId(business, 'crafting', craftingDbId)
    if not idx then
        return Utils.notify(src, 'error', 'Prep station not found')
    end

    local point = cfg.Crafting[idx]
    if not point.items or not point.items[recipeIndex] then
        return Utils.notify(src, 'error', 'Recipe not found')
    end

    point.items[recipeIndex] = {
        name = name,
        ingredients = ingredients,
        count = count,
        duration = duration,
    }

    if not persistAndReregisterCrafting(business, craftingDbId) then
        return Utils.notify(src, 'error', 'Failed to update prep station')
    end

    TriggerClientEvent('nexdev_restaurants:client:prepRecipesChanged', -1, business, craftingDbId, point.items)
    Utils.notify(src, 'success', 'Prep recipe updated')
end)

RegisterNetEvent('nexdev_restaurants:server:removePrepRecipe', function(business, craftingDbId, recipeIndex)
    local src = source
    if not isBoss(src, business) then
        return Utils.notify(src, 'error', "You aren't authorized")
    end

    craftingDbId = tonumber(craftingDbId)
    recipeIndex = tonumber(recipeIndex)
    if not craftingDbId or not recipeIndex then return end

    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Crafting then return end

    local idx = Points.findIndexByDbId(business, 'crafting', craftingDbId)
    if not idx then return end

    local point = cfg.Crafting[idx]
    if not point.items or not point.items[recipeIndex] then
        return Utils.notify(src, 'error', 'Recipe not found')
    end

    table.remove(point.items, recipeIndex)

    if not persistAndReregisterCrafting(business, craftingDbId) then
        return Utils.notify(src, 'error', 'Failed to update prep station')
    end

    TriggerClientEvent('nexdev_restaurants:client:prepRecipesChanged', -1, business, craftingDbId, point.items)
    Utils.notify(src, 'success', 'Prep recipe removed')
end)

-- Returns the list of DB-stored prep stations for a business with their
-- current recipe lists. Config-defined prep stations (in Lua) are excluded
-- since this UI can't persist edits to them. Used by the manage-prep-recipes
-- client menu.
lib.callback.register('nexdev_restaurants:server:listPrepStations', function(source, business)
    if not isBoss(source, business) then return {} end

    local cfg = Config.Businesses[business]
    if not cfg or not cfg.Crafting then return {} end

    local out = {}
    for i = 1, #cfg.Crafting do
        local p = cfg.Crafting[i]
        if p._dbId then
            out[#out+1] = {
                dbId = p._dbId,
                label = p.label or ('Prep #' .. i),
                items = p.items or {},
                -- World position so the UI can draw a line to the station
                -- while the boss is choosing which one to configure.
                coords = p.coords and { x = p.coords.x, y = p.coords.y, z = p.coords.z } or nil,
            }
        end
    end
    return out
end)
