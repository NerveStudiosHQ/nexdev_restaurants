Config = {}

Config.Businesses = {}

Config.debugPoly = false
Config.debugConfig = false -- This will tell you if a business is NOT setup correctly.

-- ============================================================================
-- Custom React UI (replaces the ox_lib context / input / alert dialogs).
-- Notifications are intentionally left alone — they still use lib.notify.
-- ============================================================================
Config.UI = {
    -- Base font for every panel. Inter is bundled — leave as-is unless you
    -- want to swap in a different system font.
    font = 'Inter',

    -- "Silver Mono" by default — the nexdev house style ported from
    -- nexdev_drugcreator: Mantine-dark surfaces, hairline borders and a
    -- silver/white accent. Every color is a CSS string (hex / rgb / hsl);
    -- change these and the whole UI re-skins on resource restart. Players
    -- can still pick their own preset via the F7 settings panel.
    colors = {
        primary      = '#ffffff', -- main accent (buttons, glow, highlights)
        primaryHover = '#e6e6e6', -- accent on hover / focus
        accent       = '#e9e9ec', -- secondary accent (near-white so filled buttons render flat white)
        onPrimary    = '#000000', -- label color on filled/accent buttons
        bg           = '#141517', -- darkest backdrop behind panels
        surface      = '#1a1b1e', -- panel surface
        surfaceAlt   = '#25262b', -- elevated rows (hover, selected)
        border       = '#373a40', -- panel border / divider
        text         = '#c1c2c5', -- primary text
        textMuted    = '#909296', -- secondary / description text
        success      = '#22c55e',
        warning      = '#f59e0b',
        danger       = '#ef4444',
    },

    -- UI preferences keybind. Pops the Settings panel where the player can
    -- pick a theme preset / custom accent, change UI scale, toggle sound,
    -- move panels around, etc. Defaults are stored client-side in
    -- localStorage so each player keeps their own preferences.
    settingsKey = 'F7',

    -- Left-side order dispatch widget for employees. Listens to the same
    -- orderCreated / orderUpdated / orderRemoved events as the in-store
    -- queue menu, so it stays in sync automatically.
    dispatch = {
        enabled     = true,
        -- Keybinds. Names follow FiveM's RegisterKeyMapping format
        -- (https://docs.fivem.net/docs/game-references/input-mapper-parameter-ids/keyboard/).
        toggleKey   = 'U',     -- toggle dispatch visible/hidden
        altToggleKey = 'I',    -- second toggle key (mirrors toggleKey)
        prevKey     = 'LEFT',  -- cycle to previous order
        nextKey     = 'RIGHT', -- cycle to next order
        -- Auto-show when a new order arrives, even if hidden. Set false to
        -- require employees to press U/I manually.
        autoShowOnNewOrder = true,
        -- Width of the panel in px.
        width       = 340,
    },
}

Config.useChairs = true -- disables or enables the build in chair system
Config.chairsTextUi = false -- If disabled it will use ox_lib radialmenu instead of textui

Config.DisabledRegisters = false -- Set this to true if you wish to disable the register system

-- Accumulated alcohol "ticks" (1 tick = 10s) required before drunk effects
-- kick in. Below the line, alcohol still drains in the background but the
-- player isn't visibly drunk — so casual sips don't slap you with motion
-- blur and wobble. Default 45 ≈ three 15-alcohol drinks back-to-back.
Config.DrunkThreshold = 45

-- Floating arrow markers above stations / crafting spots / trays. Only drawn
-- to employees that are physically inside the business zone — never visible
-- to civilians or off-duty/wrong-job players. Set to false to disable.
Config.StationIndicators = true

-- Society backend. Pick the one that matches YOUR framework:
--   'esx'      → ESX's built-in society / addon_account_data.
--   'qb'       → QBCore. Uses qb-banking if started, else qb-management.
--   'qbox'     → QBox.   Uses qbx_management (or qb-banking if you run that).
--   'external' → arbitrary banking resource. Set `Config.BankingExport`
--                below to the resource name and make sure it provides
--                :handleTransaction / :addAccountMoney exports with the
--                same signature this script expects.
--
-- Leave as 'esx' for ESX servers, 'qb' for QBCore, 'qbox' for QBox.
Config.Society = 'esx'

-- When Config.Society == 'external', the script calls
--   exports[Config.BankingExport]:handleTransaction(...)
--   exports[Config.BankingExport]:addAccountMoney(...)
-- Only used when Config.Society = 'external'.
Config.BankingExport = ''

-- Preconfigured list for prism-emotemenu (eating / drinking / consumption emotes)
Config.Emotes = {
    -- Eat / Generic
    {label = 'Eat (Generic)', command = 'eat'},
    {label = 'Drink (Generic)', command = 'drink'},

    -- Burgers / Sandwiches / Hotdogs
    {label = 'Burger', command = 'burger'},
    {label = 'Sandwich', command = 'sandwich'},
    {label = 'Hotdog', command = 'hotdog'},
    {label = 'Taco', command = 'taco'},
    {label = 'Bagel', command = 'bagel'},
    {label = 'Croissant', command = 'croissant'},

    -- Pizza
    {label = 'Pizza Slice - Jalapeño & Pepperoni', command = 'pizzaslice'},
    {label = 'Pizza Slice - Tomato & Pesto', command = 'pizzas2'},
    {label = 'Pizza Slice - Mushroom', command = 'pizzas3'},
    {label = 'Pizza Slice - Margherita', command = 'pizzas4'},
    {label = 'Pizza Slice - Double Pepperoni', command = 'pizzas5'},

    -- Sweets
    {label = 'Donut', command = 'donut'},
    {label = 'Donut Chocolate', command = 'donut2'},
    {label = 'Donut Raspberry', command = 'donut3'},
    {label = 'Macaroon', command = 'macaroon'},
    {label = 'Dessert', command = 'desert'},
    {label = 'Candy', command = 'candy'},
    {label = 'Lollipop - Red', command = 'lollipop1'},
    {label = 'Lollipop - Pink', command = 'lollipop1b'},
    {label = 'Lollipop - Green', command = 'lollipop1c'},
    {label = 'Lollipop - Blue', command = 'lollipop1d'},
    {label = 'Lollipop - Yellow', command = 'lollipop1e'},
    {label = 'Lollipop - Purple', command = 'lollipop1f'},
    {label = 'Popcorn', command = 'popcorn'},

    -- Cakes
    {label = 'Birthday Cake', command = 'cake'},
    {label = 'Baby Cake', command = 'cake2'},
    {label = 'Casino Cake', command = 'cake3'},
    {label = 'Love Cake', command = 'cake4'},
    {label = 'Unicorn Cake', command = 'cake5'},
    {label = 'Pride Cake', command = 'cake6'},
    {label = 'Chocolate Mud Cake', command = 'cake7'},

    -- Fruit / Misc Food
    {label = 'Apple', command = 'apple'},
    {label = 'Pineapple', command = 'pineapple'},
    {label = 'Beans', command = 'beans'},
    {label = 'Meat On A Stick', command = 'meat'},
    {label = 'Meat On A Fork', command = 'meat2'},

    -- Marshmallows
    {label = 'Marshmallow Stick - White', command = 'mallow'},
    {label = 'Marshmallow Stick - Pink', command = 'mallow2'},
    {label = 'Marshmallow Stick - Burnt', command = 'mallow3'},
    {label = 'Marshmallow Fork - White', command = 'mallow4'},
    {label = 'Marshmallow Fork - Pink', command = 'mallow5'},
    {label = 'Marshmallow Fork - Burnt', command = 'mallow6'},

    -- Coffee / Cup / Water
    {label = 'Coffee', command = 'coffee'},
    {label = 'Cup', command = 'cup'},
    {label = 'Water Bottle', command = 'water'},

    -- Beer
    {label = 'Beer', command = 'beer'},
    {label = 'Beer 2', command = 'beer2'},
    {label = 'Beer 3', command = 'beer3'},
    {label = 'Beer 4', command = 'beer4'},
    {label = 'Beer 5', command = 'beer5'},
    {label = 'Beer Female', command = 'beerf'},
    {label = 'Beer Female 3', command = 'beerf3'},
    {label = 'Beer Can', command = 'beercan'},
    {label = 'Beer Can 2', command = 'beercan2'},
    {label = 'Beer Can 3', command = 'beercan3'},

    -- Wine / Champagne
    {label = 'Wine', command = 'wine'},
    {label = 'Wine 2 - Bottle', command = 'wine2'},
    {label = 'Wine 3 - Bottle', command = 'wine3'},
    {label = 'Champagne', command = 'champagne'},

    -- Whiskey
    {label = 'Whiskey', command = 'whiskey'},
    {label = 'Whiskey Bottle', command = 'whiskeyb'},
    {label = 'Whiskey Bottle 2', command = 'whiskeyb2'},
    {label = 'Whiskey Bottle 3', command = 'whiskeyb3'},

    -- Cocktails
    {label = 'Mojito', command = 'mojito'},

    -- Sodas
    {label = 'Soda', command = 'soda'},
    {label = 'Soda 2 - Sprunk Can', command = 'soda2'},
    {label = "Soda 3 - P's & Q's Cup", command = 'soda3'},
    {label = 'Soda 4 - Burger Shot Cup', command = 'soda4'},
    {label = 'Soda 5 - eCola Cup', command = 'soda5'},
    {label = 'Soda 6 - eCola Light Cup', command = 'soda6'},
    {label = 'Soda 7 - Sprunk Cup', command = 'soda7'},
    {label = 'Soda 8 - Sprunk Light Cup', command = 'soda8'},
    {label = 'Soda 9 - Orange Can', command = 'soda9'},
    {label = 'Sip Soda - Sprunk', command = 'sipsoda'},
    {label = 'Sip Soda - Sprunk Light', command = 'sipsodab'},
    {label = 'Sip Soda - eCola', command = 'sipsodac'},
    {label = 'Sip Soda - eCola Light', command = 'sipsodad'},

    -- Energy Drinks
    {label = 'Energy Drink - Bottle', command = 'edrink'},
    {label = 'Energy Drink - Can', command = 'edrink2'},
    {label = 'Energy Drink - XXL Can', command = 'edrink3'},

    -- Frappes
    {label = 'Frappe', command = 'frappe'},
    {label = 'Frappe 2', command = 'frappe2'},
    {label = 'Frappe 3', command = 'frappe3'},
    {label = 'Frappe 4', command = 'frappe4'},

    -- Milkshakes
    {label = 'Milkshake - Bubblegum', command = 'mshake'},
    {label = 'Milkshake - Cherry', command = 'mshakeb'},
    {label = 'Milkshake - Chocolate', command = 'mshakec'},
    {label = 'Milkshake - Coffee', command = 'mshaked'},
    {label = 'Milkshake - Double Chocolate', command = 'mshakee'},
    {label = 'Milkshake - Frappe', command = 'mshakef'},
    {label = 'Milkshake - Lemon', command = 'mshakeg'},
    {label = 'Milkshake - Mint', command = 'mshakeh'},
    {label = 'Milkshake - Strawberry', command = 'mshakei'},
    {label = 'Milkshake - Raspberry', command = 'mshakej'},
    {label = 'Milkshake - Salted', command = 'mshakek'},
    {label = 'Milkshake - Vanilla', command = 'mshakel'},
    {label = 'Sip Milkshake - Bubblegum', command = 'sipshake'},
    {label = 'Sip Milkshake - Cherry', command = 'sipshakeb'},
    {label = 'Sip Milkshake - Chocolate', command = 'sipshakec'},
    {label = 'Sip Milkshake - Coffee', command = 'sipshaked'},
    {label = 'Sip Milkshake - Vanilla', command = 'sipshakel'},

    -- Smoking
    {label = 'Smoke', command = 'smoke'},
    {label = 'Smoke 2', command = 'smoke2'},
    {label = 'Smoke 3', command = 'smoke3'},
    {label = 'Smoke 4 (Female)', command = 'smoke4'},
    {label = 'Cigarette', command = 'cig'},
    {label = 'Cigar', command = 'cigar'},
    {label = 'Cigar 2', command = 'cigar2'},
    {label = 'Joint', command = 'joint'},
    {label = 'Joint 2', command = 'joint2'},
    {label = 'Vape', command = 'vape'},
    {label = 'Vape 2', command = 'vape2'},
}

Config.BannedWords = {
    'badword1',
}

Config.DisableOfflineShops = false -- Set to true if you wish to disable offline shops

Config.DisabledIngredientShop = false -- Set this to true if you wish to disable the ingredient shop system
Config.IngredientShops = {
    ['dairy'] = {
        name = 'Dairy Shop',

        blip = {
            id = 52,
            colour = 4,
            scale = 0.6
        },

        locations = {
            vector4(53.13, -1479.35, 28.28, 184.05),
        },

        pedModel = `mp_m_shopkeep_01`,
        distance = 2.0
    },

    ['general'] = {
        name = 'Grocery Store',

        blip = {
            id = 52,
            colour = 3,
            scale = 0.6
        },

        locations = {
            vector4(1169.26, -291.37, 68.02, 325.32),
        },

        pedModel = `mp_m_shopkeep_01`,
        distance = 2.0
    },

    ['butcher'] = {
        name = 'The Butcher',

        blip = {
            id = 52,
            colour = 2,
            scale = 0.6
        },

        locations = {
            vector4(-68.79, 6266.38, 30.19, 56.13),
        },

        pedModel = `mp_m_shopkeep_01`,
        distance = 2.0
    },

    ['farmers'] = {
        name = 'Farmers Market',

        blip = {
            id = 52,
            colour = 2,
            scale = 0.6
        },

        locations = {
            vector4(1677.68, 4882.17, 41.04, 41.19),
        },

        pedModel = `mp_m_shopkeep_01`,
        distance = 2.0
    },
}