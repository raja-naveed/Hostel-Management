import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BarChart3, BedDouble, Banknote, Download, Printer, Receipt, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Balance, ErrorBox, GlassCard, HBars, MemberAvatar, PageHeader, PageSkeleton, SectionTitle, StatCard } from '@/components/common';
import { FinanceChart, FinanceLegend } from '@/components/charts';
import { api } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { TYPE_LABEL, fmtDate, isoDate, pkr, todayStr } from '@/lib/format';

function downloadCsv(r: any) {
  const head = ['Name', 'Phone', 'Hostel', 'Room', 'Bed', 'Status', 'Meal', 'Monthly fee', 'Billed', 'Paid', 'Fines total', 'Deposit held', 'Balance'];
  const rows = r.members.map((m: any) => [m.name, m.phone, m.hostel, m.room, m.slot, m.status, m.meal ? 'Yes' : 'No', m.monthly_fee, m.billed, m.paid, m.fines, m.deposit_held, m.balance]);
  const csv = [head, ...rows].map((row) => row.map((v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `hostel-report-${r.from}-to-${r.to}.csv`;
  a.click();
}

export default function Reports() {
  const { q, hostel } = useStore();
  const navigate = useNavigate();
  const [from, setFrom] = useState(todayStr().slice(0, 7) + '-01');
  const [to, setTo] = useState(todayStr());
  const [range, setRange] = useState('month');
  const { data: r, error } = useData(() => api('/reports' + q({ from, to })), [from, to]);

  const pick = (k: string) => {
    if (!k) return;
    setRange(k);
    const t = new Date();
    if (k === 'month') { setFrom(isoDate(new Date(t.getFullYear(), t.getMonth(), 1))); setTo(isoDate(t)); }
    if (k === 'last') { setFrom(isoDate(new Date(t.getFullYear(), t.getMonth() - 1, 1))); setTo(isoDate(new Date(t.getFullYear(), t.getMonth(), 0))); }
    if (k === 'year') { setFrom(`${t.getFullYear()}-01-01`); setTo(isoDate(t)); }
  };

  if (error) return <ErrorBox error={error} />;
  if (!r) return <PageSkeleton />;
  const f = r.finance, b = r.balances;
  const rate = f.revenue ? Math.round((f.collected / f.revenue) * 100) : 0;
  const active = r.members.filter((m: any) => m.status === 'active').length;

  return (
    <>
      <PageHeader
        eyebrow={`${fmtDate(r.from)} → ${fmtDate(r.to)} · ${hostel ? hostel.name : 'All hostels'}`}
        title="Reports"
        actions={<>
          <ToggleGroup type="single" variant="outline" value={range} onValueChange={pick} className="bg-card">
            <ToggleGroupItem value="month" className="px-3">This month</ToggleGroupItem>
            <ToggleGroupItem value="last" className="px-3">Last month</ToggleGroupItem>
            <ToggleGroupItem value="year" className="px-3">This year</ToggleGroupItem>
          </ToggleGroup>
          <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setRange(''); }} className="w-40 bg-card" />
          <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setRange(''); }} className="w-40 bg-card" />
          <Button variant="outline" onClick={() => downloadCsv(r)}><Download /> CSV</Button>
          <Button onClick={() => window.print()}><Printer /> Print</Button>
        </>}
      />

      <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={BarChart3} label="Revenue (billed)" value={f.revenue} sparkColor="var(--chart-1)" spark={r.series.map((s: any) => s.revenue)} foot="Fees, fines and charges (deposits excluded)" />
        <StatCard icon={Banknote} label="Cash collected" value={f.collected} spark={r.series.map((s: any) => s.collected)} foot={<>Collection rate <b>{rate}%</b></>} />
        <StatCard icon={Receipt} label="Expenses" value={f.expenses} sparkColor="var(--chart-3)" spark={r.series.map((s: any) => s.expenses)} foot={`${r.expense_by_category.length} categories`} />
        <StatCard icon={Sparkles} label="Gross profit" value={f.profit} tone={f.profit < 0 ? 'down' : undefined} sparkColor="var(--chart-4)" spark={r.series.map((s: any) => s.revenue - s.expenses)} foot={<>Gross margin <b className={f.margin < 0 ? 'text-destructive' : 'text-success'}>{f.margin}%</b></>} />
        <StatCard icon={AlertTriangle} label="Outstanding dues (now)" value={b.dues} tone="down" foot={`${b.defaulters} member(s)`} />
        <StatCard icon={ShieldCheck} label="Security deposits held" value={b.deposits} foot="Refundable to members" />
        <StatCard icon={BedDouble} label="Occupancy" money={false} value={`${r.occupancy.pct}%`} foot={`${r.occupancy.taken}/${r.occupancy.total} beds · ${r.occupancy.free} free`} />
        <StatCard icon={Users} label="Members in report" money={false} value={active} foot={`${r.members.length - active} former member(s)`} />
      </div>

      <GlassCard className="mt-4">
        <SectionTitle title="Last 12 months" description="Billed, collected and expenses" action={<FinanceLegend />} />
        <FinanceChart series={r.series} height={280} />
      </GlassCard>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <GlassCard><SectionTitle title="Revenue by type" /><HBars rows={r.revenue_by_type} labelKey="type" format={(k) => TYPE_LABEL[k] || k} /></GlassCard>
        <GlassCard><SectionTitle title="Expenses by category" /><HBars rows={r.expense_by_category} labelKey="category" /></GlassCard>
        <GlassCard><SectionTitle title="Collection by method" /><HBars rows={r.collection_by_method} labelKey="method" /></GlassCard>
      </div>

      {r.hostels.length > 1 && (
        <GlassCard className="mt-4">
          <SectionTitle title="Hostel comparison" />
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent">
              <TableHead className="pl-6">Hostel</TableHead><TableHead className="text-right">Occupancy</TableHead><TableHead className="text-right">Revenue</TableHead>
              <TableHead className="text-right">Collected</TableHead><TableHead className="text-right">Expenses</TableHead><TableHead className="text-right">Gross profit</TableHead>
              <TableHead className="text-right">Margin</TableHead><TableHead className="pr-6 text-right">Dues</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {r.hostels.map((h: any) => (
                <TableRow key={h.id}>
                  <TableCell className="pl-6 font-medium">{h.name}</TableCell>
                  <TableCell className="text-right">{h.occupancy.pct}%</TableCell>
                  <TableCell className="text-right tabular-nums">{pkr(h.revenue)}</TableCell>
                  <TableCell className="text-right tabular-nums">{pkr(h.collected)}</TableCell>
                  <TableCell className="text-right tabular-nums">{pkr(h.expenses)}</TableCell>
                  <TableCell className={`text-right font-semibold tabular-nums ${h.profit < 0 ? 'text-destructive' : 'text-success'}`}>{pkr(h.profit)}</TableCell>
                  <TableCell className="text-right">{h.margin}%</TableCell>
                  <TableCell className="pr-6 text-right text-destructive tabular-nums">{pkr(h.dues)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </GlassCard>
      )}

      <GlassCard className="mt-4">
        <SectionTitle title="Member statement" description="Billed and paid in this period. Balance and deposit as of today." />
        <Table>
          <TableHeader><TableRow className="hover:bg-transparent">
            <TableHead className="pl-6">Member</TableHead><TableHead>Room</TableHead><TableHead>Meal</TableHead><TableHead className="text-right">Monthly fee</TableHead>
            <TableHead className="text-right">Billed</TableHead><TableHead className="text-right">Paid</TableHead><TableHead className="text-right">Fines (total)</TableHead>
            <TableHead className="text-right">Deposit</TableHead><TableHead className="pr-6 text-right">Balance</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {r.members.map((m: any) => (
              <TableRow key={m.id} className="cursor-pointer hover:bg-blue-50/60" onClick={() => navigate('/members/' + m.id)}>
                <TableCell className="pl-6"><div className="flex items-center gap-3"><MemberAvatar name={m.name} size="sm" /><div><div className="font-medium">{m.name}</div><div className="text-xs text-muted-foreground">{m.phone}{m.status === 'left' ? ' · left' : ''}</div></div></div></TableCell>
                <TableCell className="whitespace-nowrap">{m.room ? `${m.room} · ${m.slot}` : '—'}{!hostel && <div className="text-xs text-muted-foreground">{m.hostel}</div>}</TableCell>
                <TableCell>{m.meal ? 'Yes' : 'No'}</TableCell>
                <TableCell className="text-right tabular-nums">{pkr(m.monthly_fee)}</TableCell>
                <TableCell className="text-right tabular-nums">{pkr(m.billed)}</TableCell>
                <TableCell className="text-right text-success tabular-nums">{pkr(m.paid)}</TableCell>
                <TableCell className="text-right tabular-nums">{m.fines ? pkr(m.fines) : '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{pkr(m.deposit_held)}</TableCell>
                <TableCell className="pr-6 text-right"><Balance value={m.balance} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </GlassCard>
    </>
  );
}
