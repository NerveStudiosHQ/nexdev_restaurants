-- ============================================================================
-- Allowed-item registry.
--
-- Replaces the old "any ox_inventory item with foodType + nutrition" filter
-- (and every free-typed item-code input) with a curated list of items that
-- businesses may use as ingredients / recipe components.
--
--   • Seeded on boot from install/items.lua into `business_allowed_items`
--     (INSERT IGNORE — existing rows are never touched, so in-game admin
--     changes always survive restarts).
--   • Players pick from this list in the UI; they never type item codes.
--   • Admins extend / trim the list live via /businessadmin. Removing a
--     seeded item soft-hides it (hidden=1) so the seeder can't resurrect it.
--
-- Labels are resolved live from ox_inventory so the table only stores the
-- curation state, never a stale copy of item metadata.
-- ============================================================================

local db = require 'modules.db.main'
local Utils = require 'modules.utils.server'

local function isAdmin(source)
    return IsPlayerAceAllowed(source, 'nexdev_restaurants.admin') or IsPlayerAceAllowed(source, 'command')
end

-- --------------------------------------------------------------------------
-- Boot-time seed from install/items.lua.
-- --------------------------------------------------------------------------

-- --------------------------------------------------------------------------
-- Membership cache. Declared ABOVE the seed thread so the closures below
-- capture the local (referencing it earlier would silently resolve to a nil
-- global — Lua locals only exist after their declaration point).
-- --------------------------------------------------------------------------

local allowedSet = nil

local function invalidateCache()
    allowedSet = nil
end

-- Load install/items.lua without going through ox_lib's require — a plain
-- LoadResourceFile + load() has no module-path resolution to trip over and
-- surfaces the real error message when the file itself is broken.
local function loadSeedFile()
    local raw = LoadResourceFile(GetCurrentResourceName(), 'install/items.lua')
    if not raw or raw == '' then
        return nil, 'file missing or empty'
    end

    -- Defensive: strip a UTF-8 BOM if an editor re-added one; load() on a
    -- string does not skip it the way luaL_loadfile does.
    if raw:sub(1, 3) == '\239\187\191' then
        raw = raw:sub(4)
    end

    local chunk, err = load(raw, '@install/items.lua')
    if not chunk then
        return nil, err
    end

    local ok, result = pcall(chunk)
    if not ok then
        return nil, result
    end
    if type(result) ~= 'table' then
        return nil, ('expected the file to return a table, got %s'):format(type(result))
    end
    return result
end

CreateThread(function()
    while not schemaReady do Wait(100) end

    local seed, err = loadSeedFile()
    if not seed then
        print(('[nexdev_restaurants] itemRegistry: could not load install/items.lua (%s) — skipping seed'):format(tostring(err)))
        return
    end

    local seeded = 0
    for i = 1, #seed do
        local entry = seed[i]
        local name, label, category
        if type(entry) == 'string' then
            name = entry
        elseif type(entry) == 'table' then
            name = entry.name
            label = entry.label
            category = entry.category
        end
        if type(name) == 'string' and name:match('^[%w_-]+$') then
            db.seedAllowedItem(name, type(label) == 'string' and label or nil, category)
            seeded = seeded + 1
        end
    end
    invalidateCache()
    print(('[nexdev_restaurants] itemRegistry: seed synced (%s entries)'):format(seeded))
end)

-- --------------------------------------------------------------------------
-- Fast membership check — used by recipe validation (Utils.reformatRecipe,
-- prep-recipe ingredient parsing) so the curated list is enforced server-
-- side, not just in the picker UI. Cached (see the declarations up top);
-- invalidated on every registry mutation and refreshed lazily.
-- --------------------------------------------------------------------------

-- oxmysql returns TINYINT(1) columns as Lua BOOLEANS, not numbers — a plain
-- `hidden == 0` check is never true for `false` and silently empties the
-- whole allowed set. Normalize both representations here.
local function isHiddenRow(v)
    return v == 1 or v == true
end

-- Global on purpose: called from modules/utils/server.lua and server/setup.lua.
function IsAllowedBusinessItem(name)
    if type(name) ~= 'string' then return false end
    if not allowedSet then
        allowedSet = {}
        local rows = db.getAllowedItems()
        for i = 1, #rows do
            if not isHiddenRow(rows[i].hidden) then
                allowedSet[rows[i].name] = true
            end
        end
    end
    return allowedSet[name] == true
end

-- --------------------------------------------------------------------------
-- Resolution — merge DB rows with live ox_inventory metadata.
-- --------------------------------------------------------------------------

local function resolveAll(includeHidden)
    local rows = db.getAllowedItems()
    local oxItems = exports.ox_inventory:Items() or {}
    local out = {}

    for i = 1, #rows do
        local r = rows[i]
        local hidden = isHiddenRow(r.hidden)
        if includeHidden or not hidden then
            local ox = oxItems[r.name]
            local foodType = ox and ox.foodType
            if type(foodType) == 'table' then foodType = foodType[1] end

            out[#out+1] = {
                name     = r.name,
                -- Live ox_inventory label wins; the stored label is only a
                -- fallback for entries ox doesn't know (or before it loads).
                label    = (ox and ox.label) or (r.label and r.label ~= '' and r.label) or r.name,
                -- `type` keeps the shape the old gatherIngredients() payload
                -- used (station food/drink filtering reads it).
                type     = foodType or r.category or 'ingredient',
                category = r.category or 'ingredient',
                hidden   = hidden,
                -- Item code isn't registered in ox_inventory — surfaced in
                -- the admin panel so a typo'd entry is visible, filtered out
                -- of the player-facing picker so nobody builds a recipe on it.
                missing  = ox == nil,
            }
        end
    end

    table.sort(out, function(a, b) return (a.label or '') < (b.label or '') end)
    return out
end

-- Player-facing picker source. Only live, non-hidden, ox-registered items.
lib.callback.register('nexdev_restaurants:server:getAllowedItems', function(_source)
    local all = resolveAll(false)
    local out = {}
    for i = 1, #all do
        if not all[i].missing then out[#out+1] = all[i] end
    end
    return out
end)

-- Admin view — includes hidden + missing entries so the registry can be
-- audited from the in-game panel.
lib.callback.register('nexdev_restaurants:server:adminListAllowedItems', function(source)
    if not isAdmin(source) then return {} end
    return resolveAll(true)
end)

lib.callback.register('nexdev_restaurants:server:adminAddAllowedItem', function(source, data)
    if not isAdmin(source) then return false, 'Not authorized' end
    if type(data) ~= 'table' then return false, 'Invalid request' end

    local name = type(data.name) == 'string' and data.name:lower():gsub('%s+', '') or ''
    if not name:match('^[%w_-]+$') or #name > 64 then
        return false, 'Invalid item name'
    end

    local oxItems = exports.ox_inventory:Items() or {}
    if not oxItems[name] then
        return false, ('"%s" is not a registered ox_inventory item'):format(name)
    end

    local category = type(data.category) == 'string' and data.category:gsub('[^%w_-]', '') or 'ingredient'
    if category == '' then category = 'ingredient' end

    db.upsertAllowedItem(name, oxItems[name].label, category)
    invalidateCache()
    return true
end)

lib.callback.register('nexdev_restaurants:server:adminRemoveAllowedItem', function(source, name)
    if not isAdmin(source) then return false, 'Not authorized' end
    if type(name) ~= 'string' or not name:match('^[%w_-]+$') then
        return false, 'Invalid item name'
    end
    db.hideAllowedItem(name)
    invalidateCache()
    return true
end)
