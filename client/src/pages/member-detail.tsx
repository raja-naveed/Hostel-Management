import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle, ArrowLeft, Banknote, BedDouble, Building2, Check, Clock, Copy, DoorOpen, Home, IdCard, MessageCircle, MoveHorizontal,
  Pencil, Phone, Plus, Send, ShieldCheck, Trash2, Wallet, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Balance, Empty, ErrorBox, GlassCard, MealBadge, MemberAvatar, PageSkeleton, Pill, SectionTitle, StatCard, StatusBadge, type Tone,
} from '@/components/common';
import {
  ApproveClaimDialog, ApproveMemberDialog, ChargeDialog, CheckoutDialog, DeductDialog, FineDialog, MemberDialog, MessageDialog, PaymentDialog,
} from '@/components/forms';
import { api, del, post } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { TYPE_LABEL, fmtDate, pkr } from '@/lib/format';

export const KIND_TONE: Record<string, Tone> = { due: 'amber', fine: 'red', receipt: 'green', welcome: 'violet', deposit: 'blue', announcement: 'violet', custom: 'gray', claim: 'red' };

export default function MemberDetail() {
  const { id } = useParams();
  const { refresh, notifyQueued, sendMessage } = useStore();
  const dialogs = useDialogs();
  const { data: d, error } = useData(() => api('/members/' + id), [id]);

  const ledger = useMemo(() => {
    if (!d) return [];
    const rows = [
      ...d.charges.map((c: any) => ({ ...c, kind: 'charge', debit: c.amount })),
      ...d.payments.map((p: any) => ({ ...p, kind: 'payment', credit: p.amount, type: p.source, description: [p.method, p.reference, p.note].filter(Boolean).join(' · ') })),
    ].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? a.id - b.id : a.kind === 'charge' ? -1 : 1));
    let run = 0;
    rows.forEach((r) => { run += (r.debit || 0) - (r.credit || 0); r.bal = run; });
    return rows.reverse();
  }, [d]);

  if (error) return <ErrorBox error={error} />;
  if (!d) return <PageSkeleton />;
  const m = d.member;
  const active = m.status === 'active';
  const paid = d.payments.filter((p: any) => p.source !== 'deposit').reduce((a: number, p: any) => a + p.amount, 0);
  const open = (el: (c: () => void) => React.ReactNode) => dialogs.open(el);

  const removeRow = async (r: any) => {
    const isCharge = r.kind === 'charge';
    if (!(await dialogs.confirm({
      title: isCharge ? 'Remove this charge?' : 'Delete this payment?',
      description: isCharge ? 'Use this to waive a fine or fix a mistake.' : 'The amount will be added back to the member’s balance.',
      action: isCharge ? 'Remove' : 'Delete', destructive: true,
    }))) return;
    await del((isCharge ? '/charges/' : '/payments/') + r.id);
    toast.success(isCharge ? 'Charge removed' : 'Payment deleted');
    refresh();
  };

  return (
    <>
      <Button variant="ghost" size="sm" className="mb-3" asChild><Link to="/members"><ArrowLeft /> All members</Link></Button>

      <GlassCard className="py-6">
        <div className="flex flex-wrap items-center gap-5 px-6">
          <MemberAvatar name={m.name} size="lg" />
          <div className="min-w-60 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold">{m.name}</h1>
              <StatusBadge status={m.status} /><MealBadge meal={m.meal} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5 font-mono text-xs"><IdCard className="size-3.5" />{m.member_code}</span>
              <span className="flex items-center gap-1.5"><Phone className="size-3.5" />{m.phone}</span>
              <span className="flex items-center gap-1.5"><BedDouble className="size-3.5" />{m.room ? `Room ${m.room} · ${m.slot}` : 'No bed'}</span>
              <span className="flex items-center gap-1.5"><Building2 className="size-3.5" />{m.hostel}</span>
              <span className="flex items-center gap-1.5"><Clock className="size-3.5" />{m.status === 'left' ? `Left ${fmtDate(m.leave_date)}` : `Joined ${fmtDate(m.join_date)}`}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {m.status === 'pending' && <>
              <Button onClick={() => open((c) => <ApproveMemberDialog id={m.id} onClose={c} />)}><Check /> Approve</Button>
              <Button variant="outline" onClick={async () => {
                if (!(await dialogs.confirm({ title: 'Reject registration?', action: 'Reject', destructive: true }))) return;
                await post(`/members/${m.id}/reject`); refresh();
              }}><X /> Reject</Button>
            </>}
            {active && <Button onClick={() => open((c) => <PaymentDialog member={m} onClose={c} />)}><Banknote /> Record payment</Button>}
            {m.status !== 'rejected' && m.status !== 'left' && <Button variant="outline" onClick={() => open((c) => <MemberDialog member={m} onClose={c} />)}><Pencil /> Edit</Button>}
          </div>
        </div>
      </GlassCard>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Wallet} label="Balance due" value={Math.max(m.balance, 0)} tone={m.balance > 0 ? 'down' : 'up'}
          foot={m.balance < 0 ? `Advance ${pkr(-m.balance)}` : m.balance > 0 ? 'Unpaid' : 'All clear'} />
        <StatCard icon={ShieldCheck} label="Security deposit held" value={m.deposit_held}
          foot={<>of {pkr(m.security_deposit)}{m.deposit_refunded ? ` · refunded ${pkr(m.deposit_refunded)}` : ''}</>} />
        <StatCard icon={Home} label="Monthly fee" value={m.monthly_fee} foot={m.meal ? 'Including meal' : `Without meal (−${pkr(d.hostel.meal_deduction)})`} />
        <StatCard icon={Banknote} label="Total paid" value={paid} foot={`${d.payments.length} payment(s)`} />
      </div>

      {active && (
        <GlassCard className="mt-4 py-3">
          <div className="flex flex-wrap items-center gap-2 px-4">
            <Button size="sm" variant="outline" onClick={() => open((c) => <FineDialog member={m} onClose={c} />)}><AlertTriangle /> Add fine</Button>
            <Button size="sm" variant="outline" onClick={() => open((c) => <ChargeDialog memberId={m.id} onClose={c} />)}><Plus /> Add charge</Button>
            <Button size="sm" variant="outline" disabled={m.deposit_held <= 0} onClick={() => open((c) => <DeductDialog member={m} onClose={c} />)}><ShieldCheck /> Deduct from deposit</Button>
            <Button size="sm" variant="outline" disabled={m.balance <= 0} onClick={async () => { await post(`/members/${m.id}/remind`); notifyQueued('Due reminder created'); refresh(); }}><Send /> Send due reminder</Button>
            <Button size="sm" variant="outline" onClick={() => open((c) => <MessageDialog member={m} onClose={c} />)}><MessageCircle /> WhatsApp message</Button>
            <Button size="sm" variant="outline" onClick={() => open((c) => <MemberDialog member={m} onClose={c} />)}><MoveHorizontal /> Change room</Button>
            <div className="flex-1" />
            <Button size="sm" variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10" onClick={() => open((c) => <CheckoutDialog member={m} onClose={c} />)}><DoorOpen /> Checkout</Button>
          </div>
        </GlassCard>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <GlassCard>
          <SectionTitle title="Account ledger" description="Every charge, fine and payment" />
          {ledger.length ? (
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent">
                <TableHead className="pl-6">Date</TableHead><TableHead>Details</TableHead><TableHead className="text-right">Charge</TableHead>
                <TableHead className="text-right">Paid</TableHead><TableHead className="text-right">Balance</TableHead><TableHead className="pr-6" />
              </TableRow></TableHeader>
              <TableBody>
                {ledger.map((r) => (
                  <TableRow key={r.kind + r.id}>
                    <TableCell className="pl-6 whitespace-nowrap">{fmtDate(r.date)}</TableCell>
                    <TableCell className="max-w-72">
                      <div className="flex items-center gap-2">
                        <Pill tone={r.kind === 'payment' ? (r.type === 'deposit' ? 'blue' : 'green') : r.type === 'fine' ? 'red' : r.type === 'security' ? 'blue' : 'violet'}>{TYPE_LABEL[r.type] || r.type}</Pill>
                        <span className="truncate text-xs text-muted-foreground">{r.description !== TYPE_LABEL[r.type] ? r.description : ''}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.debit ? pkr(r.debit) : ''}</TableCell>
                    <TableCell className="text-right text-success tabular-nums">{r.credit ? pkr(r.credit) : ''}</TableCell>
                    <TableCell className="text-right"><Balance value={r.bal} /></TableCell>
                    <TableCell className="pr-6 text-right">
                      <Tooltip><TooltipTrigger asChild>
                        <Button size="icon-sm" variant="ghost" onClick={() => removeRow(r)}><Trash2 /></Button>
                      </TooltipTrigger><TooltipContent>{r.kind === 'charge' ? 'Remove / waive' : 'Delete payment'}</TooltipContent></Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : <Empty title="No transactions" text="Charges appear here once the member is approved." />}
        </GlassCard>

        <div className="grid content-start gap-4">
          {m.status !== 'rejected' && (
            <GlassCard>
              <SectionTitle title="Member portal" description="The member checks dues and submits payment claims here" />
              <CardContent className="grid gap-3">
                <div className="mx-auto w-44 rounded-2xl bg-white p-2.5 border shadow-sm"><img src={d.portal.qr} alt="Portal QR code" className="w-full rounded-lg" /></div>
                <div className="flex items-center gap-2 rounded-lg border bg-card py-1 pr-1 pl-3">
                  <code className="flex-1 truncate text-xs text-muted-foreground">{d.portal.url}</code>
                  <Button size="icon-sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(d.portal.url); toast.success('Link copied'); }}><Copy /></Button>
                </div>
                <Button variant="outline" size="sm" onClick={async () => {
                  const r = await post(`/members/${m.id}/message`, { body: `Dear ${m.name}, here is your ${m.hostel} member portal. Check your dues and submit payments here: ${d.portal.url}` });
                  await sendMessage(r.id);
                }}><Send /> Send portal link on WhatsApp</Button>
              </CardContent>
            </GlassCard>
          )}

          <GlassCard>
            <SectionTitle title="Details" />
            <CardContent>
              <dl className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-2.5 text-sm">
                {[['Member ID', m.member_code], ['Father’s name', m.father_name], ['CNIC', m.cnic], ['Guardian phone', m.guardian_phone], ['Email', m.email],
                  ['Institute / work', m.institute], ['Address', m.address], ['Registered via', m.source === 'link' ? 'QR / link' : 'Admin form'],
                  ...(m.notes ? [['Notes', m.notes]] : [])].map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-words">{v || '—'}</dd></div>
                ))}
              </dl>
            </CardContent>
          </GlassCard>

          {d.claims.length > 0 && (
            <GlassCard>
              <SectionTitle title="Payment claims" />
              <CardContent className="grid gap-2">
                {d.claims.map((c: any) => (
                  <div key={c.id} className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3 py-2.5">
                    <div className="flex-1"><div className="font-medium">{pkr(c.amount)} · {c.method}</div><div className="text-xs text-muted-foreground">{c.reference} · {fmtDate(c.created_at)}</div></div>
                    {c.status === 'pending' ? <>
                      <Button size="icon-sm" title="Approve" onClick={() => open((cl) => <ApproveClaimDialog claim={c} onClose={cl} />)}><Check /></Button>
                      <Button size="icon-sm" variant="outline" title="Reject" onClick={async () => { await post(`/claims/${c.id}/reject`); notifyQueued('Claim rejected'); refresh(); }}><X /></Button>
                    </> : <StatusBadge status={c.status} />}
                  </div>
                ))}
              </CardContent>
            </GlassCard>
          )}

          <GlassCard>
            <SectionTitle title="WhatsApp history" />
            <CardContent className="grid gap-3">
              {d.messages.length ? d.messages.slice(0, 8).map((x: any) => (
                <div key={x.id}>
                  <div className="mb-1.5 flex items-center justify-between text-xs"><Pill tone={KIND_TONE[x.kind]}>{x.kind}</Pill><span className="text-muted-foreground">{fmtDate(x.created_at, true)} · {x.status}</span></div>
                  <div className="rounded-xl rounded-bl-sm border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm whitespace-pre-wrap text-emerald-950">{x.body}</div>
                </div>
              )) : <p className="text-sm text-muted-foreground">No messages yet</p>}
            </CardContent>
          </GlassCard>
        </div>
      </div>
    </>
  );
}
