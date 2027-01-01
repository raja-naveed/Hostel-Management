import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { DoorOpen, Info, Loader2, ShieldCheck, UtensilsCrossed, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { BedPicker, type PickerRoom } from '@/components/bed-picker';
import { Field } from '@/components/common';
import { api, post, put } from '@/lib/api';
import { useStore, type Hostel } from '@/lib/store';
import { EXPENSE_CATS, METHODS, num, pkr, todayStr } from '@/lib/format';
import { cn } from '@/lib/utils';

type Close = { onClose: () => void };
const obj = (fd: FormData) => Object.fromEntries(fd) as Record<string, any>;

/** Dialog wrapper around a native form; collects FormData and closes on success. */
export function FormDialog({ title, description, submitLabel = 'Save', onSubmit, onClose, children, wide, destructive }: Close & {
  title: string; description?: ReactNode; submitLabel?: string; onSubmit: (fd: FormData) => Promise<void>;
  children: ReactNode; wide?: boolean; destructive?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn('max-h-[92vh] overflow-y-auto border-border bg-popover/95 backdrop-blur-xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <form
          className="grid gap-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try { await onSubmit(new FormData(e.currentTarget)); onClose(); }
            catch (err: any) { toast.error(err.message); }
            finally { setBusy(false); }
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {children}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}{submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NativeSelect({ name, options, defaultValue, value, onValueChange, placeholder }: {
  name: string; options: [string | number, string][]; defaultValue?: string; value?: string; onValueChange?: (v: string) => void; placeholder?: string;
}) {
  return (
    <Select name={name} defaultValue={defaultValue} value={value} onValueChange={onValueChange}>
      <SelectTrigger className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={String(v)}>{l}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export function CheckField({ name, label, defaultChecked = true }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Checkbox id={name} name={name} defaultChecked={defaultChecked} />
      <Label htmlFor={name} className="font-normal text-muted-foreground">{label}</Label>
    </div>
  );
}

const Note = ({ icon: Icon = Info, children, tone }: { icon?: any; children: ReactNode; tone?: 'amber' }) => (
  <Alert className={cn('border-blue-200 bg-blue-50', tone === 'amber' && 'border-amber-200 bg-amber-50')}>
    <Icon className={tone === 'amber' ? 'text-amber-600' : 'text-blue-600'} />
    <AlertDescription className="text-foreground/90">{children}</AlertDescription>
  </Alert>
);

function MealToggle({ value, onChange, deduction }: { value: boolean; onChange: (v: boolean) => void; deduction: number }) {
  const opt = (v: boolean, label: ReactNode) => (
    <button type="button" onClick={() => onChange(v)}
      className={cn('inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-medium transition',
        value === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
      {label}
    </button>
  );
  return (
    <div className="inline-flex gap-1 rounded-lg border bg-card p-1">
      <input type="hidden" name="meal" value={value ? '1' : '0'} />
      {opt(true, <><UtensilsCrossed className="size-4" /> With meal</>)}
      {opt(false, <>Without meal <span className="opacity-75">(−{num(deduction)})</span></>)}
    </div>
  );
}

// ------------------------------------------------------------------ Hostel & room
export function HostelDialog({ hostel, onClose }: Close & { hostel?: Hostel }) {
  const { refresh, hostels, setHostelId } = useStore();
  const h: Partial<Hostel> = hostel || {};
  return (
    <FormDialog wide title={h.id ? 'Edit hostel' : 'Add hostel'} submitLabel={h.id ? 'Save changes' : 'Create hostel'} onClose={onClose}
      onSubmit={async (fd) => {
        if (h.id) await put('/hostels/' + h.id, obj(fd));
        else { const r = await post('/hostels', obj(fd)); if (!hostels.length) setHostelId(String(r.id)); }
        toast.success('Hostel saved'); refresh();
      }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hostel name" className="sm:col-span-2"><Input name="name" defaultValue={h.name} required placeholder="e.g. Green Valley Boys Hostel" /></Field>
        <Field label="Address"><Input name="address" defaultValue={h.address} /></Field>
        <Field label="Office phone"><Input name="phone" defaultValue={h.phone} placeholder="0300 1234567" /></Field>
        <Separator className="sm:col-span-2" />
        <Field label="Fee due day" hint="Fees must be paid by this day each month"><Input name="due_day" type="number" min={1} max={28} defaultValue={h.due_day ?? 10} /></Field>
        <Field label="Late fine (PKR)" hint="Added once a month after the due day"><Input name="late_fine" type="number" min={0} defaultValue={h.late_fine ?? 500} /></Field>
        <Field label="Without-meal deduction (PKR)" hint="Subtracted from bed rent for members without meal"><Input name="meal_deduction" type="number" min={0} defaultValue={h.meal_deduction ?? 5000} /></Field>
        <Field label="Default security deposit (PKR)"><Input name="default_deposit" type="number" min={0} defaultValue={h.default_deposit ?? 10000} /></Field>
        <Field label="Default mattress charges (PKR)"><Input name="default_mattress" type="number" min={0} defaultValue={h.default_mattress ?? 0} /></Field>
        <Field label="Payment instructions for members" className="sm:col-span-2" hint="Shown on the member portal so members know where to pay">
          <Textarea name="payment_info" defaultValue={h.payment_info} placeholder="e.g. JazzCash 0300-1234567 (Ali Khan) · Meezan Bank IBAN PK00…" />
        </Field>
      </div>
    </FormDialog>
  );
}

export function RoomDialog({ room, onClose }: Close & { room?: any }) {
  const { refresh, hostels, hostelId } = useStore();
  const r = room || {};
  return (
    <FormDialog title={r.id ? `Edit room ${r.number}` : 'Add room'} submitLabel={r.id ? 'Save' : 'Add room'} onClose={onClose}
      onSubmit={async (fd) => {
        if (r.id) await put('/rooms/' + r.id, obj(fd)); else await post('/rooms', obj(fd));
        toast.success('Room saved'); refresh();
      }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {!r.id && <Field label="Hostel" className="sm:col-span-2"><NativeSelect name="hostel_id" defaultValue={hostelId || String(hostels[0]?.id || '')} options={hostels.map((h) => [h.id, h.name])} /></Field>}
        <Field label="Room number"><Input name="number" defaultValue={r.number} required placeholder="e.g. 101" /></Field>
        <Field label="Floor"><Input name="floor" defaultValue={r.floor} placeholder="e.g. Ground floor" /></Field>
        <Field label="Beds (slots)"><Input name="slots" type="number" min={1} max={20} defaultValue={r.slots?.length ?? 2} /></Field>
        <Field label="Rent per bed, with meal (PKR)"><Input name="rent_per_slot" type="number" min={0} defaultValue={r.rent_per_slot} placeholder="e.g. 18000" /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input name="notes" defaultValue={r.notes} placeholder="AC, attached bath…" /></Field>
      </div>
    </FormDialog>
  );
}

// ------------------------------------------------------------------ Members
/** Admin form for adding or editing a member, with visual room & bed selection and automatic fee. */
export function MemberDialog({ member, preset = {}, onClose }: Close & { member?: any; preset?: { hostel?: string; slot?: number } }) {
  const { refresh, hostels, hostelId, notifyQueued } = useStore();
  const navigate = useNavigate();
  const m = member;
  const [hid, setHid] = useState(String(m?.hostel_id || preset.hostel || hostelId || hostels[0]?.id || ''));
  const hostel = hostels.find((h) => String(h.id) === hid);
  const [rooms, setRooms] = useState<PickerRoom[] | null>(null);
  const [slotId, setSlotId] = useState<number | null>(m?.slot_id || preset.slot || null);
  const [rent, setRent] = useState(0);
  const [meal, setMeal] = useState(m ? !!m.meal : true);
  const [fee, setFee] = useState<string>(m ? String(m.monthly_fee) : '');
  const ded = hostel?.meal_deduction ?? 5000;

  useEffect(() => {
    if (!hid) return;
    setRooms(null);
    api<PickerRoom[]>('/rooms?hostel_id=' + hid).then((rs) => {
      setRooms(rs);
      const cur = rs.find((r) => r.slots.some((s) => s.id === slotId));
      if (!cur) setSlotId(null);
      setRent(cur?.rent_per_slot || 0);
      if (!m && cur) setFee(String(Math.max(0, cur.rent_per_slot - (meal ? 0 : ded))));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hid]);

  const recalc = (r: number, withMeal: boolean) => { if (r) setFee(String(Math.max(0, r - (withMeal ? 0 : ded)))); };
  const showOpening = !m || m.status === 'pending';

  if (!hostels.length) return null;
  return (
    <FormDialog wide title={m ? `Edit ${m.name}` : 'Add member'} submitLabel={m ? 'Save changes' : 'Add member'} onClose={onClose}
      description={m ? undefined : 'Pick a bed, fill in the details and the fee is calculated for you.'}
      onSubmit={async (fd) => {
        const d = obj(fd);
        if (!slotId) throw new Error('Select a room and bed');
        d.slot_id = slotId;
        d.meal = d.meal === '1';
        d.send_welcome = fd.has('send_welcome');
        if (m) { await put('/members/' + m.id, d); toast.success('Member updated'); }
        else { const r = await post('/members', d); notifyQueued('Member added'); navigate('/members/' + r.id); }
        refresh();
      }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {!m && <Field label="Hostel" className="sm:col-span-2"><NativeSelect name="hostel_id" value={hid} onValueChange={(v) => { setHid(v); setSlotId(null); }} options={hostels.map((h) => [h.id, h.name])} /></Field>}
        <div className="grid gap-2 sm:col-span-2">
          <Label>Room & bed</Label>
          {rooms ? <BedPicker rooms={rooms} value={slotId} onChange={(sid, room) => { setSlotId(sid); setRent(room.rent_per_slot); recalc(room.rent_per_slot, meal); }} />
            : <div className="grid h-24 place-items-center"><Loader2 className="animate-spin text-muted-foreground" /></div>}
        </div>
        <Separator className="sm:col-span-2" />
        <Field label="Full name"><Input name="name" defaultValue={m?.name} required /></Field>
        <Field label="Father’s name"><Input name="father_name" defaultValue={m?.father_name} /></Field>
        <Field label="Member ID" hint={m ? undefined : 'Leave empty to generate one'} className="sm:col-span-2">
          <Input name="member_code" defaultValue={m?.member_code} maxLength={20} placeholder="STU-…" className="font-mono" />
        </Field>
        <Field label="WhatsApp number" hint="Reminders and receipts go to this number"><Input name="phone" type="tel" defaultValue={m?.phone} required placeholder="03001234567" /></Field>
        <Field label="Guardian phone"><Input name="guardian_phone" type="tel" defaultValue={m?.guardian_phone} /></Field>
        <Field label="CNIC / B-Form"><Input name="cnic" defaultValue={m?.cnic} placeholder="35202-1234567-1" /></Field>
        <Field label="Email"><Input name="email" type="email" defaultValue={m?.email} /></Field>
        <Field label="Institute / workplace"><Input name="institute" defaultValue={m?.institute} /></Field>
        <Field label="Join date"><Input name="join_date" type="date" defaultValue={m?.join_date || todayStr()} /></Field>
        <Field label="Home address" className="sm:col-span-2"><Input name="address" defaultValue={m?.address} /></Field>
        <Separator className="sm:col-span-2" />
        <Field label="Meal plan" className="sm:col-span-2">
          <div><MealToggle value={meal} deduction={ded} onChange={(v) => { setMeal(v); recalc(rent, v); }} /></div>
        </Field>
        <Field label="Monthly fee (PKR)" hint={rent ? `Bed rent ${pkr(rent)}${meal ? '' : ` − ${pkr(ded)} without meal`} · you can change it` : 'Select a bed to calculate'}>
          <Input name="monthly_fee" type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} />
        </Field>
        {showOpening && <>
          <Field label="Security deposit (PKR)"><Input name="security_deposit" type="number" min={0} defaultValue={m?.security_deposit ?? hostel?.default_deposit} key={'d' + hid} /></Field>
          <Field label="Mattress charges (PKR)"><Input name="mattress" type="number" min={0} defaultValue={m?.mattress ?? hostel?.default_mattress} key={'m' + hid} /></Field>
          {!m && <>
            <Field label="Other one-time charges (PKR)"><Input name="other_charges" type="number" min={0} defaultValue={0} /></Field>
            <Field label="Other charges description"><Input name="other_desc" placeholder="e.g. Admission fee" /></Field>
          </>}
        </>}
        <Field label="Notes" className="sm:col-span-2"><Textarea name="notes" defaultValue={m?.notes} className="min-h-16" /></Field>
        {!m && <div className="sm:col-span-2"><CheckField name="send_welcome" label="Send welcome message with portal link on WhatsApp" /></div>}
      </div>
    </FormDialog>
  );
}

export function ApproveMemberDialog({ id, onClose }: Close & { id: number }) {
  const { refresh, notifyQueued } = useStore();
  const [m, setM] = useState<any>(null);
  useEffect(() => { api('/members/' + id).then((d) => setM(d.member)); }, [id]);
  if (!m) return null;
  return (
    <FormDialog title={`Approve ${m.name}`} submitLabel="Approve & activate" onClose={onClose}
      onSubmit={async (fd) => { await post(`/members/${id}/approve`, { send_welcome: fd.has('send_welcome') }); notifyQueued('Member approved'); refresh(); }}>
      <Note>Room <b>{m.room}</b> · {m.slot} at {m.hostel} · {m.meal ? 'With meal' : 'Without meal'}</Note>
      <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-2 text-sm">
        {[['Phone', m.phone], ['CNIC', m.cnic || '—'], ['Guardian', m.guardian_phone || '—'], ['Monthly fee', pkr(m.monthly_fee)],
          ['Security deposit', pkr(m.security_deposit)], ['Mattress', pkr(m.mattress)]].map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>))}
      </dl>
      <p className="text-xs text-muted-foreground">To change the fee or bed first, use “Edit” on the member page. Approving creates the deposit, mattress and first-month charges.</p>
      <CheckField name="send_welcome" label="Send welcome message on WhatsApp" />
    </FormDialog>
  );
}

export function PaymentDialog({ member, onClose }: Close & { member: any }) {
  const { refresh, notifyQueued } = useStore();
  return (
    <FormDialog title={`Record payment · ${member.name}`} submitLabel="Save payment" onClose={onClose}
      onSubmit={async (fd) => { await post('/payments', { ...obj(fd), member_id: member.id, notify: fd.has('notify') }); notifyQueued('Payment recorded'); refresh(); }}>
      <Note icon={Wallet}>Current balance: <b>{pkr(Math.max(member.balance, 0))}</b></Note>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount received (PKR)"><Input name="amount" type="number" min={1} required defaultValue={member.balance > 0 ? member.balance : ''} /></Field>
        <Field label="Date"><Input name="date" type="date" defaultValue={todayStr()} /></Field>
        <Field label="Method"><NativeSelect name="method" defaultValue="Cash" options={METHODS.map((x) => [x, x])} /></Field>
        <Field label="Reference / transaction ID"><Input name="reference" /></Field>
        <Field label="Note" className="sm:col-span-2"><Input name="note" /></Field>
      </div>
      <CheckField name="notify" label="Send payment receipt on WhatsApp" />
    </FormDialog>
  );
}

/** Without `member`, the dialog asks which active member to fine. */
export function FineDialog({ member, onClose }: Close & { member?: any }) {
  const { refresh, notifyQueued, q } = useStore();
  const [list, setList] = useState<any[]>([]);
  const [picked, setPicked] = useState('');
  const [amount, setAmount] = useState('');
  useEffect(() => { if (!member) api<any[]>('/members' + q({ status: 'active' })).then(setList).catch((e) => toast.error(e.message)); }, [member, q]);
  const m = member || list.find((x) => String(x.id) === picked);
  const value = Math.max(0, Number(amount) || 0);
  const fromDeposit = Math.min(value, m?.deposit_held || 0);
  return (
    <FormDialog title={member ? `Add fine · ${member.name}` : 'Apply a fine'} submitLabel="Add fine" onClose={onClose}
      description="The fine is taken from the security deposit first. Anything left is added to the balance."
      onSubmit={async (fd) => {
        if (!m) throw new Error('Choose a member');
        const r = await post('/charges', { ...obj(fd), type: 'fine', member_id: m.id, notify: fd.has('notify') });
        const what = r.deducted ? `Fine added · ${pkr(r.deducted)} taken from deposit` : 'Fine added';
        if (fd.has('notify')) notifyQueued(what); else toast.success(what);
        refresh();
      }}>
      {!member && (
        <Field label="Member">
          <NativeSelect name="member" placeholder="Choose a member" value={picked} onValueChange={setPicked}
            options={list.map((x) => [x.id, `${x.name} · ${x.room ? 'Room ' + x.room : 'No bed'} · ${x.member_code}`])} />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (PKR)"><Input name="amount" type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Date"><Input name="date" type="date" defaultValue={todayStr()} /></Field>
        <Field label="Reason" className="sm:col-span-2"><Input name="description" placeholder="e.g. Late night entry, damage to furniture" /></Field>
      </div>
      {m && (
        <div className="grid animate-in grid-cols-3 gap-2 text-center fade-in-0 slide-in-from-bottom-1" data-testid="fine-preview">
          {[['Deposit held', m.deposit_held], ['From deposit', fromDeposit], ['Added to balance', value - fromDeposit]].map(([k, v]) => (
            <div key={k} className="rounded-xl border bg-muted/40 px-2 py-2.5"><div className="text-xs text-muted-foreground">{k}</div><div className="font-semibold tabular-nums">{pkr(v)}</div></div>
          ))}
        </div>
      )}
      <CheckField name="notify" label="Notify member on WhatsApp" />
    </FormDialog>
  );
}

export function DepositPaymentDialog({ member, onClose }: Close & { member: any }) {
  const { refresh, notifyQueued } = useStore();
  return (
    <FormDialog title={`Receive deposit · ${member.name}`} submitLabel="Record deposit" onClose={onClose}
      onSubmit={async (fd) => {
        await post(`/members/${member.id}/deposit-payment`, { ...obj(fd), notify: fd.has('notify') });
        if (fd.has('notify')) notifyQueued('Deposit recorded'); else toast.success('Deposit recorded');
        refresh();
      }}>
      <Note icon={ShieldCheck}>
        Still to collect: <b>{pkr(member.collectible)}</b>
        <span className="block text-xs text-muted-foreground">
          {[member.uncollected > 0 && `${pkr(member.uncollected)} never paid`, member.shortfall > 0 && `${pkr(member.shortfall)} used by deductions`].filter(Boolean).join(' · ')}
        </span>
      </Note>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (PKR)"><Input name="amount" type="number" min={1} max={member.collectible} required defaultValue={member.collectible} /></Field>
        <Field label="Date"><Input name="date" type="date" defaultValue={todayStr()} /></Field>
        <Field label="Method" className="sm:col-span-2"><NativeSelect name="method" defaultValue="Cash" options={METHODS.map((x) => [x, x])} /></Field>
      </div>
      <CheckField name="notify" label="Send payment receipt on WhatsApp" />
    </FormDialog>
  );
}

// ------------------------------------------------------------------ Staff
export const STAFF_ROLES = ['Chef', 'Helper', 'Guard', 'Cleaner', 'Warden', 'Manager', 'Other'];

export function StaffDialog({ staff, onClose }: Close & { staff?: any }) {
  const { refresh, hostels, hostelId } = useStore();
  const s = staff || {};
  if (!hostels.length) return null;
  return (
    <FormDialog title={s.id ? `Edit ${s.name}` : 'Add staff member'} submitLabel={s.id ? 'Save changes' : 'Add staff'} onClose={onClose}
      onSubmit={async (fd) => {
        if (s.id) await put('/staff/' + s.id, obj(fd)); else await post('/staff', obj(fd));
        toast.success('Staff member saved'); refresh();
      }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" className="sm:col-span-2"><Input name="name" defaultValue={s.name} required /></Field>
        <Field label="Hostel"><NativeSelect name="hostel_id" defaultValue={String(s.hostel_id || hostelId || hostels[0].id)} options={hostels.map((h) => [h.id, h.name])} /></Field>
        <Field label="Role"><NativeSelect name="role" defaultValue={s.role || 'Chef'} options={STAFF_ROLES.map((x) => [x, x])} /></Field>
        <Field label="Phone"><Input name="phone" type="tel" defaultValue={s.phone} placeholder="03001234567" /></Field>
        <Field label="Monthly salary (PKR)"><Input name="salary" type="number" min={1} required defaultValue={s.salary} /></Field>
        <Field label="Joining date"><Input name="joining_date" type="date" defaultValue={s.joining_date || todayStr()} /></Field>
        <Field label="Status"><NativeSelect name="status" defaultValue={s.status || 'active'} options={[['active', 'Active'], ['left', 'Left']]} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input name="notes" defaultValue={s.notes} /></Field>
      </div>
    </FormDialog>
  );
}

export function SalaryDialog({ staff, payments, onClose }: Close & { staff: any; payments: any[] }) {
  const { refresh } = useStore();
  const remaining = (month: string) =>
    Math.max(0, staff.salary - payments.filter((p) => p.staff_id === staff.id && p.month === month).reduce((a, p) => a + p.amount, 0));
  const [month, setMonth] = useState<string>(staff.month);
  const [amount, setAmount] = useState(String(remaining(staff.month) || ''));
  return (
    <FormDialog title={`Pay salary · ${staff.name}`} submitLabel="Record payment" onClose={onClose}
      onSubmit={async (fd) => {
        await post(`/staff/${staff.id}/salaries`, { ...obj(fd), add_expense: fd.has('add_expense') });
        toast.success(fd.has('add_expense') ? 'Salary recorded and added to expenses' : 'Salary recorded');
        refresh();
      }}>
      <Note icon={Wallet}>Monthly salary <b>{pkr(staff.salary)}</b> · Unpaid for this month: <b>{pkr(remaining(month))}</b></Note>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Salary month">
          <Input name="month" type="month" required value={month} onChange={(e) => { setMonth(e.target.value); setAmount(String(remaining(e.target.value) || '')); }} />
        </Field>
        <Field label="Amount (PKR)"><Input name="amount" type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Method"><NativeSelect name="method" defaultValue="Cash" options={METHODS.map((x) => [x, x])} /></Field>
        <Field label="Payment date"><Input name="date" type="date" defaultValue={todayStr()} /></Field>
        <Field label="Note" className="sm:col-span-2"><Input name="note" /></Field>
      </div>
      <CheckField name="add_expense" label="Add to expenses under “Staff salaries”" />
    </FormDialog>
  );
}

export function ChargeDialog({ memberId, onClose }: Close & { memberId: number }) {
  const { refresh } = useStore();
  return (
    <FormDialog title="Add charge" submitLabel="Add charge" onClose={onClose}
      onSubmit={async (fd) => { await post('/charges', { ...obj(fd), member_id: memberId }); toast.success('Charge added'); refresh(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type"><NativeSelect name="type" defaultValue="other" options={[['other', 'Other'], ['mattress', 'Mattress'], ['rent', 'Monthly fee / rent']]} /></Field>
        <Field label="Amount (PKR)"><Input name="amount" type="number" min={1} required /></Field>
        <Field label="Description" className="sm:col-span-2"><Input name="description" placeholder="e.g. Electricity share, laundry" /></Field>
        <Field label="Date"><Input name="date" type="date" defaultValue={todayStr()} /></Field>
      </div>
    </FormDialog>
  );
}

export function DeductDialog({ member, onClose }: Close & { member: any }) {
  const { refresh, notifyQueued } = useStore();
  const suggested = Math.min(Math.max(member.balance, 0), member.deposit_held);
  return (
    <FormDialog title="Deduct from security deposit" submitLabel="Deduct" onClose={onClose}
      onSubmit={async (fd) => { await post(`/members/${member.id}/deduct-deposit`, { ...obj(fd), notify: fd.has('notify') }); notifyQueued('Deducted from deposit'); refresh(); }}>
      <Note icon={ShieldCheck}>Deposit held: <b>{pkr(member.deposit_held)}</b> · Balance due: <b>{pkr(Math.max(member.balance, 0))}</b><br />
        <span className="text-xs text-muted-foreground">The amount is taken from the deposit to pay off dues and fines.</span></Note>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (PKR)"><Input name="amount" type="number" min={1} max={member.deposit_held} required defaultValue={suggested || ''} /></Field>
        <Field label="Note"><Input name="note" defaultValue="Fine/dues adjusted from security deposit" /></Field>
      </div>
      <CheckField name="notify" label="Notify member on WhatsApp" />
    </FormDialog>
  );
}

export function MessageDialog({ member, onClose }: Close & { member: any }) {
  const { sendMessage } = useStore();
  return (
    <FormDialog title={`WhatsApp ${member.name}`} submitLabel="Send" onClose={onClose}
      onSubmit={async (fd) => { const r = await post(`/members/${member.id}/message`, obj(fd)); await sendMessage(r.id); }}>
      <Field label="Send to"><NativeSelect name="to" defaultValue="member" options={[['member', `Member · ${member.phone}`], ...(member.guardian_phone ? [['guardian', `Guardian · ${member.guardian_phone}`] as [string, string]] : [])]} /></Field>
      <Field label="Message"><Textarea name="body" required placeholder="Type your message…" className="min-h-32" /></Field>
    </FormDialog>
  );
}

export function CheckoutDialog({ member, onClose }: Close & { member: any }) {
  const { refresh } = useStore();
  const cut = Math.min(Math.max(member.balance, 0), member.deposit_held);
  return (
    <FormDialog title={`Checkout ${member.name}`} submitLabel="Complete checkout" destructive onClose={onClose}
      onSubmit={async (fd) => { const r = await post(`/members/${member.id}/checkout`, { ...obj(fd), notify: fd.has('notify') }); toast.success(`Checked out · refund ${pkr(r.refund)}`); refresh(); }}>
      <Note icon={DoorOpen} tone="amber">
        Balance due: <b>{pkr(Math.max(member.balance, 0))}</b> · Deposit held: <b>{pkr(member.deposit_held)}</b><br />
        {cut > 0 && <>{pkr(cut)} will be deducted from the deposit. </>}Refund to member: <b>{pkr(member.deposit_held - cut)}</b>
        {member.balance - cut > 0 && <><br />Still unpaid after deposit: <b>{pkr(member.balance - cut)}</b></>}
      </Note>
      <Field label="Leaving date"><Input name="leave_date" type="date" defaultValue={todayStr()} /></Field>
      <CheckField name="notify" label="Send checkout message on WhatsApp" />
    </FormDialog>
  );
}

export function ApproveClaimDialog({ claim, onClose }: Close & { claim: any }) {
  const { refresh, notifyQueued } = useStore();
  return (
    <FormDialog title="Approve payment claim" submitLabel="Approve" onClose={onClose}
      onSubmit={async (fd) => { await post(`/claims/${claim.id}/approve`, { ...obj(fd), notify: fd.has('notify') }); notifyQueued('Claim approved'); refresh(); }}>
      <Note>Check that the money has reached your account before approving. {claim.method && <>Paid via <b>{claim.method}</b>{claim.reference && <> · {claim.reference}</>}.</>}</Note>
      <Field label="Amount received (PKR)"><Input name="amount" type="number" min={1} required defaultValue={claim.amount} /></Field>
      <CheckField name="notify" label="Send payment receipt on WhatsApp" />
    </FormDialog>
  );
}

// ------------------------------------------------------------------ Expenses, links, messages
export function ExpenseDialog({ onClose }: Close) {
  const { refresh, hostels, hostelId } = useStore();
  return (
    <FormDialog title="Add expense" submitLabel="Save expense" onClose={onClose}
      onSubmit={async (fd) => { await post('/expenses', obj(fd)); toast.success('Expense saved'); refresh(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hostel"><NativeSelect name="hostel_id" defaultValue={hostelId || String(hostels[0]?.id || '')} options={hostels.map((h) => [h.id, h.name])} /></Field>
        <Field label="Date"><Input name="date" type="date" defaultValue={todayStr()} /></Field>
        <Field label="Category"><NativeSelect name="category" defaultValue="Electricity" options={EXPENSE_CATS.map((c) => [c, c])} /></Field>
        <Field label="Amount (PKR)"><Input name="amount" type="number" min={1} required /></Field>
        <Field label="Description" className="sm:col-span-2"><Input name="description" placeholder="e.g. LESCO bill March" /></Field>
      </div>
    </FormDialog>
  );
}

export function NewLinkDialog({ onClose }: Close) {
  const { refresh, hostels, hostelId } = useStore();
  return (
    <FormDialog title="New registration link" submitLabel="Generate" onClose={onClose}
      onSubmit={async (fd) => { await post('/reglinks', obj(fd)); toast.success('Link and QR code created'); refresh(); }}>
      <Field label="Hostel"><NativeSelect name="hostel_id" defaultValue={hostelId || String(hostels[0]?.id || '')} options={hostels.map((h) => [h.id, h.name])} /></Field>
      <Field label="Label (optional)"><Input name="label" placeholder="e.g. Reception poster, Spring intake" /></Field>
    </FormDialog>
  );
}

export function SendLinkDialog({ linkId, onClose }: Close & { linkId: number }) {
  const { sendMessage } = useStore();
  return (
    <FormDialog title="Send registration link" submitLabel="Send" onClose={onClose}
      onSubmit={async (fd) => { const r = await post(`/reglinks/${linkId}/send`, obj(fd)); await sendMessage(r.id); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name (optional)"><Input name="name" /></Field>
        <Field label="WhatsApp number"><Input name="phone" type="tel" required placeholder="03001234567" /></Field>
      </div>
    </FormDialog>
  );
}

export function EditMessageDialog({ msg, onClose }: Close & { msg: any }) {
  const { refresh } = useStore();
  return (
    <FormDialog title="Edit message" onClose={onClose}
      onSubmit={async (fd) => { await put('/messages/' + msg.id, obj(fd)); toast.success('Message updated'); refresh(); }}>
      <Textarea name="body" defaultValue={msg.body} className="min-h-44" />
    </FormDialog>
  );
}
