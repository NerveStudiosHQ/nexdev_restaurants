local MySQL = MySQL
local db = {}

-- Decodes the JSON-stored fields on a business_items row in place.
-- Items rows store recipe and station as TEXT; everything that reads them
-- expects Lua tables, so normalize at the DB boundary.
local function decodeItemRow(row)
    if not row then return row end

    if type(row.recipe) == 'string' then
        local ok, decoded = pcall(json.decode, row.recipe)
        row.recipe = ok and decoded or {}
    elseif row.recipe == nil then
        row.recipe = {}
    end

    local stationRaw = row.station
    if type(stationRaw) == 'string' then
        local ok, decoded = pcall(json.decode, stationRaw)
        stationRaw = ok and decoded or nil
    end
    if type(stationRaw) == 'table' then
        row.station = stationRaw
    elseif type(stationRaw) == 'number' and stationRaw > 0 then
        row.station = { stationRaw }
    else
        row.station = {}
    end

    -- Normalize the override amount: keep it numeric, drop anything else
    -- (including SQL NULL, which already comes through as nil).
    local na = row.nutrition_amount
    row.nutrition_amount = type(na) == 'number' and na or nil

    local aa = row.alcohol_amount
    row.alcohol_amount = type(aa) == 'number' and aa or nil

    return row
end

local SELECT_ALL_ITEMS = 'SELECT * FROM business_items'
function db.GetBusinessItems()
    local rows = MySQL.query.await(SELECT_ALL_ITEMS) or {}
    for i = 1, #rows do decodeItemRow(rows[i]) end
    return rows
end

-- Single item by id. Always hits SQL; callers should not memoize.
local SELECT_ITEM = 'SELECT * FROM business_items WHERE id = ?'
function db.getItem(id)
    if not id then return nil end
    local rows = MySQL.query.await(SELECT_ITEM, { id })
    return rows and decodeItemRow(rows[1]) or nil
end

-- All items for one business. Always hits SQL.
local SELECT_BUSINESS_ITEMS = 'SELECT * FROM business_items WHERE business = ?'
function db.getItemsForBusiness(business)
    if not business then return {} end
    local rows = MySQL.query.await(SELECT_BUSINESS_ITEMS, { business }) or {}
    for i = 1, #rows do decodeItemRow(rows[i]) end
    return rows
end

local INSERT_ITEM = 'INSERT INTO business_items (business, label, description, url, recipe, type) VALUES (?, ?, ?, ?, ?, ?)'
function db.insertItem(business, label, url, description, recipe, type)
    return MySQL.insert.await(INSERT_ITEM, { business, label, url, description, recipe, type})
end

-- All write helpers below use `.await`. Without it MySQL.prepare /
-- MySQL.insert dispatch the query asynchronously and return immediately,
-- so any code that reads the row back right after writing (autoAvailability,
-- rebuildStation, etc.) sees stale state. That stale read is what made
-- created items not appear at stations until /ensure — the restart's
-- startup loop happened to read after the writes had finally committed.
local UPDATE_ITEM = 'UPDATE `business_items` SET `label` = ?, `description` = ?, `url` = ? WHERE `id` = ?'
function db.updateItem(id, label, description, url)
    MySQL.prepare.await(UPDATE_ITEM, { label, description, url, id })
end

local UPDATE_RECIPE = 'UPDATE `business_items` SET `recipe` = ? WHERE `id` = ?'
function db.updateRecipe(id, recipe)
    MySQL.prepare.await(UPDATE_RECIPE, { recipe, id })
end

local UPDATE_EMOTE = 'UPDATE `business_items` SET `emote` = ? WHERE `id` = ?'
function db.updateEmote(id, emote)
    MySQL.prepare.await(UPDATE_EMOTE, { emote, id })
end

local UPDATE_STATION = 'UPDATE `business_items` SET `station` = ? WHERE `id` = ?'
function db.updateStation(id, station)
    MySQL.prepare.await(UPDATE_STATION, { station, id })
end

local UPDATE_AVAILABILITY = 'UPDATE `business_items` SET `inuse` = ? WHERE `id` = ?'
function db.updateAvailability(id, inuse)
    MySQL.prepare.await(UPDATE_AVAILABILITY, { inuse, id })
end

local UPDATE_PRICE = 'UPDATE `business_items` SET `price` = ? WHERE `id` = ?'
function db.updatePrice(id, price)
    MySQL.prepare.await(UPDATE_PRICE, { price, id })
end

-- Pass `nil` to clear the override and fall back to the nutrition-derived
-- default; any other value is written through verbatim.
local UPDATE_NUTRITION_AMOUNT = 'UPDATE `business_items` SET `nutrition_amount` = ? WHERE `id` = ?'
function db.updateNutritionAmount(id, amount)
    MySQL.prepare.await(UPDATE_NUTRITION_AMOUNT, { amount, id })
end

-- Pass `nil` to clear the alcohol override (fall back to recipe-derived
-- alcohol); any 0-100 value replaces it on consumption.
local UPDATE_ALCOHOL_AMOUNT = 'UPDATE `business_items` SET `alcohol_amount` = ? WHERE `id` = ?'
function db.updateAlcoholAmount(id, amount)
    MySQL.prepare.await(UPDATE_ALCOHOL_AMOUNT, { amount, id })
end

local DELETE_ITEM = 'DELETE FROM `business_items` WHERE `id` = ?'
function db.deleteItem(id)
    MySQL.prepare.await(DELETE_ITEM, { id })
end

-- DUI --
local REPLACE_DUI = 'UPDATE `business_data` set `dui` = ? where `business` = ?'
function db.updateDui(id, recipe)
    MySQL.prepare.await(REPLACE_DUI, { recipe, id })
end

local INSERT_DUI = 'INSERT INTO business_data (business, dui) VALUES (?, ?)'
function db.insertDui(business, dui)
    MySQL.insert.await(INSERT_DUI, {business, dui})
end

local GET_DUI = 'SELECT * FROM business_data'
function db.getDui()
    return MySQL.query.await(GET_DUI)
end

-- Live DUI lookup for a single business. Returns the decoded { id = url, ... }
-- table or nil. Always hits SQL.
local GET_BUSINESS_DUI = 'SELECT dui FROM business_data WHERE business = ?'
function db.getBusinessDui(business)
    if not business then return nil end
    local rows = MySQL.query.await(GET_BUSINESS_DUI, { business })
    local row = rows and rows[1]
    if not row or not row.dui then return nil end
    local ok, decoded = pcall(json.decode, row.dui)
    return ok and decoded or nil
end

-- Atomic upsert for a business's DUI table. Used by the SetImage / ResetImage
-- handlers so we don't rely on a server-side cache to know whether the row
-- already exists.
local UPSERT_DUI = 'INSERT INTO business_data (business, dui) VALUES (?, ?) ON DUPLICATE KEY UPDATE dui = VALUES(dui)'
function db.upsertBusinessDui(business, duiTable)
    if not business then return end
    MySQL.prepare.await(UPSERT_DUI, { business, json.encode(duiTable or {}) })
end

-- Boss-placed points (stations, stashes, registers, etc.) --
local GET_POINTS = 'SELECT `id`, `business`, `point_type`, `data` FROM business_points ORDER BY id ASC'
function db.getPoints()
    return MySQL.query.await(GET_POINTS)
end

local INSERT_POINT = 'INSERT INTO business_points (business, point_type, data) VALUES (?, ?, ?)'
function db.insertPoint(business, pointType, data)
    return MySQL.insert.await(INSERT_POINT, { business, pointType, data })
end

local UPDATE_POINT_DATA = 'UPDATE business_points SET data = ? WHERE id = ?'
function db.updatePointData(id, data)
    return MySQL.update.await(UPDATE_POINT_DATA, { data, id })
end

local DELETE_POINT = 'DELETE FROM business_points WHERE id = ? AND business = ?'
function db.deletePoint(id, business)
    return MySQL.update.await(DELETE_POINT, { id, business })
end

local DELETE_POINT_TYPE = 'DELETE FROM business_points WHERE business = ? AND point_type = ?'
function db.deletePointType(business, pointType)
    return MySQL.update.await(DELETE_POINT_TYPE, { business, pointType })
end

-- ============================================================================
-- Offline shop stock — replaces the old ox_inventory stash. Items are stocked
-- by employees via the dashboard, customers buy them via the offline shop
-- ped, and the (business, bId) row tracks how many of each menu item is
-- available. Price is NEVER stored here; it's joined live from business_items
-- so price edits in the manager dashboard are reflected immediately.
-- ============================================================================

-- All rows for a business joined with the live price from business_items.
-- Filters to items that still have stock. Drives the custom React shop UI
-- (server/offlineShop.lua → fetchCustomerShop). Price is joined from
-- business_items so price edits in the manager dashboard are reflected
-- immediately on the shelves.
local SELECT_SHOP_STOCK = [[
    SELECT s.bId, s.count, i.label, i.url, i.price
    FROM business_shop_stock s
    INNER JOIN business_items i ON i.id = s.bId AND i.business = s.business
    WHERE s.business = ? AND s.count > 0
    ORDER BY i.label
]]
function db.getShopStock(business)
    return MySQL.query.await(SELECT_SHOP_STOCK, { business }) or {}
end

-- Atomic upsert. Adds `count` to the row, creating it if missing. Avoids
-- read-modify-write races when two employees stock the same item.
local UPSERT_SHOP_STOCK = [[
    INSERT INTO business_shop_stock (business, bId, count)
    VALUES (?, ?, ?)
    ON DUPLICATE KEY UPDATE count = count + VALUES(count)
]]
function db.addShopStock(business, bId, count)
    if not business or not bId or not count or count <= 0 then return false end
    return MySQL.insert.await(UPSERT_SHOP_STOCK, { business, bId, count })
end

-- Decrement with floor at 0. Returns the row id on success (truthy) or 0 if
-- the row didn't exist / had less than `count` available.
local DECREMENT_SHOP_STOCK = [[
    UPDATE business_shop_stock
    SET count = count - ?
    WHERE business = ? AND bId = ? AND count >= ?
]]
function db.removeShopStock(business, bId, count)
    if not business or not bId or not count or count <= 0 then return false end
    local affected = MySQL.update.await(DECREMENT_SHOP_STOCK, { count, business, bId, count })
    return (affected or 0) > 0
end

-- Wipe one item entirely. Used when the boss deletes the menu item.
local DELETE_SHOP_STOCK_ITEM = 'DELETE FROM business_shop_stock WHERE business = ? AND bId = ?'
function db.clearShopStockItem(business, bId)
    return MySQL.update.await(DELETE_SHOP_STOCK_ITEM, { business, bId })
end

-- Wipe an entire business's stock. Not currently called, but handy for
-- /resetbusiness style admin commands later.
local DELETE_SHOP_STOCK_BUSINESS = 'DELETE FROM business_shop_stock WHERE business = ?'
function db.clearShopStockBusiness(business)
    return MySQL.update.await(DELETE_SHOP_STOCK_BUSINESS, { business })
end

-- ============================================================================
-- Allowed-item registry (business_allowed_items). Names are ox_inventory
-- item codes; labels resolve live from ox_inventory at read time so this
-- table only stores the curation state.
-- ============================================================================

local SELECT_ALLOWED_ITEMS = 'SELECT name, label, category, hidden FROM business_allowed_items ORDER BY name ASC'
function db.getAllowedItems()
    return MySQL.query.await(SELECT_ALLOWED_ITEMS) or {}
end

-- Seeder insert: never touches an existing row, so admin edits (including
-- soft-deletes) survive restarts. The label is a display fallback only —
-- ox_inventory's live label wins when the item exists there.
local SEED_ALLOWED_ITEM = 'INSERT IGNORE INTO business_allowed_items (name, label, category) VALUES (?, ?, ?)'
function db.seedAllowedItem(name, label, category)
    return MySQL.insert.await(SEED_ALLOWED_ITEM, { name, label, category or 'ingredient' })
end

-- Admin add: creates the row, or un-hides / re-categorizes it if it already
-- exists (covers "admin removed a seeded item, then changed their mind").
local UPSERT_ALLOWED_ITEM = [[
    INSERT INTO business_allowed_items (name, label, category, hidden)
    VALUES (?, ?, ?, 0)
    ON DUPLICATE KEY UPDATE label = VALUES(label), category = VALUES(category), hidden = 0
]]
function db.upsertAllowedItem(name, label, category)
    return MySQL.insert.await(UPSERT_ALLOWED_ITEM, { name, label, category or 'ingredient' })
end

-- Soft delete — see the sql.sql comment on `hidden`.
local HIDE_ALLOWED_ITEM = 'UPDATE business_allowed_items SET hidden = 1 WHERE name = ?'
function db.hideAllowedItem(name)
    return MySQL.update.await(HIDE_ALLOWED_ITEM, { name })
end

-- ============================================================================
-- Admin business-editor queries.
-- ============================================================================

local DELETE_BUSINESS_POINTS = 'DELETE FROM business_points WHERE business = ?'
function db.deleteBusinessPoints(business)
    return MySQL.update.await(DELETE_BUSINESS_POINTS, { business })
end

local DELETE_BUSINESS_ITEMS = 'DELETE FROM business_items WHERE business = ?'
function db.deleteBusinessItems(business)
    return MySQL.update.await(DELETE_BUSINESS_ITEMS, { business })
end

local DELETE_BUSINESS_DATA = 'DELETE FROM business_data WHERE business = ?'
function db.deleteBusinessData(business)
    return MySQL.update.await(DELETE_BUSINESS_DATA, { business })
end

local DELETE_BUSINESS_ORDERS = 'DELETE FROM business_orders WHERE business = ?'
function db.deleteBusinessOrders(business)
    return MySQL.update.await(DELETE_BUSINESS_ORDERS, { business })
end

-- ============================================================================
-- Active customer orders. See sql.sql `business_orders` table comments.
-- These rows let pending / ready orders survive resource restarts so the
-- customer doesn't lose their money if the server is restarted mid-order.
-- ============================================================================

local INSERT_ORDER = [[
    INSERT INTO business_orders
        (business, order_point_idx, customer_cid, customer_name, payment_type, total, items, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
]]
function db.insertOrder(business, orderPointIdx, customerCid, customerName, paymentType, total, itemsJson, status)
    return MySQL.insert.await(INSERT_ORDER, {
        business, orderPointIdx, tostring(customerCid or ''), tostring(customerName or ''),
        paymentType, total, itemsJson, status or 'pending',
    })
end

local UPDATE_ORDER_STATUS = 'UPDATE business_orders SET status = ? WHERE id = ?'
function db.updateOrderStatus(id, status)
    if not id then return false end
    return MySQL.update.await(UPDATE_ORDER_STATUS, { status, id })
end

local DELETE_ORDER = 'DELETE FROM business_orders WHERE id = ?'
function db.deleteOrder(id)
    if not id then return false end
    return MySQL.update.await(DELETE_ORDER, { id })
end

-- All active orders for every business — used at resource start to repopulate
-- the in-memory queue. The `items` column is JSON-encoded on write and
-- decoded here so callers see a Lua table.
local SELECT_ACTIVE_ORDERS = [[
    SELECT id, business, order_point_idx, customer_cid, customer_name,
           payment_type, total, items, status, UNIX_TIMESTAMP(created_at) AS created_at
    FROM business_orders
    ORDER BY id ASC
]]
function db.getActiveOrders()
    local rows = MySQL.query.await(SELECT_ACTIVE_ORDERS) or {}
    for i = 1, #rows do
        local r = rows[i]
        if type(r.items) == 'string' then
            local ok, decoded = pcall(json.decode, r.items)
            r.items = ok and decoded or {}
        end
    end
    return rows
end

-- Look up active orders by customer cid — for "you have pending orders"
-- notifies when the customer reconnects.
local SELECT_ORDERS_FOR_CUSTOMER = [[
    SELECT id, business, status, total
    FROM business_orders
    WHERE customer_cid = ?
]]
function db.getOrdersForCustomer(customerCid)
    if not customerCid then return {} end
    return MySQL.query.await(SELECT_ORDERS_FOR_CUSTOMER, { tostring(customerCid) }) or {}
end

return db