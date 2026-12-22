import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { api, post, qs } from './api';

export type Hostel = {
  id: number; name: string; address?: string; phone?: string; due_day: number; late_fine: number; meal_deduction: number;
  default_deposit: number; default_mattress: number; payment_info?: string; rooms: number; slots: number; members: number; dues: number;
};
type Counts = { pending_members: number; pending_claims: number; pending_messages: number };

type Store = {
  hostels: Hostel[];
  hostelId: string;
  setHostelId: (id: string) => void;
  hostel?: Hostel;
  counts: Counts;
  settings: any;
  version: number;
  /** Re-fetch hostels, counts and every page's data. */
  refresh: () => void;
  q: (params?: Record<string, unknown>) => string;
  sendMessage: (id: number) => Promise<void>;
  notifyQueued: (what: string) => void;
};

const Ctx = createContext<Store>(null as any);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [hostels, setHostels] = useState<Hostel[]>([]);
  const [hostelId, setHostelIdState] = useState(localStorage.getItem('hm_hostel') || '');
  const [counts, setCounts] = useState<Counts>({ pending_members: 0, pending_claims: 0, pending_messages: 0 });
  const [settings, setSettings] = useState<any>(null);
  const [version, setVersion] = useState(0);

  const setHostelId = (id: string) => {
    setHostelIdState(id);
    if (id) localStorage.setItem('hm_hostel', id); else localStorage.removeItem('hm_hostel');
  };

  useEffect(() => {
    api<Hostel[]>('/hostels').then((h) => {
      setHostels(h);
      if (hostelId && !h.some((x) => String(x.id) === hostelId)) setHostelId('');
    }).catch(() => {});
    api('/counts').then(setCounts).catch(() => {});
    api('/settings').then(setSettings).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const notifyQueued = (what: string) =>
    toast.success(what, {
      description: settings?.auto_send && settings?.whatsapp?.configured
        ? 'WhatsApp message sent automatically'
        : 'WhatsApp message is waiting in the approval queue',
    });

  const sendMessage = async (id: number) => {
    const r = await post(`/messages/${id}/send`);
    if (r.mode === 'manual') {
      window.open(r.link, '_blank', 'noopener');
      toast.success('WhatsApp opened', { description: 'The message is typed in. Press Send in WhatsApp.' });
    } else toast.success('Sent on WhatsApp');
    refresh();
  };

  return (
    <Ctx.Provider value={{
      hostels, hostelId, setHostelId, hostel: hostels.find((h) => String(h.id) === hostelId), counts, settings, version, refresh,
      q: (params = {}) => qs(params, hostelId), sendMessage, notifyQueued,
    }}>
      {children}
    </Ctx.Provider>
  );
}

/** Loads data for a page and re-loads whenever the store version, hostel or deps change. */
export function useData<T = any>(fetcher: () => Promise<T>, deps: unknown[] = []) {
  const { version, hostelId } = useStore();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetcher().then((d) => { if (alive) { setData(d); setError(null); } })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, hostelId, ...deps]);
  return { data, error, loading };
}
