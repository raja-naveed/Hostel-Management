import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3, Bell, BedDouble, Building2, ChevronRight, Gavel, Home, LogOut, Menu, MessageCircle, Plus, QrCode, Receipt,
  Search, Settings2, ShieldCheck, UserCog, Users, Wallet,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from '@/components/ui/command';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { MemberAvatar } from '@/components/common';
import { ExpenseDialog, FineDialog, MemberDialog, StaffDialog } from '@/components/forms';
import { ThemeToggle } from '@/components/theme';
import { useStore } from '@/lib/store';
import { useDialogs } from '@/lib/dialogs';
import { api, auth, post } from '@/lib/api';
import { cn } from '@/lib/utils';

type NavItem = { to: string; label: string; short: string; icon: LucideIcon; count?: 'pending_members' | 'pending_claims' | 'pending_messages' };
const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: Home },
  { to: '/hostels', label: 'Hostels', short: 'Hostels', icon: Building2 },
  { to: '/rooms', label: 'Rooms & beds', short: 'Rooms', icon: BedDouble },
  { to: '/members', label: 'Members', short: 'Members', icon: Users, count: 'pending_members' },
  { to: '/fees', label: 'Fees & dues', short: 'Fees', icon: Wallet, count: 'pending_claims' },
  { to: '/deposits', label: 'Security deposits', short: 'Deposits', icon: ShieldCheck },
  { to: '/fines', label: 'Fines', short: 'Fines', icon: Gavel },
  { to: '/expenses', label: 'Expenses', short: 'Expenses', icon: Receipt },
  { to: '/staff', label: 'Staff & salaries', short: 'Staff', icon: UserCog },
  { to: '/whatsapp', label: 'WhatsApp', short: 'WhatsApp', icon: MessageCircle, count: 'pending_messages' },
  { to: '/registration', label: 'QR registration', short: 'QR link', icon: QrCode },
  { to: '/reports', label: 'Reports', short: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: Settings2 },
];
const isActive = (to: string, path: string) => (to === '/' ? path === '/' : path.startsWith(to));

function Logo() {
  return (
    <Link to="/" className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm transition hover:scale-105" title="HostelHub">
      <Building2 className="size-5" />
    </Link>
  );
}

function useSignOut() {
  const navigate = useNavigate();
  return () => { post('/logout').catch(() => {}); auth.clear(); navigate('/login'); };
}

/** Slim icon rail with labels under each icon (desktop). */
function Rail() {
  const { counts } = useStore();
  const { pathname } = useLocation();
  return (
    <aside className="sticky top-0 hidden h-svh w-[84px] shrink-0 flex-col items-center border-r bg-sidebar py-3 md:flex">
      <Logo />
      <nav className="mt-3 flex min-h-0 w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto px-2">
        {NAV.map((it) => {
          const active = isActive(it.to, pathname);
          const n = it.count ? counts[it.count] : 0;
          return (
            <NavLink key={it.to} to={it.to} title={it.label}
              className={cn('group relative flex w-full shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors [@media(max-height:760px)]:gap-0.5 [@media(max-height:760px)]:py-1 [@media(max-height:760px)]:text-[10px]',
                active ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground hover:bg-muted hover:text-foreground')}>
              {active && <span className="absolute top-1/2 -left-2 h-6 w-1 -translate-y-1/2 animate-in rounded-r-full bg-blue-600 fade-in-0 slide-in-from-left-1" />}
              <it.icon className="size-[18px] transition-transform group-hover:scale-110 [@media(max-height:760px)]:size-4" />
              <span className="leading-none">{it.short}</span>
              {n > 0 && <span className="absolute top-1 right-2.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">{n}</span>}
            </NavLink>
          );
        })}
      </nav>
      <UserMenu side="right" />
    </aside>
  );
}

function UserMenu({ side = 'bottom' }: { side?: 'right' | 'bottom' }) {
  const navigate = useNavigate();
  const signOut = useSignOut();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-full outline-none transition hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring" title="Account">
        <MemberAvatar name={auth.user} size="sm" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="end" className="w-52">
        <DropdownMenuLabel className="font-normal"><div className="font-medium capitalize">{auth.user}</div><div className="text-xs text-muted-foreground">Administrator</div></DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate('/settings')}><Settings2 /> Settings</DropdownMenuItem>
        <DropdownMenuItem onClick={signOut} variant="destructive"><LogOut /> Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Ctrl+K palette: jump to any page or member, or start common actions. */
function CommandPalette({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const navigate = useNavigate();
  const dialogs = useDialogs();
  const { q } = useStore();
  const [members, setMembers] = useState<any[]>([]);
  useEffect(() => { if (open) api<any[]>('/members' + q()).then(setMembers).catch(() => {}); }, [open, q]);
  const go = (fn: () => void) => { setOpen(false); fn(); };
  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Jump to a page or member" className="sm:max-w-xl">
      <CommandInput placeholder="Search members, pages, actions…" />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No results.</CommandEmpty>
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => go(() => dialogs.open((c) => <MemberDialog onClose={c} />))}><Plus /> Add member</CommandItem>
          <CommandItem onSelect={() => go(() => dialogs.open((c) => <ExpenseDialog onClose={c} />))}><Receipt /> Add expense</CommandItem>
          <CommandItem onSelect={() => go(() => dialogs.open((c) => <FineDialog onClose={c} />))}><Gavel /> Apply a fine</CommandItem>
          <CommandItem onSelect={() => go(() => dialogs.open((c) => <StaffDialog onClose={c} />))}><UserCog /> Add staff member</CommandItem>
          <CommandItem onSelect={() => go(() => navigate('/whatsapp?tab=announce'))}><MessageCircle /> Send announcement</CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Pages">
          {NAV.map((it) => <CommandItem key={it.to} onSelect={() => go(() => navigate(it.to))}><it.icon /> {it.label}</CommandItem>)}
        </CommandGroup>
        {members.length > 0 && <>
          <CommandSeparator />
          <CommandGroup heading="Members">
            {members.map((m) => (
              <CommandItem key={m.id} value={`${m.name} ${m.member_code} ${m.phone} ${m.cnic || ''} room ${m.room || ''}`} onSelect={() => go(() => navigate('/members/' + m.id))}>
                <MemberAvatar name={m.name} size="sm" className="size-6 text-[10px]" />
                <span className="flex-1 truncate">{m.name} <span className="ml-1 font-mono text-[11px] text-muted-foreground">{m.member_code}</span></span>
                <span className="text-xs text-muted-foreground">{m.room ? `Room ${m.room} · ${m.slot}` : m.status}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </>}
      </CommandList>
    </CommandDialog>
  );
}

function Header({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const { hostels, hostelId, setHostelId, counts } = useStore();
  const { pathname } = useLocation();
  const page = NAV.find((i) => isActive(i.to, pathname));
  return (
    <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-card/80 px-3 backdrop-blur-md md:px-5">
      <Button variant="ghost" size="icon" className="md:hidden" onClick={onMenu}><Menu /></Button>
      <Select value={hostelId || 'all'} onValueChange={(v) => setHostelId(v === 'all' ? '' : v)}>
        <SelectTrigger className="h-9 w-auto max-w-56 gap-2 border-0 bg-transparent px-2 font-semibold shadow-none hover:bg-muted">
          <span className="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground"><Building2 className="size-3.5" /></span>
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start">
          <SelectItem value="all">All hostels</SelectItem>
          {hostels.map((h) => <SelectItem key={h.id} value={String(h.id)}>{h.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <span className="hidden rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 sm:inline">Admin</span>
      {page && page.to !== '/' && (
        <div className="hidden items-center gap-1 text-sm text-muted-foreground lg:flex">
          <ChevronRight className="size-4" /><span className="text-foreground">{page.label}</span>
        </div>
      )}
      <div className="flex-1" />
      <button onClick={onSearch} className="hidden h-9 w-72 items-center gap-2 rounded-lg border bg-muted/50 px-3 text-sm text-muted-foreground transition hover:bg-muted sm:flex">
        <Search className="size-4" /><span className="flex-1 text-left">Search members, pages…</span>
        <kbd className="rounded border bg-card px-1.5 font-mono text-[10px] font-medium">Ctrl K</kbd>
      </button>
      <Button variant="ghost" size="icon" className="sm:hidden" onClick={onSearch}><Search /></Button>
      <ThemeToggle />
      <Button variant="ghost" size="icon" className="relative" asChild title="WhatsApp approvals">
        <Link to="/whatsapp">
          <Bell />
          {counts.pending_messages > 0 && <span className="absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-card">{counts.pending_messages}</span>}
        </Link>
      </Button>
      <div className="md:hidden"><UserMenu /></div>
    </header>
  );
}

function MobileNav({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const { counts } = useStore();
  const { pathname } = useLocation();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="left" className="w-72 p-4">
        <SheetTitle className="flex items-center gap-3"><Logo /> HostelHub</SheetTitle>
        <nav className="mt-4 grid min-h-0 gap-0.5 overflow-y-auto">
          {NAV.map((it) => {
            const n = it.count ? counts[it.count] : 0;
            return (
              <NavLink key={it.to} to={it.to} onClick={() => setOpen(false)}
                className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', isActive(it.to, pathname) ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-muted-foreground hover:bg-muted')}>
                <it.icon className="size-4" /><span className="flex-1">{it.label}</span>
                {n > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{n}</span>}
              </NavLink>
            );
          })}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function AppLayout() {
  const dialogs = useDialogs();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch((v) => !v); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="flex min-h-svh">
      <Rail />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenu={() => setMenu(true)} onSearch={() => setSearch(true)} />
        <main key={pathname.split('/')[1]} className="mx-auto w-full max-w-[1500px] flex-1 animate-in p-4 pb-24 fade-in-0 slide-in-from-bottom-1 duration-300 md:p-6 md:pb-10">
          <Outlet />
        </main>
      </div>
      <MobileNav open={menu} setOpen={setMenu} />
      <CommandPalette open={search} setOpen={setSearch} />
      <Button size="icon-lg" className="fixed right-5 bottom-5 z-30 rounded-full shadow-lg md:hidden" title="Add member"
        onClick={() => dialogs.open((close) => <MemberDialog onClose={close} />)}>
        <Plus />
      </Button>
    </div>
  );
}
