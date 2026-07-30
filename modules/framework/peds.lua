-- ============================================================================
-- Client-side ped manager.
--
-- Replaces the nex framework's `Nex.addPed` / `Nex.removePed` so the
-- offline-shop ped and ingredient-shop peds keep working without the
-- external dependency. Same payload shape as before:
--
--   Nex.addPed({
--       id        = 'unique_string',     -- used by removePed later
--       model     = `mp_m_shopkeep_01`,  -- hash or string
--       coords    = vec3,                 -- spawn position
--       heading   = number,
--       scenario  = 'WORLD_HUMAN_...',
--       freeze    = bool,
--       invincible = bool,
--       tempevents = bool,
--       dist      = 100.0,                -- streaming radius
--       target    = { { name, icon, label, event, onSelect, canInteract, ... } },
--   })
--
-- Streaming is handled via `lib.points` (ox_lib): the ped is created when
-- the player walks within `dist` and destroyed when they leave. Identical
-- behaviour to the original implementation.
-- ============================================================================

local REQUEST_TIMEOUT = 10000

Nex = Nex or {}

---@type table<string, table>
local Peds = {}

local function spawnPed(self)
    -- Don't double-spawn if the player oscillates around the boundary.
    if self.entity and DoesEntityExist(self.entity) then return end

    if not lib.requestModel(self.model, REQUEST_TIMEOUT) then
        print(('[nexdev_restaurants] peds: failed to load model for %s'):format(self.pedId or '?'))
        return
    end

    local ped = CreatePed(0, self.model,
        self.coords.x, self.coords.y, self.coords.z,
        self.heading or 0.0,
        false, true)

    if self.freeze ~= nil then
        FreezeEntityPosition(ped, self.freeze and true or false)
    end
    if self.invincible ~= nil then
        SetEntityInvincible(ped, self.invincible and true or false)
    end
    if self.tempevents ~= nil then
        SetBlockingOfNonTemporaryEvents(ped, self.tempevents and true or false)
    end

    if self.scenario then
        TaskStartScenarioInPlace(ped, self.scenario, 0, true)
    end

    if self.target and #self.target > 0 then
        exports.ox_target:addLocalEntity(ped, self.target)
    end

    SetModelAsNoLongerNeeded(self.model)
    self.entity = ped
end

local function deletePed(self)
    if not self.entity or not DoesEntityExist(self.entity) then
        self.entity = nil
        return
    end

    if self.target and #self.target > 0 then
        for i = 1, #self.target do
            local opt = self.target[i]
            exports.ox_target:removeLocalEntity(self.entity, opt and opt.name or nil)
        end
    end

    SetEntityAsMissionEntity(self.entity, false, true)
    DeleteEntity(self.entity)
    self.entity = nil
end

-- Hash the model up front so `lib.requestModel` doesn't have to guess.
local function asHash(model)
    if type(model) == 'number' then return model end
    if type(model) == 'string' then return joaat(model) end
    return nil
end

function Nex.addPed(payload)
    if type(payload) ~= 'table' or not payload.id or not payload.coords then return end

    local model = asHash(payload.model)
    if not model then return end

    -- Idempotent — re-adding the same id replaces the previous registration
    -- cleanly (matches the original the nex framework behaviour the resource
    -- relies on for race recovery in offlinePed / business.lua).
    Nex.removePed(payload.id)

    local point = lib.points.new({
        coords   = vec3(payload.coords.x, payload.coords.y, payload.coords.z),
        distance = tonumber(payload.dist) or 100.0,
    })

    -- Stash the original payload alongside the ox_lib point so onEnter /
    -- onExit can read it via `self`.
    point.pedId      = payload.id
    point.model      = model
    point.heading    = payload.heading
    point.scenario   = payload.scenario
    point.freeze     = payload.freeze
    point.invincible = payload.invincible
    point.tempevents = payload.tempevents
    point.target     = payload.target
    point.entity     = nil
    point.onEnter    = spawnPed
    point.onExit     = deletePed

    Peds[payload.id] = point
end

function Nex.removePed(id)
    if not id then return end
    local point = Peds[id]
    if not point then return end

    deletePed(point)
    if point.remove then point:remove() end
    Peds[id] = nil
end

-- Clean up any peds we own when the resource stops — otherwise the entities
-- live on indefinitely until the next client world reset.
AddEventHandler('onResourceStop', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    for id, point in pairs(Peds) do
        deletePed(point)
        if point.remove then point:remove() end
        Peds[id] = nil
    end
end)
