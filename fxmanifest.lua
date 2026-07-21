fx_version 'cerulean'
game 'gta5'

name 'nexdev_businesses'
description 'Business management script for FiveM/ESX/QBCore/QBox'
author 'NEX Development | Donk'
version '1.0.0'

lua54 'yes'
use_experimental_fxv2_oal 'yes'

shared_scripts {
    '@ox_lib/init.lua',
    'modules/framework/detect.lua',
    'cfg.lua',
}

client_scripts {
    'modules/framework/client.lua',
    'modules/framework/peds.lua',
    'client/nui.lua',
    'client/lines.lua',
    'client/crafting.lua',
    'modules/points.lua',
    'client/business.lua',
    'client/foodUse.lua',
    'client/manager.lua',
    'client/manager_ui.lua',
    'client/customer_shop.lua',
    'client/registers.lua',
    'client/orders.lua',
    'client/global.lua',
    'client/setup.lua',
    'client/zone_editor.lua',
    'client/setup_ui.lua',
    'client/admin_ui.lua',
    'client/indicators.lua',
    'client/dispatch.lua',
}

server_scripts {
    '@oxmysql/lib/MySQL.lua',
    'modules/framework/server.lua',
    'server/migrations.lua',
    'modules/points.lua',
    'server/versionchecks.lua',
    'server/itemRegistry.lua',
    'server/crafting.lua',
    'server/global.lua',
    'server/ingredientShops.lua',
    'server/items.lua',
    'server/foodUse.lua',
    'server/offlineShop.lua',
    'server/orders.lua',
    'server/setup.lua',
    'server/admin.lua',
}

ui_page 'web/dist/index.html'

files {
    'locales/*.json',
    'sql.sql',
    'install/items.lua',
    'modules/utils/client.lua',
    'images/*.png',
    'web/dist/index.html',
    'web/dist/assets/*.js',
    'web/dist/assets/*.css',
}

escrow_ignore {
    'cfg.lua',
    'install/*',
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
