// Unified SF-Symbols-inspired vector icon system built on lucide-react.
// Single source of truth for icon size, stroke-width, color, and alignment across the entire app.
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Ban,
  BarChart3,
  BatteryFull,
  Bell,
  Brush,
  Bug,
  Building2,
  Cake,
  CalendarClock,
  CalendarDays,
  Camera,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Coffee,
  Copy,
  Crown,
  DollarSign,
  Download,
  Eye,
  EyeOff,
  Film,
  Flame,
  FlipHorizontal2,
  GalleryVertical,
  Ghost,
  GraduationCap,
  Hand,
  Heart,
  HeartHandshake,
  HelpCircle,
  Home,
  Image,
  ImagePlus,
  Images,
  Inbox,
  Info,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Maximize2,
  Megaphone,
  MessageCircle,
  MessageSquareCheck,
  MessageSquarePlus,
  Mic,
  MicOff,
  Minimize2,
  Moon,
  MoonStar,
  MoreHorizontal,
  Music,
  Navigation,
  Palette,
  Paperclip,
  Pause,
  Pencil,
  PenTool,
  Phone,
  PictureInPicture2,
  Play,
  Plus,
  QrCode,
  Redo2,
  RefreshCw,
  Reply,
  RotateCcw,
  RotateCw,
  ScanLine,
  Search,
  Send,
  Settings,
  Share,
  Share2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Smile,
  SmilePlus,
  Sparkles,
  Square,
  Star,
  Sun,
  SwitchCamera,
  Timer,
  Trash2,
  Trees,
  TriangleAlert,
  Type,
  Undo2,
  UserCircle2,
  UserCog,
  UserRound,
  Users,
  Utensils,
  Video,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';

// Brand marks (Locket Gold emblem & social platform glyphs) matched to Lucide 24x24 optical grid.
function GoldSealGlyph({ size = 20, className = '', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} {...rest}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 1.8c.9 0 1.7.6 2.5 1 .8.3 1.8.1 2.5.6.7.5.9 1.5 1.4 2.2.5.7 1.5.9 1.8 1.7.3.8-.1 1.7.1 2.6.1.8.8 1.6.6 2.5-.2.8-1.1 1.4-1.5 2.1-.4.8-.3 1.8-.9 2.4-.6.6-1.6.5-2.4.9-.7.4-1.3 1.3-2.1 1.5-.8.2-1.7-.3-2.5-.3s-1.7.5-2.5.3c-.8-.2-1.4-1.1-2.1-1.5-.8-.4-1.8-.3-2.4-.9-.6-.6-.5-1.6-.9-2.4-.4-.7-1.3-1.3-1.5-2.1-.2-.9.5-1.7.6-2.5.2-.9-.2-1.8.1-2.6.3-.8 1.3-1 1.8-1.7.5-.7.7-1.7 1.4-2.2.7-.5 1.7-.3 2.5-.6.8-.4 1.6-1 2.5-1zm0 14.3c-.3 0-.5-.1-.7-.3-2.3-1.9-4.3-3.5-4.3-5.7 0-1.6 1.2-2.8 2.8-2.8.8 0 1.6.4 2.2 1 .6-.6 1.4-1 2.2-1 1.6 0 2.8 1.2 2.8 2.8 0 2.2-2 3.8-4.3 5.7-.2.2-.4.3-.7.3z"
      />
    </svg>
  );
}

function GoldAppIconGlyph({ size = 20, className = '', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} {...rest}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7.6 3h8.8A4.6 4.6 0 0 1 21 7.6v8.8a4.6 4.6 0 0 1-4.6 4.6H7.6A4.6 4.6 0 0 1 3 16.4V7.6A4.6 4.6 0 0 1 7.6 3zm4.4 13.4c-.3 0-.6-.1-.8-.3-2.6-2.1-4.7-4-4.7-6.4 0-1.8 1.4-3.1 3.1-3.1.9 0 1.8.4 2.4 1.2.6-.8 1.5-1.2 2.4-1.2 1.7 0 3.1 1.3 3.1 3.1 0 2.4-2.1 4.3-4.7 6.4-.2.2-.5.3-.8.3z"
      />
    </svg>
  );
}

function TikTokGlyph({ size = 19, className = '', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} {...rest}>
      <path d="M14.2 3.5v10.8a3.6 3.6 0 1 1-2.8-3.5v2.3a1.5 1.5 0 1 0 1 1.4V3.5h1.8c.4 2.1 2 3.7 4.1 4v2.1a6 6 0 0 1-4.1-1.6z" />
    </svg>
  );
}

function InstagramGlyph({ size = 19, strokeWidth = 1.9, className = '', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...rest}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function XBrandGlyph({ size = 18, className = '', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} {...rest}>
      <path d="M17.8 3.5h2.9l-6.4 7.3 7.5 9.7h-5.9l-4.6-6-5.2 6H3.2l6.8-7.8-7.2-9.2h6l4.2 5.5 4.8-5.5zm-1 15.3h1.6L7.9 5.1H6.2l10.6 13.7z" />
    </svg>
  );
}

// Registry mapping semantic icon names -> { Comp, size, strokeWidth, fill }
// Sizes follow iOS SF Symbols conventions: Navigation 22-24px, Toolbar 21-24px, Small action 18-20px.
export const ICON_REGISTRY = {
  // Navigation
  home: { Comp: Home, size: 22 },
  homeFill: { Comp: Home, size: 22, fill: 'currentColor', strokeWidth: 1.8 },
  camera: { Comp: Camera, size: 22 },
  clock: { Comp: Clock, size: 20 },
  people: { Comp: Users, size: 20 },
  users: { Comp: Users, size: 20 },
  chat: { Comp: MessageCircle, size: 22 },
  user: { Comp: UserRound, size: 20 },
  userRound: { Comp: UserRound, size: 20 },
  userCircle: { Comp: UserCircle2, size: 20 },
  calendar: { Comp: CalendarDays, size: 22 },
  megaphone: { Comp: Megaphone, size: 21 },

  // Camera & Media Controls
  flip: { Comp: SwitchCamera, size: 26, strokeWidth: 1.9 },
  switchCamera: { Comp: SwitchCamera, size: 24, strokeWidth: 1.9 },
  bolt: { Comp: Zap, size: 20, fill: 'currentColor' },
  boltOff: { Comp: ZapOff, size: 20 },
  flash: { Comp: Zap, size: 20, fill: 'currentColor' },
  flashOff: { Comp: ZapOff, size: 20 },
  gallery: { Comp: Images, size: 22 },
  images: { Comp: Images, size: 22 },
  imagePlus: { Comp: ImagePlus, size: 21 },
  mic: { Comp: Mic, size: 19 },
  micOff: { Comp: MicOff, size: 19 },
  send: { Comp: Send, size: 24, strokeWidth: 2 },
  close: { Comp: X, size: 24, strokeWidth: 2 },
  closeSm: { Comp: X, size: 18, strokeWidth: 2.1 },
  check: { Comp: Check, size: 19, strokeWidth: 2.2 },
  checkBig: { Comp: Check, size: 28, strokeWidth: 2.2 },
  textStyle: { Comp: Type, size: 24, strokeWidth: 2 },
  download: { Comp: Download, size: 21 },
  timer: { Comp: Timer, size: 19 },
  sun: { Comp: Sun, size: 18 },
  sparkles: { Comp: Sparkles, size: 19 },
  dualCam: { Comp: PictureInPicture2, size: 19 },
  brush: { Comp: Brush, size: 19 },
  filters: { Comp: SlidersHorizontal, size: 20 },
  film: { Comp: Film, size: 19 },
  square: { Comp: Square, size: 18 },
  strip: { Comp: GalleryVertical, size: 18 },
  type: { Comp: Type, size: 19 },
  text: { Comp: Type, size: 19 },
  aa: { Comp: Type, size: 19 },
  undo: { Comp: Undo2, size: 19 },
  redo: { Comp: Redo2, size: 19 },
  swap: { Comp: ArrowLeftRight, size: 19 },
  flipH: { Comp: FlipHorizontal2, size: 19 },
  rotate: { Comp: RotateCw, size: 19 },
  expand: { Comp: Maximize2, size: 18 },
  shrink: { Comp: Minimize2, size: 18 },

  // Memories & Feed
  grid: { Comp: LayoutGrid, size: 22 },
  layoutGrid: { Comp: LayoutGrid, size: 22 },
  play: { Comp: Play, size: 15, fill: 'currentColor', strokeWidth: 1.8 },
  pause: { Comp: Pause, size: 15, fill: 'currentColor', strokeWidth: 1.8 },
  moreHorizontal: { Comp: MoreHorizontal, size: 22 },
  sound: { Comp: Volume2, size: 19 },
  mute: { Comp: VolumeX, size: 19 },
  checkSquare: { Comp: CheckSquare, size: 19 },
  chart: { Comp: BarChart3, size: 19 },
  flame: { Comp: Flame, size: 19, fill: 'currentColor', strokeWidth: 1.7 },
  heart: { Comp: Heart, size: 21, fill: 'currentColor', strokeWidth: 1.8 },
  heartOutline: { Comp: Heart, size: 21 },

  // Chevrons & Arrows
  chevDown: { Comp: ChevronDown, size: 19, strokeWidth: 2.1 },
  chevLeft: { Comp: ChevronLeft, size: 24, strokeWidth: 2.1 },
  chevRight: { Comp: ChevronRight, size: 18, strokeWidth: 2.1 },
  arrowUp: { Comp: ArrowUp, size: 19, strokeWidth: 2.2 },
  arrowDown: { Comp: ArrowDown, size: 19, strokeWidth: 2.2 },
  arrowRight: { Comp: ArrowRight, size: 19, strokeWidth: 2.1 },
  arrowLeft: { Comp: ArrowLeft, size: 19, strokeWidth: 2.1 },

  // Chat & Interactions
  smile: { Comp: Smile, size: 20 },
  face: { Comp: Smile, size: 20 },
  emojiAdd: { Comp: SmilePlus, size: 21 },
  smilePlus: { Comp: SmilePlus, size: 21 },
  paperclip: { Comp: Paperclip, size: 20 },
  reply: { Comp: Reply, size: 18 },
  messenger: { Comp: MessageCircle, size: 22 },
  sms: { Comp: MessageCircle, size: 22 },
  chatPlusFill: { Comp: MessageSquarePlus, size: 19 },
  chatCheckFill: { Comp: MessageSquareCheck, size: 19 },
  copy: { Comp: Copy, size: 20 },
  trash: { Comp: Trash2, size: 19 },

  // Profile, Friends & Settings
  gear: { Comp: Settings, size: 21 },
  settings: { Comp: Settings, size: 21 },
  pencil: { Comp: Pencil, size: 18 },
  share: { Comp: Share, size: 20 },
  share2: { Comp: Share2, size: 20 },
  logout: { Comp: LogOut, size: 19 },
  search: { Comp: Search, size: 19, strokeWidth: 2 },
  plus: { Comp: Plus, size: 19, strokeWidth: 2.2 },
  link: { Comp: Link2, size: 20 },
  bell: { Comp: Bell, size: 19 },
  bellFill: { Comp: Bell, size: 19 },
  eye: { Comp: Eye, size: 19 },
  eyeFill: { Comp: Eye, size: 19 },
  eyeOff: { Comp: EyeOff, size: 19 },
  mail: { Comp: Mail, size: 19 },
  mailFill: { Comp: Mail, size: 19 },
  phone: { Comp: Smartphone, size: 19 },
  phoneFill: { Comp: Phone, size: 19 },
  info: { Comp: Info, size: 19 },
  infoCircleFill: { Comp: Info, size: 19 },
  warning: { Comp: TriangleAlert, size: 20 },
  alertCircleFill: { Comp: CircleAlert, size: 19 },
  music: { Comp: Music, size: 18 },
  star: { Comp: Star, size: 18 },
  starFill: { Comp: Star, size: 18, fill: 'currentColor', strokeWidth: 1.7 },
  pin: { Comp: MapPin, size: 18 },
  cloud: { Comp: Cloud, size: 18 },
  refresh: { Comp: RefreshCw, size: 19 },
  switchUser: { Comp: UserCog, size: 19 },
  shield: { Comp: ShieldCheck, size: 19 },
  shieldCheckFill: { Comp: ShieldCheck, size: 19 },
  lock: { Comp: Lock, size: 18 },
  lockFill: { Comp: Lock, size: 18 },
  key: { Comp: KeyRound, size: 18 },
  ban: { Comp: Ban, size: 18 },
  banCircle: { Comp: Ban, size: 19 },
  wrench: { Comp: Wrench, size: 19 },
  activity: { Comp: Activity, size: 19 },
  qr: { Comp: QrCode, size: 21 },
  qrScan: { Comp: ScanLine, size: 20 },
  crown: { Comp: Crown, size: 19 },
  cake: { Comp: Cake, size: 19 },
  parents: { Comp: HeartHandshake, size: 19 },
  restoreDollar: { Comp: RotateCcw, size: 19 },
  dollar: { Comp: DollarSign, size: 19 },
  handRaisedFill: { Comp: Hand, size: 19 },
  signature: { Comp: PenTool, size: 19 },
  palette: { Comp: Palette, size: 19 },
  appIcon: { Comp: LayoutGrid, size: 19 },
  goldAppIcon: { Comp: GoldAppIconGlyph, size: 20 },
  goldCamTheme: { Comp: Smartphone, size: 20 },
  goldSeal: { Comp: GoldSealGlyph, size: 20 },
  widget: { Comp: LayoutDashboard, size: 19 },
  widgetPlus: { Comp: LayoutDashboard, size: 19 },
  inbox: { Comp: Inbox, size: 19 },
  bug: { Comp: Bug, size: 19 },
  help: { Comp: HelpCircle, size: 19 },
  ghost: { Comp: Ghost, size: 19 },
  wallpaper: { Comp: Image, size: 19 },
  clockSchedule: { Comp: CalendarClock, size: 19 },
  video: { Comp: Video, size: 20 },
  catCafe: { Comp: Coffee, size: 16 },
  catFood: { Comp: Utensils, size: 16 },
  catShop: { Comp: ShoppingBag, size: 16 },
  catSchool: { Comp: GraduationCap, size: 16 },
  catPark: { Comp: Trees, size: 16 },
  catLandmark: { Comp: Landmark, size: 16 },
  catCity: { Comp: Building2, size: 16 },
  tiktok: { Comp: TikTokGlyph, size: 19 },
  instagram: { Comp: InstagramGlyph, size: 19 },
  twitter: { Comp: XBrandGlyph, size: 18 },
  xLogo: { Comp: XBrandGlyph, size: 18 },
};

// SF Symbol names returned by Locket caption payloads -> crisp Lucide vector icons
export const SYMBOL_REGISTRY = {
  'clock.fill': { Comp: Clock, size: 15 },
  'location.fill': { Comp: Navigation, size: 15, fill: 'currentColor' },
  'location.north.line.fill': { Comp: Navigation, size: 15, fill: 'currentColor' },
  mappin: { Comp: MapPin, size: 15 },
  'mappin.and.ellipse': { Comp: MapPin, size: 15 },
  'eye.fill': { Comp: Eye, size: 15 },
  'music.note': { Comp: Music, size: 15 },
  'star.fill': { Comp: Star, size: 15, fill: 'currentColor' },
  'flame.fill': { Comp: Flame, size: 15, fill: 'currentColor' },
  'heart.fill': { Comp: Heart, size: 15, fill: 'currentColor' },
  'sun.max.fill': { Comp: Sun, size: 15 },
  'sun.min.fill': { Comp: Sun, size: 15 },
  'cloud.fill': { Comp: Cloud, size: 15, fill: 'currentColor' },
  'cloud.sun.fill': { Comp: CloudSun, size: 15 },
  'cloud.rain.fill': { Comp: CloudRain, size: 15 },
  'cloud.bolt.fill': { Comp: CloudLightning, size: 15 },
  'cloud.snow.fill': { Comp: CloudSnow, size: 15 },
  'moon.fill': { Comp: Moon, size: 15, fill: 'currentColor' },
  'moon.stars.fill': { Comp: MoonStar, size: 15 },
  sparkles: { Comp: Sparkles, size: 15 },
  'battery.100': { Comp: BatteryFull, size: 15 },
  'bolt.fill': { Comp: Zap, size: 15, fill: 'currentColor' },
};

export function AppIcon({
  name,
  size,
  strokeWidth,
  color,
  fill,
  className = '',
  style,
  ...rest
}) {
  const entry = ICON_REGISTRY[name];
  if (!entry) return null;
  const { Comp, size: defSize = 20, strokeWidth: defStroke = 1.9, fill: defFill = 'none' } = entry;
  return (
    <Comp
      size={size ?? defSize}
      strokeWidth={strokeWidth ?? defStroke}
      color={color}
      fill={fill ?? defFill}
      aria-hidden="true"
      className={`app-icon ${className}`.trim()}
      style={style}
      {...rest}
    />
  );
}

export function AppSymbolIcon({ name, size = 15, strokeWidth = 2, className = '', ...rest }) {
  const entry = SYMBOL_REGISTRY[name];
  if (!entry) return null;
  const { Comp, size: defSize = 15, fill: defFill = 'none' } = entry;
  return (
    <Comp
      size={size ?? defSize}
      strokeWidth={strokeWidth}
      fill={defFill}
      aria-hidden="true"
      className={`app-icon app-symbol-icon ${className}`.trim()}
      {...rest}
    />
  );
}
