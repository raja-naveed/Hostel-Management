import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, Banknote, Clock, Home, Loader2, Send, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Empty, Field, GlassCard, MemberAvatar, SectionTitle, StatCard, StatusBadge } from '@/components/common';
import { NativeSelect } from '@/components/forms';
import { api } from '@/lib/api';
import { fmtDate, pkr } from '@/lib/format';

export default function Portal() {
  const [params] = useSearchParams();
  const token = params.get('t') || '';
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/public/member/' + encodeURIComponent(token), { public: true }).then(setD).catch((e) => setErr(e.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [token]);

  if (err) return <div className="p-6"><GlassCard className="mx-auto mt-12 max-w-md"><Empty icon={AlertTriangle} title="Account not found" text={err} /></GlassCard></div>;
  if (!d) return <div className="grid min-h-svh place-items-center"><Loader2 className="animate-spin text-blue-600" /></div>;
  const m = d.member, h = d.hostel;
  const rows = [
    ...d.charges.map((c: any) => ({ date: c.date, text: c.description || c.type, amt: c.amount, kind: 'charge', fine: c.type === 'fine' })),
    ...d.payments.map((p: any) => ({ date: p.date, text: p.source === 'deposit' ? 'Taken from security deposit' : `Payment${p.method ? ' · ' + p.method : ''}`, amt: p.amount, kind: 'payment' })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="mx-auto grid max-w-4xl animate-in gap-4 p-4 py-8 fade-in-0 slide-in-from-bottom-2 duration-300 sm:p-6">
      <GlassCard className="py-6">
        <div className="flex items-center gap-4 px-6">
          <MemberAvatar name={m.name} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold">{m.name}</h1>
            <p className="text-sm text-muted-foreground">{h.name}{m.room ? ` · Room ${m.room} · ${m.slot}` : ''} · {m.meal ? 'With meal' : 'Without meal'}</p>
          </div>
        </div>
      </GlassCard>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard icon={Wallet} label="Amount due" value={Math.max(m.balance, 0)} tone={m.balance > 0 ? 'down' : 'up'}
          foot={m.balance > 0 ? `Please pay by day ${h.due_day} of the month${h.late_fine ? ` to avoid a ${pkr(h.late_fine)} late fine` : ''}` : m.balance < 0 ? `Advance paid: ${pkr(-m.balance)}` : 'All paid. Thank you!'} />
        <StatCard icon={Home} label="Monthly fee" value={m.monthly_fee} foot={`Security deposit held: ${pkr(m.deposit_held)}`} />
      </div>
      {m.status === 'pending' && <Alert className="glass border-amber-200"><Clock className="text-amber-600" /><AlertTitle>Your registration is waiting for approval by the hostel</AlertTitle></Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        <GlassCard>
          <SectionTitle title="Already paid? Tell the hostel" description="Submit your payment details. The hostel confirms it and sends you a receipt on WhatsApp." />
          <CardContent className="grid gap-4">
            {h.payment_info && (
              <Alert className="border-blue-200 bg-blue-50"><Banknote className="text-blue-600" />
                <AlertTitle>How to pay</AlertTitle><AlertDescription className="whitespace-pre-line text-foreground/85">{h.payment_info}</AlertDescription></Alert>
            )}
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await api(`/public/member/${encodeURIComponent(token)}/claim`, { method: 'POST', body: Object.fromEntries(new FormData(e.currentTarget)), public: true });
                toast.success('Claim submitted', { description: 'The hostel will confirm it soon.' });
                load();
              } catch (er: any) { toast.error(er.message); } finally { setBusy(false); }
            }}>
              <Field label="Amount paid (PKR)"><Input name="amount" type="number" min={1} required defaultValue={m.balance > 0 ? m.balance : ''} /></Field>
              <Field label="Paid via"><NativeSelect name="method" defaultValue="JazzCash" options={['JazzCash', 'EasyPaisa', 'Bank transfer', 'Cash', 'Other'].map((x) => [x, x])} /></Field>
              <Field label="Transaction ID / reference" className="sm:col-span-2"><Input name="reference" placeholder="e.g. TID 123456789" /></Field>
              <Field label="Note (optional)" className="sm:col-span-2"><Input name="note" /></Field>
              <Button type="submit" className="sm:col-span-2" disabled={busy || m.status !== 'active'}>{busy ? <Loader2 className="animate-spin" /> : <Send />} Submit payment claim</Button>
            </form>
            {d.claims.length > 0 && (
              <div className="grid gap-2">
                {d.claims.map((c: any, i: number) => (
                  <div key={i} className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3 py-2.5">
                    <div className="flex-1"><div className="font-medium">{pkr(c.amount)} · {c.method}</div><div className="text-xs text-muted-foreground">{c.reference} · {fmtDate(c.created_at)}</div></div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </GlassCard>
        <GlassCard className="self-start">
          <SectionTitle title="Account history" />
          <CardContent className="grid gap-2">
            {rows.length ? rows.map((r, i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3 py-2.5">
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{r.text}</div><div className="text-xs text-muted-foreground">{fmtDate(r.date)}</div></div>
                <b className={`tabular-nums ${r.kind === 'payment' ? 'text-success' : r.fine ? 'text-destructive' : ''}`}>{r.kind === 'payment' ? '−' : '+'} {pkr(r.amt)}</b>
              </div>
            )) : <p className="py-6 text-center text-sm text-muted-foreground">No transactions yet</p>}
          </CardContent>
        </GlassCard>
      </div>
      <p className="text-center text-xs text-muted-foreground">Questions? Contact {h.name}{h.phone ? ` at ${h.phone}` : ''}.</p>
    </div>
  );
}
