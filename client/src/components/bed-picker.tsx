import { BedDouble } from 'lucide-react';
import { cn } from '@/lib/utils';
import { pkr } from '@/lib/format';

export type PickerRoom = {
  id: number; number: string; floor?: string; rent_per_slot: number;
  slots: { id: number; label: string; taken?: number; member_id?: number }[];
};

/** Visual room → bed selector. Beds taken by others are disabled. */
export function BedPicker({ rooms, value, onChange, className }: {
  rooms: PickerRoom[]; value: number | null; onChange: (slotId: number, room: PickerRoom) => void; className?: string;
}) {
  if (!rooms.length) return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No rooms added for this hostel yet.</p>;
  const isTaken = (s: PickerRoom['slots'][number]) => !!(s.taken || s.member_id) && s.id !== value;
  return (
    <div className={cn('grid max-h-80 gap-2.5 overflow-auto p-0.5 sm:grid-cols-2 lg:grid-cols-3', className)}>
      {rooms.map((r) => {
        const free = r.slots.filter((s) => !isTaken(s)).length;
        return (
          <div key={r.id} className={cn('rounded-xl border bg-muted/40 p-3', !free && 'opacity-45')}>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <b className="block text-sm">Room {r.number}</b>
                <span className="block truncate text-xs text-muted-foreground">{r.floor ? `${r.floor} · ` : ''}{pkr(r.rent_per_slot)}/bed</span>
              </div>
              <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', free ? 'bg-emerald-50 text-emerald-600' : 'bg-muted text-muted-foreground')}>{free ? `${free} free` : 'Full'}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {r.slots.map((s) => {
                const taken = isTaken(s);
                const sel = s.id === value;
                return (
                  <button
                    key={s.id} type="button" disabled={taken} onClick={() => onChange(s.id, r)}
                    className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition',
                      taken ? 'cursor-not-allowed border-border text-muted-foreground line-through'
                        : sel ? 'border-transparent bg-primary text-primary-foreground'
                          : 'border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100')}
                  >
                    <BedDouble className="size-3.5" />{s.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
