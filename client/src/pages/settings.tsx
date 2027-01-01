import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { RefreshCw, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ErrorBox, GlassCard, PageHeader, PageSkeleton, Pill, SectionTitle } from '@/components/common';
import { BackupCard } from '@/components/backup-card';
import { ThemePicker } from '@/components/theme';
import { api, post, put } from '@/lib/api';
import { useData, useStore } from '@/lib/store';
import { fmtDate } from '@/lib/format';

const Code = ({ children }: { children: React.ReactNode }) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{children}</code>;

export default function Settings() {
  const { refresh } = useStore();
  const { data: s, error } = useData(() => api('/settings'));
  const [url, setUrl] = useState('');
  useEffect(() => { if (s) setUrl(s.public_url_custom || ''); }, [s]);
  if (error) return <ErrorBox error={error} />;
  if (!s) return <PageSkeleton />;
  const wa = s.whatsapp;

  return (
    <>
      <PageHeader eyebrow="Platform configuration" title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <GlassCard className="content-start">
          <SectionTitle title="WhatsApp Cloud API" description="Meta WhatsApp Business Platform" action={<Pill tone={wa.configured ? 'green' : 'amber'}>{wa.configured ? 'Connected' : 'Manual mode'}</Pill>} />
          <CardContent className="grid gap-5">
            <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm">
              <dt className="text-muted-foreground">Phone number ID</dt><dd>{wa.phone_number_id || 'Not set'}</dd>
              <dt className="text-muted-foreground">Message template</dt><dd>{wa.template || 'None (text messages)'}</dd>
              <dt className="text-muted-foreground">Webhook</dt><dd className="break-all">{wa.webhook ? `Verify token set · ${s.public_url}/webhook` : 'Not set'}</dd>
            </dl>
            <Alert className="border-blue-200 bg-blue-50">
              <Settings2 className="text-blue-600" />
              <AlertDescription className="text-xs leading-relaxed">
                <p><b>To connect:</b> open the <Code>.env</Code> file in the project folder. Fill in <Code>WA_TOKEN</Code> and <Code>WA_PHONE_NUMBER_ID</Code> (from developers.facebook.com → your app → WhatsApp → API Setup).
                Optionally add <Code>WA_TEMPLATE_NAME</Code> (an approved Utility template whose body is just {'{{1}}'}) and <Code>WA_VERIFY_TOKEN</Code> for the webhook. Then restart the server.</p>
                <p className="mt-2">Until then, approving a message opens WhatsApp with the text typed for you.</p>
              </AlertDescription>
            </Alert>
            <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/40 p-4">
              <div><Label htmlFor="auto2">Auto-send</Label><p className="text-xs text-muted-foreground">Send reminders, fines and receipts without waiting for approval</p></div>
              <Switch id="auto2" checked={s.auto_send} disabled={!wa.configured} onCheckedChange={async (v) => { await put('/settings', { auto_send: v }); toast.success('Saved'); refresh(); }} />
            </div>
          </CardContent>
        </GlassCard>

        <div className="grid content-start gap-4">
          <GlassCard>
            <SectionTitle title="Public link address" description="Used in QR codes and links sent to members" />
            <CardContent className="grid gap-3">
              <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await put('/settings', { public_url: url }); toast.success('Saved'); refresh(); }}>
                <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={`http://${s.lan_ip}:${s.port}`} className="bg-card" />
                <Button type="submit">Save</Button>
              </form>
              <p className="text-xs text-muted-foreground">Now: <b className="text-foreground">{s.public_url}</b>. Leave it empty to use this computer’s Wi-Fi address, which only works for phones on the same Wi-Fi. After you put the app online, enter your domain, e.g. <Code>https://hostel.yourdomain.com</Code>.</p>
            </CardContent>
          </GlassCard>
          <GlassCard>
            <SectionTitle title="Automatic billing" description="Runs every hour while the server is on"
              action={<Button size="sm" variant="outline" onClick={async () => { const r = await post('/jobs/run'); toast.success(`Created ${r.rent} fee(s) and ${r.fines} fine(s)`); refresh(); }}><RefreshCw /> Run now</Button>} />
            <CardContent className="text-sm text-muted-foreground">
              On the 1st of each month every active member is charged their monthly fee and a due reminder is created. After each hostel’s due day, the late fine is added once to anyone still unpaid.
              Last run: <b className="text-foreground">{s.last_jobs_run ? fmtDate(s.last_jobs_run, true) : 'never'}</b>
            </CardContent>
          </GlassCard>
          <GlassCard>
            <SectionTitle title="Admin account" description={<>Signed in as <b>{s.admin}</b></>} />
            <CardContent className="text-sm text-muted-foreground">To change the username or password, edit <Code>ADMIN_USER</Code> / <Code>ADMIN_PASSWORD</Code> in the <Code>.env</Code> file and restart the server.</CardContent>
          </GlassCard>
        </div>

        <div className="grid content-start gap-4 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
          <GlassCard>
            <SectionTitle title="Appearance" description="Saved on this browser" />
            <CardContent><ThemePicker /></CardContent>
          </GlassCard>
          <BackupCard />
        </div>
      </div>
    </>
  );
}
