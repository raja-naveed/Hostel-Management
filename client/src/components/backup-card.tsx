import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CardContent } from '@/components/ui/card';
import { GlassCard, SectionTitle } from '@/components/common';
import { auth, post } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { fmtDate, todayStr } from '@/lib/format';

async function downloadBackup() {
  const res = await fetch('/api/backup', { headers: { Authorization: 'Bearer ' + auth.token } });
  if (!res.ok) throw new Error(res.status === 401 ? 'Please sign in again' : 'Backup failed');
  const name = res.headers.get('Content-Disposition')?.match(/filename="(.+)"/)?.[1] || `hostelhub-backup-${todayStr()}.json`;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BackupCard() {
  const { refresh } = useStore();
  const dialogs = useDialogs();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'download' | 'restore' | null>(null);

  const run = async (kind: 'download' | 'restore', fn: () => Promise<void>) => {
    setBusy(kind);
    try { await fn(); } catch (e: any) { toast.error(e.message); }
    setBusy(null);
  };

  const restore = async (file: File) => {
    let data: any;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('That file is not a valid JSON backup'); }
    if (data?.app !== 'hostelhub' || !data.tables) throw new Error('That file is not a HostelHub backup');
    const n = (t: string) => data.tables[t]?.length || 0;
    const ok = await dialogs.confirm({
      title: 'Replace all records with this backup?',
      description: `${file.name}, saved ${fmtDate(data.exported_at, true)}: ${n('hostels')} hostel(s), ${n('members')} member(s), ${n('payments')} payment(s), ${n('staff')} staff. Everything currently on the server will be overwritten. This cannot be undone. You stay signed in.`,
      action: 'Replace records',
      destructive: true,
    });
    if (!ok) return;
    await post('/restore', data);
    toast.success('Backup restored');
    refresh();
  };

  return (
    <GlassCard>
      <SectionTitle title="Backup & restore" description="All server data as one JSON file" />
      <CardContent className="grid gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={!!busy} onClick={() => run('download', async () => { await downloadBackup(); toast.success('Backup downloaded'); })}>
            {busy === 'download' ? <Loader2 className="animate-spin" /> : <Download />} Download backup
          </Button>
          <Button variant="outline" disabled={!!busy} onClick={() => input.current?.click()}>
            {busy === 'restore' ? <Loader2 className="animate-spin" /> : <Upload />} Restore backup
          </Button>
        </div>
        <input ref={input} type="file" accept="application/json,.json" className="hidden" data-testid="restore-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) run('restore', () => restore(file));
          }} />
        <p className="text-xs text-muted-foreground">The file holds members’ personal details and private portal links. Keep it somewhere safe.</p>
      </CardContent>
    </GlassCard>
  );
}
