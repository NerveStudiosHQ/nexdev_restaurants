// Renders the `icon` string Lua hands us. ox_lib call sites pass either a
// FontAwesome class (`fa-solid fa-utensils`) or an image URL (used for menu
// items where `icon = item.url`). We map the FA class names to react-icons/fa6
// components so we don't depend on the FontAwesome CDN.

import type { ComponentType } from 'react';
import {
  FaBars,
  FaBell,
  FaBellConcierge,
  FaBoxArchive,
  FaBurger,
  FaCashRegister,
  FaChair,
  FaCheck,
  FaCircle,
  FaCircleCheck,
  FaCircleInfo,
  FaCirclePlus,
  FaCircleXmark,
  FaClipboardList,
  FaCrosshairs,
  FaDollarSign,
  FaDrawPolygon,
  FaDroplet,
  FaEraser,
  FaEye,
  FaFileInvoiceDollar,
  FaFire,
  FaFireBurner,
  FaFlask,
  FaHandHolding,
  FaHourglassHalf,
  FaImage,
  FaInbox,
  FaList,
  FaListCheck,
  FaListUl,
  FaLock,
  FaMortarPestle,
  FaMugSaucer,
  FaPenToSquare,
  FaPeopleRoof,
  FaPlus,
  FaRectangleList,
  FaShop,
  FaSort,
  FaThumbsDown,
  FaThumbsUp,
  FaToggleOff,
  FaToggleOn,
  FaTrash,
  FaTriangleExclamation,
  FaUserTie,
  FaUtensils,
  FaWineGlass,
  FaXmark,
} from 'react-icons/fa6';

// Lua → react-icons. Keys are the FA name *without* the style prefix
// (`fa-solid` / `fa-regular`). When the Lua side later starts using a new
// icon, the lookup falls back to a neutral dot — add the mapping here and
// rebuild.
const ICON_MAP: Record<string, ComponentType<{ size?: number; className?: string }>> = {
  // editing / general
  'fa-plus':                  FaPlus,
  'fa-trash':                 FaTrash,
  'fa-pen-to-square':         FaPenToSquare,
  'fa-edit':                  FaPenToSquare,
  'fa-eraser':                FaEraser,
  'fa-check':                 FaCheck,
  'fa-circle-check':          FaCircleCheck,
  'fa-xmark':                 FaXmark,
  'fa-circle-xmark':          FaCircleXmark,
  'fa-circle-plus':           FaCirclePlus,
  'fa-circle-info':           FaCircleInfo,
  'fa-info-circle':           FaCircleInfo,
  'fa-exclamation-triangle':  FaTriangleExclamation,
  'fa-eye':                   FaEye,
  'fa-image':                 FaImage,
  'fa-lock':                  FaLock,

  // money / commerce
  'fa-cash-register':         FaCashRegister,
  'fa-dollar-sign':           FaDollarSign,
  'fa-file-invoice-dollar':   FaFileInvoiceDollar,
  'fa-store':                 FaShop,
  'fa-store-alt':             FaShop,
  'fa-shopping-basket':       FaShop,

  // food / kitchen
  'fa-utensils':              FaUtensils,
  'fa-fire':                  FaFire,
  'fa-fire-burner':           FaFireBurner,
  'fa-mortar-pestle':         FaMortarPestle,
  'fa-flask':                 FaFlask,
  'fa-burger':                FaBurger,
  'fa-mug-saucer':            FaMugSaucer,
  'fa-droplet':               FaDroplet,
  'fa-wine-glass':            FaWineGlass,

  // furniture / station
  'fa-chair':                 FaChair,
  'fa-inbox':                 FaInbox,
  'fa-box':                   FaBoxArchive,
  'fa-bell':                  FaBell,
  'fa-bell-concierge':        FaBellConcierge,
  'fa-hand-holding':          FaHandHolding,
  'fa-hourglass-half':        FaHourglassHalf,

  // staff / management
  'fa-user-tie':              FaUserTie,
  'fa-people-roof':           FaPeopleRoof,

  // layout / navigation
  'fa-list':                  FaList,
  'fa-list-check':            FaListCheck,
  'fa-list-ul':               FaListUl,
  'fa-rectangle-list':        FaRectangleList,
  'fa-clipboard-list':        FaClipboardList,
  'fa-bars':                  FaBars,
  'fa-sort':                  FaSort,
  'fa-crosshairs':            FaCrosshairs,
  'fa-draw-polygon':          FaDrawPolygon,
  'fa-circle':                FaCircle,

  // misc UI
  'fa-thumbs-up':             FaThumbsUp,
  'fa-thumbs-down':           FaThumbsDown,
  'fa-toggle-on':             FaToggleOn,
  'fa-toggle-off':            FaToggleOff,
};

interface Props {
  icon?: string;
  size?: number;
  className?: string;
}

function isUrl(value: string): boolean {
  return /^(https?:|data:|blob:|nui:)/i.test(value);
}

// Extract the FA name (skip the style prefix) from a class string like
// "fa-solid fa-utensils" -> "fa-utensils".
function extractFaName(value: string): string | null {
  const tokens = value.split(/\s+/).filter(Boolean);
  for (const t of tokens) {
    if (t === 'fa-solid' || t === 'fa-regular' || t === 'fa-brands' || t === 'fa-light' || t === 'fa-thin' || t === 'fa-duotone' || t === 'fa') {
      continue;
    }
    if (t.startsWith('fa-')) return t;
  }
  return null;
}

export default function OptionIcon({ icon, size = 18, className = '' }: Props) {
  if (!icon) {
    return (
      <FaCircle
        className={`text-rb-textMuted/60 ${className}`}
        size={size * 0.5}
      />
    );
  }

  // Image URL — used for `item.url` thumbnails inside option rows.
  if (isUrl(icon)) {
    return (
      <img
        src={icon}
        alt=""
        loading="lazy"
        className={`object-cover rounded-md ring-1 ring-rb-border ${className}`}
        style={{ width: size + 6, height: size + 6 }}
      />
    );
  }

  // FontAwesome class string → react-icons/fa6.
  const faName = extractFaName(icon);
  if (faName) {
    const IconCmp = ICON_MAP[faName];
    if (IconCmp) {
      return (
        <IconCmp size={size} className={`text-rb-primary ${className}`} />
      );
    }
    // Unknown FA icon — render the first character of the name so the row
    // still has something. Add the mapping in ICON_MAP and rebuild.
    return (
      <span
        className={`inline-flex items-center justify-center font-semibold text-rb-primary ${className}`}
        style={{ fontSize: size * 0.85 }}
        title={faName}
      >
        {faName.replace('fa-', '').charAt(0).toUpperCase()}
      </span>
    );
  }

  // Anything else (raw string the Lua side hasn't standardized) — first char.
  return (
    <span
      className={`inline-flex items-center justify-center font-semibold text-rb-primary ${className}`}
      style={{ fontSize: size * 0.85 }}
    >
      {icon.charAt(0).toUpperCase()}
    </span>
  );
}
