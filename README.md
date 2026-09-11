# nexdev_restaurants

Full-featured restaurant management script for FiveM. Works on **ESX**, **QBCore**, and **QBox** out of the box — the script auto-detects which framework you're running. Bosses run their own restaurants, bars, and shops — set up the floor plan in-game, design menu items + recipes, hire staff via your framework's jobs, take customer orders, hand food over the counter, and run an offline shopkeeper ped when nobody is on shift.

Ships with a custom React + Tailwind UI bundled and ready — no build steps, no extra dependencies. Drag, drop, start.

**Author:** NEX.dev (donk)
**Frameworks:** ESX (es_extended 1.10+) · QBCore (qb-core) · QBox (qbx_core)
**Version:** 1.0.0

---

## Features

- **In-game setup tool** (`/setupbusiness`) — drop zones, prep stations, stashes, registers, trays, chairs, an offline shopkeeper ped, manager menu, and order counters from a tablet-style React UI. Optional `object_gizmo` integration for fine-grained placement.
- **Custom React dashboard** (`/managebusiness`) — bosses edit menu items, prices, recipes, station assignments, paintings, and the offline shop's stock without touching SQL.
- **Two-vector order counters** — separate customer-facing order counter and back-of-house queue terminal so the kitchen isn't standing on the customer counter.
- **Custom offline shop UI** — purpose-built React shop (proximity-checked buys, cash/bank payment toggle, atomic stock + money handling, society auto-deposit).
- **Persisted orders** — customer orders survive resource restarts. Money is never lost to a reboot; employees can complete pending orders after the server comes back up.
- **Auto SQL migrations** — runs `sql.sql` on first boot and applies any new tables / columns on upgrade. No manual schema steps.
- **Society banking** — sales deposit directly into the business's society account. ESX (`addon_account_data`), QBCore (`qb-banking` / `qb-management`), QBox (`qbx_management`), or any external banking resource — all selectable via config.
- **Responsive UI** — `1080p / 1440p / 4K` auto-scale (crisp at every resolution).
- **One-knob theming** — the interface is flat black with white text; the only styling option is `Config.Accent` in `config.lua`. Set one colour and every button, active tab, focus ring and chart bar re-tints on restart, with the hover shade and the label colour on filled buttons derived automatically so a light or dark accent both stay readable. The UI font ships with the resource, so it renders the same for everyone regardless of their connection. The Preferences panel (default `F7`) is per-player: console scale, animations and order-sound, saved locally.
- **Order ticket widget** — live in-restaurant dispatch panel for staff (toggle `U` / `I`, cycle `←` / `→`). Color-ramps by age so stale tickets stand out.
- **Standalone crafting** — stations and prep areas open a built-in craft
  panel (live have/need counts, quantity, progress) instead of ox_inventory
  craft benches, so **stock ox_inventory works** — no modified build needed.
  Outputs are real ox_inventory items: boss-created menu items are handed out
  as `business_tempitem` with their custom label/image/description metadata.
  Sub-1 ingredient quantities (e.g. `kitchenknife:0.01`) act as tools —
  required in the inventory but not consumed.
- **Curated item picker** — nobody types item codes. Every recipe / prep-recipe / ingredient input is a searchable picker with item art (resource `images/` first, `ox_inventory` web images as fallback), fed by the allowed-item registry.
- **Allowed-item registry** — seeded from `shared/items.lua` into the `business_allowed_items` table on boot; admins add / remove items live in game via `/businessadmin`. The server enforces the list on every recipe write.
- **Admin business editor** (`/businessadmin`) — list every business, create new shells, edit label / job binding / society, and delete a DB-created business (points, items, stock, orders — everything) without touching SQL. Requires ACE `nexdev_restaurants.admin` or `command`.
- **Locator lines** — while browsing prep stations or placed equipment in the UI, a 3D line is drawn from the player to each point in the world; the hovered row lights up, so you always know which crafting area a menu entry refers to.
- **Reposition without re-adding** — the setup tool's Points screen and the new "Placed equipment" tab in `/managebusiness` offer *Move here* (snap to your position) and gizmo fine-tuning on every station / stash / prep area / tray / register / counter, preserving the point's DB id so stashes and stations never orphan.

---

## Upgrading / event rename notice

The resource has been renamed twice: `nex_businesses` → `nexdev_businesses` →
**`nexdev_restaurants`**. Update your folder name and `server.cfg` `ensure`
line. Everything else moved with it:

- **Events / callbacks / context-menu ids** — the old mixed `nex_businesses:` /
  `nex_business:` / `nex:` / `nexdev_businesses:` prefixes are now a single
  consistent `nexdev_restaurants:` prefix (lowercase `:server:` / `:client:`).
  Update any of your own resources that hook this script's events.
- **ACE permission** — now `nexdev_restaurants.admin`. Neither
  `nex_businesses.admin` nor `nexdev_businesses.admin` is accepted any more, so
  update your `server.cfg`:

  ```cfg
  add_ace group.admin nexdev_restaurants.admin allow
  ```
- **Inventory ids** — stashes / craft stations / shops register as
  `NexdevBusinessStash…` / `Nexdev_Business_…` / `Nexdev_Crafting_…` /
  `NexdevShop…` / `NexdevIngredients…`. Existing stash contents stored under
  the old names are migrated automatically on first boot (see the UPDATE
  statements at the top of `sql.sql`).
- The `business_*` SQL tables keep their names — no business data is touched.

---

## Requirements

| Resource | Minimum version |
|---|---|
| `oxmysql` | 2.4.0 |
| `ox_lib` | 3.2.1 |
| `ox_inventory` | 2.30.7 |
| `ox_target` | latest |

**Plus one of:**

| Framework | Resource |
|---|---|
| ESX | `es_extended` (1.10+) |
| QBCore | `qb-core` |
| QBox | `qbx_core` |

**Optional:** `object_gizmo` for fine-grained placement handles in the setup tool. The resource starts fine without it.

---

## Install

1. Drop the resource folder into your server's resources directory. The folder name **must** be `nexdev_restaurants`.
2. Add to `server.cfg` — start your framework first, then the dependencies, then `nexdev_restaurants`:
   ```cfg
   # one of these — whichever framework you run
   ensure es_extended   # ESX
   # ensure qb-core     # QBCore
   # ensure qbx_core    # QBox

   ensure oxmysql
   ensure ox_lib
   ensure ox_inventory
   ensure ox_target
   ensure nexdev_restaurants
   ```
3. Open `config.lua` and set `Config.Society` to match your framework: `'esx'`, `'qb'`, or `'qbox'`.
4. Start the server. The SQL tables are created automatically on first boot — no manual import needed.
5. As an admin (ACE-allowed), run `/createbusiness` in-game and follow the prompts to register your first business.

That's it. No build steps, no npm, no compiling.

---

## Editable files

The resource is protected via the Cfx escrow system. The following Lua files are left open via `escrow_ignore` so you can tweak them to fit your server:

- `config.lua` — main config (society banking, accent colour, keybinds, dispatch widget).
- `locales/*` — translation strings (these are JSON, edit freely).
- `shared/items.lua` — the allowed-item seed list. Every entry names an
  `ox_inventory` item bosses may use in recipes. Seeded into the
  `business_allowed_items` table on boot (existing rows are never touched, so
  in-game changes made via `/businessadmin` always win). Edit freely.
- `shared/ox_items.lua` — ox_inventory **item definitions** for everything in
  the seed list. Paste the block into `ox_inventory/data/items.lua` (items must
  exist in ox_inventory or the registry hides them from the pickers), and copy
  `images/*.png` into `ox_inventory/web/images/` for the inventory icons.

Everything else is escrowed. If you need a config option exposed that isn't currently in `config.lua`, open a support ticket and we'll look at adding it.

---

## Commands

| Command | Who | What |
|---|---|---|
| `/createbusiness` | Admin | Register a new business + bind it to one of your framework's jobs. Launches the setup tool. |
| `/setupbusiness` | Boss (on job) | Place / edit / delete points (stations, stashes, registers, order counters, offline shop, manager menu, zone). |
| `/managebusiness` | Boss (on job) | Open the dashboard — menu items, prep recipes, paintings, placed equipment (move / delete), offline shop, live order queue. |
| `/businessadmin` | Admin | Admin panel — list / create / edit / delete businesses and curate the allowed-item registry. |

---

## Keybinds

Re-bindable from FiveM's keymap menu under the `nexdev_restaurants` resource.

| Default | Action |
|---|---|
| `F7` | Open UI preferences. |
| `U` | Toggle the order tickets widget. |
| `I` | Same — alt binding. |
| `←` | Previous ticket. |
| `→` | Next ticket. |

---

## Configuration

Edit `config.lua` — that's the only file most servers will touch.

- `Config.Society` — `'esx'` (default), `'qb'` (QBCore — uses qb-banking/qb-management), `'qbox'` (QBox — uses qbx_management), or `'external'` (uses whatever resource is named in `Config.BankingExport`).
- `Config.BankingExport` — only consulted when `Config.Society = 'external'`. The resource name whose `:addAccountMoney` / `:handleTransaction` exports should receive society deposits.
- `Config.Accent` — the single UI styling option. Hex (`#ffb03a`, `#fb3`) or an `rgb()` string; everything else is flat black with white text. The hover shade and the label colour used on top of filled accent buttons are derived from it, so you never have to keep a palette in sync. Takes effect on restart, no rebuild of `web/`.
- `Config.SettingsKey` — default keybind for the Preferences panel, where each player sets their own console scale, animations and order-sound (stored locally).
- `Config.Dispatch.*` — order tickets widget keybinds + width.
- `Config.DisableOfflineShops` — kill switch for the offline ped system across the whole server.

Restart the resource after editing `config.lua` for changes to take effect.

---

## Support

If something isn't working as expected:

1. Check the server console for red errors — most issues are a missing dependency or a wrong version.
2. Make sure the folder is named exactly `nexdev_restaurants`.
3. Make sure all the resources in the Requirements table are started **before** `nexdev_restaurants`.
4. If you're still stuck, open a ticket with your server console output + a description of what you were doing when it broke.

---

## Credits

Built and maintained by **NEX.dev (donk)**.
