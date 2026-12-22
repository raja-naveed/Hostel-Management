import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Inbox, Loader2, Megaphone, MessageCircle, Pencil, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Empty, ErrorBox, Field, GlassCard, MemberAvatar, PageHeader, PageSkeleton, Pill } from '@/components/common';
import { CheckField, EditMessageDialog, NativeSelect } from '@/components/forms';
import { KIND_TONE } from '@/pages/member-detail';
import { api, post, put } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { fmtDate } from '@/lib/format';

const tabCls = 'data-[state=active]:bg-card! data-[state=active]:shadow-sm!';

function MessageList({ list, pending, configured }: { list: any[]; pending?: boolean; configured: boolean }) {
  const { sendMessage, refresh } = useStore();
  const dialogs = useDialogs();
  const [busy, setBusy] = useState<number | null>(null);
  if (!list.length) return <Empty icon={MessageCircle} title={pending ? 'The outbox is empty' : 'No messages sent yet'} text={pending ? 'Due reminders, fines, receipts and announcements wait here for your approval.' : undefined} />;
  return (
    <CardContent className="grid gap-2.5">
      {list.map((x) => (
        <div key={x.id} className="flex items-start gap-3 rounded-xl border bg-muted/40 p-3">
          <MemberAvatar name={x.member || x.phone} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
              <b>{x.member || 'Not a member'}</b>
              <span className="text-xs text-muted-foreground">{x.phone} · {x.hostel} · {fmtDate(x.created_at, true)}</span>
              <Pill tone={KIND_TONE[x.kind]}>{x.kind}</Pill>
              {x.status === 'failed' && <Pill tone="red" className="normal-case">failed: {String(x.error || '').slice(0, 60)}</Pill>}
              {!pending && <Pill tone={x.status === 'skipped' ? 'gray' : 'green'}>{x.status}{x.channel ? ` · ${x.channel}` : ''}</Pill>}
            </div>
            <div className="rounded-xl rounded-tl-sm border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm whitespace-pre-wrap text-emerald-950">{x.body}</div>
          </div>
          {pending && (
            <div className="grid w-32 shrink-0 gap-1.5">
              <Button size="sm" disabled={busy === x.id} onClick={async () => { setBusy(x.id); try { await sendMessage(x.id); } catch (e: any) { toast.error(e.message); } finally { setBusy(null); } }}>
                {busy === x.id ? <Loader2 className="animate-spin" /> : <Send />} {configured ? 'Send' : 'Open & send'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => dialogs.open((c) => <EditMessageDialog msg={x} onClose={c} />)}><Pencil /> Edit</Button>
              <Button size="sm" variant="ghost" onClick={async () => { await post(`/messages/${x.id}/skip`); refresh(); }}>Skip</Button>
            </div>
          )}
        </div>
      ))}
    </CardContent>
  );
}

function Announcement({ configured }: { configured: boolean }) {
  const { hostels, hostelId, refresh } = useStore();
  const [, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  return (
    <form className="grid max-w-2xl gap-4 px-6" onSubmit={async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const sendNow = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'now';
      setBusy(true);
      try {
        const r = await post('/announcements', { hostel_id: fd.get('hostel_id') === 'all' ? '' : fd.get('hostel_id'), body: fd.get('body'), include_guardians: fd.has('include_guardians'), send_now: sendNow });
        toast.success(sendNow ? `Sent ${r.sent} of ${r.queued} messages` : `${r.queued} message(s) added to the approval queue`);
        refresh(); setParams({ tab: 'pending' });
      } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
    }}>
      <Field label="Send to"><NativeSelect name="hostel_id" defaultValue={hostelId || 'all'} options={[['all', 'All hostels'], ...hostels.map((h) => [h.id, h.name] as [number, string])]} /></Field>
      <Field label="Announcement" hint="Every active member gets this on WhatsApp. It starts with the hostel name.">
        <Textarea name="body" required className="min-h-36" placeholder="e.g. Water supply will be off on Sunday from 10am to 2pm." />
      </Field>
      <CheckField name="include_guardians" label="Also send to guardians" defaultChecked={false} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" value="queue" disabled={busy}><Inbox /> Add to approval queue</Button>
        {configured && <Button type="submit" value="now" disabled={busy}><Send /> Send now to everyone</Button>}
      </div>
    </form>
  );
}

export default function WhatsApp() {
  const { q, hostelId, counts, refresh } = useStore();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'pending';
  const { data, error } = useData(async () => {
    const [settings, pending, history, inbox] = await Promise.all([
      api('/settings'), api<any[]>('/messages' + q({ status: 'pending' })), api<any[]>('/messages' + q({ status: 'history' })), api<any[]>('/incoming'),
    ]);
    return { settings, pending, history, inbox };
  });
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageSkeleton />;
  const wa = data.settings.whatsapp;

  return (
    <>
      <PageHeader
        eyebrow={wa.configured ? <span className="text-success">● Cloud API connected</span> : <span className="text-warning">● Manual mode (wa.me links)</span>}
        title="WhatsApp"
        actions={<>
          <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
            <Switch id="auto" checked={data.settings.auto_send} disabled={!wa.configured} onCheckedChange={async (v) => {
              await put('/settings', { auto_send: v }); toast.success(v ? 'Auto-send on: messages go out without approval' : 'Auto-send off: you approve every message'); refresh();
            }} />
            <Label htmlFor="auto" className="text-muted-foreground">Auto-send</Label>
          </div>
          {wa.configured && tab === 'pending' && data.pending.length > 0 && (
            <Button onClick={async () => { const r = await post('/messages/send-pending', { hostel_id: hostelId }); toast[r.failed ? 'error' : 'success'](`Sent ${r.sent}${r.failed ? `, ${r.failed} failed` : ''}`); refresh(); }}>
              <Send /> Approve & send all ({data.pending.length})
            </Button>
          )}
        </>}
      />
      {!wa.configured && (
        <Alert className="glass mb-4 border-amber-200">
          <MessageCircle className="text-amber-600" />
          <AlertTitle>The WhatsApp Cloud API is not connected</AlertTitle>
          <AlertDescription><p>“Open & send” opens WhatsApp with the message typed for you. Press Send there. Bulk and automatic sending need the Cloud API (see <Link to="/settings" className="text-blue-600 hover:underline">Settings</Link>).</p></AlertDescription>
        </Alert>
      )}
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v })}>
        <TabsList className="mb-3 bg-card">
          <TabsTrigger value="pending" className={tabCls}><Inbox /> Approval queue <span className="ml-1 rounded-full bg-muted px-1.5 text-[11px]">{counts.pending_messages}</span></TabsTrigger>
          <TabsTrigger value="announce" className={tabCls}><Megaphone /> Announcement</TabsTrigger>
          <TabsTrigger value="history" className={tabCls}>Sent</TabsTrigger>
          <TabsTrigger value="inbox" className={tabCls}>Inbox</TabsTrigger>
        </TabsList>
        <TabsContent value="pending"><GlassCard><MessageList list={data.pending} pending configured={wa.configured} /></GlassCard></TabsContent>
        <TabsContent value="announce"><GlassCard><Announcement configured={wa.configured} /></GlassCard></TabsContent>
        <TabsContent value="history"><GlassCard><MessageList list={data.history} configured={wa.configured} /></GlassCard></TabsContent>
        <TabsContent value="inbox">
          <GlassCard>
            {data.inbox.length ? (
              <CardContent className="grid gap-2.5">
                {data.inbox.map((i: any) => (
                  <div key={i.id} className="flex items-start gap-3 rounded-xl border bg-muted/40 p-3">
                    <MemberAvatar name={i.member || i.name || i.phone} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm"><b>{i.member || i.name || i.phone}</b> <span className="text-xs text-muted-foreground">{i.phone} · {fmtDate(i.created_at, true)}</span></div>
                      <div className="mt-1.5 rounded-xl rounded-tl-sm border bg-muted/40 px-3 py-2 text-sm">{i.body}</div>
                    </div>
                    {i.member_id && <Button size="sm" variant="outline" asChild><Link to={`/members/${i.member_id}`}>Open</Link></Button>}
                  </div>
                ))}
              </CardContent>
            ) : <Empty icon={Inbox} title="No incoming messages" text={wa.webhook ? 'Replies from members show up here.' : 'Set up the webhook (see Settings) to receive replies from members.'} />}
          </GlassCard>
        </TabsContent>
      </Tabs>
    </>
  );
}
