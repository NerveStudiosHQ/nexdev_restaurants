fx_version 'cerulean'
game 'gta5'

name 'nexdev_restaurants'
description 'Restaurant management script for FiveM/ESX/QBCore/QBox'
author 'NEX.dev (donk)'
version '1.0.0'

lua54 'yes'
use_experimental_fxv2_oal 'yes'

shared_scripts {
    '@ox_lib/init.lua',
    'shared/framework.lua',
    'config.lua',
}

client_scripts {
    'client/framework.lua',
    'client/peds.lua',
    'client/ui.lua',
    'client/lines.lua',
    'client/crafting.lua',
    'shared/points.lua',
    'client/business.lua',
    'client/food.lua',
    'client/manager.lua',
    'client/manager_ui.lua',
    'client/shop.lua',
    'client/registers.lua',
    'client/orders.lua',
    'client/core.lua',
    'client/setup.lua',
    'client/editor.lua',
    'client/setup_ui.lua',
    'client/admin_ui.lua',
    'client/indicators.lua',
    'client/dispatch.lua',
}

server_scripts {
    '@oxmysql/lib/MySQL.lua',
    'server/framework.lua',
    'server/migrations.lua',
    'shared/points.lua',
    'server/checks.lua',
    'server/registry.lua',
    'server/crafting.lua',
    'server/core.lua',
    'server/ingredients.lua',
    'server/items.lua',
    'server/food.lua',
    'server/shop.lua',
    'server/orders.lua',
    'server/setup.lua',
    'server/admin.lua',
    'server/version_check.lua',
}

ui_page 'web/dist/index.html'

files {
    'locales/*.json',
    -- Loaded client-side through `require 'client.utils'`. ox_lib's client
    -- require resolves modules with LoadResourceFile, which can only see files
    -- the client actually downloaded, so this MUST stay listed here. It is not
    -- a client_script (it returns a module table), so files{} is the only place
    -- it can live. Dropping this line breaks every client module that requires
    -- it and cascades into "circular-dependency" errors on the rest.
    'client/utils.lua',
    'images/*.png',
    'web/dist/index.html',
    'web/dist/assets/*.js',
    'web/dist/assets/*.css',
    -- The UI font ships with the resource rather than being pulled from
    -- Google Fonts at runtime: a remote @import from the nui:// origin is
    -- unreliable, and when it fails the panels silently render in the system
    -- sans instead of the configured face.
    'web/dist/assets/*.woff2',
}

escrow_ignore {
    'config.lua',
    'shared/items.lua',
}

dependencies {
	'/server:6279',
    '/gameBuild:2372',
	'/onesync',
    'oxmysql',
	'ox_lib',
    'ox_inventory',
    'ox_target',
}
