import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Building2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/common';
import { api, auth } from '@/lib/api';

export default function Login() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid min-h-svh place-items-center p-6">
      <Card className="glass w-full max-w-sm animate-in fade-in-0 zoom-in-95 border-border duration-300">
        <CardHeader>
          <div className="mb-3 grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Building2 />
          </div>
          <CardTitle className="text-2xl">Welcome back</CardTitle>
          <CardDescription>Sign in to manage your hostels.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const r = await api('/login', { method: 'POST', body: Object.fromEntries(new FormData(e.currentTarget)), public: true });
              auth.set(r.token, r.user);
              navigate('/');
            } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
          }}>
            <Field label="Username"><Input name="username" defaultValue="admin" autoComplete="username" required /></Field>
            <Field label="Password"><Input name="password" type="password" autoComplete="current-password" required autoFocus /></Field>
            <Button className="mt-2 h-10" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Sign in</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
