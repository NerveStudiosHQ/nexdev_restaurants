-- Auto-apply sql.sql at resource start so the user doesn't have to run it
-- by hand whenever a new table / column is added. Every statement in that
-- file is already idempotent (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE
-- ... ADD COLUMN IF NOT EXISTS`), so running them on every boot is a no-op
-- when the schema is already up to date.
--
-- Failures are logged but don't abort the resource — if e.g. the DB is
-- unreachable, the rest of the script still loads and we just won't have
-- the schema. The first DB-touching call will fail with a clearer error
-- and the boss can fix the connection without needing a fresh restart.

-- Global flag downstream boot threads (server/global.lua, server/orders.lua)
-- spin on before issuing any SELECTs / INSERTs. Set to true after the
-- migration thread finishes one full pass. Never reset.
schemaReady = false

local SQL_FILE = 'sql.sql'

-- Strip `-- line comments`, `/* block */`, surrounding whitespace, then
-- split on top-level `;` (which we treat as the statement terminator
-- regardless of context because DDL in our schema doesn't quote semis).
local function splitStatements(src)
    -- Drop /* ... */ blocks
    src = src:gsub('/%*.-%*/', '')
    -- Drop `-- ...` line comments
    local cleaned = {}
    for line in src:gmatch('([^\n]*)\n?') do
        local stripped = line:gsub('%s*%-%-.*$', '')
        cleaned[#cleaned+1] = stripped
    end
    src = table.concat(cleaned, '\n')

    local statements = {}
    for stmt in src:gmatch('([^;]+)') do
        local trimmed = stmt:gsub('^%s+', ''):gsub('%s+$', '')
        if trimmed ~= '' then
            statements[#statements+1] = trimmed
        end
    end
    return statements
end

CreateThread(function()
    -- Flip schemaReady=true even on the bail paths so downstream boot
    -- threads don't deadlock waiting on a migration that's never coming.
    -- If the schema is actually missing, the next DB call surfaces a real
    -- error — preferable to a silent hang.
    local content = LoadResourceFile(GetCurrentResourceName(), SQL_FILE)
    if not content or content == '' then
        print(('[nexdev_restaurants] migrations: %s missing or empty — skipping schema sync'):format(SQL_FILE))
        schemaReady = true
        return
    end

    local statements = splitStatements(content)
    if #statements == 0 then
        print('[nexdev_restaurants] migrations: no statements found in sql.sql')
        schemaReady = true
        return
    end

    local applied, failed = 0, 0
    for i = 1, #statements do
        local stmt = statements[i]
        -- MySQL.query.await throws on error; pcall so one bad statement
        -- doesn't abort the rest of the migration.
        local ok, err = pcall(function()
            return MySQL.query.await(stmt)
        end)
        if ok then
            applied = applied + 1
        else
            failed = failed + 1
            -- Trim the statement preview so the log line stays readable.
            local preview = stmt:gsub('%s+', ' '):sub(1, 80)
            print(('[nexdev_restaurants] migrations: statement #%s failed (%s) → %s'):format(i, tostring(err), preview))
        end
    end

    print(('[nexdev_restaurants] migrations: applied %s statement%s (%s failed)'):format(
        applied, applied == 1 and '' or 's', failed
    ))

    schemaReady = true
end)
