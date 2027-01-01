import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { BedDouble, Building2, Home, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Empty, GlassCard, PageHeader } from '@/components/common';
import { HostelDialog } from '@/components/forms';
import { del } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { pkr } from '@/lib/format';

export default function Hostels() {
  const { hostels, setHostelId, refresh } = useStore();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const add = () => dialogs.open((c) => <HostelDialog onClose={c} />);
  const open = (id: number, to = '/') => { setHostelId(String(id)); navigate(to); };

  return (
    <>
      <PageHeader eyebrow="Your properties" title="Hostels" actions={<Button onClick={add}><Plus /> Add hostel</Button>} />
      {!hostels.length ? (
        <GlassCard><Empty icon={Building2} title="No hostels yet" text="Add your first hostel to get started." action={<Button onClick={add}><Plus /> Add hostel</Button>} /></GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {hostels.map((h) => {
            const pct = h.slots ? Math.round((h.members / h.slots) * 100) : 0;
            return (
              <GlassCard key={h.id}>
                <div className="flex items-start gap-3 px-6">
                  <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Building2 className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-lg font-semibold">{h.name}</h3>
                    <p className="truncate text-sm text-muted-foreground">{h.address || 'No address'}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm"><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => dialogs.open((c) => <HostelDialog hostel={h} onClose={c} />)}><Pencil /> Edit</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onClick={async () => {
                        if (!(await dialogs.confirm({ title: `Delete ${h.name}?`, description: 'Its rooms, beds and expenses will also be removed.', action: 'Delete', destructive: true }))) return;
                        try { await del('/hostels/' + h.id); toast.success('Hostel deleted'); refresh(); } catch (e: any) { toast.error(e.message); }
                      }}><Trash2 /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <CardContent className="grid gap-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    {[['Rooms', h.rooms], ['Beds', h.slots], ['Members', h.members]].map(([k, v]) => (
                      <div key={k} className="rounded-xl border bg-muted/40 px-3 py-2.5"><div className="text-xs text-muted-foreground">{k}</div><div className="text-lg font-semibold tabular-nums">{v}</div></div>
                    ))}
                  </div>
                  <div className="grid gap-2">
                    <div className="flex justify-between text-sm"><span className="text-muted-foreground">Occupancy</span><b>{pct}%</b></div>
                    <Progress value={pct} className="[&>[data-slot=progress-indicator]]:bg-linear-to-r [&>[data-slot=progress-indicator]]:from-blue-500 [&>[data-slot=progress-indicator]]:to-blue-400" />
                  </div>
                  <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
                    <dt className="text-muted-foreground">Outstanding dues</dt><dd className={h.dues ? 'font-medium text-destructive' : ''}>{pkr(h.dues)}</dd>
                    <dt className="text-muted-foreground">Fee due day</dt><dd>{h.due_day} of every month</dd>
                    <dt className="text-muted-foreground">Late fine</dt><dd>{pkr(h.late_fine)}</dd>
                    <dt className="text-muted-foreground">Without-meal deduction</dt><dd>{pkr(h.meal_deduction)}</dd>
                    <dt className="text-muted-foreground">Default deposit</dt><dd>{pkr(h.default_deposit)}</dd>
                  </dl>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => open(h.id)}><Home /> Dashboard</Button>
                    <Button size="sm" variant="outline" onClick={() => open(h.id, '/rooms')}><BedDouble /> Rooms</Button>
                  </div>
                </CardContent>
              </GlassCard>
            );
          })}
        </div>
      )}
    </>
  );
}
