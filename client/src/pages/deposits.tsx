import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Clock, Search, ShieldCheck, ShieldMinus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Empty, ErrorBox, GlassCard, MemberAvatar, PageHeader, PageSkeleton, Pill, StatCard } from '@/components/common';
import { DeductDialog, DepositPaymentDialog } from '@/components/forms';
import { api } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { pkr } from '@/lib/format';

export default function Deposits() {
  const { q, hostelId } = useStore();
  const dialogs = useDialogs();
  const [search, setSearch] = useState('');
  const { data: list, error } = useData<any[]>(() => api('/deposits' + q()));
  if (error) return <ErrorBox error={error} />;
  if (!list) return <PageSkeleton />;

  const sum = (key: string) => list.reduce((a, m) => a + m[key], 0);
  const s = search.toLowerCase();
  const rows = list.filter((m) => !s || [m.name, m.member_code, m.room].some((x) => String(x || '').toLowerCase().includes(s)));

  return (
    <>
      <PageHeader eyebrow="Active members’ refundable deposits" title="Security deposits"
        actions={
          <div className="relative w-full sm:w-72">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter by name, ID, room…" className="bg-card pl-9" />
          </div>
        } />
      <div className="stagger mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
        <StatCard icon={ShieldCheck} label="Deposits held" value={sum('deposit_held')} foot={`of ${pkr(sum('security_deposit'))} agreed`} />
        <StatCard icon={Users} label="Members with a deposit" money={false} value={list.filter((m) => m.deposit_held > 0).length} foot={`of ${list.length} active members`} />
        <StatCard icon={Clock} label="Still to collect" value={sum('collectible')} tone={sum('collectible') ? 'down' : undefined}
          foot={`${list.filter((m) => m.collectible > 0).length} member(s) not fully collected`} />
      </div>
      <GlassCard className="py-2">
        {rows.length ? (
          <div className="max-h-[50vh] overflow-y-auto">
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent">
                <TableHead className="pl-4 sm:pl-6">Member</TableHead><TableHead className="hidden md:table-cell">Room</TableHead>{!hostelId && <TableHead className="hidden xl:table-cell">Hostel</TableHead>}
                <TableHead className="hidden md:table-cell text-right">Original</TableHead><TableHead className="md:w-56">Held</TableHead><TableHead className="hidden md:table-cell">Collection</TableHead><TableHead className="pr-6" />
              </TableRow></TableHeader>
              <TableBody>
                {rows.map((m) => {
                  const pct = m.security_deposit ? Math.min(100, (m.deposit_held / m.security_deposit) * 100) : 0;
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="pl-4 sm:pl-6">
                        <div className="flex items-center gap-3">
                          <MemberAvatar name={m.name} className="hidden sm:grid" />
                          <div><Link to={`/members/${m.id}`} className="font-medium hover:underline">{m.name}</Link><div className="font-mono text-xs text-muted-foreground">{m.member_code}</div></div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell whitespace-nowrap">{m.room ? <>Room {m.room} <span className="text-muted-foreground">· {m.slot}</span></> : '—'}</TableCell>
                      {!hostelId && <TableCell className="hidden text-xs xl:table-cell">{m.hostel}</TableCell>}
                      <TableCell className="hidden md:table-cell text-right tabular-nums">{pkr(m.security_deposit)}</TableCell>
                      <TableCell>
                        <div className="font-medium tabular-nums">{pkr(m.deposit_held)}</div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="bar-grow h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                        </div>
                        {m.collectible > 0 && <div className="mt-1 text-xs text-amber-600 md:hidden">{pkr(m.collectible)} due</div>}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {m.collectible > 0 ? <Pill tone="amber">{pkr(m.collectible)} due</Pill>
                          : m.security_deposit ? <Pill tone="green">Collected</Pill> : <Pill>None</Pill>}
                      </TableCell>
                      <TableCell className="pr-4 sm:pr-6">
                        <div className="flex justify-end gap-1.5">
                          {m.collectible > 0 && <Button size="sm" title="Receive deposit" onClick={() => dialogs.open((c) => <DepositPaymentDialog member={m} onClose={c} />)}><Banknote /><span className="hidden sm:inline">Receive</span></Button>}
                          <Button size="sm" variant="outline" title="Deduct from deposit" disabled={m.deposit_held <= 0} onClick={() => dialogs.open((c) => <DeductDialog member={m} onClose={c} />)}><ShieldMinus /><span className="hidden sm:inline">Deduct</span></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : <Empty icon={ShieldCheck} title="No deposits to show" text={search ? 'Nothing matches your search.' : 'Deposits appear once members are active.'} />}
      </GlassCard>
      <p className="mt-3 text-xs text-muted-foreground">A deposit counts as held from the day a member is approved. Payments count towards it first; “due” is what has not been received yet, or what deductions have used up.</p>
    </>
  );
}
