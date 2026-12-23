import React from 'react';
import {
  DollarSign, BarChart2, Bug, TrendingUp, TrendingDown, Coffee, Truck, Home,
  Heart, HeartPulse, Book, Film, ShoppingCart, ShoppingBag, Wrench, Briefcase,
  Monitor, Target, Gamepad2, Dumbbell, Palette, Smartphone, Pill, Utensils,
  Car, ShieldAlert, Tag, Plane, GraduationCap, FileText, Landmark, PiggyBank,
  Wallet, Pizza, Beer, Circle, Diamond, ClipboardList, Palmtree, Church,
  LifeBuoy, Laptop, CheckCircle2, Lock, Save, Download, AlertTriangle, XCircle,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  'dollar-sign': DollarSign,
  'bar-chart': BarChart2,
  bug: Bug,
  'trending-up': TrendingUp,
  'trending-down': TrendingDown,
  coffee: Coffee,
  truck: Truck,
  home: Home,
  heart: Heart,
  'heart-pulse': HeartPulse,
  book: Book,
  film: Film,
  'shopping-cart': ShoppingCart,
  'shopping-bag': ShoppingBag,
  tool: Wrench,
  wrench: Wrench,
  briefcase: Briefcase,
  suitcase: Briefcase,
  monitor: Monitor,
  laptop: Laptop,
  target: Target,
  gamepad: Gamepad2,
  dumbbell: Dumbbell,
  palette: Palette,
  smartphone: Smartphone,
  pill: Pill,
  utensils: Utensils,
  car: Car,
  'shield-alert': ShieldAlert,
  tag: Tag,
  plane: Plane,
  'graduation-cap': GraduationCap,
  'file-text': FileText,
  landmark: Landmark,
  'piggy-bank': PiggyBank,
  wallet: Wallet,
  pizza: Pizza,
  beer: Beer,
  circle: Circle,
  diamond: Diamond,
  'clipboard-list': ClipboardList,
  palmtree: Palmtree,
  church: Church,
  'life-buoy': LifeBuoy,
  'check-circle': CheckCircle2,
  lock: Lock,
  save: Save,
  download: Download,
  'alert-triangle': AlertTriangle,
  'x-circle': XCircle,
};

// Emojis gravados em versões antigas (categorias salvas no navegador ou no
// banco) são mapeados para o ícone de interface equivalente na exibição.
const EMOJI_TO_ICON: Record<string, string> = {
  '🏠': 'home', '🍽️': 'utensils', '🍽': 'utensils', '🚗': 'car', '🎮': 'gamepad',
  '📚': 'book', '⚕️': 'heart-pulse', '⚕': 'heart-pulse', '🚨': 'shield-alert',
  '💰': 'wallet', '💼': 'briefcase', '💻': 'laptop', '📈': 'trending-up',
  '📉': 'trending-down', '🎬': 'film', '🛍️': 'shopping-bag', '🛍': 'shopping-bag',
  '🔧': 'wrench', '📝': 'file-text', '🏷️': 'tag', '🏷': 'tag', '✈️': 'plane',
  '✈': 'plane', '🆘': 'life-buoy', '🏖️': 'palmtree', '🏖': 'palmtree',
  '💒': 'church', '🎯': 'target', '🥇': 'diamond', '🥈': 'circle',
  '🏛️': 'landmark', '🏛': 'landmark', '🏦': 'landmark', '📋': 'clipboard-list',
  '💜': 'circle', '🔶': 'diamond', '🔴': 'circle', '🧡': 'circle',
  '⚫': 'circle', '🔷': 'diamond', '✅': 'check-circle', '🔒': 'lock',
  '📱': 'smartphone', '💾': 'save', '📥': 'download', '⚠️': 'alert-triangle',
  '⚠': 'alert-triangle', '❌': 'x-circle', '❤️': 'heart', '❤': 'heart',
  '🍕': 'pizza', '🍺': 'beer', '💊': 'pill', '🎓': 'graduation-cap',
  '🏋️': 'dumbbell', '🎨': 'palette', '☕': 'coffee', '🚚': 'truck',
};

export function normalizeIconName(name?: string | null): string {
  if (!name) return 'dollar-sign';
  const key = name.toString().trim();
  if (ICONS[key]) return key;
  return EMOJI_TO_ICON[key] ?? 'dollar-sign';
}

export const ICON_OPTIONS = [
  'dollar-sign', 'wallet', 'piggy-bank', 'trending-up', 'bar-chart', 'target',
  'home', 'utensils', 'coffee', 'pizza', 'beer', 'car', 'truck', 'plane',
  'heart', 'heart-pulse', 'pill', 'dumbbell', 'book', 'graduation-cap',
  'film', 'gamepad', 'palette', 'shopping-cart', 'shopping-bag', 'briefcase',
  'monitor', 'laptop', 'smartphone', 'wrench', 'tag', 'file-text',
  'landmark', 'shield-alert', 'palmtree',
];

type IconProps = {
  name?: string | null;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
};

const Icon: React.FC<IconProps> = ({ name, size = 18, className, style }) => {
  const Component = ICONS[normalizeIconName(name)] ?? DollarSign;
  return <Component size={size} className={className} style={style} />;
};

export default Icon;
