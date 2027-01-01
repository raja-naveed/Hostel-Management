import { toast } from 'sonner';
import { Banknote, Check, Clock, Pencil, Plus, Trash2, UserCog, Users, Wallet } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Empty, ErrorBox, GlassCard, MemberAvatar, PageHeader, PageSkeleton, Pill, StatCard } from '@/components/common';
import { SalaryDialog, StaffDialog } from '@/components/forms';
import { api, del } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { fmtDate, monthLong, pkr, todayStr } from '@/lib/format';

const tabCls = 'data-[state=active]:bg-card! data-[state=active]:shadow-sm!';

export default function Staff() {
  const { q, hostelId, refresh } = useStore();
  const dialogs = useDialogs();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'team';
  const { data, error } = useData(async () => {
    const [staff, payments] = await Promise.all([api<any[]>('/staff' + q()), api<any[]>('/salaries' + q())]);
    return { staff, payments };
  });
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageSkeleton />;
  const { staff, payments } = data;
  const active = staff.filter((s) => s.status === 'active');
  const month = staff[0]?.month || todayStr().slice(0, 7);
  const payroll = active.reduce((a, s) => a + s.salary, 0);
  const paid = staff.reduce((a, s) => a + s.paid_month, 0);
  const unpaid = staff.reduce((a, s) => a + s.unpaid, 0);

  const removeStaff = async (s: any) => {
    if (!(await dialogs.confirm({ title: `Remove ${s.name}?`, action: 'Remove', destructive: true }))) return;
    try { await del('/staff/' + s.id); toast.success('Staff member removed'); refresh(); }
    catch (e: any) { toast.error(e.message); }
  };
  const removePayment = async (p: any) => {
    if (!(await dialogs.confirm({
      title: 'Delete this salary payment?',
      description: p.expense_id ? 'The matching expense will be deleted too.' : 'No expense is linked to it.',
      action: 'Delete', destructive: true,
    }))) return;
    await del('/salaries/' + p.id); toast.success('Salary payment deleted'); refresh();
  };

  return (
    <>
      <PageHeader
        eyebrow={`${active.length} active staff · salaries for ${monthLong(month)}`}
        title="Staff & salaries"
        actions={<Button onClick={() => dialogs.open((c) => <StaffDialog onClose={c} />)}><Plus /> Add staff</Button>}
      />
      <div className="stagger mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
        <StatCard icon={Wallet} label="Monthly payroll" value={payroll} foot={`${active.length} salaries`} />
        <StatCard icon={Check} label="Paid this month" value={paid} tone={paid ? 'up' : undefined} foot={`${active.filter((s) => !s.unpaid).length} fully paid`} />
        <StatCard icon={Clock} label="Unpaid this month" value={unpaid} tone={unpaid ? 'down' : undefined} foot={`${active.filter((s) => s.unpaid).length} still to pay`} />
      </div>
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v })}>
        <TabsList className="mb-3 bg-card">
          <TabsTrigger value="team" className={tabCls}>Team <span className="ml-1 rounded-full bg-muted px-1.5 text-[11px]">{staff.length}</span></TabsTrigger>
          <TabsTrigger value="history" className={tabCls}>Salary history <span className="ml-1 rounded-full bg-muted px-1.5 text-[11px]">{payments.length}</span></TabsTrigger>
        </TabsList>

        <TabsContent value="team" className="animate-in fade-in-0 slide-in-from-bottom-1">
          <GlassCard className="py-2">
            {staff.length ? (
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4 sm:pl-6">Name</TableHead><TableHead className="hidden md:table-cell">Role</TableHead>{!hostelId && <TableHead className="hidden md:table-cell">Hostel</TableHead>}
                  <TableHead className="hidden xl:table-cell">Joined</TableHead><TableHead className="hidden md:table-cell text-right">Salary</TableHead><TableHead className="hidden sm:table-cell">This month</TableHead><TableHead className="pr-6" />
                </TableRow></TableHeader>
                <TableBody>
                  {staff.map((s) => (
                    <TableRow key={s.id} className={s.status === 'left' ? 'opacity-55' : undefined}>
                      <TableCell className="pl-4 sm:pl-6">
                        <div className="flex items-center gap-3">
                          <MemberAvatar name={s.name} className="hidden sm:grid" />
                          <div>
                            <div className="font-medium">{s.name}</div>
                            <div className="hidden text-xs text-muted-foreground md:block">{s.phone || 'No phone'}{s.notes ? ` · ${s.notes}` : ''}</div>
                            <div className="text-xs text-muted-foreground md:hidden">{s.role} · {pkr(s.salary)}</div>
                            <div className="text-xs sm:hidden">{s.status === 'left' ? 'Left' : s.unpaid ? <span className="text-destructive">{pkr(s.unpaid)} unpaid</span> : <span className="text-success">Paid</span>}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell"><Pill tone="violet">{s.role}</Pill></TableCell>
                      {!hostelId && <TableCell className="hidden md:table-cell text-xs">{s.hostel}</TableCell>}
                      <TableCell className="hidden whitespace-nowrap xl:table-cell">{fmtDate(s.joining_date)}</TableCell>
                      <TableCell className="hidden md:table-cell text-right font-medium tabular-nums">{pkr(s.salary)}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {s.status === 'left' ? <Pill>Left</Pill>
                          : s.unpaid === 0 ? <Pill tone="green"><Check className="size-3" /> Paid</Pill>
                          : <Pill tone={s.paid_month ? 'amber' : 'red'}>{pkr(s.unpaid)} unpaid</Pill>}
                      </TableCell>
                      <TableCell className="pr-4 sm:pr-6">
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant={s.unpaid ? 'default' : 'outline'} onClick={() => dialogs.open((c) => <SalaryDialog staff={s} payments={payments} onClose={c} />)}><Banknote /> Pay<span className="hidden sm:inline"> salary</span></Button>
                          <Button size="icon-sm" variant="outline" title="Edit" onClick={() => dialogs.open((c) => <StaffDialog staff={s} onClose={c} />)}><Pencil /></Button>
                          {!s.payments && <Button size="icon-sm" variant="ghost" title="Remove" onClick={() => removeStaff(s)}><Trash2 /></Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <Empty icon={Users} title="No staff yet" text="Add your chef, helpers and guards to track their salaries." />}
          </GlassCard>
        </TabsContent>

        <TabsContent value="history" className="animate-in fade-in-0 slide-in-from-bottom-1">
          <GlassCard className="py-2">
            {payments.length ? (
              <div className="max-h-[52vh] overflow-y-auto">
                <Table>
                  <TableHeader><TableRow className="hover:bg-transparent">
                    <TableHead className="pl-6">Paid on</TableHead><TableHead>Staff</TableHead><TableHead>For</TableHead><TableHead>Method</TableHead>
                    <TableHead>Note</TableHead><TableHead>Expense</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="pr-6" />
                  </TableRow></TableHeader>
                  <TableBody>
                    {payments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="pl-6 whitespace-nowrap">{fmtDate(p.date)}</TableCell>
                        <TableCell>{p.staff} <span className="text-xs text-muted-foreground">· {p.role}{hostelId ? '' : ` · ${p.hostel}`}</span></TableCell>
                        <TableCell className="whitespace-nowrap">{monthLong(p.month)}</TableCell>
                        <TableCell>{p.method || '—'}</TableCell>
                        <TableCell className="max-w-48 truncate text-xs text-muted-foreground">{p.note}</TableCell>
                        <TableCell>{p.expense_id ? <Pill tone="green">In expenses</Pill> : <Pill>Not in expenses</Pill>}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{pkr(p.amount)}</TableCell>
                        <TableCell className="pr-6 text-right"><Button size="icon-sm" variant="ghost" title="Delete salary payment" onClick={() => removePayment(p)}><Trash2 /></Button></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : <Empty icon={UserCog} title="No salary payments yet" text="Use “Pay salary” on a staff member." />}
          </GlassCard>
        </TabsContent>
      </Tabs>
    </>
  );
}
