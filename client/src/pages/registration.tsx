import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Check, Copy, Download, ExternalLink, Plus, QrCode, Send, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CardContent } from '@/components/ui/card';
import { Empty, ErrorBox, GlassCard, MemberAvatar, PageHeader, PageSkeleton, SectionTitle } from '@/components/common';
import { ApproveMemberDialog, NewLinkDialog, SendLinkDialog } from '@/components/forms';
import { api, del, post } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { fmtDate } from '@/lib/format';

export default function Registration() {
  const { q, refresh, settings } = useStore();
  const dialogs = useDialogs();
  const { data, error } = useData(async () => {
    const [links, pending] = await Promise.all([api<any[]>('/reglinks' + q()), api<any[]>('/members' + q({ status: 'pending' }))]);
    return { links, pending };
  });
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageSkeleton />;
  const newLink = () => dialogs.open((c) => <NewLinkDialog onClose={c} />);

  return (
    <>
      <PageHeader eyebrow="New members choose their own room & bed" title="QR registration" actions={<Button onClick={newLink}><Plus /> Generate link & QR</Button>} />
      <Alert className="glass mb-5 border-blue-200">
        <QrCode className="text-blue-600" />
        <AlertDescription>
          <p>Print the QR code for reception or send the link on WhatsApp. The member fills in their details and picks a free bed. The registration then shows under <b>Members → Pending</b> for you to approve.</p>
          <p className="text-xs">Links use <b>{settings?.public_url}</b>. Phones must be able to open this address. Change it in <Link to="/settings" className="text-blue-600 hover:underline">Settings</Link> after you deploy online.</p>
        </AlertDescription>
      </Alert>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4 md:grid-cols-2">
          {data.links.length ? data.links.map((l) => (
            <GlassCard key={l.id}>
              <SectionTitle title={l.hostel} description={`${l.label || 'Registration link'} · created ${fmtDate(l.created_at)}`}
                action={<Button size="icon-sm" variant="ghost" title="Deactivate" onClick={async () => {
                  if (!(await dialogs.confirm({ title: 'Deactivate this link?', description: 'The QR code and link will stop working.', action: 'Deactivate', destructive: true }))) return;
                  await del('/reglinks/' + l.id); refresh();
                }}><Trash2 /></Button>} />
              <CardContent className="grid gap-3">
                <div className="mx-auto w-48 rounded-2xl bg-white p-2.5 border shadow-sm"><img src={l.qr} alt="Registration QR" className="w-full rounded-lg" /></div>
                <div className="flex items-center gap-2 rounded-lg border bg-card py-1 pr-1 pl-3">
                  <code className="flex-1 truncate text-xs text-muted-foreground">{l.url}</code>
                  <Button size="icon-sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(l.url); toast.success('Link copied'); }}><Copy /></Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => dialogs.open((c) => <SendLinkDialog linkId={l.id} onClose={c} />)}><Send /> Send on WhatsApp</Button>
                  <Button size="sm" variant="outline" asChild><a href={l.qr} download={`register-${l.hostel}.png`}><Download /> QR</a></Button>
                  <Button size="sm" variant="outline" asChild><a href={l.url} target="_blank" rel="noreferrer"><ExternalLink /> Open</a></Button>
                </div>
              </CardContent>
            </GlassCard>
          )) : <GlassCard className="md:col-span-2"><Empty icon={QrCode} title="No registration links" text="Generate a link and QR code for a hostel." action={<Button onClick={newLink}><Plus /> Generate</Button>} /></GlassCard>}
        </div>
        <GlassCard className="self-start">
          <SectionTitle title="Waiting for approval" description={`${data.pending.length} registration(s)`} />
          <CardContent className="grid gap-2">
            {data.pending.length ? data.pending.map((m) => (
              <div key={m.id} className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3 py-2.5">
                <MemberAvatar name={m.name} size="sm" />
                <div className="min-w-0 flex-1"><Link to={`/members/${m.id}`} className="block truncate font-medium hover:underline">{m.name}</Link><div className="text-xs text-muted-foreground">Room {m.room || '—'} · {m.slot} · {m.meal ? 'meal' : 'no meal'}</div></div>
                <Button size="icon-sm" title="Approve" onClick={() => dialogs.open((c) => <ApproveMemberDialog id={m.id} onClose={c} />)}><Check /></Button>
                <Button size="icon-sm" variant="outline" title="Reject" onClick={async () => {
                  if (!(await dialogs.confirm({ title: 'Reject registration?', description: 'The bed will be released for others.', action: 'Reject', destructive: true }))) return;
                  await post(`/members/${m.id}/reject`); toast.success('Registration rejected'); refresh();
                }}><X /></Button>
              </div>
            )) : <p className="py-6 text-center text-sm text-muted-foreground">No pending registrations</p>}
          </CardContent>
        </GlassCard>
      </div>
    </>
  );
}
