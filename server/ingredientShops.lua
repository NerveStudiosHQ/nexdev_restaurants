if Config.DisabledIngredientShop then return end

local Shops = {}


for k, v in pairs(exports.ox_inventory:Items()) do
    if v.shopType and v.price and Config.IngredientShops[v.shopType] then
        if not Shops[v.shopType] then Shops[v.shopType] = {} end

        local index = #Shops[v.shopType]+1

        Shops[v.shopType][index] = {
            label = v.label,
            name = k,
            price = v.price,
        }
    end
end

for k, v in pairs(Shops) do
    if Config.IngredientShops[k] then
        table.sort(v, function(a, b) return a.label < b.label end)

        local shopData = Config.IngredientShops[k]

        for i = 1, #shopData.locations do
            shopData.locations[i] = vec3(shopData.locations[i].x, shopData.locations[i].y, shopData.locations[i].z)
        end

        shopData.inventory = v

        exports.ox_inventory:RegisterShop(('NexdevIngredients%s'):format(k), shopData)
    end
end
