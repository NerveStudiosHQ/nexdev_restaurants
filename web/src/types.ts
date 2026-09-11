// Data contracts shared with the Lua side.
//
// Lua → NUI: `{ action: '...', data: { ... } }` via SendNUIMessage.
// NUI → Lua: fetch('https://nexdev_restaurants/<name>', { body }).

/** What client/ui.lua pushes on setTheme. Config.Accent is the whole theme. */
export interface ThemeConfig {
  accent: string;
  dispatch: DispatchConfig;
}

export interface DispatchConfig {
  enabled: boolean;
  toggleKey: string;
  altToggleKey: string;
  prevKey: string;
  nextKey: string;
  autoShowOnNewOrder: boolean;
  width: number;
}

export interface ContextOption {
  title: string;
  description?: string;
  icon?: string;        // FontAwesome class — mapped by faIcon() in shell.tsx
  image?: string;       // optional preview image
  arrow?: boolean;
  disabled?: boolean;
  metadata?: Array<string | { label: string; value: string }>;
  /**
   * False when the Lua option carried no onSelect, i.e. it is a read-only
   * summary row rather than something to click. Set by the shim in
   * client/ui.lua. Undefined (from older payloads) is treated as actionable.
   */
  hasAction?: boolean;
}

export interface ContextPayload {
  id: string;
  title: string;
  hasBack: boolean;
  options: ContextOption[];
}

export type InputFieldType =
  | 'input'
  | 'number'
  | 'select'
  | 'multi-select'
  | 'checkbox';

export interface InputFieldOption {
  label: string;
  value: any;
}

export interface InputField {
  type: InputFieldType;
  label: string;
  description?: string;
  default?: any;
  placeholder?: string;
  required?: boolean;
  min?: number;
  max?: number;
  options?: InputFieldOption[]; // select / multi-select
  checked?: boolean;            // checkbox initial value
}

export interface InputPayload {
  title: string;
  fields: InputField[];
}

export interface AlertPayload {
  header: string;
  content?: string;
  centered?: boolean;
  cancel?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface DispatchOrderItem {
  bId?: number;
  name?: string;
  label?: string;
  amount: number;
  price: number;
  dish?: string;
}

export interface DispatchOrder {
  id: number;
  business: string;
  businessLabel?: string;
  customerName?: string;
  customerSrc?: number;
  total: number;
  status: string; // 'pending' | 'ready' | ...
  items: DispatchOrderItem[];
  createdAt?: number;
  paymentType?: string;
}

// ===========================================================================
// Business Manager Dashboard — full editor that replaces the old context-menu
// chain when a manager interacts with the manager target zone.
// ===========================================================================

export interface BusinessItem {
  id: number;
  label: string;
  description?: string;
  url?: string;          // image URL
  type: string;          // 'main' | 'side' | 'drink' | 'dessert'
  price: number;
  inuse: number;         // 0 / 1 (from server)
  station: any[];        // array of station keys assigned
  emote?: string;
  recipe: Record<string, number> | any[];
  nutrition_amount?: number | null;
  alcohol_amount?: number | null;
}

export interface IngredientOption {
  name: string;          // ox_inventory key
  label: string;
  type: string;          // 'food' | 'drink'
}

export interface StationOption {
  value: string | number;
  label: string;
  type: string[];        // ['food'] / ['drink'] / ['food','drink']
}

export interface MenuTypeEntry {
  value: string;         // 'main' | 'side' | 'drink' | 'dessert'
  label: string;
  amount: number;        // recipe slot count for this category
}

export interface EmoteOption {
  value: string;
  label: string;
}

export interface PaintingRecord {
  id: number;
  label: string;
  url?: string | null;
  width: number;
  height: number;
}

export interface PrepRecipe {
  name: string;
  ingredients: Record<string, number>;
  count: number;
  duration: number;
}

export interface PrepStation {
  dbId: number;
  label: string;
  items: PrepRecipe[];
  // World position of the station — used to draw the locator line while the
  // boss browses stations. Older payloads may omit it.
  coords?: { x: number; y: number; z: number } | null;
}

export interface OfflineShopState {
  enabled: boolean;      // master toggle (not the temporary open/close)
  open: boolean;         // currently serving customers (inuse)
}

export interface DashboardStats {
  todayOrders: number;
  todayRevenue: number;
  activeItems: number;
  totalItems: number;
}

export interface HourlyBucket {
  hour: number;           // 0..23
  orders: number;
  revenue: number;
}

export interface TopSeller {
  bId?: number;           // business_item id, if known
  label: string;
  count: number;          // units sold
  revenue: number;
}

export type ActivityType =
  | 'order_placed'
  | 'order_ready'
  | 'order_completed'
  | 'order_cancelled'
  | 'item_created'
  | 'shop_opened'
  | 'shop_closed';

export interface ActivityEntry {
  type: ActivityType;
  // Lua sends `ageMs` (ms since the event happened, relative to the Lua
  // monotonic clock). The React side converts it to a Date.now()-aligned
  // `ts` once on receive so "X ago" math works against `Date.now()`.
  ageMs?: number;
  ts?: number;
  orderId?: number;
  customer?: string;
  total?: number;
  itemLabel?: string;
}

export interface DashboardHistory {
  // Hourly buckets covering 00..now-of-day. Length == current hour + 1.
  hourly: HourlyBucket[];
  topSellers: TopSeller[];
  activity: ActivityEntry[];
  peakHour?: number;
}

export interface DashboardCapabilities {
  isManager: boolean;
  isJob: boolean;
  canManagePaintings: boolean;
  canManagePrep: boolean;
  canManageShop: boolean;
  hasOfflineShop: boolean;
}

export interface DashboardPayload {
  business: string;
  businessLabel: string;
  jobName?: string;
  capabilities: DashboardCapabilities;

  items: BusinessItem[];
  ingredients: IngredientOption[];
  stations: StationOption[];
  menuTypes: MenuTypeEntry[];
  emotes: EmoteOption[];
  paintings: PaintingRecord[];
  prepStations: PrepStation[];
  // Boss-placed points (same rows the setup tool lists) — powers the Points
  // tab so managers can reposition / delete gear without re-adding it.
  points: SetupPoint[];
  gizmoAvailable: boolean;
  shop: OfflineShopState | null;
  // Tri-state offline-shop badge, mirrored from the Lua payload.
  shopStatus?: 'none' | 'disabled' | 'broken' | 'live';
  stats: DashboardStats;
  history: DashboardHistory;
}

// ===========================================================================
// Setup Tool — replaces the old /setupbusiness context-menu chain with a
// tablet-style admin UI. Every action below maps to an existing server event,
// so no server-side changes are required.
// ===========================================================================

export interface SetupCapabilities {
  isManager: boolean;
  isAdmin: boolean;
}

export interface SetupPoint {
  id: number;
  point_type: string;
  data: Record<string, any>;
}

export interface SetupPayload {
  business: string;
  businessLabel: string;
  jobName?: string;
  capabilities: SetupCapabilities;

  points: SetupPoint[];           // every placed point (manager browses + edits these)
  prepStations: PrepStation[];    // for the recipes tab
  ingredients: IngredientOption[];// ingredient pool (recipe inputs)
  menuTypes: MenuTypeEntry[];     // for station type selectors
  // True when the offline shop is actually running (server has it registered
  // with ox_inventory). Was previously "the point row exists in SQL", which
  // lied whenever setupOfflineShop bailed out. New UI should read the richer
  // `shopStatus` enum below instead.
  shopConfigured: boolean;
  // Tri-state version of `shopConfigured`. Lets the Hub badge distinguish
  // "placed but master off" from "placed but broken" from "not placed at all".
  shopStatus: 'none' | 'disabled' | 'broken' | 'live';
  zoneConfigured: boolean;        // whether a zone polygon is set
  // True if the optional `object_gizmo` resource is running. When true the
  // place / edit forms add a "Fine-tune position" checkbox that hands the
  // placement off to the gizmo's 3D handles for precise positioning.
  gizmoAvailable: boolean;
}

export interface SetupAction {
  type:
    | 'addStation' | 'addStash' | 'addCrafting'
    | 'addTray' | 'addRegister' | 'addOrderPoint' | 'addViewOrders'
    | 'addChair' | 'pickChairProp'
    | 'setManager' | 'addOfflineShop' | 'setZone'
    | 'editPoint' | 'deletePoint'
    | 'addPrepRecipe' | 'editPrepRecipe' | 'deletePrepRecipe'
    | 'refresh';
  payload?: Record<string, any>;
}

// Single-action dispatcher payload for NUI → Lua. Keeps fetchNui surface tiny.
export interface DashboardAction {
  type:
    | 'toggleAvailability'
    | 'editItem'
    | 'setRecipe'
    | 'setStation'
    | 'setEmote'
    | 'setPrice'
    | 'setNutrition'
    | 'setAlcohol'
    | 'deleteItem'
    | 'createItem'
    | 'setPaintingUrl'
    | 'resetPainting'
    | 'shopMasterToggle'
    | 'shopOpenToggle'
    | 'shopInventory'
    | 'shopFunds'
    | 'addPrepRecipe'
    | 'editPrepRecipe'
    | 'deletePrepRecipe'
    | 'movePoint'
    | 'deletePoint'
    | 'refresh';
  payload?: Record<string, any>;
}

// ----------------------------------------------------------------------------
// Admin panel — /businessadmin. Lists every business (edit/delete the
// DB-created ones, create new shells) and curates the allowed-item registry.
// ----------------------------------------------------------------------------

export interface AdminBusiness {
  key: string;
  label: string;
  jobName?: string;
  grade?: number | null;
  society?: string;
  isConfig: boolean;      // defined in cfg.lua — read-only here
  points: number;
  items: number;
  hasZone: boolean;
  hasManager: boolean;
}

export interface RegistryItem {
  name: string;
  label: string;
  type: string;
  category: string;
  hidden: boolean;
  missing: boolean;       // not registered in ox_inventory
}

export interface AdminPayload {
  businesses: AdminBusiness[];
  registry: RegistryItem[];
}

// ----------------------------------------------------------------------------
// Standalone crafting panel — replaces ox_inventory craft benches. Lua sends
// openCraftPanel with the station's recipes plus the player's carry counts;
// crafts round-trip through the craftItem NUI callback.
// ----------------------------------------------------------------------------

export interface CraftIngredient {
  name: string;
  label: string;
  need: number;
  tool: boolean;          // qty < 1 — must be carried, not consumed
}

export interface CraftEntry {
  index: number;
  label: string;
  output: string;
  imageUrl?: string | null;
  count: number;
  duration: number;       // ms per craft
  ingredients: CraftIngredient[];
}

export interface CraftPayload {
  id: string;
  label: string;
  entries: CraftEntry[];
  counts: Record<string, number>;
}

export interface AdminAction {
  type:
    | 'createBusiness'
    | 'updateBusiness'
    | 'deleteBusiness'
    | 'addAllowedItem'
    | 'removeAllowedItem'
    | 'refresh';
  payload?: Record<string, any>;
}

// ----------------------------------------------------------------------------
// Custom customer-facing offline shop (replaces ox_inventory's shop UI for
// the offline ped). Lua sends `openCustomerShop` with this payload when a
// customer interacts with the ped. React submits buys via `customerShopBuy`.
// ----------------------------------------------------------------------------

export interface CustomerShopItem {
  bId: number;
  label: string;
  image?: string;
  price: number;
  stock: number;
}

export interface CustomerShopPayload {
  business: string;
  businessLabel: string;
  shopLabel: string;
  items: CustomerShopItem[];
}
