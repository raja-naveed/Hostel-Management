import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Receipt, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Empty, ErrorBox, GlassCard, HBars, PageHeader, PageSkeleton, Pill, SectionTitle } from '@/components/common';
import { ExpenseDialog } from '@/components/forms';
import { api, del } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { fmtDate, pkr, todayStr } from '@/lib/format';

export default function Expenses() {
  const { q, hostelId, refresh } = useStore();
  const dialogs = useDialogs();
  const [from, setFrom] = useState(todayStr().slice(0, 7) + '-01');
  const [to, setTo] = useState(todayStr());
  const { data: list, error } = useData<any[]>(() => api('/expenses' + q({ from, to })), [from, to]);
  if (error) return <ErrorBox error={error} />;
  if (!list) return <PageSkeleton />;
  const total = list.reduce((a, e) => a + e.amount, 0);
  const byCat = Object.entries(list.reduce<Record<string, number>>((a, e) => ((a[e.category] = (a[e.category] || 0) + e.amount), a), {}))
    .map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);

  return (
    <>
      <PageHeader
        eyebrow="Total for the period"
        title={pkr(total)}
        actions={<>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40 bg-card" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40 bg-card" />
          <Button onClick={() => dialogs.open((c) => <ExpenseDialog onClose={c} />)}><Plus /> Add expense</Button>
        </>}
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <GlassCard className="py-2">
          {list.length ? (
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent">
                <TableHead className="pl-6">Date</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead>
                {!hostelId && <TableHead>Hostel</TableHead>}<TableHead className="text-right">Amount</TableHead><TableHead className="pr-6" />
              </TableRow></TableHeader>
              <TableBody>
                {list.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="pl-6 whitespace-nowrap">{fmtDate(e.date)}</TableCell>
                    <TableCell><Pill tone="violet" className="normal-case">{e.category}</Pill></TableCell>
                    <TableCell className="text-muted-foreground">{e.description}</TableCell>
                    {!hostelId && <TableCell className="text-xs">{e.hostel}</TableCell>}
                    <TableCell className="text-right font-semibold tabular-nums">{pkr(e.amount)}</TableCell>
                    <TableCell className="pr-6 text-right">
                      <Button size="icon-sm" variant="ghost" onClick={async () => {
                        if (!(await dialogs.confirm({ title: 'Delete this expense?', action: 'Delete', destructive: true }))) return;
                        await del('/expenses/' + e.id); toast.success('Expense deleted'); refresh();
                      }}><Trash2 /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : <Empty icon={Receipt} title="No expenses in this period" text="Add electricity, salaries, groceries and other costs to see your real profit." />}
        </GlassCard>
        <GlassCard className="self-start">
          <SectionTitle title="By category" description={`${byCat.length} categories`} />
          <HBars rows={byCat} labelKey="category" />
        </GlassCard>
      </div>
    </>
  );
}
