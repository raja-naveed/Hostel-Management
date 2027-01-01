import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CalendarDays, Gavel, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Empty, ErrorBox, GlassCard, MemberAvatar, PageHeader, PageSkeleton, Pill, StatCard } from '@/components/common';
import { FineDialog } from '@/components/forms';
import { api, del } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { fmtDate, pkr, todayStr } from '@/lib/format';

export default function Fines() {
  const { q, hostelId, refresh } = useStore();
  const dialogs = useDialogs();
  const { data: list, error } = useData<any[]>(() => api('/fines' + q()));
  if (error) return <ErrorBox error={error} />;
  if (!list) return <PageSkeleton />;

  const month = todayStr().slice(0, 7);
  const thisMonth = list.filter((f) => f.date.startsWith(month));
  const total = (rows: any[], key = 'amount') => rows.reduce((a, f) => a + f[key], 0);
  const apply = () => dialogs.open((c) => <FineDialog onClose={c} />);

  const remove = async (f: any) => {
    if (!(await dialogs.confirm({
      title: 'Remove this fine?',
      description: f.deducted && f.member_status === 'active' ? `${pkr(f.deducted)} goes back into ${f.member}’s security deposit.` : 'Use this to waive a fine or fix a mistake.',
      action: 'Remove', destructive: true,
    }))) return;
    await del('/charges/' + f.id); toast.success('Fine removed'); refresh();
  };

  return (
    <>
      <PageHeader eyebrow="Fines you apply come out of the security deposit first" title="Fines"
        actions={<Button onClick={apply}><Plus /> Apply fine</Button>} />
      <div className="stagger mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
        <StatCard icon={CalendarDays} label="Fines this month" value={total(thisMonth)} foot={`${thisMonth.length} fine(s)`} />
        <StatCard icon={ShieldCheck} label="Taken from deposits" value={total(list, 'deducted')} foot="All time" />
        <StatCard icon={Gavel} label="Total fines" value={total(list)} foot={`${list.length} fine(s) recorded`} />
      </div>
      <GlassCard className="py-2">
        {list.length ? (
          <div className="max-h-[50vh] overflow-y-auto">
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent">
                <TableHead className="hidden md:table-cell pl-6">Date</TableHead><TableHead className="pl-4 md:pl-2">Member</TableHead><TableHead className="hidden xl:table-cell">Room</TableHead><TableHead className="hidden md:table-cell">Reason</TableHead>
                <TableHead className="text-right">Fine</TableHead><TableHead className="hidden md:table-cell text-right">From deposit</TableHead><TableHead className="pr-6" />
              </TableRow></TableHeader>
              <TableBody>
                {list.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="hidden md:table-cell pl-6 whitespace-nowrap">{fmtDate(f.date)}</TableCell>
                    <TableCell className="pl-4 md:pl-2">
                      <div className="flex items-center gap-3">
                        <MemberAvatar name={f.member} size="sm" className="hidden sm:grid" />
                        <div>
                          <Link to={`/members/${f.member_id}`} className="font-medium hover:underline">{f.member}</Link>
                          <div className="font-mono text-xs text-muted-foreground">{f.member_code}</div>
                          <div className="max-w-44 truncate text-xs text-muted-foreground md:hidden">{fmtDate(f.date)} · {f.description}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-xs whitespace-nowrap xl:table-cell">{f.room ? `Room ${f.room}` : '—'}{!hostelId && <div className="text-muted-foreground">{f.hostel}</div>}</TableCell>
                    <TableCell className="hidden md:table-cell max-w-64">
                      <div className="flex items-center gap-2">
                        {f.period && <Pill tone="amber">Auto</Pill>}
                        <span className="truncate text-muted-foreground" title={f.description}>{f.description}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{pkr(f.amount)}</TableCell>
                    <TableCell className="hidden md:table-cell text-right tabular-nums">{f.deducted ? <Pill tone="blue">{pkr(f.deducted)}</Pill> : <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell className="pr-4 text-right sm:pr-6"><Button size="icon-sm" variant="ghost" title="Remove fine" onClick={() => remove(f)}><Trash2 /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : <Empty icon={Gavel} title="No fines" text="Fines you apply, and automatic late fees, are listed here." action={<Button onClick={apply}><Plus /> Apply fine</Button>} />}
      </GlassCard>
      <p className="mt-3 text-xs text-muted-foreground">Rows marked “Auto” are late fees added by the billing job. They stay on the member’s balance and do not touch the deposit.</p>
    </>
  );
}
