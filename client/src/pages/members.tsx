import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Banknote, Check, QrCode, Plus, Search, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Balance, Empty, ErrorBox, GlassCard, MealBadge, MemberAvatar, PageHeader, PageSkeleton, StatusBadge } from '@/components/common';
import { ApproveMemberDialog, MemberDialog, PaymentDialog } from '@/components/forms';
import { MarkPaidButton } from '@/components/mark-paid';
import { api, post } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { pkr } from '@/lib/format';

export default function Members() {
  const { q: query, hostelId, refresh } = useStore();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const tab = params.get('tab') || (params.get('q') ? 'all' : 'active');
  const { data: list, error } = useData<any[]>(() => api('/members' + query()));

  const counts = useMemo(() => {
    const c: Record<string, number> = { active: 0, pending: 0, left: 0, all: 0 };
    list?.forEach((m) => { if (m.status in c) c[m.status]++; if (m.status !== 'rejected') c.all++; });
    return c;
  }, [list]);
  const rows = useMemo(() => {
    const s = search.toLowerCase();
    return (list || []).filter((m) => (tab === 'all' ? m.status !== 'rejected' : m.status === tab) &&
      (!s || [m.name, m.member_code, m.phone, m.cnic, m.room, m.father_name, m.institute].some((x) => String(x || '').toLowerCase().includes(s))));
  }, [list, tab, search]);

  if (error) return <ErrorBox error={error} />;
  if (!list) return <PageSkeleton />;

  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <>
      <PageHeader
        eyebrow={`${counts.active} active · ${counts.pending} waiting for approval`}
        title="Members"
        actions={<>
          <Button variant="outline" asChild><Link to="/registration"><QrCode /> Registration QR</Link></Button>
          <Button onClick={() => dialogs.open((c) => <MemberDialog onClose={c} />)}><Plus /> Add member</Button>
        </>}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={(v) => setParams((p) => { p.set('tab', v); return p; })}>
          <TabsList className="bg-card">
            {(['active', 'pending', 'left', 'all'] as const).map((k) => (
              <TabsTrigger key={k} value={k} className="capitalize data-[state=active]:bg-card! data-[state=active]:shadow-sm!">
                {k} <span className="ml-1 rounded-full bg-muted px-1.5 text-[11px]">{counts[k]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:w-80">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter by name, ID, phone, room…" className="bg-card pl-9" />
        </div>
      </div>
      <GlassCard className="py-2">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-6">Member</TableHead><TableHead>Room / bed</TableHead><TableHead>Meal</TableHead>
                <TableHead className="text-right">Monthly fee</TableHead><TableHead className="text-right">Balance</TableHead>
                <TableHead className="text-right">Deposit</TableHead><TableHead>Status</TableHead><TableHead className="pr-6" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => (
                <TableRow key={m.id} className="cursor-pointer hover:bg-blue-50/60" onClick={() => navigate('/members/' + m.id)}>
                  <TableCell className="pl-6">
                    <div className="flex items-center gap-3">
                      <MemberAvatar name={m.name} />
                      <div><div className="font-medium">{m.name}</div><div className="text-xs text-muted-foreground"><span className="font-mono">{m.member_code}</span> · {m.phone}{hostelId ? '' : ` · ${m.hostel}`}</div></div>
                    </div>
                  </TableCell>
                  <TableCell>{m.room ? <>Room {m.room} <span className="text-muted-foreground">· {m.slot}</span></> : <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell><MealBadge meal={m.meal} /></TableCell>
                  <TableCell className="text-right tabular-nums">{pkr(m.monthly_fee)}</TableCell>
                  <TableCell className="text-right"><Balance value={m.balance} /></TableCell>
                  <TableCell className="text-right tabular-nums">{pkr(m.deposit_held)}</TableCell>
                  <TableCell><StatusBadge status={m.status} /></TableCell>
                  <TableCell className="pr-6 text-right" onClick={stop}>
                    {m.status === 'pending' ? (
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" onClick={() => dialogs.open((c) => <ApproveMemberDialog id={m.id} onClose={c} />)}><Check /> Approve</Button>
                        <Button size="icon-sm" variant="outline" title="Reject" onClick={async () => {
                          if (!(await dialogs.confirm({ title: 'Reject registration?', description: 'The bed will be released for others.', action: 'Reject', destructive: true }))) return;
                          await post(`/members/${m.id}/reject`); toast.success('Registration rejected'); refresh();
                        }}><X /></Button>
                      </div>
                    ) : (
                      <div className="flex justify-end gap-1.5">
                        {m.status === 'active' && <Button size="sm" variant="outline" onClick={() => dialogs.open((c) => <PaymentDialog member={m} onClose={c} />)}><Banknote /> Pay</Button>}
                        {m.balance > 0 && (m.status === 'active' || m.status === 'left') && <MarkPaidButton member={m} />}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <Empty icon={Users} title="No members here" text={search ? 'Nothing matches your search.' : 'Add a member or share the registration QR code.'} />}
      </GlassCard>
    </>
  );
}
