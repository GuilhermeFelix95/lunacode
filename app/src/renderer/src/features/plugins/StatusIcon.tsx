import {
  Activity,
  Bell,
  Check,
  Clock,
  Cloud,
  Code,
  Cpu,
  Flame,
  GitBranch,
  Heart,
  Info,
  List,
  Play,
  Rocket,
  Star,
  Terminal,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { STATUS_ICONS } from '@luna/shared';

const ICONS: Record<(typeof STATUS_ICONS)[number], LucideIcon> = {
  activity: Activity,
  bell: Bell,
  check: Check,
  clock: Clock,
  cloud: Cloud,
  code: Code,
  cpu: Cpu,
  flame: Flame,
  'git-branch': GitBranch,
  heart: Heart,
  info: Info,
  list: List,
  play: Play,
  rocket: Rocket,
  star: Star,
  terminal: Terminal,
  'triangle-alert': TriangleAlert,
  zap: Zap,
};

/** A status bar icon chosen from the fixed list; unknown names render nothing. */
export function StatusIcon({ name }: { name: string | null }) {
  const Icon = name ? (ICONS as Record<string, LucideIcon>)[name] : undefined;
  return Icon ? <Icon size={12} strokeWidth={2} aria-hidden="true" /> : null;
}
