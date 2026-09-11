// ===========================================================================
// DEV ONLY — sample payloads for the browser preview.
//
// The NUI never renders anything on its own: every panel waits for a
// `SendNUIMessage` from Lua. Outside FiveM there is no Lua, so this module
// fakes the traffic. Nothing here is imported by the production bundle —
// main.tsx only pulls src/dev/* behind `import.meta.env.DEV`, which Vite
// folds to `false` at build time and Rollup then drops.
//
// Payload shapes mirror src/types.ts; when a Lua payload changes, change the
// fixture too or the preview quietly drifts from the real thing.
// ===========================================================================

import type {
  ActivityEntry, AdminPayload, AlertPayload, ContextPayload, CraftPayload,
  CustomerShopPayload, DashboardPayload, DispatchOrder, HourlyBucket,
  InputPayload, SetupPayload,
} from '../types';

// Item names below are real files in ../../images, so the dev image
// middleware in vite.config.ts can serve actual art instead of placeholders.

export const themePayload = {
  accent: '#ffb03a',
  dispatch: {
    enabled: true,
    toggleKey: 'F6',
    altToggleKey: '',
    prevKey: 'LEFT',
    nextKey: 'RIGHT',
    autoShowOnNewOrder: true,
    width: 340,
  },
};

// ---------------------------------------------------------------------------
// ox_lib bridge surfaces
// ---------------------------------------------------------------------------

// Mirrors what client/ui.lua actually ships: FontAwesome class strings for
// icons, and hasAction:false on the read-only summary row the register /
// order flows pin to the top of a menu.
export const contextPayload: ContextPayload = {
  id: 'nexdev_restaurants:client:CreateBill',
  title: 'Burger Shot — Register 1',
  hasBack: true,
  options: [
    {
      title: 'Current bill — Marcus Webb',
      description: 'Ticket #4192 · started 2m ago',
      icon: 'fa-solid fa-info-circle',
      hasAction: false,
      metadata: [
        { label: 'Double Bleeder ×2', value: '$34' },
        { label: 'Cheese fries ×1', value: '$8' },
        { label: 'Sprunk ×2', value: '$6' },
        { label: 'Total', value: '$48' },
      ],
    },
    {
      title: 'Add item to bill',
      description: 'Browse the live menu by course',
      icon: 'fa-solid fa-circle-plus',
      arrow: true,
    },
    {
      title: 'Take payment',
      description: 'Charge $48 to cash or card',
      icon: 'fa-solid fa-dollar-sign',
      arrow: true,
      metadata: [{ label: 'Society cut', value: '$48' }],
    },
    {
      title: 'Open dispatch board',
      description: '3 tickets waiting on the pass',
      icon: 'fa-solid fa-clipboard-list',
      metadata: [
        { label: 'Oldest ticket', value: '4m 12s' },
        { label: 'Unpaid', value: '$46' },
      ],
    },
    {
      title: 'Prep station',
      description: 'Chop, portion and stock ingredients',
      icon: 'fa-solid fa-mortar-pestle',
      arrow: true,
    },
    {
      title: 'Stock room',
      description: 'Shared stash for everyone on shift',
      icon: 'fa-solid fa-box',
      arrow: true,
    },
    {
      title: 'Menu items',
      description: '14 dishes live, 3 hidden',
      icon: 'fa-solid fa-utensils',
      arrow: true,
    },
    {
      title: 'Offline storefront',
      description: 'Restock the ped shop shelves',
      icon: 'fa-solid fa-store',
      arrow: true,
      metadata: [{ label: 'Lines in stock', value: '6 / 9' }],
    },
    {
      title: 'Clock out',
      description: 'You are on shift as Line Cook',
      icon: 'fa-solid fa-user-tie',
    },
    {
      title: 'Manager tools',
      description: 'Requires grade 3 or higher',
      icon: 'fa-solid fa-lock',
      disabled: true,
    },
  ],
};

export const inputPayload: InputPayload = {
  title: 'New menu item',
  fields: [
    { type: 'input', label: 'Display name', placeholder: 'Double Bleeder', required: true },
    { type: 'number', label: 'Price', default: 14, min: 1, max: 500, required: true },
    {
      type: 'select',
      label: 'Category',
      default: 'main',
      options: [
        { label: 'Main', value: 'main' },
        { label: 'Side', value: 'side' },
        { label: 'Drink', value: 'drink' },
        { label: 'Dessert', value: 'dessert' },
      ],
    },
    {
      type: 'multi-select',
      label: 'Stations',
      options: [
        { label: 'Grill', value: 'grill' },
        { label: 'Fryer', value: 'fryer' },
        { label: 'Drink machine', value: 'drinks' },
      ],
    },
    { type: 'checkbox', label: 'Available immediately', checked: true },
  ],
};

export const alertPayload: AlertPayload = {
  header: 'Delete "Double Bleeder"?',
  content:
    'This removes the item from the menu and refunds nothing. Existing tickets that already contain it are unaffected.',
  cancel: true,
  confirmLabel: 'Delete',
  cancelLabel: 'Keep it',
};

// ---------------------------------------------------------------------------
// Dispatch board
// ---------------------------------------------------------------------------

export const dispatchOrders: DispatchOrder[] = [
  {
    id: 1041,
    business: 'burgershot',
    businessLabel: 'Burger Shot',
    customerName: 'Marcus Reed',
    customerSrc: 12,
    total: 28,
    status: 'pending',
    paymentType: 'cash',
    createdAt: 0,
    items: [
      { bId: 1, name: 'bleeder', label: 'Bleeder Burger', amount: 2, price: 11 },
      { bId: 4, name: 'fries', label: 'Fries', amount: 1, price: 6 },
    ],
  },
  {
    id: 1042,
    business: 'burgershot',
    businessLabel: 'Burger Shot',
    customerName: 'Ana Vasquez',
    customerSrc: 31,
    total: 17,
    status: 'ready',
    paymentType: 'bank',
    createdAt: 0,
    items: [
      { bId: 2, name: 'heartstopper', label: 'Heart Stopper', amount: 1, price: 13 },
      { bId: 7, name: 'ecola', label: 'eCola', amount: 1, price: 4 },
    ],
  },
  {
    id: 1043,
    business: 'burgershot',
    businessLabel: 'Burger Shot',
    customerName: 'Dmitri Volkov',
    customerSrc: 48,
    total: 41,
    status: 'pending',
    paymentType: 'cash',
    createdAt: 0,
    items: [
      { bId: 1, name: 'bleeder', label: 'Bleeder Burger', amount: 3, price: 11 },
      { bId: 5, name: 'milkshake', label: 'Milkshake', amount: 2, price: 4 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Manager dashboard
// ---------------------------------------------------------------------------

// Lua fills `hourly` from midnight up to the current hour, so the real payload
// is nearly empty at 03:00. The preview pins a mid-evening hour instead —
// otherwise opening the dashboard at night shows a dashboard with no day in it,
// which tells you nothing about how the charts and tiles actually look.
const PREVIEW_HOUR = 19;

function hourlyBuckets(): HourlyBucket[] {
  const out: HourlyBucket[] = [];
  for (let hour = 0; hour <= PREVIEW_HOUR; hour++) {
    // Lunch + dinner humps, dead overnight. Deterministic so the chart does
    // not reshuffle on every hot reload.
    const weight = hour >= 11 && hour <= 14 ? 1 : hour >= 18 && hour <= 21 ? 0.75 : hour <= 5 ? 0.05 : 0.25;
    const orders = Math.round(weight * (7 + ((hour * 5) % 6)));
    out.push({ hour, orders, revenue: orders * (16 + ((hour * 3) % 9)) });
  }
  return out;
}

const HOURLY = hourlyBuckets();
// Revenue-based, matching peakHour() in client/manager_ui.lua.
const PEAK = HOURLY.reduce((best, b) => (b.revenue > (HOURLY[best]?.revenue ?? -1) ? b.hour : best), 0);

const activity: ActivityEntry[] = [
  { type: 'order_placed', ageMs: 14_000, orderId: 1043, customer: 'Dmitri Volkov', total: 41 },
  { type: 'order_ready', ageMs: 96_000, orderId: 1042, customer: 'Ana Vasquez' },
  { type: 'order_completed', ageMs: 240_000, orderId: 1040, customer: 'Ivy Cheng', total: 22 },
  { type: 'item_created', ageMs: 620_000, itemLabel: 'Torpedo Sub' },
  { type: 'order_cancelled', ageMs: 900_000, orderId: 1039, customer: 'Unknown' },
  { type: 'shop_opened', ageMs: 3_600_000 },
];

export const dashboardPayload: DashboardPayload = {
  business: 'burgershot',
  businessLabel: 'Burger Shot',
  jobName: 'burgershot',
  capabilities: {
    isManager: true,
    isJob: true,
    canManagePaintings: true,
    canManagePrep: true,
    canManageShop: true,
    hasOfflineShop: true,
  },
  items: [
    {
      id: 1,
      label: 'Bleeder Burger',
      description: 'Beef patty, american cheese, lettuce, tomato.',
      url: '',
      type: 'main',
      price: 11,
      inuse: 1,
      station: ['grill'],
      emote: 'burger',
      recipe: { beefpatty: 1, burgerbuns: 1, americancheese: 1, choplettuce: 1 },
      nutrition_amount: 40,
      alcohol_amount: null,
    },
    {
      id: 2,
      label: 'Heart Stopper',
      description: 'Double patty, bacon, bleu cheese.',
      type: 'main',
      price: 13,
      inuse: 1,
      station: ['grill'],
      emote: 'burger',
      recipe: { beefpatty: 2, burgerbuns: 1, bacon: 2, bluecheese: 1 },
      nutrition_amount: 55,
      alcohol_amount: null,
    },
    {
      id: 4,
      label: 'Fries',
      description: 'Salted, fried to order.',
      type: 'side',
      price: 6,
      inuse: 1,
      station: ['fryer'],
      emote: 'eat',
      recipe: { potatoslice: 2 },
      nutrition_amount: 18,
      alcohol_amount: null,
    },
    {
      id: 5,
      label: 'Milkshake',
      description: 'Vanilla, chocolate or strawberry.',
      type: 'drink',
      price: 4,
      inuse: 0,
      station: ['drinks'],
      emote: 'drink',
      recipe: { milk: 1, icecream: 2 },
      nutrition_amount: null,
      alcohol_amount: null,
    },
    {
      id: 7,
      label: 'eCola',
      type: 'drink',
      price: 4,
      inuse: 1,
      station: ['drinks'],
      emote: 'drink',
      recipe: { carbonatedwater: 1, brownsugar: 1 },
      nutrition_amount: null,
      alcohol_amount: null,
    },
    {
      id: 9,
      label: 'Chocolate Sundae',
      description: 'Soft serve with syrup and sprinkles.',
      type: 'dessert',
      price: 7,
      inuse: 0,
      station: ['drinks'],
      emote: 'eat',
      recipe: { icecream: 2, chocolatesyrup: 1, chocolatesprinkles: 1 },
      nutrition_amount: 12,
      alcohol_amount: null,
    },
  ],
  ingredients: [
    { name: 'beefpatty', label: 'Beef Patty', type: 'food' },
    { name: 'burgerbuns', label: 'Burger Buns', type: 'food' },
    { name: 'americancheese', label: 'American Cheese', type: 'food' },
    { name: 'bluecheese', label: 'Bleu Cheese', type: 'food' },
    { name: 'bacon', label: 'Bacon', type: 'food' },
    { name: 'choplettuce', label: 'Chopped Lettuce', type: 'food' },
    { name: 'choptomato', label: 'Chopped Tomato', type: 'food' },
    { name: 'slicedpickles', label: 'Sliced Pickles', type: 'food' },
    { name: 'potatoslice', label: 'Potato Slices', type: 'food' },
    { name: 'potatoes', label: 'Potatoes', type: 'food' },
    { name: 'lettuce', label: 'Lettuce Head', type: 'food' },
    { name: 'icecream', label: 'Ice Cream', type: 'food' },
    { name: 'chocolatesyrup', label: 'Chocolate Syrup', type: 'food' },
    { name: 'chocolatesprinkles', label: 'Chocolate Sprinkles', type: 'food' },
    { name: 'milk', label: 'Milk', type: 'drink' },
    { name: 'carbonatedwater', label: 'Carbonated Water', type: 'drink' },
    { name: 'brownsugar', label: 'Brown Sugar', type: 'food' },
    { name: 'coffeebean', label: 'Coffee Beans', type: 'drink' },
    { name: 'orangejuice', label: 'Orange Juice', type: 'drink' },
    { name: 'flour', label: 'Flour', type: 'food' },
    { name: 'eggs', label: 'Eggs', type: 'food' },
    { name: 'dough', label: 'Dough', type: 'food' },
  ],
  stations: [
    { value: 'grill', label: 'Grill', type: ['food'] },
    { value: 'fryer', label: 'Fryer', type: ['food'] },
    { value: 'drinks', label: 'Drink Machine', type: ['drink'] },
    { value: 'prep', label: 'Prep Counter', type: ['food', 'drink'] },
  ],
  menuTypes: [
    { value: 'main', label: 'Main', amount: 5 },
    { value: 'side', label: 'Side', amount: 3 },
    { value: 'drink', label: 'Drink', amount: 3 },
    { value: 'dessert', label: 'Dessert', amount: 4 },
  ],
  emotes: [
    { value: 'burger', label: 'Eat burger' },
    { value: 'eat', label: 'Eat (generic)' },
    { value: 'drink', label: 'Drink' },
    { value: 'coffee', label: 'Sip coffee' },
  ],
  paintings: [
    { id: 1, label: 'Lobby wall — left', url: null, width: 1024, height: 512 },
    { id: 2, label: 'Lobby wall — right', url: 'https://i.imgur.com/placeholder.png', width: 1024, height: 512 },
    { id: 3, label: 'Drive-thru board', url: null, width: 720, height: 480 },
  ],
  prepStations: [
    {
      dbId: 21,
      label: 'Prep Counter',
      coords: { x: -1195.4, y: -892.1, z: 13.9 },
      items: [
        { name: 'choplettuce', ingredients: { lettuce: 1 }, count: 4, duration: 3000 },
        { name: 'potatoslice', ingredients: { potatoes: 1 }, count: 3, duration: 2500 },
        { name: 'dough', ingredients: { flour: 2, eggs: 1 }, count: 2, duration: 5000 },
      ],
    },
    {
      dbId: 22,
      label: 'Walk-in Cooler',
      coords: { x: -1199.8, y: -889.4, z: 13.9 },
      items: [{ name: 'icecream', ingredients: { milk: 2, brownsugar: 1 }, count: 3, duration: 8000 }],
    },
  ],
  points: setupPoints(),
  gizmoAvailable: true,
  shop: { enabled: true, open: true },
  shopStatus: 'live',
  stats: {
    todayOrders: HOURLY.reduce((n, b) => n + b.orders, 0),
    todayRevenue: HOURLY.reduce((n, b) => n + b.revenue, 0),
    activeItems: 4,
    totalItems: 6,
  },
  history: {
    hourly: HOURLY,
    topSellers: [
      { bId: 1, label: 'Bleeder Burger', count: 34, revenue: 374 },
      { bId: 4, label: 'Fries', count: 29, revenue: 174 },
      { bId: 2, label: 'Heart Stopper', count: 18, revenue: 234 },
      { bId: 7, label: 'eCola', count: 15, revenue: 60 },
      { bId: 5, label: 'Milkshake', count: 9, revenue: 36 },
    ],
    activity,
    peakHour: PEAK,
  },
};

// ---------------------------------------------------------------------------
// Setup tool
// ---------------------------------------------------------------------------

function setupPoints(): SetupPayload['points'] {
  return [
    { id: 101, point_type: 'zone', data: { points: [{}, {}, {}, {}, {}, {}], thickness: 4 } },
    { id: 102, point_type: 'station', data: { label: 'Grill', station: 'grill', prop: 'prop_bbq_3' } },
    { id: 103, point_type: 'station', data: { label: 'Fryer', station: 'fryer' } },
    { id: 104, point_type: 'station', data: { label: 'Drink Machine', station: 'drinks' } },
    { id: 105, point_type: 'stash', data: { label: 'Back Stock', slots: 60, weight: 120000 } },
    { id: 106, point_type: 'tray', data: { label: 'Pass Tray 1', slots: 6, weight: 12000 } },
    { id: 107, point_type: 'tray', data: { label: 'Pass Tray 2', slots: 6, weight: 12000 } },
    { id: 108, point_type: 'register', data: { label: 'Front Register' } },
    { id: 109, point_type: 'orderpoint', data: { label: 'Order Here' } },
    { id: 110, point_type: 'vieworders', data: { label: 'Ticket Rail' } },
    { id: 111, point_type: 'crafting', data: { label: 'Prep Counter' } },
    { id: 112, point_type: 'chair', data: {} },
    { id: 113, point_type: 'chair', data: {} },
    { id: 114, point_type: 'chair', data: {} },
    { id: 115, point_type: 'manager', data: { label: 'Manager Desk' } },
    { id: 116, point_type: 'offlineshop', data: { label: 'Burger Shot Store', enabled: true } },
  ];
}

export const setupPayload: SetupPayload = {
  business: 'burgershot',
  businessLabel: 'Burger Shot',
  jobName: 'burgershot',
  capabilities: { isManager: true, isAdmin: true },
  points: setupPoints(),
  prepStations: dashboardPayload.prepStations,
  ingredients: dashboardPayload.ingredients,
  menuTypes: dashboardPayload.menuTypes,
  shopConfigured: true,
  shopStatus: 'live',
  zoneConfigured: true,
  gizmoAvailable: true,
};

// ---------------------------------------------------------------------------
// Customer shop
// ---------------------------------------------------------------------------

export const customerShopPayload: CustomerShopPayload = {
  business: 'burgershot',
  businessLabel: 'Burger Shot',
  shopLabel: 'Burger Shot — Late Night Window',
  items: [
    { bId: 1, label: 'Bleeder Burger', price: 11, stock: 12 },
    { bId: 2, label: 'Heart Stopper', price: 13, stock: 5 },
    { bId: 4, label: 'Fries', price: 6, stock: 24 },
    { bId: 7, label: 'eCola', price: 4, stock: 40 },
    { bId: 5, label: 'Milkshake', price: 4, stock: 0 },
    { bId: 9, label: 'Chocolate Sundae', price: 7, stock: 3 },
  ],
};

// ---------------------------------------------------------------------------
// Admin panel
// ---------------------------------------------------------------------------

export const adminPayload: AdminPayload = {
  businesses: [
    {
      key: 'burgershot',
      label: 'Burger Shot',
      jobName: 'burgershot',
      grade: 3,
      society: 'society_burgershot',
      isConfig: true,
      points: 16,
      items: 6,
      hasZone: true,
      hasManager: true,
    },
    {
      key: 'uwu',
      label: 'UwU Cafe',
      jobName: 'uwucafe',
      grade: 2,
      society: 'society_uwucafe',
      isConfig: false,
      points: 11,
      items: 14,
      hasZone: true,
      hasManager: true,
    },
    {
      key: 'pizzathis',
      label: 'Pizza This',
      jobName: 'pizzathis',
      grade: null,
      society: 'society_pizzathis',
      isConfig: false,
      points: 4,
      items: 3,
      hasZone: false,
      hasManager: false,
    },
  ],
  registry: [
    { name: 'beefpatty', label: 'Beef Patty', type: 'food', category: 'meat', hidden: false, missing: false },
    { name: 'burgerbuns', label: 'Burger Buns', type: 'food', category: 'bread', hidden: false, missing: false },
    { name: 'americancheese', label: 'American Cheese', type: 'food', category: 'dairy', hidden: false, missing: false },
    { name: 'choplettuce', label: 'Chopped Lettuce', type: 'food', category: 'produce', hidden: false, missing: false },
    { name: 'potatoslice', label: 'Potato Slices', type: 'food', category: 'produce', hidden: false, missing: false },
    { name: 'milk', label: 'Milk', type: 'drink', category: 'dairy', hidden: false, missing: false },
    { name: 'carbonatedwater', label: 'Carbonated Water', type: 'drink', category: 'mixer', hidden: false, missing: false },
    { name: 'trufflepowder', label: 'Truffle Powder', type: 'food', category: 'spice', hidden: false, missing: true },
    { name: 'legacy_soda', label: 'Legacy Soda', type: 'drink', category: 'mixer', hidden: true, missing: false },
  ],
};

// ---------------------------------------------------------------------------
// Craft panel
// ---------------------------------------------------------------------------

export const craftPayload: CraftPayload = {
  id: 'prepcounter_21',
  label: 'Prep Counter',
  entries: [
    {
      index: 1,
      label: 'Chopped Lettuce',
      output: 'choplettuce',
      count: 4,
      duration: 3000,
      ingredients: [
        { name: 'lettuce', label: 'Lettuce Head', need: 1, tool: false },
        { name: 'knife', label: 'Knife', need: 1, tool: true },
      ],
    },
    {
      index: 2,
      label: 'Potato Slices',
      output: 'potatoslice',
      count: 3,
      duration: 2500,
      ingredients: [
        { name: 'potatoes', label: 'Potatoes', need: 1, tool: false },
        { name: 'knife', label: 'Knife', need: 1, tool: true },
      ],
    },
    {
      index: 3,
      label: 'Dough',
      output: 'dough',
      count: 2,
      duration: 5000,
      ingredients: [
        { name: 'flour', label: 'Flour', need: 2, tool: false },
        { name: 'eggs', label: 'Eggs', need: 1, tool: false },
      ],
    },
    {
      index: 4,
      label: 'Ice Cream',
      output: 'icecream',
      count: 3,
      duration: 8000,
      ingredients: [
        { name: 'milk', label: 'Milk', need: 2, tool: false },
        { name: 'brownsugar', label: 'Brown Sugar', need: 1, tool: false },
        { name: 'blender', label: 'Blender', need: 1, tool: true },
      ],
    },
  ],
  counts: { lettuce: 6, potatoes: 2, flour: 9, eggs: 0, milk: 4, brownsugar: 1, knife: 1, blender: 0 },
};

// ---------------------------------------------------------------------------
// Fake NUI callback responses. `fetchNui` resolves to `{}` in the browser,
// which leaves refresh buttons and shop dialogs looking broken — this fills
// in the handful of callbacks whose return value the UI actually reads.
// ---------------------------------------------------------------------------

export function mockNuiResponse(name: string, data: any): unknown {
  switch (name) {
    case 'craftCounts':
      return { counts: craftPayload.counts };
    case 'craftItem':
      return { ok: true };
    case 'customerShopRefresh':
      return { ok: true, payload: customerShopPayload };
    case 'customerShopBuy':
      return { ok: true };
    // Both shop lists are `{ items: StockRow[] }` — see ShopTab in
    // ManagerDashboard.tsx. Shelves are what the ped is currently selling;
    // stockable is what the manager is carrying and could put out.
    case 'shopFetchShelves':
      return {
        items: customerShopPayload.items
          .filter((i) => i.stock > 0)
          .map((i) => ({ bId: i.bId, label: i.label, price: i.price, count: i.stock })),
      };
    case 'shopFetchStockable':
      return {
        items: dashboardPayload.items.map((i) => ({
          bId: i.id,
          label: i.label,
          price: i.price,
          count: (i.id * 3) % 7,
        })),
      };
    case 'shopStock':
    case 'shopClearStock':
    case 'shopWithdraw':
      return { ok: true };
    case 'dashboardAction':
    case 'setupAction':
    case 'adminAction':
      // Actions mutate server state; in the browser we just acknowledge so
      // the panels leave their busy state.
      return { ok: true, action: data?.type };
    default:
      return {};
  }
}
