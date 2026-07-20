// Declarative spec for every action the setup tool can fire. The Place tab
// renders one card per spec; clicking opens the form drawer; submitting fires
// the corresponding SetupAction.

import {
  HiOutlineFire,
  HiOutlineCube,
  HiOutlineBeaker,
  HiOutlineInbox,
  HiOutlineCalculator,
  HiOutlineBellAlert,
  HiOutlineUserCircle,
  HiOutlineBuildingStorefront,
  HiOutlineSquaresPlus,
  HiOutlineCursorArrowRipple,
} from 'react-icons/hi2';
import type { SetupAction } from '../../types';

export type FormFieldType = 'input' | 'number' | 'select' | 'checkbox';

export interface FormField {
  key: string;
  label: string;
  type: FormFieldType;
  defaultValue?: any;
  placeholder?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: any; label: string }[];
  hint?: string;
}

export interface ActionSpec {
  type: SetupAction['type'];
  title: string;
  description: string;
  Icon: any;
  category: 'foundation' | 'production' | 'service' | 'staff';
  fields: FormField[];
  /** Action runs in-world (no NUI focus needed, no form). Tool closes first. */
  inWorld?: boolean;
  submitLabel?: string;
  /**
   * When `true` and the optional `object_gizmo` resource is running, the form
   * gets a "Fine-tune position" checkbox. Toggling it hands the placement to
   * object_gizmo's 3D handles after submit so the manager can drag the prop
   * to an exact spot instead of using their feet position.
   */
  gizmoEligible?: boolean;
}

const STATION_TYPES = [
  { value: 'food',  label: 'Food only' },
  { value: 'drink', label: 'Drink only' },
  { value: 'both',  label: 'Food + drink' },
];

export const PLACE_ACTIONS: ActionSpec[] = [
  {
    type: 'addStation',
    title: 'Station',
    description: 'Where employees cook or pour. Stations gate which menu items can be made here.',
    Icon: HiOutlineFire,
    category: 'production',
    gizmoEligible: true,
    fields: [
      { key: 'label',  label: 'Label',       type: 'input',  defaultValue: 'Station',    required: true },
      { key: 'text',   label: 'Prompt text', type: 'input',  defaultValue: '[E] Cook',   required: true },
      { key: 'radius', label: 'Radius',      type: 'number', defaultValue: 0.5, min: 0.1, max: 5.0, step: 0.05 },
      { key: 'stationType', label: 'Station type', type: 'select', defaultValue: 'food', options: STATION_TYPES },
    ],
  },
  {
    type: 'addCrafting',
    title: 'Prep station',
    description: 'Pre-process raw ingredients (slicing, mixing) before they reach a cook station.',
    Icon: HiOutlineBeaker,
    category: 'production',
    gizmoEligible: true,
    fields: [
      { key: 'label',  label: 'Label',       type: 'input',  defaultValue: 'Prep Station', required: true },
      { key: 'text',   label: 'Prompt text', type: 'input',  defaultValue: '[E] Prep',     required: true },
      { key: 'radius', label: 'Radius',      type: 'number', defaultValue: 0.5, min: 0.1, max: 5.0, step: 0.05 },
      { key: 'target', label: 'ox_target?',  type: 'checkbox', defaultValue: false, hint: 'Use ox_target instead of an interact key.' },
    ],
  },
  {
    type: 'addStash',
    title: 'Stash',
    description: 'Storage box scoped to this business. Employees access for ingredients / prep supplies.',
    Icon: HiOutlineCube,
    category: 'foundation',
    gizmoEligible: true,
    fields: [
      { key: 'label',  label: 'Label',       type: 'input',  defaultValue: 'Stash',           required: true },
      { key: 'text',   label: 'Prompt text', type: 'input',  defaultValue: '[E] View Stash',  required: true },
      { key: 'slots',  label: 'Slots',       type: 'number', defaultValue: 50,  min: 1, max: 500 },
      { key: 'weight', label: 'Weight',      type: 'number', defaultValue: 50,  min: 1, max: 1000 },
      { key: 'radius', label: 'Radius',      type: 'number', defaultValue: 0.6, min: 0.1, max: 5.0, step: 0.05 },
      { key: 'target', label: 'ox_target?',  type: 'checkbox', defaultValue: false },
    ],
  },
  {
    type: 'addTray',
    title: 'Order tray',
    description: 'Where finished orders sit waiting for the cashier to grab. Smaller is tidier.',
    Icon: HiOutlineInbox,
    category: 'production',
    gizmoEligible: true,
    fields: [
      { key: 'slots',  label: 'Slots',  type: 'number', defaultValue: 20,  min: 1, max: 500 },
      { key: 'weight', label: 'Weight', type: 'number', defaultValue: 100, min: 1, max: 1000 },
      { key: 'size',   label: 'Size',   type: 'number', defaultValue: 0.3, min: 0.1, max: 5.0, step: 0.05 },
    ],
  },
  {
    type: 'addRegister',
    title: 'Register',
    description: 'Cashier-side billing point. Employees create / pay bills here.',
    Icon: HiOutlineCalculator,
    category: 'service',
    gizmoEligible: true,
    fields: [
      { key: 'label', label: 'Label', type: 'input',  defaultValue: 'Register', required: true },
      { key: 'size',  label: 'Size',  type: 'number', defaultValue: 0.22, min: 0.1, max: 5.0, step: 0.02 },
    ],
  },
  {
    type: 'addOrderPoint',
    title: 'Order counter (customer)',
    description: 'Customer-facing counter where players place orders and pick up their food.',
    Icon: HiOutlineBellAlert,
    category: 'service',
    gizmoEligible: true,
    fields: [
      { key: 'label',            label: 'Label',                 type: 'input',  defaultValue: 'Order Counter', required: true },
      { key: 'size',             label: 'Size',                  type: 'number', defaultValue: 0.5, min: 0.1, max: 5.0, step: 0.05 },
      { key: 'handoverDistance', label: 'Hand-over max distance', type: 'number', defaultValue: 3.0, min: 1.0, max: 10.0, step: 0.5,
        hint: 'Maximum range between counter and customer when handing over.' },
    ],
  },
  {
    type: 'addViewOrders',
    title: 'Order queue (employee)',
    description: 'Back-of-house ticket terminal — staff use this to see incoming orders without standing on the customer counter.',
    Icon: HiOutlineBellAlert,
    category: 'service',
    gizmoEligible: true,
    fields: [
      { key: 'label', label: 'Label', type: 'input',  defaultValue: 'Order Queue', required: true },
      { key: 'size',  label: 'Size',  type: 'number', defaultValue: 0.5, min: 0.1, max: 5.0, step: 0.05 },
    ],
  },
  {
    type: 'addChair',
    title: 'Chair (player pos)',
    description: 'Drops a sit-anchor at your exact position + heading. Best when you can stand right on the seat.',
    Icon: HiOutlineSquaresPlus,
    category: 'staff',
    fields: [],
    submitLabel: 'Drop here',
  },
  {
    type: 'pickChairProp',
    title: 'Pick chair (aim)',
    description: 'Closes the tool and turns on a raycast cursor — point at the chair prop and press E to capture.',
    Icon: HiOutlineCursorArrowRipple,
    category: 'staff',
    fields: [],
    inWorld: true,
    submitLabel: 'Start picker',
  },
  {
    type: 'setManager',
    title: 'Manager target',
    description: 'Target zone bosses walk up to and interact with via ox_target to open the business dashboard.',
    Icon: HiOutlineUserCircle,
    category: 'staff',
    gizmoEligible: true,
    fields: [
      { key: 'size', label: 'Size', type: 'number', defaultValue: 0.4, min: 0.1, max: 5.0, step: 0.05 },
    ],
  },
  {
    type: 'addOfflineShop',
    title: 'Offline shop',
    description: 'Spawns a shopkeeper ped for customers to buy from when nobody is on shift. Singleton per business.',
    Icon: HiOutlineBuildingStorefront,
    category: 'service',
    gizmoEligible: true,
    fields: [
      { key: 'label',    label: 'Label',         type: 'input',  defaultValue: 'Store',                 required: true },
      { key: 'model',    label: 'Ped model',     type: 'input',  defaultValue: 'mp_m_shopkeep_01',      required: true },
      { key: 'scenario', label: 'Scenario',      type: 'input',  defaultValue: 'WORLD_HUMAN_AA_COFFEE' },
      { key: 'slots',    label: 'Slots',         type: 'number', defaultValue: 30,  min: 1,   max: 500 },
      { key: 'weight',   label: 'Weight',        type: 'number', defaultValue: 50,  min: 1,   max: 1000 },
      { key: 'distance', label: 'Interact radius', type: 'number', defaultValue: 1.5, min: 0.5, max: 5.0, step: 0.1 },
    ],
  },
];

export const CATEGORY_LABEL: Record<ActionSpec['category'], string> = {
  foundation: 'Foundation',
  production: 'Production',
  service:    'Service',
  staff:      'Staff',
};
