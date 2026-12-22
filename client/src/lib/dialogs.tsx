import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';

type Render = (close: () => void) => ReactNode;
type ConfirmOpts = { title: string; description?: ReactNode; action?: string; destructive?: boolean };
type Dialogs = { open: (render: Render) => void; confirm: (o: ConfirmOpts) => Promise<boolean> };

const Ctx = createContext<Dialogs>(null as any);
export const useDialogs = () => useContext(Ctx);

/** Lets any component open a dialog imperatively: open(close => <MyDialog onClose={close} />). */
export function DialogsProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<{ id: number; render: Render }[]>([]);
  const [confirmState, setConfirm] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const seq = useRef(0);

  const open = useCallback((render: Render) => {
    const id = ++seq.current;
    setStack((s) => [...s, { id, render }]);
  }, []);
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setConfirm({ ...o, resolve })), []);
  const finish = (v: boolean) => { confirmState?.resolve(v); setConfirm(null); };

  return (
    <Ctx.Provider value={{ open, confirm }}>
      {children}
      {stack.map(({ id, render }) => (
        <div key={id}>{render(() => setStack((s) => s.filter((x) => x.id !== id)))}</div>
      ))}
      <AlertDialog open={!!confirmState} onOpenChange={(o) => !o && finish(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmState?.title}</AlertDialogTitle>
            {confirmState?.description && <AlertDialogDescription>{confirmState.description}</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={confirmState?.destructive ? buttonVariants({ variant: 'destructive' }) : ''}
              onClick={() => finish(true)}
            >
              {confirmState?.action || 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Ctx.Provider>
  );
}
