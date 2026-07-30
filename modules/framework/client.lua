-- ============================================================================
-- Client-side framework adapter.
--
-- Supports ESX (es_extended), QBCore (qb-core), and QBox (qbx_core).
-- Framework.name is set by modules/framework/detect.lua.
--
-- Re-fires the lifecycle events the rest of this resource listens on:
--   • nexdev_restaurants:client:PlayerLoaded
--   • nexdev_restaurants:client:UpdateGroup
-- ============================================================================

local FW = Framework.name

Nex = Nex or {}

-- --------------------------------------------------------------------------
-- Player data resolution. ESX exposes ESX.PlayerData; QBCore and QBox both
-- have a PlayerData export off the core object.
-- --------------------------------------------------------------------------
local function getPlayerData()
    local core = Framework.getCore()
    if not core then return nil end
    if FW == 'esx' then
        return core.PlayerData
    elseif FW == 'qb' then
        return core.Functions.GetPlayerData()
    elseif FW == 'qbox' then
        return exports.qbx_core:GetPlayerData()
    end
    return nil
end

-- Returns a `{ [jobName] = grade }` map. Single-key in practice (each
-- framework only has one active job at a time).
function Nex.getPlayerGroup()
    local pd = getPlayerData()
    if not pd or not pd.job then return {} end
    local name = pd.job.name
    if not name then return {} end
    if FW == 'esx' then
        return { [name] = tonumber(pd.job.grade) or 0 }
    end
    local g = tonumber(pd.job.grade and pd.job.grade.level) or tonumber(pd.job.grade) or 0
    return { [name] = g }
end

function Nex.getCharId()
    local pd = getPlayerData()
    if not pd then return nil end
    if FW == 'esx' then return pd.identifier end
    return pd.citizenid
end

function Nex.getCharName()
    local pd = getPlayerData()
    if not pd then return nil end
    if FW == 'esx' then
        if pd.firstName then
            return (pd.firstName .. ' ' .. (pd.lastName or '')):gsub('%s+$', '')
        end
        return tostring(pd.identifier)
    end
    local info = pd.charinfo
    if info and info.firstname then
        return (info.firstname .. ' ' .. (info.lastname or '')):gsub('%s+$', '')
    end
    return tostring(pd.citizenid)
end

function Nex.hasGroup(group, grade)
    if not group then return false end
    local g = Nex.getPlayerGroup()
    local have = g and g[group]
    if have == nil then return false end
    if grade == nil then return true end
    return (tonumber(have) or 0) >= (tonumber(grade) or 0)
end

-- --------------------------------------------------------------------------
-- Lifecycle bridge. Each framework fires its own load + job-update events;
-- we relay them as nexdev_restaurants:client:PlayerLoaded / nexdev_restaurants:client:UpdateGroup so the
-- rest of this resource is framework-agnostic.
-- --------------------------------------------------------------------------

-- Normalize a framework-native job object into the documented {[name]=grade}
-- shape that every nexdev_restaurants:client:UpdateGroup consumer expects. Forwarding the
-- raw object (e.g. ESX `{name='dairy', grade=0}`) breaks `groups[jobName]`
-- lookups because the key is `.name`, not `[name]`.
local function jobToGroups(job)
    if not job or not job.name then return {} end
    if FW == 'esx' then
        return { [job.name] = tonumber(job.grade) or 0 }
    end
    local g = tonumber(job.grade and job.grade.level) or tonumber(job.grade) or 0
    return { [job.name] = g }
end

if FW == 'esx' then
    RegisterNetEvent('esx:playerLoaded', function(xPlayer)
        CreateThread(function()
            Wait(0)
            TriggerEvent('nexdev_restaurants:client:PlayerLoaded', xPlayer)
        end)
    end)
    RegisterNetEvent('esx:setJob', function(job)
        TriggerEvent('nexdev_restaurants:client:UpdateGroup', jobToGroups(job))
    end)
elseif FW == 'qb' then
    RegisterNetEvent('QBCore:Client:OnPlayerLoaded', function()
        CreateThread(function()
            Wait(0)
            TriggerEvent('nexdev_restaurants:client:PlayerLoaded', getPlayerData())
        end)
    end)
    RegisterNetEvent('QBCore:Client:OnJobUpdate', function(job)
        TriggerEvent('nexdev_restaurants:client:UpdateGroup', jobToGroups(job))
    end)
elseif FW == 'qbox' then
    -- qbx_core fires both qbx_core:onPlayerLoaded (qbx-native) and the
    -- legacy QBCore:Client:OnPlayerLoaded shim. Hook the native one.
    RegisterNetEvent('qbx_core:onPlayerLoaded', function()
        CreateThread(function()
            Wait(0)
            TriggerEvent('nexdev_restaurants:client:PlayerLoaded', getPlayerData())
        end)
    end)
    RegisterNetEvent('qbx_core:onJobUpdate', function(job)
        TriggerEvent('nexdev_restaurants:client:UpdateGroup', jobToGroups(job))
    end)
end
