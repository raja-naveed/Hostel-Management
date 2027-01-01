import { useId, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownRight, ArrowUpRight, Inbox, UtensilsCrossed } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { hueOf, initials, num, pkr } from '@/lib/format';

export function PageHeader({ eyebrow, title, actions }: { eyebrow?: ReactNode; title: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {eyebrow && <div className="mt-1 text-sm text-muted-foreground">{eyebrow}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function GlassCard({ className, children, ...props }: React.ComponentProps<typeof Card>) {
  return <Card className={cn('glass gap-4 border-border', className)} {...props}>{children}</Card>;
}

export function SectionTitle({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-6">
      <div>
        <h3 className="font-semibold leading-none">{title}</h3>
        {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Tiny area chart that sits at the bottom of a KPI card. */
export function Sparkline({ data, color = 'var(--chart-2)', className }: { data: number[]; color?: string; className?: string }) {
  const id = useId().replace(/:/g, '');
  if (!data || data.length < 2) return null;
  return (
    <div className={cn('pointer-events-none h-14 w-full', className)}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#sp-${id})`} isAnimationActive animationDuration={900} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Percentage change vs previous value; green when it moves the "good" way. */
export function Delta({ value, goodWhenUp = true, label = 'vs last month' }: { value: number | null; goodWhenUp?: boolean; label?: string }) {
  if (value == null || !isFinite(value)) return null;
  const up = value >= 0;
  const good = up === goodWhenUp;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="text-right leading-tight">
      <span className={cn('inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-semibold', good ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600')}>
        <Icon className="size-3" />{up ? '+' : ''}{value.toFixed(1)}%
      </span>
      <div className="mt-0.5 text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}

export const pctChange = (arr: number[]) => {
  if (!arr || arr.length < 2) return null;
  const prev = arr[arr.length - 2], cur = arr[arr.length - 1];
  if (!prev) return cur ? 100 : 0;
  return ((cur - prev) / Math.abs(prev)) * 100;
};

export function StatCard({ icon: Icon, label, value, money = true, foot, tone, spark, sparkColor, delta, goodWhenUp = true, className }: {
  icon: LucideIcon; label: string; value: number | string; money?: boolean; foot?: ReactNode; tone?: 'up' | 'down'; hero?: boolean;
  spark?: number[]; sparkColor?: string; delta?: number | null; goodWhenUp?: boolean; className?: string;
}) {
  return (
    <GlassCard className={cn('lift relative gap-0 overflow-hidden py-0', className)}>
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <span className="grid size-7 place-items-center rounded-lg bg-muted text-foreground/70"><Icon className="size-3.5" /></span>
          {label}
        </div>
        <Delta value={delta ?? null} goodWhenUp={goodWhenUp} />
      </div>
      <div className={cn('mt-2 px-5 text-[1.7rem] font-semibold tracking-tight tabular-nums', tone === 'up' && 'text-success', tone === 'down' && 'text-destructive')}>
        {money && <span className="mr-1.5 text-base font-semibold">PKR</span>}
        {typeof value === 'number' ? num(value) : value}
      </div>
      {foot && <div className="px-5 pt-0.5 text-xs text-muted-foreground">{foot}</div>}
      {spark ? <Sparkline data={spark} color={sparkColor} className="mt-2" /> : <div className="h-4" />}
    </GlassCard>
  );
}

export function MemberAvatar({ name, size = 'md', className }: { name?: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const h = hueOf(name);
  return (
    <span
      className={cn('grid shrink-0 place-items-center rounded-full font-semibold ring-1 ring-black/5 dark:ring-white/10',
        'bg-[hsl(var(--hue)_75%_94%)] text-[hsl(var(--hue)_45%_32%)] dark:bg-[hsl(var(--hue)_40%_27%)] dark:text-[hsl(var(--hue)_80%_86%)]',
        size === 'sm' && 'size-8 text-xs', size === 'md' && 'size-10 text-sm', size === 'lg' && 'size-16 text-xl', className)}
      style={{ '--hue': h } as React.CSSProperties}
    >
      {initials(name)}
    </span>
  );
}

const TONES = {
  green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  red: 'border-rose-200 bg-rose-50 text-rose-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-700',
  violet: 'border-blue-200 bg-blue-50 text-blue-700',
  blue: 'border-sky-200 bg-sky-50 text-sky-700',
  gray: 'border-border bg-muted text-muted-foreground',
};
export type Tone = keyof typeof TONES;
export function Pill({ tone = 'gray', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <Badge variant="outline" className={cn('rounded-md font-medium capitalize', TONES[tone], className)}>{children}</Badge>;
}

export const StatusBadge = ({ status }: { status: string }) => (
  <Pill tone={({ active: 'green', pending: 'amber', left: 'gray', rejected: 'red', approved: 'green' } as Record<string, Tone>)[status] || 'gray'}>{status}</Pill>
);
export const MealBadge = ({ meal }: { meal: number | boolean }) =>
  meal ? <Pill tone="violet"><UtensilsCrossed className="size-3" /> With meal</Pill> : <Pill>No meal</Pill>;

export function Balance({ value }: { value: number }) {
  if (value > 0) return <span className="font-semibold text-destructive tabular-nums">{pkr(value)}</span>;
  if (value < 0) return <span className="font-semibold text-success tabular-nums">{pkr(-value)} adv.</span>;
  return <span className="text-muted-foreground">—</span>;
}

export function Empty({ icon: Icon = Inbox, title, text, action }: { icon?: LucideIcon; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex animate-in flex-col items-center px-6 py-10 text-center fade-in-0 zoom-in-95 duration-300">
      <div className="mb-3 grid size-12 place-items-center rounded-xl border bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </div>
      <div className="font-medium">{title}</div>
      {text && <div className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('grid gap-2', className)}>
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-9 w-64" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}</div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}

export function ErrorBox({ error }: { error: string }) {
  return <GlassCard><Empty title="Something went wrong" text={error} /></GlassCard>;
}

const BAR_COLORS = ['bg-blue-500', 'bg-violet-500', 'bg-sky-400', 'bg-emerald-500', 'bg-amber-400', 'bg-rose-400'];
export function HBars({ rows, labelKey, valueKey = 'amount', format = (k: string) => k }: {
  rows: any[]; labelKey: string; valueKey?: string; format?: (k: string) => string;
}) {
  if (!rows.length) return <p className="px-6 py-6 text-center text-sm text-muted-foreground">Nothing recorded in this period</p>;
  const max = Math.max(...rows.map((r) => r[valueKey]));
  return (
    <div className="grid gap-3.5 px-6">
      {rows.map((r, i) => (
        <div key={r[labelKey]} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate capitalize text-muted-foreground" title={r[labelKey]}>{format(r[labelKey])}</span>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className={cn('bar-grow h-full rounded-full', BAR_COLORS[i % BAR_COLORS.length])}
              style={{ width: `${(r[valueKey] / max) * 100}%` }} />
          </div>
          <b className="tabular-nums">{pkr(r[valueKey])}</b>
        </div>
      ))}
    </div>
  );
}
