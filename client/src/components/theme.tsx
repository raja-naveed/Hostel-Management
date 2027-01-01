import { flushSync } from 'react-dom';
import { useTheme } from 'next-themes';
import { Check, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Theme = 'light' | 'dark';

/** Switches theme, revealing it from the clicked control where the browser supports view transitions. */
function useSwitchTheme() {
  const { resolvedTheme, setTheme } = useTheme();
  const theme: Theme = resolvedTheme === 'dark' ? 'dark' : 'light';
  const switchTo = (next: Theme, el: HTMLElement) => {
    if (next === theme) return;
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return setTheme(next);
    const r = el.getBoundingClientRect();
    document.documentElement.style.setProperty('--theme-x', `${r.left + r.width / 2}px`);
    document.documentElement.style.setProperty('--theme-y', `${r.top + r.height / 2}px`);
    document.startViewTransition(() => flushSync(() => setTheme(next)));
  };
  return { theme, switchTo };
}

export function ThemeToggle() {
  const { theme, switchTo } = useSwitchTheme();
  const dark = theme === 'dark';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <Button variant="ghost" size="icon" className="relative overflow-hidden" title={label} aria-label={label}
      onClick={(e) => switchTo(dark ? 'light' : 'dark', e.currentTarget)}>
      <Sun className={cn('transition-all duration-500', dark ? 'scale-100 rotate-0' : 'scale-0 -rotate-90')} />
      <Moon className={cn('absolute transition-all duration-500', dark ? 'scale-0 rotate-90' : 'scale-100 rotate-0')} />
    </Button>
  );
}

const PREVIEW: Record<Theme, { page: string; card: string; line: string }> = {
  light: { page: 'bg-[#f5f6f8]', card: 'bg-[#ffffff]', line: 'bg-[#d9dce3]' },
  dark: { page: 'bg-[#0f1115]', card: 'bg-[#1a1d23]', line: 'bg-[#3a3f4a]' },
};

/** Two preview tiles for the Settings page. */
export function ThemePicker() {
  const { theme, switchTo } = useSwitchTheme();
  return (
    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Theme">
      {(['light', 'dark'] as const).map((t) => {
        const p = PREVIEW[t], on = theme === t;
        return (
          <button key={t} type="button" role="radio" aria-checked={on} onClick={(e) => switchTo(t, e.currentTarget)}
            className={cn('group rounded-xl border-2 p-1.5 text-left transition hover:-translate-y-0.5', on ? 'border-blue-500 shadow-md' : 'border-border hover:border-muted-foreground/40')}>
            <div className={cn('flex h-16 gap-1.5 rounded-lg p-1.5', p.page)}>
              <div className={cn('w-4 rounded', p.card)} />
              <div className={cn('grid flex-1 content-start gap-1.5 rounded p-2', p.card)}>
                <i className={cn('h-1.5 w-2/3 rounded-full', p.line)} />
                <i className="h-1.5 w-1/3 rounded-full bg-[#3b82f6]" />
                <i className={cn('h-1.5 w-1/2 rounded-full', p.line)} />
              </div>
            </div>
            <div className="flex items-center justify-between px-1 pt-1.5 text-sm font-medium capitalize">
              {t}
              <Check className={cn('size-4 text-blue-600 transition-all', on ? 'scale-100 opacity-100' : 'scale-50 opacity-0')} />
            </div>
          </button>
        );
      })}
    </div>
  );
}
