import * as icons from "lucide-react";
import type { LucideProps } from "lucide-react";

const iconMap: Record<string, React.ComponentType<LucideProps>> = {
  house: icons.House,
  "file-text": icons.FileText,
  search: icons.Search,
  activity: icons.Activity,
  settings: icons.Settings,
  bell: icons.Bell,
  plus: icons.Plus,
  sparkles: icons.Sparkles,
  folder: icons.Folder,
  link: icons.Link,
  "chevron-right": icons.ChevronRight,
  "chevron-down": icons.ChevronDown,
  "chevron-left": icons.ChevronLeft,
  "arrow-left": icons.ArrowLeft,
  "arrow-up-left": icons.ArrowUpLeft,
  receipt: icons.Receipt,
  landmark: icons.Landmark,
  scale: icons.Scale,
  "heart-pulse": icons.HeartPulse,
  briefcase: icons.Briefcase,
  "building-2": icons.Building2,
  "shopping-bag": icons.ShoppingBag,
  ellipsis: icons.Ellipsis,
  "sliders-horizontal": icons.SlidersHorizontal,
  "layout-list": icons.LayoutList,
  x: icons.X,
  zap: icons.Zap,
  "refresh-cw": icons.RefreshCw,
  camera: icons.Camera,
  upload: icons.Upload,
  share: icons.Share,
  download: icons.Download,
  "clock-3": icons.Clock3,
  "check-circle": icons.CheckCircle,
  "alert-triangle": icons.AlertTriangle,
  mail: icons.Mail,
  tag: icons.Tag,
  "shield-check": icons.ShieldCheck,
  user: icons.User,
  lock: icons.Lock,
  "eye-off": icons.EyeOff,
  "grid-2x2": icons.Grid2x2,
  "dollar-sign": icons.DollarSign,
  calendar: icons.Calendar,
  hash: icons.Hash,
  "thumbs-up": icons.ThumbsUp,
  "thumbs-down": icons.ThumbsDown,
  cloud: icons.Cloud,
  "hard-drive": icons.HardDrive,
  moon: icons.Moon,
  sun: icons.Sun,
  globe: icons.Globe,
  "trash-2": icons.Trash2,
  "help-circle": icons.HelpCircle,
  "message-square": icons.MessageSquare,
  shield: icons.Shield,
  "file-check": icons.FileCheck,
  "file-x": icons.FileX,
  eye: icons.Eye,
  "external-link": icons.ExternalLink,
  copy: icons.Copy,
  check: icons.Check,
  info: icons.Info,
  "log-out": icons.LogOut,
};

interface IconProps extends LucideProps {
  name: string;
}

export function Icon({ name, ...props }: IconProps) {
  const IconComponent = iconMap[name];
  if (!IconComponent) return null;
  return <IconComponent {...props} />;
}
