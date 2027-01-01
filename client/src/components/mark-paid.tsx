import { toast } from 'sonner';
import { CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { post } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { pkr } from '@/lib/format';

/** Records the whole outstanding balance as a cash payment and queues the receipt. */
export function MarkPaidButton({ member }: { member: { id: number; name: string; balance: number } }) {
  const { refresh, notifyQueued } = useStore();
  const dialogs = useDialogs();
  return (
    <Button size="sm" onClick={async () => {
      const ok = await dialogs.confirm({
        title: `Mark ${member.name} as paid?`,
        description: `This records ${pkr(member.balance)} (the full outstanding balance) as received in cash today and queues a receipt.`,
        action: 'Mark paid',
      });
      if (!ok) return;
      try {
        await post(`/members/${member.id}/mark-paid`, { expected: member.balance });
        notifyQueued(`${pkr(member.balance)} recorded for ${member.name}`);
      } catch (e: any) {
        toast.error(e.message);
      }
      refresh();
    }}><CheckCheck /> Mark paid</Button>
  );
}
