local function spamError(err)
	CreateThread(function()
		while true do
			Wait(2000)
			CreateThread(function()
				error(err, 0)
			end)
		end
	end)
end


if cache.resource ~= 'nexdev_restaurants' then return spamError('Resource folder must be named nexdev_restaurants — do not rename it') end

local success, msg = lib.checkDependency('oxmysql', '2.4.0')

if not success then return spamError(msg) end

success, msg = lib.checkDependency('ox_lib', '3.2.1')

if not success then return spamError(msg) end

success, msg = lib.checkDependency('ox_inventory', '2.30.7')

if not success then return spamError(msg) end

-- Framework detection. Supports ESX, QBCore, and QBox — exactly one of
-- es_extended / qb-core / qbx_core must be started. Framework.name is set
-- by modules/framework/detect.lua; if it didn't latch, none of them are up.
if not Framework or not Framework.name then
    return spamError('No supported framework detected — start one of es_extended / qb-core / qbx_core before nexdev_restaurants')
end

if Framework.name == 'esx' and not pcall(function() return exports.es_extended:getSharedObject() end) then
    return spamError('es_extended is started but getSharedObject() failed — verify the resource is healthy')
elseif Framework.name == 'qb' and not pcall(function() return exports['qb-core']:GetCoreObject() end) then
    return spamError('qb-core is started but GetCoreObject() failed — verify the resource is healthy')
end