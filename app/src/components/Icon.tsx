import {
  Activity, AlertTriangle, BarChart3, Bell, BookOpen, BookText, Brain, Bug, Check, CircleHelp, ClipboardList, Crown, Download,
  Drama, Dumbbell, Flame, Gamepad2, Globe, GraduationCap, House, Layers, Lightbulb, Link2, Lock, Mail, Map, Medal, Megaphone,
  MessageCircle, Mic, PartyPopper, Puzzle, Rocket, RotateCcw, Save, Settings, Shield, Shirt, Snail, Sparkles, Star, Swords,
  Target, Timer, TrainFront, TrendingUp, Trophy, Type, User, Users, Volume2, Waves, X, Zap, Blocks, Bird, Feather, LogIn, Square, Info, MonitorSmartphone,
  type LucideIcon,
} from 'lucide-react';

/** Icônes de l'app : traits fins et uniformes (Lucide), à la place des emoji. */
const ICONS: Record<string, LucideIcon> = {
  home: House,
  practice: Dumbbell,
  mic: Mic,
  games: Gamepad2,
  book: BookText,
  grammar: BookOpen,
  trophy: Trophy,
  user: User,
  users: Users,
  shield: Shield,
  settings: Settings,
  cards: Layers,
  puzzle: Puzzle,
  timer: Timer,
  message: MessageCircle,
  help: CircleHelp,
  target: Target,
  check: Check,
  x: X,
  flame: Flame,
  zap: Zap,
  bell: Bell,
  level: GraduationCap,
  repeat: RotateCcw,
  test: ClipboardList,
  sparkles: Sparkles,
  star: Star,
  party: PartyPopper,
  progress: TrendingUp,
  speaker: Volume2,
  slow: Snail,
  mail: Mail,
  chart: BarChart3,
  lock: Lock,
  rocket: Rocket,
  megaphone: Megaphone,
  train: TrainFront,
  bird: Bird,
  bug: Bug,
  drama: Drama,
  shirt: Shirt,
  waves: Waves,
  swords: Swords,
  crown: Crown,
  medal: Medal,
  idea: Lightbulb,
  globe: Globe,
  save: Save,
  map: Map,
  install: Download,
  activity: Activity,
  brain: Brain,
  link: Link2,
  type: Type,
  blocks: Blocks,
  warning: AlertTriangle,
  feather: Feather,
  login: LogIn,
  stop: Square,
  info: Info,
  device: MonitorSmartphone,
};

export function Icon({ name, size = 20, stroke = 1.8, className, title }: { name: string; size?: number; stroke?: number; className?: string; title?: string }) {
  const C = ICONS[name] ?? Bell;
  return <C size={size} strokeWidth={stroke} className={`ic-svg ${className ?? ''}`} aria-hidden={title ? undefined : true} aria-label={title} />;
}

// ---------- Avatars : initiales sur une couleur, au lieu d'un animal emoji ----------
export const AVATAR_COLORS = ['#1f4fd8', '#2f9e5f', '#d4870a', '#e0583a', '#7a4fd0', '#c22f6b', '#1f7fa8', '#4d6b3c'];

function colorOf(avatar: string | undefined, name: string) {
  const m = /^c(\d)$/.exec(avatar ?? '');
  if (m) return AVATAR_COLORS[Number(m[1]) % AVATAR_COLORS.length];
  // anciens avatars emoji : couleur stable dérivée du texte
  let h = 0;
  for (const ch of (avatar || name || '?')) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
}

export function Avatar({ name, avatar, size, className }: { name: string; avatar?: string; size?: 'lg'; className?: string }) {
  return (
    <span className={`avatar ${size ?? ''} ${className ?? ''}`} style={{ background: colorOf(avatar, name), color: '#fff' }} aria-hidden>
      {initials(name)}
    </span>
  );
}
