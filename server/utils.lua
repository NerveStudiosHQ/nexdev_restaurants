local Utils = {}
local recipeItems = {}

-- If you edit this MAKE SURE to edit the same thing in ox_inventory
local imageWhitelist = {
	hosts = {
		['ibb.co'] = true,
		['i.postimg.cc'] = true,
		['r2.fivemanage.com'] = true,
		['api.fivemanage.com'] = true, -- newer fivemanage upload URLs
		['cdn.fivemanage.com'] = true,
	},
	fileTypes = { ['.png'] = true, ['.apng'] = true, ['.webp'] = true, ['.jpg'] = true, ['.jpeg'] = true }
}

function Utils.ValidUrl(url)
	if not url:find('^https://') then return false end
	if not imageWhitelist.hosts[url:match('https?://([^/]+)')] then return false end
	for fileType in pairs(imageWhitelist.fileTypes) do
		if url:find(fileType) then return true end
	end
	return false
end

for name, data in pairs(exports.ox_inventory:Items()) do
    if data.foodType and data.nutrition then
        recipeItems[name] = data
    end
end

function Utils.notify(source, notiType, description)
    TriggerClientEvent('ox_lib:notify', source, { type = notiType, description = description })
end

-- Standalone crafting: stations/prep areas no longer register ox_inventory
-- craft benches (that needed a modified ox_inventory build). Registration
-- now just stores the point in a server-side registry; server/crafting.lua
-- serves the recipes to the custom React bench and does the ingredient /
-- output work through STOCK ox_inventory exports (Search/RemoveItem/AddItem).
-- The `point` table is stored by reference, so rebuildStation and the prep
-- recipe editors updating `point.items` are picked up automatically.
BusinessCraftStations = BusinessCraftStations or {}
function Utils.registerCraftStation(id, point)
    BusinessCraftStations[id] = point
    return true
end

-- Server-side "is this player inside the business" check, done the ox_lib
-- way: the boss-drawn polygon becomes a real server-side lib.zones.poly
-- (the zones import is shared), so containment uses the exact same
-- glm.polygon + thickness math as the client-side zone the player sees.
-- Zones are cached per business and rebuilt whenever the boss redraws the
-- polygon (the points table reference changes on every pointAdded merge).
-- Falls back to a wide radius around the manager spot when no zone exists
-- yet. Replaces the old "within 10m of the manager point" gate, which
-- silently rejected dashboard actions the moment /managebusiness was used
-- away from that exact spot.
local businessZoneCache = {}

function Utils.isInsideBusiness(source, business)
    local cfg = Config.Businesses[business]
    if not cfg then return false end

    local ped = GetPlayerPed(source)
    if not ped or ped == 0 then return false end
    local pos = GetEntityCoords(ped)

    local zdata = cfg.Zone
    if zdata and type(zdata.points) == 'table' and #zdata.points >= 3 then
        local cached = businessZoneCache[business]
        if not cached or cached.ref ~= zdata.points then
            if cached and cached.zone then
                pcall(function() cached.zone:remove() end)
            end
            local ok, zone = pcall(lib.zones.poly, {
                points = zdata.points,
                thickness = tonumber(zdata.thickness) or 12.0,
            })
            cached = { ref = zdata.points, zone = ok and zone or nil }
            businessZoneCache[business] = cached
            if not ok then
                print(('[nexdev_restaurants] failed to build server zone for %s: %s'):format(business, tostring(zone)))
            end
        end
        if cached.zone then
            return cached.zone:contains(pos) == true
        end
        return false
    end

    -- No zone drawn yet — fall back to a wide radius around the manager spot.
    local mc = cfg.Job and cfg.Job.managerCoords and cfg.Job.managerCoords.coords
    if mc then
        return #(pos - vector3(mc.x, mc.y, mc.z)) <= 30.0
    end

    return false
end

function Utils.getRecipeItems()
    return recipeItems
end

function Utils.reformatRecipe(recipe)
    if not recipe then return end
    local reorganized = {}
    for _, v in pairs(recipe) do
        -- The curated allowed-item registry (server/itemRegistry.lua) is the
        -- authority on what may go into a recipe. Fall back to the old
        -- foodType map only if the registry didn't load for some reason.
        local allowed
        if IsAllowedBusinessItem then
            allowed = IsAllowedBusinessItem(v)
        else
            allowed = recipeItems[v] ~= nil
        end
        if allowed then
            if not reorganized[v] then reorganized[v] = 0 end

            reorganized[v] += 1
        end
    end

    return reorganized
end

function Utils.updateNutrition(recipe)
    local nutValues = {}

    if not recipe then return end

    for name, amount in pairs(recipe) do
        if recipeItems[name] and recipeItems[name].nutrition then
            for nutrition, value in pairs(recipeItems[name].nutrition) do
                if not nutValues[nutrition] then nutValues[nutrition] = 0 end

                nutValues[nutrition] += (value * amount)
            end
        end
    end

    return nutValues
end

local maxcal = 2500 / 100
local floor = math.floor

-- We calculate the calories from the amount, 100 is the max amount of food / thirst
function Utils.getCalories(amount)
    if not amount then amount = 0 end
    if amount > 100 then amount = 100 end

    return floor(amount * maxcal)
end

-- We use calories to let the player know how good each food item is, here we convert the calories to a food / thirst amount from 0 - 100
function Utils.getAmount(calories)
    if calories > 2500 then calories = 2500 end

    return floor(calories / maxcal)
end

-- Rounds a number
local function round(num, roundto)
    return floor(num/roundto + 0.5) * roundto
end


-- Calculates the items weight, takes all the ingredients then divide their weight by 2 and rounds it to the nearest 100
function Utils.calculateWeight(recipe)
    if not recipe then return end
    if type(recipe) ~= 'table' then return end

    local weight = 0
    for k, v in pairs(recipe) do
        local item = recipeItems[k]
        if item and item.weight then
            weight += (item.weight * v)
        end
    end

    return round(math.ceil(weight/2), 100)
end

function Utils.caculateCraftTime(recipe)
    if not recipe then return end

    local items = 0
    for k, v in pairs(recipe) do
        local item = recipeItems[k]
        if item  then
            items += v
        end
    end

    return math.ceil(items * 750) -- 750 milliseconds per item 10 items = 7.5 seconds
end



function Utils.getCharId(source)
    return Nex.getCharId(source)
end

-- Removes money from the Player
function Utils.removeMoney(source, amount, mType, reason)
    local before = exports[GetCurrentResourceName()]:getMoney(source, mType)
    local ok = Nex.removeMoney(source, amount, mType, reason)
    local after = exports[GetCurrentResourceName()]:getMoney(source, mType)
    print(('[DEBUG-BUSINESS] Utils.removeMoney: source=%s amount=%s mType=%s -> ok=%s balance %s -> %s (delta=%s)'):format(
        tostring(source), tostring(amount), tostring(mType), tostring(ok),
        tostring(before), tostring(after),
        (before and after) and tostring(before - after) or 'nil'
    ))
    if not ok then return false end

    -- Only the optional external banking integration needs a follow-up
    -- transaction log; ESX, QBCore, and QBox handle that themselves inside
    -- their addMoney / removeMoney equivalents.
    if Config.Society ~= 'external' then return true end
    local bankRes = Config.BankingExport
    if not bankRes or bankRes == '' then return true end

    local CID = Nex.getCharId(source)
    return exports[bankRes]:handleTransaction(CID, 'Business Purchase', amount, reason, 'Business Purchase', 'Business Purchase', 'withdraw')
end

-- Adds money to a Society fund
function Utils.addSocietyMoney(business, source, society, amount, reason, transactionData)
    print(('[DEBUG-BUSINESS] addSocietyMoney: business=%s society=%s amount=%s societyType=%s'):format(
        tostring(business), tostring(society), tostring(amount), tostring(Config.Society)
    ))

    if not Config.Businesses[business] then
        print('[DEBUG-BUSINESS] addSocietyMoney FAIL: Config.Businesses[business] missing')
        return
    end
    if not Config.Businesses[business].Job.businessName then
        print('[DEBUG-BUSINESS] addSocietyMoney FAIL: Job.businessName missing')
        return
    end

    if Config.Society == 'external' then
        local bankRes = Config.BankingExport
        if not bankRes or bankRes == '' then
            print('[DEBUG-BUSINESS] addSocietyMoney FAIL: Config.Society = external but Config.BankingExport is empty')
            return
        end
        exports[bankRes]:addAccountMoney(society, amount)

        local name = Nex.getCharName(source)

        return exports[bankRes]:handleTransaction(society, 'Business Purchase', amount, reason, Config.Businesses[business].Job.businessName, name, 'deposit', transactionData.trans_id)
    elseif Config.Society == 'qb' then
        -- qb-banking is the modern path; fall back to qb-management on older stacks.
        if GetResourceState('qb-banking') == 'started' then
            exports['qb-banking']:AddMoney(society, amount, reason or 'Business Sale')
        else
            exports['qb-management']:AddMoney(society, amount)
        end
    elseif Config.Society == 'qbox' then
        -- QBox ships qbx_management; fall back to qb-banking if a server is
        -- running it as the banking layer.
        if GetResourceState('qbx_management') == 'started' then
            exports.qbx_management:AddMoney(society, amount)
        elseif GetResourceState('qb-banking') == 'started' then
            exports['qb-banking']:AddMoney(society, amount, reason or 'Business Sale')
        else
            print('[nexdev_restaurants] addSocietyMoney: Config.Society=qbox but neither qbx_management nor qb-banking is started — money was not deposited.')
        end
    elseif Config.Society == 'esx' then
        -- Boss menu writes society balances directly via SQL on addon_account_data
        -- (bypassing esx_addonaccount's stale in-memory cache). We do the same so
        -- bill proceeds end up in the same place the boss menu reads from.
        local clean = society:gsub('^society_', '')
        local accName = ('society_%s'):format(clean)

        local affected = MySQL.update.await(
            'UPDATE addon_account_data SET money = money + ? WHERE account_name = ? AND owner IS NULL',
            { amount, accName }
        )

        if (affected or 0) == 0 then
            print(('[nexdev_restaurants] addSocietyMoney: %s does not exist in addon_account_data — open the boss menu once to seed it. %s was not deposited.'):format(accName, tostring(amount)))
        else
            print(('[DEBUG-BUSINESS] addSocietyMoney: +%s deposited to %s via direct SQL'):format(
                tostring(amount), accName
            ))
        end
    else
        return error('INVALID SOCIETY TYPE REDO CONFIG.SOCIETY')
    end
end

-- Adds the needs for Plaeyrs (Hunger, Thrist)
function Utils.addNeeds(source, hunger, thirst)
    Nex.addNeeds(source, {hunger = hunger, thirst = thirst})
end

-- Reads the player's current job + grade directly from the active framework,
-- bypassing the Nex.hasGroup adapter so authorization isn't held hostage to
-- whether the framework's lifecycle events have fired for this player yet.
-- Returns (jobName, grade) or (nil, nil) if the player isn't loaded.
local function liveJobFor(source)
    local core = Framework.getCore()
    if not core or not source then return nil, nil end

    if Framework.name == 'esx' then
        local xP = core.GetPlayerFromId(source)
        if not xP or not xP.job then return nil, nil end
        return xP.job.name, tonumber(xP.job.grade) or 0
    elseif Framework.name == 'qb' then
        local p = core.Functions.GetPlayer(source)
        if not p or not p.PlayerData or not p.PlayerData.job then return nil, nil end
        local g = tonumber(p.PlayerData.job.grade and p.PlayerData.job.grade.level)
              or tonumber(p.PlayerData.job.grade) or 0
        return p.PlayerData.job.name, g
    elseif Framework.name == 'qbox' then
        local p = exports.qbx_core:GetPlayer(source)
        if not p or not p.PlayerData or not p.PlayerData.job then return nil, nil end
        local g = tonumber(p.PlayerData.job.grade and p.PlayerData.job.grade.level)
              or tonumber(p.PlayerData.job.grade) or 0
        return p.PlayerData.job.name, g
    end
    return nil, nil
end

-- Checks if the player has the right job. Tries the framework adapter first;
-- falls back to a direct framework read if the adapter cache isn't populated
-- (custom job managers don't always fire the lifecycle events we hook).
function Utils.hasJob(source, job, grade)
    if not job then return false end
    if Nex.hasGroup(source, job, grade) then return true end

    local liveJob, liveGrade = liveJobFor(source)
    if liveJob ~= job then return false end
    if not grade then return true end
    return liveGrade >= grade
end

-- Looks up the highest grade defined for `jobName` in the active framework.
-- That grade IS the boss — every "is this player the boss of <business>?"
-- check across the script resolves through here, so admins never have to
-- type a grade in /createbusiness.
function Utils.getRequiredGrade(jobName)
    if not jobName or jobName == '' then return nil end
    local core = Framework.getCore()

    if Framework.name == 'esx' and core and core.Jobs and core.Jobs[jobName] and core.Jobs[jobName].grades then
        local max = -1
        for gradeStr in pairs(core.Jobs[jobName].grades) do
            local g = tonumber(gradeStr)
            if g and g > max then max = g end
        end
        if max >= 0 then return max end
    elseif Framework.name == 'qb' and core and core.Shared and core.Shared.Jobs and core.Shared.Jobs[jobName] then
        local grades = core.Shared.Jobs[jobName].grades or {}
        local max = -1
        for gradeStr in pairs(grades) do
            local g = tonumber(gradeStr)
            if g and g > max then max = g end
        end
        if max >= 0 then return max end
    elseif Framework.name == 'qbox' then
        local ok, jobs = pcall(function() return exports.qbx_core:GetJobs() end)
        if ok and jobs and jobs[jobName] and jobs[jobName].grades then
            local max = -1
            for gradeStr in pairs(jobs[jobName].grades) do
                local g = tonumber(gradeStr)
                if g and g > max then max = g end
            end
            if max >= 0 then return max end
        end
    end

    -- ESX SQL fallback — works on stacks where ESX stores grades in `job_grades`.
    if Framework.name == 'esx' then
        local row = MySQL.single.await(
            'SELECT MAX(grade) AS max_grade FROM job_grades WHERE job_name = ?',
            { jobName }
        )
        if row and row.max_grade ~= nil then return tonumber(row.max_grade) end
    end

    return nil
end

-- Authoritative boss check. Resolves the required grade dynamically from the
-- framework, ignoring any stale grade stored in business_points.data.
function Utils.isBusinessBoss(source, jobName, fallbackGrade)
    if not jobName then return false end
    local required = Utils.getRequiredGrade(jobName) or fallbackGrade
    if not required then return false end
    if Nex.hasGroup(source, jobName, required) then return true end

    local liveJob, liveGrade = liveJobFor(source)
    return liveJob == jobName and liveGrade ~= nil and liveGrade >= required
end


return Utils