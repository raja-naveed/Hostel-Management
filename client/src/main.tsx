import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeProvider } from 'next-themes';
import { AppLayout } from '@/components/layout';
import { StoreProvider } from '@/lib/store';
import { DialogsProvider } from '@/lib/dialogs';
import { auth, setUnauthorizedHandler } from '@/lib/api';
import Login from '@/pages/login';
import Dashboard from '@/pages/dashboard';
import Hostels from '@/pages/hostels';
import Rooms from '@/pages/rooms';
import Members from '@/pages/members';
import MemberDetail from '@/pages/member-detail';
import Fees from '@/pages/fees';
import Expenses from '@/pages/expenses';
import WhatsApp from '@/pages/whatsapp';
import Reports from '@/pages/reports';
import Registration from '@/pages/registration';
import Settings from '@/pages/settings';
import Deposits from '@/pages/deposits';
import Fines from '@/pages/fines';
import Staff from '@/pages/staff';
import Register from '@/pages/public-register';
import Portal from '@/pages/public-portal';
import './index.css';

function RequireAuth() {
  const navigate = useNavigate();
  useEffect(() => setUnauthorizedHandler(() => navigate('/login')), [navigate]);
  if (!auth.token) return <Navigate to="/login" replace />;
  return (
    <StoreProvider>
      <DialogsProvider>
        <AppLayout />
      </DialogsProvider>
    </StoreProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="hm_theme" disableTransitionOnChange>
      <TooltipProvider delayDuration={200}>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/portal" element={<Portal />} />
            <Route element={<RequireAuth />}>
              <Route index element={<Dashboard />} />
              <Route path="hostels" element={<Hostels />} />
              <Route path="rooms" element={<Rooms />} />
              <Route path="members" element={<Members />} />
              <Route path="members/:id" element={<MemberDetail />} />
              <Route path="fees" element={<Fees />} />
              <Route path="deposits" element={<Deposits />} />
              <Route path="fines" element={<Fines />} />
              <Route path="staff" element={<Staff />} />
              <Route path="expenses" element={<Expenses />} />
              <Route path="whatsapp" element={<WhatsApp />} />
              <Route path="reports" element={<Reports />} />
              <Route path="registration" element={<Registration />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <Toaster position="bottom-right" richColors closeButton />
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
