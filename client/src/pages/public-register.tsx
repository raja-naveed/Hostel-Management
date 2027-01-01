import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, Building2, CheckCircle2, Loader2, UtensilsCrossed, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Empty, Field, GlassCard, SectionTitle } from '@/components/common';
import { BedPicker, type PickerRoom } from '@/components/bed-picker';
import { api } from '@/lib/api';
import { num, pkr } from '@/lib/format';
import { cn } from '@/lib/utils';

export default function Register() {
  const [params] = useSearchParams();
  const token = params.get('t') || '';
  const [data, setData] = useState<{ hostel: any; rooms: PickerRoom[] } | null>(null);
  const [err, setErr] = useState('');
  const [slot, setSlot] = useState<{ id: number; room: PickerRoom } | null>(null);
  const [meal, setMeal] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const load = () => api('/public/reg/' + encodeURIComponent(token), { public: true }).then(setData).catch((e) => setErr(e.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [token]);

  const shell = (children: React.ReactNode) => <div className="mx-auto max-w-4xl p-4 py-8 sm:p-6">{children}</div>;
  if (err) return shell(<GlassCard className="mx-auto mt-12 max-w-md"><Empty icon={AlertTriangle} title="Registration unavailable" text={err} /></GlassCard>);
  if (done) return shell(<GlassCard className="mx-auto mt-12 max-w-md"><Empty icon={CheckCircle2} title="Registration submitted!" text={`Thank you, ${done}. The hostel will review your registration and confirm on WhatsApp.`} /></GlassCard>);
  if (!data) return <div className="grid min-h-svh place-items-center"><Loader2 className="animate-spin text-blue-600" /></div>;

  const h = data.hostel;
  const free = data.rooms.reduce((a, r) => a + r.slots.filter((s) => !s.taken).length, 0);
  const fee = slot ? Math.max(0, slot.room.rent_per_slot - (meal ? 0 : h.meal_deduction)) : 0;
  const bed = slot?.room.slots.find((s) => s.id === slot.id);

  return shell(
    <div className="grid animate-in gap-4 fade-in-0 slide-in-from-bottom-2 duration-300">
      <GlassCard className="py-6">
        <div className="flex items-center gap-4 px-6">
          <div className="grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground"><Building2 /></div>
          <div><h1 className="text-2xl font-semibold">{h.name}</h1><p className="text-sm text-muted-foreground">{h.address}{h.phone ? ` · ${h.phone}` : ''}</p></div>
        </div>
      </GlassCard>
      <GlassCard>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!slot) return toast.error('Please select a room and bed first');
          const fd = Object.fromEntries(new FormData(e.currentTarget));
          setBusy(true);
          try {
            await api('/public/reg/' + encodeURIComponent(token), { method: 'POST', body: { ...fd, slot_id: slot.id, meal: meal ? '1' : '0' }, public: true });
            setDone(String(fd.name));
          } catch (er: any) { toast.error(er.message); if (/taken/.test(er.message)) { setSlot(null); load(); } }
          finally { setBusy(false); }
        }} className="grid gap-6">
          <SectionTitle title="1. Choose your room & bed" description={`${free} bed(s) available. Tap a free bed to select it.`} />
          <CardContent><BedPicker rooms={data.rooms} value={slot?.id ?? null} onChange={(id, room) => setSlot({ id, room })} /></CardContent>
          <Separator />
          <SectionTitle title="2. Your details" />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name *"><Input name="name" required /></Field>
            <Field label="Father’s name"><Input name="father_name" /></Field>
            <Field label="WhatsApp number *" hint="Fee reminders and receipts come here"><Input name="phone" type="tel" required placeholder="03001234567" /></Field>
            <Field label="Guardian phone"><Input name="guardian_phone" type="tel" /></Field>
            <Field label="CNIC / B-Form"><Input name="cnic" placeholder="35202-1234567-1" /></Field>
            <Field label="Email"><Input name="email" type="email" /></Field>
            <Field label="Institute / workplace"><Input name="institute" /></Field>
            <Field label="Home address"><Input name="address" /></Field>
          </CardContent>
          <Separator />
          <SectionTitle title="3. Meal plan" />
          <CardContent className="grid gap-4">
            <div className="inline-flex w-fit gap-1 rounded-lg border bg-card p-1">
              {[true, false].map((v) => (
                <button key={String(v)} type="button" onClick={() => setMeal(v)}
                  className={cn('inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-medium transition', meal === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                  {v ? <><UtensilsCrossed className="size-4" /> With meal</> : <>Without meal (−{num(h.meal_deduction)})</>}
                </button>
              ))}
            </div>
            <Alert className="border-blue-200 bg-blue-50">
              <Wallet className="text-blue-600" />
              <AlertDescription className="text-foreground/90">
                {slot ? <>
                  <b>Room {slot.room.number} · {bed?.label}</b> · {meal ? 'with meal' : 'without meal'}<br />
                  Monthly fee: <b>{pkr(fee)}</b> · Refundable security deposit: <b>{pkr(h.default_deposit)}</b>{h.default_mattress ? <> · Mattress: <b>{pkr(h.default_mattress)}</b></> : null}
                </> : 'Select a bed to see your monthly fee.'}
              </AlertDescription>
            </Alert>
            <Button type="submit" size="lg" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Submit registration</Button>
          </CardContent>
        </form>
      </GlassCard>
    </div>,
  );
}
