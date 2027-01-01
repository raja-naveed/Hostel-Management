import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Banknote, Check, Send, ShieldCheck, Trash2, Wallet, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Balance, Empty, ErrorBox, GlassCard, MemberAvatar, PageHeader, PageSkeleton, Pill } from '@/components/common';
import { ApproveClaimDialog, DeductDialog, PaymentDialog } from '@/components/forms';
import { MarkPaidButton } from '@/components/mark-paid';
import { GenerateDuesButton, remindAll } from '@/pages/dashboard';
import { api, del, post } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { TYPE_LABEL, fmtDate, pkr } from '@/lib/format';

const tabCls = 'data-[state=active]:bg-card! data-[state=active]:shadow-sm!';

export default function Fees() {
  const { q, hostelId, refresh, notifyQueued } = useStore();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'dues';
  const { data, error } = useData(async () => {
    const [dues, claims, payments] = await Promise.all([api<any[]>('/dues' + q()), api<any[]>('/claims' + q({ status: 'pending' })), api<any[]>('/payments' + q())]);
    return { dues, claims, payments };
  });
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageSkeleton />;
  const { dues, claims, payments } = data;
  const total = dues.reduce((a, m) => a + m.balance, 0);
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <>
      <PageHeader
        eyebrow={<>{dues.length} member(s) owe <b className="text-destructive">{pkr(total)}</b></>}
        title="Fees & dues"
        actions={<>
          <GenerateDuesButton />
          <Button disabled={!dues.length} onClick={() => remindAll(hostelId, notifyQueued, refresh)}><Send /> Remind everyone with dues</Button>
        </>}
      />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v })}>
        <TabsList className="mb-3 bg-card">
          <TabsTrigger value="dues" className={tabCls}>Dues <span className="ml-1 rounded-full bg-muted px-1.5 text-[11px]">{dues.length}</span></TabsTrigger>
          <TabsTrigger value="claims" className={tabCls}>Payment claims <span className="ml-1 rounded-full bg-muted px-1.5 text-[11px]">{claims.length}</span></TabsTrigger>
          <TabsTrigger value="payments" className={tabCls}>Payments received</TabsTrigger>
        </TabsList>

        <TabsContent value="dues">
          <GlassCard className="py-2">
            {dues.length ? (
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6">Member</TableHead><TableHead>Room</TableHead><TableHead className="text-right">Monthly fee</TableHead>
                  <TableHead>Last payment</TableHead><TableHead className="text-right">Balance due</TableHead><TableHead className="pr-6" />
                </TableRow></TableHeader>
                <TableBody>
                  {dues.map((m) => (
                    <TableRow key={m.id} className="cursor-pointer hover:bg-blue-50/60" onClick={() => navigate('/members/' + m.id)}>
                      <TableCell className="pl-6"><div className="flex items-center gap-3"><MemberAvatar name={m.name} /><div><div className="font-medium">{m.name}</div><div className="text-xs text-muted-foreground">{m.phone}</div></div></div></TableCell>
                      <TableCell>{m.room ? `Room ${m.room}` : '—'} {!hostelId && <span className="text-xs text-muted-foreground">· {m.hostel}</span>}</TableCell>
                      <TableCell className="text-right tabular-nums">{pkr(m.monthly_fee)}</TableCell>
                      <TableCell>{m.last_payment ? <>{pkr(m.last_payment.amount)} <span className="text-xs text-muted-foreground">· {fmtDate(m.last_payment.date)}</span></> : <span className="text-muted-foreground">Never</span>}</TableCell>
                      <TableCell className="text-right"><Balance value={m.balance} /></TableCell>
                      <TableCell className="pr-6" onClick={stop}>
                        <div className="flex justify-end gap-1.5">
                          <Button size="icon-sm" variant="outline" title="Send due reminder" onClick={async () => { await post(`/members/${m.id}/remind`); notifyQueued('Due reminder created'); refresh(); }}><Send /></Button>
                          {m.deposit_held > 0 && <Button size="icon-sm" variant="outline" title="Deduct from deposit" onClick={() => dialogs.open((c) => <DeductDialog member={m} onClose={c} />)}><ShieldCheck /></Button>}
                          <Button size="sm" variant="outline" title="Record a part or non-cash payment" onClick={() => dialogs.open((c) => <PaymentDialog member={m} onClose={c} />)}><Banknote /> Pay</Button>
                          <MarkPaidButton member={m} />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <Empty icon={Check} title="No dues" text="All active members are fully paid." />}
          </GlassCard>
        </TabsContent>

        <TabsContent value="claims">
          <GlassCard className="py-2">
            {claims.length ? (
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6">Member</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Method / reference</TableHead>
                  <TableHead>Note</TableHead><TableHead>Submitted</TableHead><TableHead className="text-right">Balance</TableHead><TableHead className="pr-6" />
                </TableRow></TableHeader>
                <TableBody>
                  {claims.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="pl-6"><div className="flex items-center gap-3"><MemberAvatar name={c.member} /><div><Link to={`/members/${c.member_id}`} className="font-medium hover:underline">{c.member}</Link><div className="text-xs text-muted-foreground">Room {c.room || '—'} · {c.hostel}</div></div></div></TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{pkr(c.amount)}</TableCell>
                      <TableCell>{c.method || '—'}<div className="text-xs text-muted-foreground">{c.reference}</div></TableCell>
                      <TableCell className="max-w-48 truncate text-xs text-muted-foreground">{c.note}</TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{fmtDate(c.created_at, true)}</TableCell>
                      <TableCell className="text-right"><Balance value={c.balance} /></TableCell>
                      <TableCell className="pr-6">
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" onClick={() => dialogs.open((cl) => <ApproveClaimDialog claim={c} onClose={cl} />)}><Check /> Approve</Button>
                          <Button size="icon-sm" variant="outline" title="Reject" onClick={async () => {
                            if (!(await dialogs.confirm({ title: 'Reject this claim?', description: 'The member will be told the payment could not be verified.', action: 'Reject', destructive: true }))) return;
                            await post(`/claims/${c.id}/reject`); notifyQueued('Claim rejected'); refresh();
                          }}><X /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <Empty icon={Wallet} title="No payment claims" text="When members pay online and submit a claim from their portal, it shows here for you to approve." />}
          </GlassCard>
        </TabsContent>

        <TabsContent value="payments">
          <GlassCard className="py-2">
            {payments.length ? (
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6">Date</TableHead><TableHead>Member</TableHead><TableHead>Method</TableHead><TableHead>Reference</TableHead>
                  <TableHead>Source</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="pr-6" />
                </TableRow></TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="pl-6 whitespace-nowrap">{fmtDate(p.date)}</TableCell>
                      <TableCell><Link to={`/members/${p.member_id}`} className="hover:underline">{p.member}</Link> {!hostelId && <span className="text-xs text-muted-foreground">· {p.hostel}</span>}</TableCell>
                      <TableCell>{p.method || '—'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{p.reference}</TableCell>
                      <TableCell><Pill tone={p.source === 'deposit' ? 'blue' : p.source === 'claim' ? 'violet' : 'green'}>{TYPE_LABEL[p.source]}</Pill></TableCell>
                      <TableCell className="text-right font-medium text-success tabular-nums">{pkr(p.amount)}</TableCell>
                      <TableCell className="pr-6 text-right">
                        <Button size="icon-sm" variant="ghost" title="Delete payment" onClick={async () => {
                          if (!(await dialogs.confirm({ title: 'Delete this payment?', description: 'The amount will be added back to the member’s balance.', action: 'Delete', destructive: true }))) return;
                          await del('/payments/' + p.id); toast.success('Payment deleted'); refresh();
                        }}><Trash2 /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <Empty icon={Banknote} title="No payments yet" text="Payments you record show up here." />}
          </GlassCard>
        </TabsContent>
      </Tabs>
      <p className="mt-4 text-xs text-muted-foreground">Monthly fees are created automatically on the 1st of each month. The late fine is added once after each hostel’s due day. Every reminder waits in the WhatsApp approval queue.</p>
    </>
  );
}
