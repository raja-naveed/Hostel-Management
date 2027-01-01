export const num = (n: unknown) => Math.round(Number(n) || 0).toLocaleString('en-PK');
export const pkr = (n: unknown) => 'PKR ' + num(n);
export const todayStr = () => new Date().toLocaleDateString('en-CA');
export const isoDate = (d: Date) => d.toLocaleDateString('en-CA');

export function fmtDate(d?: string | null, withTime = false) {
  if (!d) return '—';
  const dt = new Date(d.length === 10 ? d + 'T00:00:00' : d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export const monthName = (ym: string) => new Date(ym + '-01T00:00:00').toLocaleString('en-GB', { month: 'short' });
export const monthLong = (ym: string) => new Date(ym + '-01T00:00:00').toLocaleString('en-GB', { month: 'long', year: 'numeric' });

export const initials = (name?: string) =>
  String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export const hueOf = (name?: string) => 250 + ([...String(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 60);

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export const TYPE_LABEL: Record<string, string> = {
  rent: 'Monthly fee', security: 'Security deposit', mattress: 'Mattress', fine: 'Fine', other: 'Other',
  admin: 'Payment', claim: 'Claim approved', deposit: 'From deposit',
};
export const METHODS = ['Cash', 'Bank transfer', 'JazzCash', 'EasyPaisa', 'Card', 'Other'];
export const EXPENSE_CATS = ['Electricity', 'Gas', 'Water', 'Internet', 'Staff salaries', 'Groceries / mess', 'Vegetables', 'Chicken', 'Milk', 'Building rent',
  'Maintenance & repairs', 'Cleaning & laundry', 'Furniture & bedding', 'Taxes & fees', 'Other'];
