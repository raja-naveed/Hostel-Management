import { Area, AreaChart, CartesianGrid, PolarAngleAxis, RadialBar, RadialBarChart, XAxis, YAxis } from 'recharts';
import {
  ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig,
} from '@/components/ui/chart';
import { monthName, pkr } from '@/lib/format';

const financeConfig = {
  revenue: { label: 'Billed', color: 'var(--chart-1)' },
  collected: { label: 'Collected', color: 'var(--chart-2)' },
  expenses: { label: 'Expenses', color: 'var(--chart-3)' },
} satisfies ChartConfig;

const short = (v: number) => (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : String(v));

/** Smooth area chart: billed vs collected vs expenses per month. */
export function FinanceChart({ series, height = 260 }: { series: any[]; height?: number }) {
  return (
    <ChartContainer config={financeConfig} className="w-full px-2" style={{ height }}>
      <AreaChart data={series} margin={{ left: 4, right: 16, top: 8 }}>
        <defs>
          {Object.keys(financeConfig).map((k) => (
            <linearGradient key={k} id={`fill-${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={`var(--color-${k})`} stopOpacity={0.25} />
              <stop offset="100%" stopColor={`var(--color-${k})`} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--border)" />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={monthName} />
        <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={short} />
        <ChartTooltip
          cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
          content={<ChartTooltipContent indicator="dot" labelFormatter={(m) => monthName(String(m))} formatter={(v, name) => (
            <div className="flex w-full justify-between gap-6">
              <span className="text-muted-foreground">{financeConfig[name as keyof typeof financeConfig]?.label}</span>
              <span className="font-medium tabular-nums">{pkr(v)}</span>
            </div>
          )} />}
        />
        <Area dataKey="revenue" type="monotone" stroke="var(--color-revenue)" strokeWidth={2} strokeDasharray="5 4" fill="transparent" animationDuration={900} />
        <Area dataKey="expenses" type="monotone" stroke="var(--color-expenses)" strokeWidth={2.25} fill="url(#fill-expenses)" animationDuration={900} />
        <Area dataKey="collected" type="monotone" stroke="var(--color-collected)" strokeWidth={2.25} fill="url(#fill-collected)" animationDuration={900} activeDot={{ r: 4 }} />
      </AreaChart>
    </ChartContainer>
  );
}

export function FinanceLegend() {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
      {Object.values(financeConfig).map((c) => (
        <span key={c.label} className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-full" style={{ background: c.color }} />{c.label}
        </span>
      ))}
    </div>
  );
}

/** Radial gauge for occupancy %. */
export function OccupancyRing({ pct }: { pct: number }) {
  return (
    <div className="relative mx-auto aspect-square w-40">
      <ChartContainer config={{ v: { label: 'Occupied', color: 'var(--chart-2)' } }} className="aspect-square w-full">
        <RadialBarChart data={[{ v: pct }]} startAngle={90} endAngle={-270} innerRadius="80%" outerRadius="100%">
          <defs>
            <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#7dd3fc" />
            </linearGradient>
          </defs>
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar dataKey="v" cornerRadius={20} fill="url(#ring)" background={{ fill: 'var(--muted)' }} animationDuration={1000} />
        </RadialBarChart>
      </ChartContainer>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-3xl font-semibold tabular-nums">{pct}%</div>
          <div className="text-xs text-muted-foreground">occupied</div>
        </div>
      </div>
    </div>
  );
}
