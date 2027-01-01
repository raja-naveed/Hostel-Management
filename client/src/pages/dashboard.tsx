import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle, BarChart3, Banknote, Building2, CalendarDays, Check, MessageCircle, Megaphone, Plus, Receipt, RefreshCw, Send, Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Empty, ErrorBox, GlassCard, MemberAvatar, PageHeader, PageSkeleton, SectionTitle, StatCard, pctChange } from '@/components/common';
import { FinanceChart, FinanceLegend, OccupancyRing } from '@/components/charts';
import { ApproveMemberDialog, HostelDialog, MemberDialog } from '@/components/forms';
import { api, post } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { auth } from '@/lib/api';
import { TYPE_LABEL, fmtDate, greeting, monthLong, pkr } from '@/lib/format';

export function GenerateDuesButton() {
  const { refresh } = useStore();
  return (
    <Button variant="outline" onClick={async () => {
      const r = await post('/jobs/run');
      toast.success(r.rent || r.fines ? `Created ${r.rent} monthly fee(s) and ${r.fines} late fine(s)` : 'All monthly fees and fines are up to date');
      refresh();
    }}><RefreshCw /> Generate dues</Button>
  );
}

export async function remindAll(hostelId: string, notify: (s: string) => void, refresh: () => void) {
  const r = await post('/dues/remind-all', { hostel_id: hostelId });
  notify(`${r.count} due reminder(s) created`);
  refresh();
}

const Row = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3 py-2.5">{children}</div>
);

function FeeStatus({ paid, due, month }: { paid: number; due: number; month: string }) {
  const total = paid + due;
  const pct = total ? Math.round((paid / total) * 100) : 0;
  return (
    <GlassCard className="mt-4 py-3">
      <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <div>
          <div className="text-sm font-semibold">Fee status · {month}</div>
          <div className="text-xs text-muted-foreground">Active members, including any unpaid older balance</div>
        </div>
        <div className="min-w-48 flex-1">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="meter" aria-label="Members fully paid" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="bar-grow bg-emerald-500" style={{ width: `${pct}%` }} />
            {due > 0 && <div className="bar-grow flex-1 bg-rose-400/80" />}
          </div>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link to="/members" className="flex items-center gap-1.5 hover:underline"><i className="size-2.5 rounded-full bg-emerald-500" /><b className="tabular-nums">{paid}</b> fully paid</Link>
          <Link to="/fees" className="flex items-center gap-1.5 hover:underline"><i className="size-2.5 rounded-full bg-rose-400" /><b className="tabular-nums">{due}</b> still due</Link>
        </div>
      </CardContent>
    </GlassCard>
  );
}

export default function Dashboard() {
  const { hostels, hostelId, hostel, q, counts, refresh, notifyQueued } = useStore();
  const dialogs = useDialogs();
  const { data: d, error } = useData(() => api('/dashboard' + q()));

  if (!hostels.length && d) {
    return (
      <GlassCard className="mx-auto mt-10 max-w-xl">
        <Empty icon={Building2} title="Create your first hostel" text="Add a hostel, then its rooms and beds. Then you can add members, collect fees and send WhatsApp messages."
          action={<Button onClick={() => dialogs.open((c) => <HostelDialog onClose={c} />)}><Plus /> Add hostel</Button>} />
      </GlassCard>
    );
  }
  if (error) return <ErrorBox error={error} />;
  if (!d) return <PageSkeleton />;
  const f = d.finance, o = d.occupancy, b = d.balances;

  return (
    <>
      <PageHeader
        title={<>Hi <span className="capitalize">{auth.user}</span>, welcome back <span className="inline-block origin-[70%_70%] animate-[wave_1.6s_ease-in-out_1]">👋</span></>}
        eyebrow={`${greeting()} · ${hostel ? hostel.name : 'All hostels'} · ${monthLong(d.month)}`}
        actions={<>
          <span className="inline-flex h-9 items-center gap-2 rounded-full border bg-card px-3.5 text-sm font-medium shadow-xs" data-testid="date-chip">
            <CalendarDays className="size-4 text-blue-600" />
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
          </span>
          <GenerateDuesButton />
          <Button variant="outline" asChild><Link to="/whatsapp?tab=announce"><Megaphone /> Announcement</Link></Button>
          <Button onClick={() => dialogs.open((c) => <MemberDialog onClose={c} />)}><Plus /> Add member</Button>
        </>}
      />

      {!d.whatsapp && (
        <Alert className="mb-5 flex items-center border-amber-200 bg-amber-50/80 py-2.5 text-amber-900 [&>svg]:text-amber-600">
          <MessageCircle />
          <AlertDescription className="flex flex-1 flex-wrap items-center justify-between gap-2 text-amber-900">
            <p><b>WhatsApp is in manual mode.</b> Approving a message opens WhatsApp with the text ready to send.</p>
            <Button size="sm" variant="outline" className="h-7 border-amber-300 bg-card" asChild><Link to="/settings">Connect Cloud API</Link></Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Banknote} label="Collected" value={f.collected} foot={`of ${pkr(f.revenue)} billed this month`}
          spark={d.series.map((s: any) => s.collected)} delta={pctChange(d.series.map((s: any) => s.collected))} />
        <StatCard icon={AlertTriangle} label="Outstanding dues" value={b.dues} tone={b.dues ? 'down' : undefined} foot={`${b.defaulters} member(s) with unpaid balance`}
          spark={d.series.map((s: any) => Math.max(0, s.revenue - s.collected))} sparkColor="var(--destructive)" />
        <StatCard icon={Receipt} label="Expenses" value={f.expenses} foot={<Link to="/expenses" className="hover:text-foreground">This month · manage →</Link>}
          spark={d.series.map((s: any) => s.expenses)} sparkColor="var(--chart-3)" delta={pctChange(d.series.map((s: any) => s.expenses))} goodWhenUp={false} />
        <StatCard icon={BarChart3} label="Gross profit" value={f.profit} tone={f.profit < 0 ? 'down' : undefined} foot={<>Gross margin <b className={f.margin < 0 ? 'text-destructive' : 'text-success'}>{f.margin}%</b></>}
          spark={d.series.map((s: any) => s.revenue - s.expenses)} sparkColor="var(--chart-4)" delta={pctChange(d.series.map((s: any) => s.revenue - s.expenses))} />
      </div>

      <FeeStatus paid={d.members.n - b.defaulters} due={b.defaulters} month={monthLong(d.month)} />

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <GlassCard>
          <SectionTitle title="Revenue vs expenses" description="Last 6 months" action={<FinanceLegend />} />
          <FinanceChart series={d.series} />
        </GlassCard>
        <GlassCard>
          <SectionTitle title="Occupancy" description={`${o.taken} of ${o.total} beds filled`} action={<Button variant="outline" size="sm" asChild><Link to="/rooms">Rooms</Link></Button>} />
          <CardContent className="grid gap-5">
            <OccupancyRing pct={o.pct} />
            <div className="grid grid-cols-2 gap-2.5">
              {[['Active members', d.members.n], ['Free beds', o.free], ['Without meal', d.members.no_meal], ['Deposits held', pkr(b.deposits)]].map(([k, v]) => (
                <div key={k} className="rounded-xl border bg-muted/40 px-3 py-2.5"><div className="text-xs text-muted-foreground">{k}</div><div className="font-semibold tabular-nums">{v}</div></div>
              ))}
            </div>
          </CardContent>
        </GlassCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <GlassCard>
          <SectionTitle title="Highest dues" description="Send a WhatsApp reminder"
            action={d.top_dues.length > 0 && <Button size="sm" variant="outline" onClick={() => remindAll(hostelId, notifyQueued, refresh)}><Send /> Remind all</Button>} />
          <CardContent className="grid gap-2">
            {d.top_dues.length ? d.top_dues.map((m: any) => (
              <Row key={m.id}>
                <MemberAvatar name={m.name} size="sm" />
                <div className="min-w-0 flex-1"><Link to={`/members/${m.id}`} className="block truncate font-medium hover:underline">{m.name}</Link><div className="text-xs text-muted-foreground">Room {m.room || '—'} · {m.hostel}</div></div>
                <b className="text-destructive tabular-nums">{pkr(m.balance)}</b>
                <Button size="icon-sm" variant="outline" title="Send due reminder" onClick={async () => { await post(`/members/${m.id}/remind`); notifyQueued('Due reminder created'); refresh(); }}><Send /></Button>
              </Row>
            )) : <Empty icon={Check} title="No dues" text="Everyone has paid." />}
          </CardContent>
        </GlassCard>

        <GlassCard>
          <SectionTitle title="Recent payments" description="Latest money received" action={<Button size="sm" variant="outline" asChild><Link to="/fees?tab=payments">All</Link></Button>} />
          <CardContent className="grid gap-2">
            {d.recent_payments.length ? d.recent_payments.map((p: any) => (
              <Row key={p.id}>
                <span className="grid size-8 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><Banknote className="size-4" /></span>
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.member}</div><div className="text-xs text-muted-foreground">{fmtDate(p.date)} · {p.method || TYPE_LABEL[p.source]}</div></div>
                <b className="text-success tabular-nums">{pkr(p.amount)}</b>
              </Row>
            )) : <Empty icon={Banknote} title="No payments yet" text="Record a payment from a member’s page." />}
          </CardContent>
        </GlassCard>

        <GlassCard>
          <SectionTitle title="Needs your approval" description="Registrations, claims and messages" />
          <CardContent className="grid gap-2">
            {d.pending_members.map((m: any) => (
              <Row key={m.id}>
                <MemberAvatar name={m.name} size="sm" />
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{m.name}</div><div className="text-xs text-muted-foreground">New registration · Room {m.room || '—'} {m.slot}</div></div>
                <Button size="icon-sm" title="Approve" onClick={() => dialogs.open((c) => <ApproveMemberDialog id={m.id} onClose={c} />)}><Check /></Button>
              </Row>
            ))}
            <Link to="/fees?tab=claims"><Row>
              <span className="grid size-8 place-items-center rounded-lg bg-amber-100 text-amber-600"><Wallet className="size-4" /></span>
              <div className="flex-1"><div className="font-medium">Payment claims</div><div className="text-xs text-muted-foreground">Members who say they paid</div></div>
              <Badge variant={counts.pending_claims ? 'default' : 'secondary'}>{counts.pending_claims}</Badge>
            </Row></Link>
            <Link to="/whatsapp"><Row>
              <span className="grid size-8 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><MessageCircle className="size-4" /></span>
              <div className="flex-1"><div className="font-medium">WhatsApp outbox</div><div className="text-xs text-muted-foreground">Messages waiting to be sent</div></div>
              <Badge variant={counts.pending_messages ? 'default' : 'secondary'}>{counts.pending_messages}</Badge>
            </Row></Link>
          </CardContent>
        </GlassCard>
      </div>
    </>
  );
}
