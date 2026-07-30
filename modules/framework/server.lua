-- ============================================================================
-- Server-side framework adapter.
--
-- Provides the `Nex` global the rest of this resource consumes, plus the
-- exports `getMoney` and `getGroups` that downstream code calls.
--
-- Supports ESX (es_extended), QBCore (qb-core), and QBox (qbx_core).
-- Framework.name is set by modules/framework/detect.lua (loaded first via
-- the shared_scripts list in fxmanifest).
--
-- Re-fires the nex-framework-shaped lifecycle events the rest of this
-- resource subscribes to:
--   • nexdev_restaurants:client:PlayerLoaded
--   • nexdev_restaurants:client:UpdateGroup
--   • nexdev_restaurants:server:JobUpdate
-- ============================================================================

local FW = Framework.name

Nex = Nex or {}

-- --------------------------------------------------------------------------
-- Player object resolution. Each framework hands back a different shape;
-- we hide that here and let the rest of the file just call getPlayer(src).
-- --------------------------------------------------------------------------
local function getPlayer(source)
    if not source then return nil end
    local core = Framework.getCore()
    if not core then return nil end
    if FW == 'esx' then
        return core.GetPlayerFromId(source)
    elseif FW == 'qb' then
        return core.Functions.GetPlayer(source)
    elseif FW == 'qbox' then
        return exports.qbx_core:GetPlayer(source)
    end
    return nil
end

-- --------------------------------------------------------------------------
-- Player identity
-- --------------------------------------------------------------------------

function Nex.getCharId(source)
    local p = getPlayer(source)
    if not p then return nil end
    if FW == 'esx' then return p.identifier end
    -- QBCore / QBox
    return p.PlayerData and p.PlayerData.citizenid or nil
end

function Nex.getCharName(source)
    local p = getPlayer(source)
    if not p then return nil end
    if FW == 'esx' then
        if type(p.getName) == 'function' then
            local ok, name = pcall(p.getName, p)
            if ok and name then return name end
        end
        if p.variables and p.variables.firstName then
            return (p.variables.firstName .. ' ' .. (p.variables.lastName or '')):gsub('%s+$', '')
        end
        if p.get then
            local first = p.get('firstName')
            local last  = p.get('lastName')
            if first then return (first .. ' ' .. (last or '')):gsub('%s+$', '') end
        end
        return tostring(p.identifier or source)
    end
    -- QBCore / QBox
    local info = p.PlayerData and p.PlayerData.charinfo or nil
    if info and info.firstname then
        return (info.firstname .. ' ' .. (info.lastname or '')):gsub('%s+$', '')
    end
    return tostring((p.PlayerData and p.PlayerData.citizenid) or source)
end

-- --------------------------------------------------------------------------
-- Money. moneyType is 'cash' or 'bank'.
-- ESX uses 'money' for cash; QB / QBox use 'cash' directly.
-- --------------------------------------------------------------------------

local function esxAccount(moneyType)
    return moneyType == 'bank' and 'bank' or 'money'
end

local function qbAccount(moneyType)
    return moneyType == 'bank' and 'bank' or 'cash'
end

function Nex.addMoney(source, amount, moneyType, reason)
    local p = getPlayer(source)
    if not p or not amount then return false end
    local n = math.floor(tonumber(amount) or 0)
    if n <= 0 then return false end
    if FW == 'esx' then
        p.addAccountMoney(esxAccount(moneyType), n, reason or 'Business')
        return true
    end
    -- QB / QBox — Player.Functions.AddMoney(type, amount, reason)
    if p.Functions and p.Functions.AddMoney then
        p.Functions.AddMoney(qbAccount(moneyType), n, reason or 'Business')
        return true
    end
    return false
end

function Nex.removeMoney(source, amount, moneyType, reason)
    local p = getPlayer(source)
    if not p or not amount then return false end
    local n = math.floor(tonumber(amount) or 0)
    if n <= 0 then return false end
    if FW == 'esx' then
        local account = esxAccount(moneyType)
        local accObj = p.getAccount(account)
        local have = (accObj and accObj.money) or 0
        if have < n then return false end
        p.removeAccountMoney(account, n, reason or 'Business')
        return true
    end
    -- QB / QBox
    if p.Functions and p.Functions.RemoveMoney then
        local account = qbAccount(moneyType)
        local have = (p.PlayerData and p.PlayerData.money and p.PlayerData.money[account]) or 0
        if have < n then return false end
        return p.Functions.RemoveMoney(account, n, reason or 'Business') and true or false
    end
    return false
end

local function getMoney(source, moneyType)
    local p = getPlayer(source)
    if not p then return 0 end
    if FW == 'esx' then
        local account = esxAccount(moneyType)
        if account == 'money' and type(p.getMoney) == 'function' then
            local ok, v = pcall(p.getMoney, p)
            if ok then return v or 0 end
        end
        local accObj = p.getAccount(account)
        return (accObj and accObj.money) or 0
    end
    -- QB / QBox
    local account = qbAccount(moneyType)
    return (p.PlayerData and p.PlayerData.money and p.PlayerData.money[account]) or 0
end

exports('getMoney', function(source, moneyType)
    return getMoney(source, moneyType)
end)

-- --------------------------------------------------------------------------
-- Hunger / thirst.
--   ESX  → esx_status events (0..1,000,000 internal scale).
--   QB   → hud:client:UpdateNeeds + Player metadata.
--   QBox → same client event; metadata via Player.Functions.SetMetaData.
-- Input range is 0..100 across all of them; we scale at the boundary.
-- --------------------------------------------------------------------------

function Nex.addNeeds(source, needs)
    if not source or type(needs) ~= 'table' then return end
    if FW == 'esx' then
        if needs.hunger then
            TriggerClientEvent('esx_status:add', source, 'hunger', math.floor(needs.hunger * 10000))
        end
        if needs.thirst then
            TriggerClientEvent('esx_status:add', source, 'thirst', math.floor(needs.thirst * 10000))
        end
        return
    end
    -- QB / QBox share the same metadata + UI event contract.
    local p = getPlayer(source)
    if not p or not p.Functions or not p.Functions.SetMetaData then return end
    local meta = p.PlayerData and p.PlayerData.metadata or {}
    local function clamp(v) if v < 0 then return 0 elseif v > 100 then return 100 end return v end
    local newHunger = meta.hunger or 100
    local newThirst = meta.thirst or 100
    if needs.hunger then newHunger = clamp(newHunger + needs.hunger) end
    if needs.thirst then newThirst = clamp(newThirst + needs.thirst) end
    if needs.hunger then p.Functions.SetMetaData('hunger', newHunger) end
    if needs.thirst then p.Functions.SetMetaData('thirst', newThirst) end
    TriggerClientEvent('hud:client:UpdateNeeds', source, newHunger, newThirst)
end

-- --------------------------------------------------------------------------
-- Groups / jobs. hasGroup(source, jobName, grade) — true when the player's
-- current job matches and their grade is ≥ the requested grade.
-- --------------------------------------------------------------------------

function Nex.hasGroup(source, group, grade)
    if not group then return false end
    local p = getPlayer(source)
    if not p then return false end

    local jobName, jobGrade
    if FW == 'esx' then
        if not p.job then return false end
        jobName = p.job.name
        jobGrade = tonumber(p.job.grade) or 0
    else
        local pd = p.PlayerData
        if not pd or not pd.job then return false end
        jobName = pd.job.name
        -- QB grade lives under job.grade.level. Older revisions just used job.grade.
        jobGrade = tonumber(pd.job.grade and pd.job.grade.level) or tonumber(pd.job.grade) or 0
    end

    if jobName ~= group then return false end
    if grade == nil then return true end
    return jobGrade >= (tonumber(grade) or 0)
end

local function getGroups(source)
    local p = getPlayer(source)
    if not p then return {} end
    if FW == 'esx' then
        if not p.job then return {} end
        return { [p.job.name] = tonumber(p.job.grade) or 0 }
    end
    local pd = p.PlayerData
    if not pd or not pd.job then return {} end
    local g = tonumber(pd.job.grade and pd.job.grade.level) or tonumber(pd.job.grade) or 0
    return { [pd.job.name] = g }
end

exports('getGroups', function(source)
    return getGroups(source)
end)

-- --------------------------------------------------------------------------
-- Lifecycle bridge. Re-fire nexdev_restaurants:server:JobUpdate from whichever framework
-- event corresponds to "player changed job".
-- --------------------------------------------------------------------------

if FW == 'esx' then
    AddEventHandler('esx:setJob', function(playerId, job, lastJob)
        if not playerId then return end
        TriggerEvent('nexdev_restaurants:server:JobUpdate', playerId,
            lastJob and lastJob.name or nil,
            job and job.name or nil)
    end)
elseif FW == 'qb' then
    AddEventHandler('QBCore:Server:OnJobUpdate', function(source, newJob)
        if not source then return end
        TriggerEvent('nexdev_restaurants:server:JobUpdate', source, nil, newJob and newJob.name or nil)
    end)
elseif FW == 'qbox' then
    AddEventHandler('qbx_core:setJob', function(source, newJob)
        if not source then return end
        TriggerEvent('nexdev_restaurants:server:JobUpdate', source, nil, newJob and newJob.name or nil)
    end)
end
