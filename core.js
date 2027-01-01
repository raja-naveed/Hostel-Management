import crypto from 'node:crypto';
import os from 'node:os';
import { all, get, run, tx } from './db.js';
import { sendWhatsApp, waConfigured, waLink } from './whatsapp.js';

export const PORT = Number(process.env.PORT) || 3000;
export const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
export const period = (d = today()) => d.slice(0, 7);
export const money = (n) => 'PKR ' + Math.round(Number(n) || 0).toLocaleString('en-PK');
export const newToken = () => crypto.randomBytes(12).toString('base64url');
export const int = (v) => Math.round(Number(v) || 0);
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10] || 'th');

export function setting(key, def = '') {
  const r = get('SELECT value FROM settings WHERE key=?', key);
  return r ? r.value : def;
}
export function setSetting(key, value) {
  run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, String(value));
}

export function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) return i.address;
  }
  return 'localhost';
}

/** Base URL used inside links/QR codes sent to members. Must be reachable from their phones. */
export const publicBase = () =>
  (setting('public_url') || process.env.PUBLIC_URL || `http://${lanIp()}:${PORT}`).replace(/\/+$/, '');

export const portalUrl = (m) => `${publicBase()}/portal?t=${m.token}`;
export const regUrl = (token) => `${publicBase()}/register?t=${token}`;

export const balanceOf = (memberId) =>
  get(
    `SELECT (SELECT COALESCE(SUM(amount),0) FROM charges WHERE member_id=?) -
            (SELECT COALESCE(SUM(amount),0) FROM payments WHERE member_id=?) AS b`,
    memberId, memberId,
  ).b;

export const hostelOf = (id) => get('SELECT * FROM hostels WHERE id=?', id);
export const memberOf = (id) => get('SELECT * FROM members WHERE id=?', id);

export function placeOf(m) {
  return m.slot_id
    ? get('SELECT r.number room, s.label slot, r.rent_per_slot FROM slots s JOIN rooms r ON r.id=s.room_id WHERE s.id=?', m.slot_id)
    : null;
}

// ---------- Message texts ----------
export const templates = {
  welcome: (m, h, place) =>
    `Assalam o Alaikum ${m.name}! Welcome to ${h.name}.\n` +
    (place ? `Room ${place.room}, ${place.slot}.\n` : '') +
    `Monthly fee: ${money(m.monthly_fee)} (${m.meal ? 'with meal' : 'without meal'}).\n` +
    `View your dues and submit payments here: ${portalUrl(m)}`,
  due: (m, h, bal) =>
    `Dear ${m.name}, your outstanding dues at ${h.name} are ${money(bal)}. ` +
    `Please pay by the ${ordinal(h.due_day)} of the month` +
    (h.late_fine > 0 ? ` to avoid a late fine of ${money(h.late_fine)}.` : '.') +
    `\nDetails & payment claim: ${portalUrl(m)}`,
  fine: (m, h, amount, bal, reason, deducted = 0, held = 0) =>
    `Dear ${m.name}, a fine of ${money(amount)} has been added to your account at ${h.name}` +
    (reason ? ` (${reason})` : '') + '.' +
    (deducted > 0 ? ` ${money(deducted)} has been deducted from your security deposit (remaining: ${money(held)}).` : '') +
    ` Total due now: ${money(Math.max(bal, 0))}.\n${portalUrl(m)}`,
  receipt: (m, h, amount, bal) =>
    `Payment received ✅\n${money(amount)} from ${m.name} at ${h.name}.\nRemaining balance: ${money(Math.max(bal, 0))}` +
    (bal < 0 ? ` (advance ${money(-bal)})` : '') + `. Thank you!`,
  deposit: (m, h, amount, held, bal) =>
    `Dear ${m.name}, ${money(amount)} has been deducted from your security deposit at ${h.name} against your dues. ` +
    `Deposit remaining: ${money(held)}. Balance due: ${money(Math.max(bal, 0))}.`,
  claimRejected: (m, h, c) =>
    `Dear ${m.name}, your payment claim of ${money(c.amount)} (${c.method || 'payment'}${c.reference ? ' ' + c.reference : ''}) ` +
    `could not be verified by ${h.name}. Please contact the hostel office.`,
  checkout: (m, h, refund) =>
    `Dear ${m.name}, your checkout from ${h.name} is complete.` +
    (refund > 0 ? ` Security deposit refund: ${money(refund)}.` : '') + ' Thank you for staying with us!',
  announcement: (h, body) => `📢 ${h ? h.name : 'Hostel'} notice\n${body}`,
};

// ---------- Outbox ----------
/** Adds a message to the outbox. It waits for admin approval unless auto-send is on. */
export function queueMessage({ hostel_id, member_id, phone, kind, body }) {
  if (!phone) return null;
  const { lastInsertRowid } = run(
    'INSERT INTO messages(hostel_id,member_id,phone,kind,body) VALUES(?,?,?,?,?)',
    hostel_id, member_id, phone, kind, body,
  );
  const id = Number(lastInsertRowid);
  if (setting('auto_send') === '1' && waConfigured()) sendMessageRow(id).catch(() => {});
  return id;
}

/**
 * Approves and sends one outbox message.
 * With the Cloud API configured it is delivered automatically; otherwise a wa.me link is returned
 * for the admin to open, and the message is marked as sent manually.
 */
export async function sendMessageRow(id) {
  const msg = get('SELECT * FROM messages WHERE id=?', id);
  if (!msg) throw new Error('Message not found');
  if (!waConfigured()) {
    run(`UPDATE messages SET status='sent', channel='manual', sent_at=?, error=NULL WHERE id=?`, new Date().toISOString(), id);
    return { mode: 'manual', link: waLink(msg.phone, msg.body) };
  }
  try {
    const waId = await sendWhatsApp(msg.phone, msg.body);
    run(`UPDATE messages SET status='sent', channel='api', wa_id=?, sent_at=?, error=NULL WHERE id=?`, waId, new Date().toISOString(), id);
    return { mode: 'api', wa_id: waId };
  } catch (e) {
    run(`UPDATE messages SET status='failed', channel='api', error=? WHERE id=?`, e.message, id);
    throw e;
  }
}

export function notifyMember(m, kind, body) {
  return queueMessage({ hostel_id: m.hostel_id, member_id: m.id, phone: m.phone, kind, body });
}

// ---------- Staff salaries ----------
export const SALARY_CATEGORY = 'Staff salaries';

/** Records a salary payment and, by default, the matching expense so profit reports include it. */
export function recordSalary(staff, { amount, month, method = 'Cash', date = today(), note = '', addExpense = true }) {
  return tx(() => {
    const expenseId = addExpense
      ? Number(run('INSERT INTO expenses(hostel_id,category,description,amount,date) VALUES(?,?,?,?,?)',
        staff.hostel_id, SALARY_CATEGORY, `Salary: ${staff.name} (${staff.role}) for ${month}`, amount, date).lastInsertRowid)
      : null;
    return Number(run('INSERT INTO salary_payments(staff_id,hostel_id,amount,month,method,date,note,expense_id) VALUES(?,?,?,?,?,?,?,?)',
      staff.id, staff.hostel_id, amount, month, method, date, note, expenseId).lastInsertRowid);
  });
}

// ---------- Member lifecycle ----------
/** Activates a member: opening charges (deposit, mattress, other, first month) + welcome message. */
export function activateMember(memberId, { welcome = true } = {}) {
  const m = memberOf(memberId);
  if (!m) throw new Error('Member not found');
  if (m.status === 'active') return m;
  if (!m.slot_id) throw new Error('Assign a room and bed first');
  const h = hostelOf(m.hostel_id);
  const d = m.join_date || today();
  tx(() => {
    run(`UPDATE members SET status='active', join_date=?, deposit_held=security_deposit WHERE id=?`, d, m.id);
    const add = (type, desc, amt, per = null) =>
      amt > 0 && run('INSERT INTO charges(member_id,hostel_id,type,description,amount,period,date) VALUES(?,?,?,?,?,?,?)', m.id, m.hostel_id, type, desc, amt, per, d);
    add('security', 'Security deposit (refundable)', m.security_deposit);
    add('mattress', 'Mattress charges', m.mattress);
    add('other', m.other_desc || 'Other charges', m.other_charges);
    add('rent', `Monthly fee ${period(d)}${m.meal ? '' : ' (without meal)'}`, m.monthly_fee, period(d));
  });
  const fresh = memberOf(m.id);
  if (welcome) notifyMember(fresh, 'welcome', templates.welcome(fresh, h, placeOf(fresh)));
  return fresh;
}

// ---------- Scheduled jobs ----------
/**
 * Runs every hour (and on demand):
 *  1. Creates this month's rent charge for each active member and queues a due reminder.
 *  2. After the hostel's due day, adds one late fine per month to members with unpaid dues and queues a fine message.
 */
export function runJobs() {
  const t = today();
  const per = period(t);
  const day = Number(t.slice(8));
  const out = { rent: 0, fines: 0 };
  for (const h of all('SELECT * FROM hostels')) {
    for (const m of all(`SELECT * FROM members WHERE hostel_id=? AND status='active'`, h.id)) {
      if (!get(`SELECT 1 x FROM charges WHERE member_id=? AND type='rent' AND period=?`, m.id, per)) {
        run('INSERT INTO charges(member_id,hostel_id,type,description,amount,period,date) VALUES(?,?,?,?,?,?,?)',
          m.id, h.id, 'rent', `Monthly fee ${per}${m.meal ? '' : ' (without meal)'}`, m.monthly_fee, per, `${per}-01`);
        out.rent++;
        const bal = balanceOf(m.id);
        if (bal > 0) notifyMember(m, 'due', templates.due(m, h, bal));
      }
      const dueDate = `${per}-${String(h.due_day).padStart(2, '0')}`;
      if (day > h.due_day && h.late_fine > 0 && (m.join_date || '') <= dueDate && balanceOf(m.id) > 0 &&
          !get(`SELECT 1 x FROM charges WHERE member_id=? AND type='fine' AND period=?`, m.id, per)) {
        run('INSERT INTO charges(member_id,hostel_id,type,description,amount,period,date) VALUES(?,?,?,?,?,?,?)',
          m.id, h.id, 'fine', `Late payment fine ${per}`, h.late_fine, per, t);
        out.fines++;
        notifyMember(m, 'fine', templates.fine(m, h, h.late_fine, balanceOf(m.id), `late payment after the ${ordinal(h.due_day)}`));
      }
    }
  }
  setSetting('last_jobs_run', new Date().toISOString());
  return out;
}
