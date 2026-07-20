-- ============================================================================
-- Framework detection. Exposed as the shared `Framework` global so both the
-- client and server adapters dispatch the right branch.
--
-- One of three values for `Framework.name`:
--   'esx'  → es_extended
--   'qb'   → qb-core (QBCore)
--   'qbox' → qbx_core (QBox)
--
-- `Framework.core` is the lazy-resolved core object (ESX shared object,
-- QBCore object, or qbx_core export). Always go through Framework.getCore()
-- to read it — the resolver caches and survives boot-time races.
-- ============================================================================

Framework = Framework or {}

local function started(resource)
    return GetResourceState(resource) == 'started' or GetResourceState(resource) == 'starting'
end

if started('es_extended') then
    Framework.name = 'esx'
elseif started('qbx_core') then
    Framework.name = 'qbox'
elseif started('qb-core') then
    Framework.name = 'qb'
else
    Framework.name = nil
end

local cached
function Framework.getCore()
    if cached then return cached end
    if Framework.name == 'esx' then
        local ok, obj = pcall(function() return exports.es_extended:getSharedObject() end)
        if ok and obj then cached = obj end
    elseif Framework.name == 'qb' then
        local ok, obj = pcall(function() return exports['qb-core']:GetCoreObject() end)
        if ok and obj then cached = obj end
    elseif Framework.name == 'qbox' then
        -- qbx_core uses exports directly, no shared object — return the
        -- exports table itself so callers can read Framework.getCore() and
        -- not have to special-case qbox.
        cached = exports.qbx_core
    end
    return cached
end

function Framework.is(name) return Framework.name == name end
