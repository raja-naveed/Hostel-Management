import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { BedDouble, Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CardContent } from '@/components/ui/card';
import { Empty, ErrorBox, GlassCard, MemberAvatar, PageHeader, PageSkeleton, Pill } from '@/components/common';
import { MemberDialog, RoomDialog } from '@/components/forms';
import { api, del } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { pkr } from '@/lib/format';

export default function Rooms() {
  const { q, hostelId, refresh } = useStore();
  const dialogs = useDialogs();
  const { data: rooms, error } = useData<any[]>(() => api('/rooms' + q()));
  if (error) return <ErrorBox error={error} />;
  if (!rooms) return <PageSkeleton />;

  const beds = rooms.flatMap((r) => r.slots);
  const taken = beds.filter((s: any) => s.member_id).length;
  const groups: Record<string, any[]> = {};
  rooms.forEach((r) => (groups[r.hostel] ||= []).push(r));
  const add = () => dialogs.open((c) => <RoomDialog onClose={c} />);

  return (
    <>
      <PageHeader
        eyebrow={<>{beds.length} beds · {taken} occupied · <span className="text-success">{beds.length - taken} free</span></>}
        title="Rooms & beds"
        actions={<Button onClick={add}><Plus /> Add room</Button>}
      />
      {!rooms.length && <GlassCard><Empty icon={BedDouble} title="No rooms yet" text="Add rooms and choose how many beds each one has." action={<Button onClick={add}><Plus /> Add room</Button>} /></GlassCard>}
      {Object.entries(groups).map(([hostel, list]) => (
        <section key={hostel} className="mb-8">
          {!hostelId && <h3 className="mb-3 flex items-center gap-2 font-semibold"><Building2 className="size-4 text-blue-600" /> {hostel}</h3>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {list.map((r) => {
              const free = r.slots.filter((s: any) => !s.member_id).length;
              return (
                <GlassCard key={r.id} className="py-5">
                  <div className="flex items-start justify-between gap-2 px-5">
                    <div>
                      <div className="text-[11px] font-medium tracking-widest text-muted-foreground">ROOM</div>
                      <div className="text-2xl font-semibold">{r.number}</div>
                      <div className="text-xs text-muted-foreground">{r.floor ? `${r.floor} · ` : ''}{pkr(r.rent_per_slot)} / bed</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Pill tone={free ? 'green' : 'gray'}>{free ? `${free} free` : 'Full'}</Pill>
                      <Button variant="ghost" size="icon-sm" title="Edit" onClick={() => dialogs.open((c) => <RoomDialog room={r} onClose={c} />)}><Pencil /></Button>
                      <Button variant="ghost" size="icon-sm" title="Delete" onClick={async () => {
                        if (!(await dialogs.confirm({ title: `Delete room ${r.number}?`, description: 'The room and its beds will be removed.', action: 'Delete', destructive: true }))) return;
                        try { await del('/rooms/' + r.id); toast.success('Room deleted'); refresh(); } catch (e: any) { toast.error(e.message); }
                      }}><Trash2 /></Button>
                    </div>
                  </div>
                  <CardContent className="grid grid-cols-2 gap-2 px-5">
                    {r.slots.map((s: any) => s.member_id ? (
                      <Link key={s.id} to={`/members/${s.member_id}`}
                        className={`flex min-w-0 items-center gap-2 rounded-xl border bg-muted/40 p-2 transition hover:border-blue-200 hover:bg-blue-50 ${s.member_status === 'pending' ? 'border-amber-200' : ''}`}>
                        <MemberAvatar name={s.member_name} size="sm" />
                        <div className="min-w-0"><div className="truncate text-xs font-semibold">{s.member_name}</div><div className="text-[11px] text-muted-foreground">{s.label}{s.member_status === 'pending' ? ' · pending' : ''}</div></div>
                      </Link>
                    ) : (
                      <button key={s.id} type="button"
                        onClick={() => dialogs.open((c) => <MemberDialog preset={{ hostel: String(r.hostel_id), slot: s.id }} onClose={c} />)}
                        className="flex items-center gap-2 rounded-xl border border-dashed border-blue-200 bg-blue-50 p-2 text-left text-blue-600 transition hover:bg-blue-50 hover:border-blue-300">
                        <span className="grid size-8 place-items-center rounded-lg bg-blue-50"><Plus className="size-4" /></span>
                        <div><div className="text-xs font-semibold">{s.label}</div><div className="text-[11px] text-muted-foreground">Free · add member</div></div>
                      </button>
                    ))}
                  </CardContent>
                </GlassCard>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
