import './env.js';
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { all, get, run, tx, BAL, newMemberCode } from './db.js';
import { createBackup, restoreBackup } from './backup.js';
import { waConfigured, normalizePhone } from './whatsapp.js';
import {
  PORT, today, period, int, newToken, setting, setSetting, publicBase, portalUrl, regUrl,
  balanceOf, hostelOf, memberOf, placeOf, templates, queueMessage, sendMessageRow, notifyMember,
  activateMember, runJobs, lanIp, recordSalary,
} from './core.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const parseJson = express.json({ limit: '1mb' });
// /api/restore has its own larger parser, which runs only after the login check.
app.use((req, res, next) => (req.path === '/api/restore' ? next() : parseJson(req, res, next)));
const clientDist = path.join(root, 'client', 'dist');
app.use(express.static(clientDist, { index: false }));

const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

const need = (cond, msg, status = 400) => {
  if (!cond) throw Object.assign(new Error(msg), { status });
};
const qr = (text) => QRCode.toDataURL(text, { margin: 1, width: 320, color: { dark: '#1a0b3d', light: '#ffffff' } });
/** Adds "AND <col> = ?" when a hostel is selected in the UI. */
const hf = (req, col = 'hostel_id') => (req.query.hostel_id ? [` AND ${col}=?`, [Number(req.query.hostel_id)]] : ['', []]);
const safeEq = (a, b) => {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

function memberFee(hostel, slotId, meal) {
  const r = slotId ? get('SELECT r.rent_per_slot FROM slots s JOIN rooms r ON r.id=s.room_id WHERE s.id=?', slotId) : null;
  return Math.max(0, (r?.rent_per_slot || 0) - (meal ? 0 : hostel.meal_deduction));
}

function assertSlotFree(slotId, hostelId, exceptMemberId = 0) {
  const s = get('SELECT s.id, r.hostel_id FROM slots s JOIN rooms r ON r.id=s.room_id WHERE s.id=?', slotId);
  need(s, 'Bed not found');
  need(s.hostel_id === Number(hostelId), 'That bed belongs to another hostel');
  need(!get(`SELECT 1 x FROM members WHERE slot_id=? AND status IN ('active','pending') AND id<>?`, slotId, exceptMemberId),
    'That bed is already taken — please choose another one');
}

function memberCode(input, exceptId = 0) {
  const code = String(input ?? '').trim();
  if (!code) return newMemberCode();
  need(code.length <= 20, 'Member ID must be 20 characters or fewer');
  need(!get('SELECT 1 x FROM members WHERE member_code=? COLLATE NOCASE AND id<>?', code, exceptId), `Member ID ${code} is already in use`);
  return code;
}

const MEMBER_SELECT = `SELECT m.*, h.name hostel, r.number room, r.id room_id, s.label slot, ${BAL} balance
  FROM members m JOIN hostels h ON h.id=m.hostel_id
  LEFT JOIN slots s ON s.id=m.slot_id LEFT JOIN rooms r ON r.id=s.room_id`;

// =====================================================================
// Public endpoints (registration link / QR, member portal, WhatsApp webhook)
// =====================================================================
function freeRooms(hostelId) {
  const rooms = all('SELECT id, number, floor, rent_per_slot FROM rooms WHERE hostel_id=? ORDER BY CAST(number AS INTEGER), number', hostelId);
  const slots = all(
    `SELECT s.id, s.room_id, s.label, EXISTS(SELECT 1 FROM members m WHERE m.slot_id=s.id AND m.status IN ('active','pending')) taken
     FROM slots s JOIN rooms r ON r.id=s.room_id WHERE r.hostel_id=? ORDER BY s.id`, hostelId);
  return rooms.map((r) => ({ ...r, slots: slots.filter((s) => s.room_id === r.id) }));
}

app.get('/api/public/reg/:token', (req, res) => {
  const link = get('SELECT * FROM reg_links WHERE token=? AND active=1', req.params.token);
  need(link, 'This registration link is invalid or has expired', 404);
  const h = hostelOf(link.hostel_id);
  res.json({
    hostel: { name: h.name, address: h.address, phone: h.phone, meal_deduction: h.meal_deduction, default_deposit: h.default_deposit, default_mattress: h.default_mattress },
    rooms: freeRooms(h.id),
  });
});

app.post('/api/public/reg/:token', (req, res) => {
  const link = get('SELECT * FROM reg_links WHERE token=? AND active=1', req.params.token);
  need(link, 'This registration link is invalid or has expired', 404);
  const b = req.body;
  need(String(b.name || '').trim(), 'Please enter your full name');
  need(normalizePhone(b.phone).length >= 11, 'Please enter a valid WhatsApp number');
  need(b.slot_id, 'Please select a room and bed');
  const h = hostelOf(link.hostel_id);
  const meal = b.meal === false || b.meal === 'false' || b.meal === '0' ? 0 : 1;
  const id = tx(() => {
    assertSlotFree(Number(b.slot_id), h.id);
    return Number(run(
      `INSERT INTO members(hostel_id,slot_id,name,father_name,cnic,phone,guardian_phone,email,address,institute,meal,monthly_fee,security_deposit,mattress,status,source,token,member_code)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending','link',?,?)`,
      h.id, Number(b.slot_id), b.name.trim(), b.father_name, b.cnic, b.phone, b.guardian_phone, b.email, b.address, b.institute,
      meal, memberFee(h, Number(b.slot_id), meal), h.default_deposit, h.default_mattress, newToken(), newMemberCode(),
    ).lastInsertRowid);
  });
  res.json({ ok: true, id });
});

app.get('/api/public/member/:token', (req, res) => {
  const m = get(`${MEMBER_SELECT} WHERE m.token=?`, req.params.token);
  need(m && m.status !== 'rejected', 'Member not found', 404);
  const h = hostelOf(m.hostel_id);
  res.json({
    member: { name: m.name, hostel: m.hostel, room: m.room, slot: m.slot, meal: m.meal, monthly_fee: m.monthly_fee, balance: m.balance, deposit_held: m.deposit_held, status: m.status, join_date: m.join_date },
    hostel: { name: h.name, phone: h.phone, payment_info: h.payment_info, due_day: h.due_day, late_fine: h.late_fine },
    charges: all('SELECT type, description, amount, date FROM charges WHERE member_id=? ORDER BY date DESC, id DESC LIMIT 30', m.id),
    payments: all('SELECT amount, method, reference, source, date FROM payments WHERE member_id=? ORDER BY date DESC, id DESC LIMIT 30', m.id),
    claims: all('SELECT amount, method, reference, status, created_at FROM claims WHERE member_id=? ORDER BY id DESC LIMIT 10', m.id),
  });
});

app.post('/api/public/member/:token/claim', (req, res) => {
  const m = get('SELECT * FROM members WHERE token=? AND status=?', req.params.token, 'active');
  need(m, 'Only active members can submit payment claims', 404);
  const amount = int(req.body.amount);
  need(amount > 0, 'Enter the amount you paid');
  need(get(`SELECT COUNT(*) n FROM claims WHERE member_id=? AND status='pending'`, m.id).n < 5, 'You already have several claims waiting for approval');
  run('INSERT INTO claims(member_id,hostel_id,amount,method,reference,note) VALUES(?,?,?,?,?,?)',
    m.id, m.hostel_id, amount, String(req.body.method || '').slice(0, 40), String(req.body.reference || '').slice(0, 80), String(req.body.note || '').slice(0, 300));
  res.json({ ok: true });
});

// WhatsApp webhook: verification + incoming messages + delivery status updates
app.get('/webhook', (req, res) => {
  if (req.query['hub.mode'] === 'subscribe' && process.env.WA_VERIFY_TOKEN && req.query['hub.verify_token'] === process.env.WA_VERIFY_TOKEN) {
    return res.status(200).send(req.query['hub.challenge']);
  }
  res.sendStatus(403);
});

app.post('/webhook', (req, res) => {
  res.sendStatus(200); // acknowledge quickly; Meta retries otherwise
  try {
    for (const entry of req.body?.entry || []) {
      for (const change of entry.changes || []) {
        const v = change.value || {};
        for (const st of v.statuses || []) {
          const map = { sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed' };
          if (map[st.status]) run('UPDATE messages SET status=?, error=COALESCE(?,error) WHERE wa_id=?', map[st.status], st.errors?.[0]?.title || null, st.id);
        }
        for (const msg of v.messages || []) {
          const phone = msg.from;
          const text = msg.text?.body || msg.button?.text || `[${msg.type}]`;
          const name = v.contacts?.find((c) => c.wa_id === phone)?.profile?.name;
          const m = all(`SELECT * FROM members WHERE status='active'`).find((x) => normalizePhone(x.phone) === phone);
          run('INSERT INTO incoming(phone,name,body,member_id) VALUES(?,?,?,?)', phone, name, text, m?.id);
          // Auto-reply: member asks for balance / dues (free inside the 24h service window)
          if (m && /\b(balance|dues?|fee|bill)\b/i.test(text)) {
            const h = hostelOf(m.hostel_id);
            const id = queueMessage({ hostel_id: m.hostel_id, member_id: m.id, phone: m.phone, kind: 'due', body: templates.due(m, h, Math.max(balanceOf(m.id), 0)) });
            if (id && setting('auto_send') !== '1') sendMessageRow(id).catch(() => {});
          }
        }
      }
    }
  } catch (e) {
    console.error('Webhook error', e);
  }
});

// =====================================================================
// Auth
// =====================================================================
app.post('/api/login', (req, res) => {
  need(ADMIN_PASSWORD, 'Set ADMIN_PASSWORD in the .env file first', 500);
  need(safeEq(req.body.username, ADMIN_USER) && safeEq(req.body.password, ADMIN_PASSWORD), 'Wrong username or password', 401);
  const token = crypto.randomBytes(24).toString('hex');
  run('INSERT INTO sessions(token) VALUES(?)', token);
  res.json({ token, user: ADMIN_USER });
});

app.use('/api', (req, res, next) => {
  const t = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t || !get('SELECT 1 x FROM sessions WHERE token=?', t)) return res.status(401).json({ error: 'Please sign in' });
  req.sessionToken = t;
  next();
});

app.post('/api/logout', (req, res) => {
  run('DELETE FROM sessions WHERE token=?', req.sessionToken);
  res.json({ ok: true });
});

// =====================================================================
// Hostels
// =====================================================================
const HOSTEL_FIELDS = ['name', 'address', 'phone', 'due_day', 'late_fine', 'meal_deduction', 'default_deposit', 'default_mattress', 'payment_info'];
const hostelVals = (b) => {
  need(String(b.name || '').trim(), 'Hostel name is required');
  const due = int(b.due_day) || 10;
  need(due >= 1 && due <= 28, 'Due day must be between 1 and 28');
  return [b.name.trim(), b.address, b.phone, due, int(b.late_fine), int(b.meal_deduction), int(b.default_deposit), int(b.default_mattress), b.payment_info];
};

app.get('/api/hostels', (req, res) => {
  res.json(all(`SELECT h.*,
    (SELECT COUNT(*) FROM rooms r WHERE r.hostel_id=h.id) rooms,
    (SELECT COUNT(*) FROM slots s JOIN rooms r ON r.id=s.room_id WHERE r.hostel_id=h.id) slots,
    (SELECT COUNT(*) FROM members m WHERE m.hostel_id=h.id AND m.status='active') members,
    (SELECT COALESCE(SUM(b),0) FROM (SELECT ${BAL} b FROM members m WHERE m.hostel_id=h.id AND m.status='active') WHERE b>0) dues
    FROM hostels h ORDER BY h.id`));
});
app.post('/api/hostels', (req, res) => {
  const r = run(`INSERT INTO hostels(${HOSTEL_FIELDS}) VALUES(${HOSTEL_FIELDS.map(() => '?')})`, ...hostelVals(req.body));
  res.json({ id: Number(r.lastInsertRowid) });
});
app.put('/api/hostels/:id', (req, res) => {
  run(`UPDATE hostels SET ${HOSTEL_FIELDS.map((f) => f + '=?')} WHERE id=?`, ...hostelVals(req.body), req.params.id);
  res.json({ ok: true });
});
app.delete('/api/hostels/:id', (req, res) => {
  need(!get('SELECT 1 x FROM members WHERE hostel_id=?', req.params.id), 'This hostel has members. Remove them first.');
  run('DELETE FROM hostels WHERE id=?', req.params.id);
  res.json({ ok: true });
});

// =====================================================================
// Rooms & beds
// =====================================================================
app.get('/api/rooms', (req, res) => {
  const [f, p] = hf(req, 'r.hostel_id');
  const rooms = all(`SELECT r.*, h.name hostel FROM rooms r JOIN hostels h ON h.id=r.hostel_id WHERE 1=1 ${f}
    ORDER BY h.id, CAST(r.number AS INTEGER), r.number`, ...p);
  const slots = all(`SELECT s.*, m.id member_id, m.name member_name, m.status member_status, m.meal member_meal
    FROM slots s LEFT JOIN members m ON m.slot_id=s.id AND m.status IN ('active','pending') ORDER BY s.id`);
  res.json(rooms.map((r) => ({ ...r, slots: slots.filter((s) => s.room_id === r.id) })));
});

app.post('/api/rooms', (req, res) => {
  const b = req.body;
  need(hostelOf(b.hostel_id), 'Choose a hostel');
  need(String(b.number || '').trim(), 'Room number is required');
  const n = int(b.slots);
  need(n >= 1 && n <= 20, 'Beds must be between 1 and 20');
  need(!get('SELECT 1 x FROM rooms WHERE hostel_id=? AND number=?', b.hostel_id, b.number.trim()), 'That room number already exists');
  const id = tx(() => {
    const id = Number(run('INSERT INTO rooms(hostel_id,number,floor,rent_per_slot,notes) VALUES(?,?,?,?,?)',
      b.hostel_id, b.number.trim(), b.floor, int(b.rent_per_slot), b.notes).lastInsertRowid);
    for (let i = 1; i <= n; i++) run('INSERT INTO slots(room_id,label) VALUES(?,?)', id, `Bed ${i}`);
    return id;
  });
  res.json({ id });
});

app.put('/api/rooms/:id', (req, res) => {
  const b = req.body;
  const room = get('SELECT * FROM rooms WHERE id=?', req.params.id);
  need(room, 'Room not found');
  const want = int(b.slots);
  need(want >= 1 && want <= 20, 'Beds must be between 1 and 20');
  tx(() => {
    run('UPDATE rooms SET number=?, floor=?, rent_per_slot=?, notes=? WHERE id=?', String(b.number).trim(), b.floor, int(b.rent_per_slot), b.notes, room.id);
    const slots = all(`SELECT s.id, s.label, EXISTS(SELECT 1 FROM members m WHERE m.slot_id=s.id AND m.status IN ('active','pending')) taken
      FROM slots s WHERE room_id=? ORDER BY id`, room.id);
    if (want > slots.length) {
      const used = new Set(slots.map((s) => s.label));
      let i = 1;
      for (let k = slots.length; k < want; k++) {
        while (used.has(`Bed ${i}`)) i++;
        used.add(`Bed ${i}`);
        run('INSERT INTO slots(room_id,label) VALUES(?,?)', room.id, `Bed ${i}`);
      }
    } else if (want < slots.length) {
      const free = slots.filter((s) => !s.taken).reverse();
      need(free.length >= slots.length - want, 'Not enough empty beds to remove. Move members out first.');
      for (const s of free.slice(0, slots.length - want)) {
        run('UPDATE members SET slot_id=NULL WHERE slot_id=?', s.id);
        run('DELETE FROM slots WHERE id=?', s.id);
      }
    }
  });
  res.json({ ok: true });
});

app.delete('/api/rooms/:id', (req, res) => {
  need(!get(`SELECT 1 x FROM members m JOIN slots s ON s.id=m.slot_id WHERE s.room_id=? AND m.status IN ('active','pending')`, req.params.id),
    'Room has members. Move them out first.');
  run('UPDATE members SET slot_id=NULL WHERE slot_id IN (SELECT id FROM slots WHERE room_id=?)', req.params.id);
  run('DELETE FROM rooms WHERE id=?', req.params.id);
  res.json({ ok: true });
});

// =====================================================================
// Members
// =====================================================================
app.get('/api/members', (req, res) => {
  const [f, p] = hf(req, 'm.hostel_id');
  let where = `WHERE 1=1 ${f}`;
  const params = [...p];
  if (req.query.status) { where += ' AND m.status=?'; params.push(req.query.status); }
  if (req.query.q) {
    where += ' AND (m.name LIKE ? OR m.phone LIKE ? OR m.cnic LIKE ? OR r.number LIKE ? OR m.member_code LIKE ?)';
    const like = `%${req.query.q}%`;
    params.push(like, like, like, like, like);
  }
  res.json(all(`${MEMBER_SELECT} ${where} ORDER BY m.status='pending' DESC, m.name COLLATE NOCASE`, ...params));
});

app.get('/api/members/:id', async (req, res) => {
  const m = get(`${MEMBER_SELECT} WHERE m.id=?`, req.params.id);
  need(m, 'Member not found', 404);
  const url = portalUrl(m);
  res.json({
    member: m,
    hostel: hostelOf(m.hostel_id),
    charges: all('SELECT * FROM charges WHERE member_id=? ORDER BY date, id', m.id),
    payments: all('SELECT * FROM payments WHERE member_id=? ORDER BY date, id', m.id),
    claims: all('SELECT * FROM claims WHERE member_id=? ORDER BY id DESC', m.id),
    messages: all('SELECT * FROM messages WHERE member_id=? ORDER BY id DESC LIMIT 50', m.id),
    portal: { url, qr: await qr(url) },
  });
});

const MEMBER_FIELDS = ['name', 'father_name', 'cnic', 'phone', 'guardian_phone', 'email', 'address', 'institute', 'notes'];

app.post('/api/members', (req, res) => {
  const b = req.body;
  const h = hostelOf(b.hostel_id);
  need(h, 'Choose a hostel');
  need(String(b.name || '').trim(), 'Name is required');
  need(normalizePhone(b.phone).length >= 11, 'Enter a valid WhatsApp number, e.g. 03001234567');
  need(b.slot_id, 'Select a room and bed');
  const meal = b.meal ? 1 : 0;
  const fee = b.monthly_fee !== '' && b.monthly_fee != null ? int(b.monthly_fee) : memberFee(h, Number(b.slot_id), meal);
  const id = tx(() => {
    assertSlotFree(Number(b.slot_id), h.id);
    return Number(run(
      `INSERT INTO members(hostel_id,slot_id,${MEMBER_FIELDS},meal,monthly_fee,security_deposit,mattress,other_charges,other_desc,join_date,status,source,token,member_code)
       VALUES(?,?,${MEMBER_FIELDS.map(() => '?')},?,?,?,?,?,?,?,'pending','admin',?,?)`,
      h.id, Number(b.slot_id), ...MEMBER_FIELDS.map((k) => (k === 'name' ? b.name.trim() : b[k])),
      meal, fee, int(b.security_deposit), int(b.mattress), int(b.other_charges), b.other_desc, b.join_date || today(), newToken(), memberCode(b.member_code),
    ).lastInsertRowid);
  });
  activateMember(id, { welcome: b.send_welcome !== false });
  res.json({ id });
});

app.put('/api/members/:id', (req, res) => {
  const b = req.body;
  const m = memberOf(req.params.id);
  need(m, 'Member not found');
  need(String(b.name || '').trim(), 'Name is required');
  need(normalizePhone(b.phone).length >= 11, 'Enter a valid WhatsApp number');
  const meal = b.meal ? 1 : 0;
  const slotId = b.slot_id ? Number(b.slot_id) : m.slot_id;
  if (slotId !== m.slot_id) assertSlotFree(slotId, m.hostel_id, m.id);
  const h = hostelOf(m.hostel_id);
  const fee = b.monthly_fee !== '' && b.monthly_fee != null ? int(b.monthly_fee) : memberFee(h, slotId, meal);
  const code = String(b.member_code ?? '').trim() ? memberCode(b.member_code, m.id) : m.member_code;
  run(`UPDATE members SET ${MEMBER_FIELDS.map((f) => f + '=?')}, meal=?, monthly_fee=?, slot_id=?, security_deposit=?, mattress=?, join_date=?, member_code=? WHERE id=?`,
    ...MEMBER_FIELDS.map((k) => (k === 'name' ? b.name.trim() : b[k])), meal, fee, slotId,
    m.status === 'pending' ? int(b.security_deposit) : m.security_deposit,
    m.status === 'pending' ? int(b.mattress) : m.mattress, b.join_date || m.join_date, code, m.id);
  res.json({ ok: true });
});

app.post('/api/members/:id/approve', (req, res) => {
  const m = memberOf(req.params.id);
  need(m && m.status === 'pending', 'Only pending registrations can be approved');
  activateMember(m.id, { welcome: req.body.send_welcome !== false });
  res.json({ ok: true });
});

app.post('/api/members/:id/reject', (req, res) => {
  const m = memberOf(req.params.id);
  need(m && m.status === 'pending', 'Only pending registrations can be rejected');
  run(`UPDATE members SET status='rejected', slot_id=NULL WHERE id=?`, m.id);
  res.json({ ok: true });
});

app.post('/api/members/:id/checkout', (req, res) => {
  const m = memberOf(req.params.id);
  need(m && m.status === 'active', 'Member is not active');
  const h = hostelOf(m.hostel_id);
  let refund = 0;
  tx(() => {
    const bal = balanceOf(m.id);
    let held = m.deposit_held;
    if (bal > 0 && held > 0) {
      const cut = Math.min(bal, held);
      run(`INSERT INTO payments(member_id,hostel_id,amount,method,source,note,date) VALUES(?,?,?,?,'deposit',?,?)`,
        m.id, m.hostel_id, cut, 'Security deposit', 'Adjusted at checkout', today());
      held -= cut;
    }
    refund = held;
    run(`UPDATE members SET status='left', leave_date=?, slot_id=NULL, deposit_held=0, deposit_refunded=? WHERE id=?`,
      req.body.leave_date || today(), refund, m.id);
  });
  if (req.body.notify !== false) notifyMember(m, 'custom', templates.checkout(m, h, refund));
  res.json({ ok: true, refund, balance: balanceOf(m.id) });
});

app.post('/api/members/:id/deduct-deposit', (req, res) => {
  const m = memberOf(req.params.id);
  need(m, 'Member not found');
  const amount = int(req.body.amount);
  need(amount > 0, 'Enter an amount');
  need(amount <= m.deposit_held, `Only ${m.deposit_held} is held as deposit`);
  tx(() => {
    run(`INSERT INTO payments(member_id,hostel_id,amount,method,source,note,date) VALUES(?,?,?,?,'deposit',?,?)`,
      m.id, m.hostel_id, amount, 'Security deposit', req.body.note || 'Deducted from security deposit', today());
    run('UPDATE members SET deposit_held=deposit_held-? WHERE id=?', amount, m.id);
  });
  if (req.body.notify !== false) {
    notifyMember(m, 'deposit', templates.deposit(m, hostelOf(m.hostel_id), amount, m.deposit_held - amount, balanceOf(m.id)));
  }
  res.json({ ok: true });
});

// Payments count towards the security deposit first, because it is the opening charge.
// `uncollected` is what is still unpaid of it; `shortfall` is what deductions have used up.
function depositStatus(m) {
  const { billed, paid } = get(`SELECT
    (SELECT COALESCE(SUM(amount),0) FROM charges WHERE member_id=? AND type='security') billed,
    (SELECT COALESCE(SUM(amount),0) FROM payments WHERE member_id=? AND source<>'deposit') paid`, m.id, m.id);
  const uncollected = Math.max(0, Math.min(billed - paid, balanceOf(m.id)));
  const shortfall = Math.max(0, m.security_deposit - m.deposit_held);
  return { uncollected, shortfall, collectible: uncollected + shortfall };
}

app.get('/api/deposits', (req, res) => {
  const [f, p] = hf(req, 'm.hostel_id');
  res.json(all(`${MEMBER_SELECT} WHERE m.status='active' ${f} ORDER BY m.name COLLATE NOCASE`, ...p)
    .map((m) => ({ ...m, ...depositStatus(m) })));
});

app.post('/api/members/:id/deposit-payment', (req, res) => {
  const m = memberOf(req.params.id);
  need(m && m.status === 'active', 'Member is not active');
  const amount = int(req.body.amount);
  need(amount > 0, 'Enter an amount');
  const { uncollected, collectible } = depositStatus(m);
  need(collectible > 0, 'The deposit is already fully collected');
  need(amount <= collectible, `Only ${collectible} of the deposit is still to be collected`);
  const date = req.body.date || today();
  tx(() => {
    // Anything beyond the unpaid opening charge replaces money that was deducted, so bill it and hold it again.
    const topUp = Math.max(0, amount - uncollected);
    if (topUp) {
      run(`INSERT INTO charges(member_id,hostel_id,type,description,amount,date) VALUES(?,?,'security','Security deposit top-up',?,?)`,
        m.id, m.hostel_id, topUp, date);
      run('UPDATE members SET deposit_held=deposit_held+? WHERE id=?', topUp, m.id);
    }
    recordPayment(m, { amount, method: req.body.method || 'Cash', note: 'Security deposit', date });
  });
  if (req.body.notify !== false) notifyMember(m, 'receipt', templates.receipt(m, hostelOf(m.hostel_id), amount, balanceOf(m.id)));
  res.json({ ok: true });
});

app.post('/api/members/:id/mark-paid', (req, res) => {
  const m = memberOf(req.params.id);
  need(m && ['active', 'left'].includes(m.status), 'Only current or former members can be marked paid');
  const amount = balanceOf(m.id);
  need(amount > 0, 'Nothing to pay. The balance is already zero.', 409);
  need(req.body.expected == null || int(req.body.expected) === amount, 'The balance has changed. Check the new amount and try again.', 409);
  recordPayment(m, { amount, method: req.body.method || 'Cash', note: 'Marked paid' });
  if (req.body.notify !== false) notifyMember(m, 'receipt', templates.receipt(m, hostelOf(m.hostel_id), amount, 0));
  res.json({ ok: true, amount });
});

app.post('/api/members/:id/remind', (req, res) => {
  const m = memberOf(req.params.id);
  need(m, 'Member not found');
  const bal = balanceOf(m.id);
  need(bal > 0, 'This member has no dues');
  res.json({ id: notifyMember(m, 'due', templates.due(m, hostelOf(m.hostel_id), bal)) });
});

app.post('/api/members/:id/message', (req, res) => {
  const m = memberOf(req.params.id);
  need(m, 'Member not found');
  need(String(req.body.body || '').trim(), 'Write a message');
  const to = req.body.to === 'guardian' ? m.guardian_phone : m.phone;
  need(to, 'No phone number on file');
  res.json({ id: queueMessage({ hostel_id: m.hostel_id, member_id: m.id, phone: to, kind: 'custom', body: req.body.body.trim() }) });
});

// =====================================================================
// Charges, fines, payments, dues, claims
// =====================================================================
app.get('/api/fines', (req, res) => {
  const [f, p] = hf(req, 'c.hostel_id');
  res.json(all(`SELECT c.*, m.name member, m.member_code, m.status member_status, h.name hostel, r.number room, s.label slot,
      (SELECT COALESCE(SUM(amount),0) FROM payments x WHERE x.charge_id=c.id) deducted
    FROM charges c JOIN members m ON m.id=c.member_id JOIN hostels h ON h.id=c.hostel_id
    LEFT JOIN slots s ON s.id=m.slot_id LEFT JOIN rooms r ON r.id=s.room_id
    WHERE c.type='fine' ${f} ORDER BY c.date DESC, c.id DESC`, ...p));
});

// A fine entered by the admin is paid from the security deposit as far as the deposit goes.
// Automatic late fines (runJobs) do not touch the deposit.
app.post('/api/charges', (req, res) => {
  const b = req.body;
  const m = memberOf(b.member_id);
  need(m, 'Member not found');
  const amount = int(b.amount);
  need(amount > 0, 'Enter an amount');
  need(['fine', 'other', 'mattress', 'rent'].includes(b.type), 'Invalid charge type');
  const date = b.date || today();
  let deducted = 0;
  tx(() => {
    const chargeId = Number(run('INSERT INTO charges(member_id,hostel_id,type,description,amount,date) VALUES(?,?,?,?,?,?)',
      m.id, m.hostel_id, b.type, b.description || (b.type === 'fine' ? 'Fine' : 'Charge'), amount, date).lastInsertRowid);
    if (b.type !== 'fine') return;
    deducted = Math.max(0, Math.min(amount, m.deposit_held));
    if (!deducted) return;
    run(`INSERT INTO payments(member_id,hostel_id,amount,method,source,note,date,charge_id) VALUES(?,?,?,'Security deposit','deposit',?,?,?)`,
      m.id, m.hostel_id, deducted, b.description ? `Deducted for fine: ${b.description}` : 'Deducted for fine', date, chargeId);
    run('UPDATE members SET deposit_held=deposit_held-? WHERE id=?', deducted, m.id);
  });
  const held = memberOf(m.id).deposit_held;
  if (b.type === 'fine' && b.notify !== false) {
    notifyMember(m, 'fine', templates.fine(m, hostelOf(m.hostel_id), amount, balanceOf(m.id), b.description, deducted, held));
  }
  res.json({ ok: true, deducted, deposit_held: held, balance: balanceOf(m.id) });
});

app.delete('/api/charges/:id', (req, res) => {
  const c = get('SELECT * FROM charges WHERE id=?', req.params.id);
  if (c) tx(() => {
    // Removing a fine gives back the deposit it used. After checkout the payment stays, as credit owed to the member.
    if (memberOf(c.member_id)?.status === 'active') {
      for (const p of all('SELECT id, amount FROM payments WHERE charge_id=?', c.id)) {
        run('UPDATE members SET deposit_held=deposit_held+? WHERE id=?', p.amount, c.member_id);
        run('DELETE FROM payments WHERE id=?', p.id);
      }
    }
    // SQLite can reuse the id of a deleted charge, so no payment may keep pointing at it.
    run('UPDATE payments SET charge_id=NULL WHERE charge_id=?', c.id);
    run('DELETE FROM charges WHERE id=?', c.id);
  });
  res.json({ ok: true });
});

function recordPayment(m, { amount, method, reference, note, date, source = 'admin' }) {
  run('INSERT INTO payments(member_id,hostel_id,amount,method,reference,source,note,date) VALUES(?,?,?,?,?,?,?,?)',
    m.id, m.hostel_id, amount, method, reference, source, note, date || today());
}

app.get('/api/payments', (req, res) => {
  const [f, p] = hf(req, 'p.hostel_id');
  res.json(all(`SELECT p.*, m.name member, h.name hostel FROM payments p JOIN members m ON m.id=p.member_id JOIN hostels h ON h.id=p.hostel_id
    WHERE 1=1 ${f} ORDER BY p.date DESC, p.id DESC LIMIT 300`, ...p));
});

app.post('/api/payments', (req, res) => {
  const b = req.body;
  const m = memberOf(b.member_id);
  need(m, 'Member not found');
  const amount = int(b.amount);
  need(amount > 0, 'Enter an amount');
  recordPayment(m, { ...b, amount });
  if (b.notify !== false) notifyMember(m, 'receipt', templates.receipt(m, hostelOf(m.hostel_id), amount, balanceOf(m.id)));
  res.json({ ok: true, balance: balanceOf(m.id) });
});

app.delete('/api/payments/:id', (req, res) => {
  const p = get('SELECT * FROM payments WHERE id=?', req.params.id);
  need(p, 'Payment not found');
  tx(() => {
    if (p.source === 'deposit') run('UPDATE members SET deposit_held=deposit_held+? WHERE id=?', p.amount, p.member_id);
    run('DELETE FROM payments WHERE id=?', p.id);
  });
  res.json({ ok: true });
});

app.get('/api/dues', (req, res) => {
  const [f, p] = hf(req, 'm.hostel_id');
  res.json(all(`SELECT * FROM (${MEMBER_SELECT} WHERE m.status='active' ${f}) x WHERE balance>0 ORDER BY balance DESC`, ...p)
    .map((m) => ({ ...m, last_payment: get('SELECT date, amount FROM payments WHERE member_id=? ORDER BY date DESC, id DESC LIMIT 1', m.id) })));
});

app.post('/api/dues/remind-all', (req, res) => {
  const [f, p] = hf({ query: req.body }, 'm.hostel_id');
  const list = all(`SELECT * FROM (${MEMBER_SELECT} WHERE m.status='active' ${f}) x WHERE balance>0`, ...p);
  for (const m of list) notifyMember(m, 'due', templates.due(m, hostelOf(m.hostel_id), m.balance));
  res.json({ count: list.length });
});

app.get('/api/claims', (req, res) => {
  const [f, p] = hf(req, 'c.hostel_id');
  const status = req.query.status || 'pending';
  res.json(all(`SELECT c.*, m.name member, m.phone, h.name hostel, r.number room, ${BAL} balance
    FROM claims c JOIN members m ON m.id=c.member_id JOIN hostels h ON h.id=c.hostel_id
    LEFT JOIN slots s ON s.id=m.slot_id LEFT JOIN rooms r ON r.id=s.room_id
    WHERE c.status=? ${f} ORDER BY c.id DESC LIMIT 200`, status, ...p));
});

app.post('/api/claims/:id/approve', (req, res) => {
  const c = get('SELECT * FROM claims WHERE id=?', req.params.id);
  need(c && c.status === 'pending', 'Claim is not pending');
  const m = memberOf(c.member_id);
  const amount = int(req.body.amount) || c.amount;
  tx(() => {
    recordPayment(m, { amount, method: c.method, reference: c.reference, note: 'Payment claim approved', source: 'claim' });
    run(`UPDATE claims SET status='approved', amount=?, decided_at=? WHERE id=?`, amount, new Date().toISOString(), c.id);
  });
  if (req.body.notify !== false) notifyMember(m, 'receipt', templates.receipt(m, hostelOf(m.hostel_id), amount, balanceOf(m.id)));
  res.json({ ok: true });
});

app.post('/api/claims/:id/reject', (req, res) => {
  const c = get('SELECT * FROM claims WHERE id=?', req.params.id);
  need(c && c.status === 'pending', 'Claim is not pending');
  run(`UPDATE claims SET status='rejected', decided_at=? WHERE id=?`, new Date().toISOString(), c.id);
  const m = memberOf(c.member_id);
  if (req.body.notify !== false) notifyMember(m, 'claim', templates.claimRejected(m, hostelOf(m.hostel_id), c));
  res.json({ ok: true });
});

// =====================================================================
// WhatsApp outbox, announcements, inbox
// =====================================================================
app.get('/api/messages', (req, res) => {
  const [f, p] = hf(req, 'x.hostel_id');
  const statuses = { pending: `('pending','failed')`, history: `('sent','delivered','read','skipped')` }[req.query.status] || `('pending','failed','sent','delivered','read','skipped')`;
  res.json(all(`SELECT x.*, m.name member, h.name hostel FROM messages x LEFT JOIN members m ON m.id=x.member_id LEFT JOIN hostels h ON h.id=x.hostel_id
    WHERE x.status IN ${statuses} ${f} ORDER BY x.id DESC LIMIT 400`, ...p));
});

app.post('/api/messages/:id/send', async (req, res) => {
  res.json(await sendMessageRow(Number(req.params.id)));
});

app.post('/api/messages/send-pending', async (req, res) => {
  need(waConfigured(), 'Connect the WhatsApp Cloud API to send in bulk. Without it, send messages one by one.');
  const [f, p] = hf({ query: req.body }, 'hostel_id');
  const ids = all(`SELECT id FROM messages WHERE status='pending' ${f} ORDER BY id`, ...p).map((r) => r.id);
  let sent = 0, failed = 0;
  for (const id of ids) {
    try { await sendMessageRow(id); sent++; } catch { failed++; }
  }
  res.json({ sent, failed });
});

app.post('/api/messages/:id/skip', (req, res) => {
  run(`UPDATE messages SET status='skipped' WHERE id=?`, req.params.id);
  res.json({ ok: true });
});

app.put('/api/messages/:id', (req, res) => {
  need(String(req.body.body || '').trim(), 'Message is empty');
  run(`UPDATE messages SET body=? WHERE id=? AND status IN ('pending','failed')`, req.body.body.trim(), req.params.id);
  res.json({ ok: true });
});

app.post('/api/announcements', async (req, res) => {
  const b = req.body;
  need(String(b.body || '').trim(), 'Write the announcement');
  const hostelIds = b.hostel_id ? [Number(b.hostel_id)] : all('SELECT id FROM hostels').map((h) => h.id);
  const ids = [];
  for (const hid of hostelIds) {
    const h = hostelOf(hid);
    for (const m of all(`SELECT * FROM members WHERE hostel_id=? AND status='active'`, hid)) {
      const phones = [m.phone];
      if (b.include_guardians && m.guardian_phone) phones.push(m.guardian_phone);
      for (const phone of phones) {
        ids.push(queueMessage({ hostel_id: hid, member_id: m.id, phone, kind: 'announcement', body: templates.announcement(h, b.body.trim()) }));
      }
    }
  }
  let sent = 0;
  if (b.send_now && waConfigured()) {
    for (const id of ids) { try { await sendMessageRow(id); sent++; } catch { /* stays failed in outbox */ } }
  }
  res.json({ queued: ids.length, sent });
});

app.get('/api/incoming', (req, res) => {
  res.json(all(`SELECT i.*, m.name member FROM incoming i LEFT JOIN members m ON m.id=i.member_id ORDER BY i.id DESC LIMIT 200`));
});

// =====================================================================
// Expenses
// =====================================================================
app.get('/api/expenses', (req, res) => {
  const [f, p] = hf(req, 'e.hostel_id');
  const from = req.query.from || '0000-01-01', to = req.query.to || '9999-12-31';
  res.json(all(`SELECT e.*, h.name hostel FROM expenses e JOIN hostels h ON h.id=e.hostel_id
    WHERE e.date BETWEEN ? AND ? ${f} ORDER BY e.date DESC, e.id DESC`, from, to, ...p));
});
app.post('/api/expenses', (req, res) => {
  const b = req.body;
  need(hostelOf(b.hostel_id), 'Choose a hostel');
  need(int(b.amount) > 0, 'Enter an amount');
  need(String(b.category || '').trim(), 'Choose a category');
  run('INSERT INTO expenses(hostel_id,category,description,amount,date) VALUES(?,?,?,?,?)', b.hostel_id, b.category, b.description, int(b.amount), b.date || today());
  res.json({ ok: true });
});
app.delete('/api/expenses/:id', (req, res) => {
  run('DELETE FROM expenses WHERE id=?', req.params.id);
  res.json({ ok: true });
});

// =====================================================================
// Staff & salaries
// =====================================================================
const STAFF_ROLES = ['Chef', 'Helper', 'Guard', 'Cleaner', 'Warden', 'Manager', 'Other'];
const staffVals = (b) => {
  need(hostelOf(b.hostel_id), 'Choose a hostel');
  need(String(b.name || '').trim(), 'Staff name is required');
  need(STAFF_ROLES.includes(b.role), 'Choose a role');
  need(int(b.salary) > 0, 'Enter the monthly salary');
  const status = b.status || 'active';
  need(['active', 'left'].includes(status), 'Invalid status');
  return [Number(b.hostel_id), b.name.trim(), b.role, b.phone, int(b.salary), b.joining_date || today(), status, b.notes];
};
const STAFF_FIELDS = ['hostel_id', 'name', 'role', 'phone', 'salary', 'joining_date', 'status', 'notes'];
const staffOf = (id) => get('SELECT * FROM staff WHERE id=?', id);

app.get('/api/staff', (req, res) => {
  const [f, p] = hf(req, 's.hostel_id');
  const month = period();
  res.json(all(`SELECT s.*, h.name hostel,
      (SELECT COALESCE(SUM(amount),0) FROM salary_payments x WHERE x.staff_id=s.id AND x.month=?) paid_month,
      (SELECT COUNT(*) FROM salary_payments x WHERE x.staff_id=s.id) payments
    FROM staff s JOIN hostels h ON h.id=s.hostel_id WHERE 1=1 ${f} ORDER BY s.status, h.id, s.name COLLATE NOCASE`, month, ...p)
    .map((s) => ({
      ...s, month,
      unpaid: s.status === 'active' && period(s.joining_date || '') <= month ? Math.max(0, s.salary - s.paid_month) : 0,
    })));
});
app.post('/api/staff', (req, res) => {
  const r = run(`INSERT INTO staff(${STAFF_FIELDS}) VALUES(${STAFF_FIELDS.map(() => '?')})`, ...staffVals(req.body));
  res.json({ id: Number(r.lastInsertRowid) });
});
app.put('/api/staff/:id', (req, res) => {
  need(staffOf(req.params.id), 'Staff member not found', 404);
  run(`UPDATE staff SET ${STAFF_FIELDS.map((f) => f + '=?')} WHERE id=?`, ...staffVals(req.body), req.params.id);
  res.json({ ok: true });
});
app.delete('/api/staff/:id', (req, res) => {
  need(!get('SELECT 1 x FROM salary_payments WHERE staff_id=?', req.params.id), 'This person has salary history. Mark them as left instead.');
  run('DELETE FROM staff WHERE id=?', req.params.id);
  res.json({ ok: true });
});

app.get('/api/salaries', (req, res) => {
  const [f, p] = hf(req, 'x.hostel_id');
  res.json(all(`SELECT x.*, s.name staff, s.role, h.name hostel FROM salary_payments x
    JOIN staff s ON s.id=x.staff_id JOIN hostels h ON h.id=x.hostel_id
    WHERE 1=1 ${f} ORDER BY x.date DESC, x.id DESC LIMIT 300`, ...p));
});
app.post('/api/staff/:id/salaries', (req, res) => {
  const b = req.body;
  const s = staffOf(req.params.id);
  need(s, 'Staff member not found', 404);
  const amount = int(b.amount);
  need(amount > 0, 'Enter an amount');
  const month = b.month || period();
  need(/^\d{4}-(0[1-9]|1[0-2])$/.test(month), 'Choose the salary month');
  const id = recordSalary(s, {
    amount, month, method: b.method || 'Cash', date: b.date || today(), note: b.note, addExpense: b.add_expense !== false,
  });
  res.json({ id });
});
app.delete('/api/salaries/:id', (req, res) => {
  const x = get('SELECT * FROM salary_payments WHERE id=?', req.params.id);
  need(x, 'Salary payment not found', 404);
  tx(() => {
    run('DELETE FROM salary_payments WHERE id=?', x.id);
    if (x.expense_id) run('DELETE FROM expenses WHERE id=?', x.expense_id);
  });
  res.json({ ok: true });
});

// =====================================================================
// Backup & restore
// =====================================================================
app.get('/api/backup', (req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="hostelhub-backup-${today()}.json"`);
  res.setHeader('Cache-Control', 'no-store');
  res.json(createBackup());
});
app.post('/api/restore', express.json({ limit: '50mb' }), (req, res) => {
  res.json({ ok: true, counts: restoreBackup(req.body) });
});

// =====================================================================
// Dashboard & reports
// =====================================================================
function lastMonths(n) {
  const out = [];
  const d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

function finance(from, to, hostelId) {
  const f = hostelId ? ' AND hostel_id=?' : '';
  const p = hostelId ? [hostelId] : [];
  const sum = (sql) => get(sql, from, to, ...p).s || 0;
  const revenue = sum(`SELECT SUM(amount) s FROM charges WHERE type<>'security' AND date BETWEEN ? AND ? ${f}`);
  const collected = sum(`SELECT SUM(amount) s FROM payments WHERE source<>'deposit' AND date BETWEEN ? AND ? ${f}`);
  const expenses = sum(`SELECT SUM(amount) s FROM expenses WHERE date BETWEEN ? AND ? ${f}`);
  const profit = revenue - expenses;
  return { revenue, collected, expenses, profit, margin: revenue ? Math.round((profit / revenue) * 1000) / 10 : 0 };
}

function series(n, hostelId) {
  return lastMonths(n).map((mo) => ({ month: mo, ...finance(`${mo}-01`, `${mo}-31`, hostelId) }));
}

function occupancy(hostelId) {
  const f = hostelId ? ' AND r.hostel_id=?' : '';
  const p = hostelId ? [hostelId] : [];
  const total = get(`SELECT COUNT(*) n FROM slots s JOIN rooms r ON r.id=s.room_id WHERE 1=1 ${f}`, ...p).n;
  const taken = get(`SELECT COUNT(*) n FROM slots s JOIN rooms r ON r.id=s.room_id
    WHERE EXISTS(SELECT 1 FROM members m WHERE m.slot_id=s.id AND m.status IN ('active','pending')) ${f}`, ...p).n;
  return { total, taken, free: total - taken, pct: total ? Math.round((taken / total) * 100) : 0 };
}

function balances(hostelId) {
  const f = hostelId ? ' AND m.hostel_id=?' : '';
  const p = hostelId ? [hostelId] : [];
  return get(`SELECT COALESCE(SUM(CASE WHEN b>0 THEN b END),0) dues, COALESCE(SUM(held),0) deposits, COUNT(CASE WHEN b>0 THEN 1 END) defaulters
    FROM (SELECT ${BAL} b, m.deposit_held held FROM members m WHERE m.status='active' ${f})`, ...p);
}

app.get('/api/counts', (req, res) => {
  res.json({
    pending_members: get(`SELECT COUNT(*) n FROM members WHERE status='pending'`).n,
    pending_claims: get(`SELECT COUNT(*) n FROM claims WHERE status='pending'`).n,
    pending_messages: get(`SELECT COUNT(*) n FROM messages WHERE status IN ('pending','failed')`).n,
  });
});

app.get('/api/dashboard', (req, res) => {
  const hid = req.query.hostel_id ? Number(req.query.hostel_id) : null;
  const [f, p] = hf(req, 'm.hostel_id');
  const mo = period();
  res.json({
    month: mo,
    finance: finance(`${mo}-01`, `${mo}-31`, hid),
    occupancy: occupancy(hid),
    balances: balances(hid),
    members: get(`SELECT COUNT(*) n, COALESCE(SUM(meal=0),0) no_meal FROM members m WHERE status='active' ${f}`, ...p),
    series: series(6, hid),
    top_dues: all(`SELECT * FROM (${MEMBER_SELECT} WHERE m.status='active' ${f}) x WHERE balance>0 ORDER BY balance DESC LIMIT 6`, ...p),
    recent_payments: all(`SELECT p.*, m.name member FROM payments p JOIN members m ON m.id=p.member_id WHERE 1=1 ${f.replace('m.hostel_id', 'p.hostel_id')}
      ORDER BY p.date DESC, p.id DESC LIMIT 6`, ...p),
    pending_members: all(`${MEMBER_SELECT} WHERE m.status='pending' ${f} ORDER BY m.id DESC LIMIT 5`, ...p),
    whatsapp: waConfigured(),
  });
});

app.get('/api/reports', (req, res) => {
  const hid = req.query.hostel_id ? Number(req.query.hostel_id) : null;
  const from = req.query.from || `${period()}-01`;
  const to = req.query.to || today();
  const f = hid ? ' AND hostel_id=?' : '';
  const p = hid ? [hid] : [];
  const hostels = all('SELECT * FROM hostels' + (hid ? ' WHERE id=?' : ''), ...p);
  res.json({
    from, to,
    finance: finance(from, to, hid),
    balances: balances(hid),
    occupancy: occupancy(hid),
    series: series(12, hid),
    revenue_by_type: all(`SELECT type, SUM(amount) amount FROM charges WHERE type<>'security' AND date BETWEEN ? AND ? ${f} GROUP BY type ORDER BY amount DESC`, from, to, ...p),
    expense_by_category: all(`SELECT category, SUM(amount) amount, COUNT(*) n FROM expenses WHERE date BETWEEN ? AND ? ${f} GROUP BY category ORDER BY amount DESC`, from, to, ...p),
    collection_by_method: all(`SELECT COALESCE(NULLIF(method,''),'Other') method, SUM(amount) amount FROM payments WHERE source<>'deposit' AND date BETWEEN ? AND ? ${f} GROUP BY 1 ORDER BY amount DESC`, from, to, ...p),
    hostels: hostels.map((h) => ({ id: h.id, name: h.name, ...finance(from, to, h.id), occupancy: occupancy(h.id), ...balances(h.id) })),
    members: all(`SELECT m.id, m.name, m.phone, m.status, m.meal, m.monthly_fee, m.deposit_held, m.join_date, h.name hostel, r.number room, s.label slot, ${BAL} balance,
        (SELECT COALESCE(SUM(amount),0) FROM charges c WHERE c.member_id=m.id AND c.type<>'security' AND c.date BETWEEN ? AND ?) billed,
        (SELECT COALESCE(SUM(amount),0) FROM payments x WHERE x.member_id=m.id AND x.date BETWEEN ? AND ?) paid,
        (SELECT COALESCE(SUM(amount),0) FROM charges c WHERE c.member_id=m.id AND c.type='fine') fines
      FROM members m JOIN hostels h ON h.id=m.hostel_id LEFT JOIN slots s ON s.id=m.slot_id LEFT JOIN rooms r ON r.id=s.room_id
      WHERE m.status IN ('active','left') ${hid ? ' AND m.hostel_id=?' : ''} ORDER BY m.status, h.name, m.name COLLATE NOCASE`, from, to, from, to, ...p),
  });
});

// =====================================================================
// Registration links / QR, settings, jobs
// =====================================================================
app.get('/api/reglinks', async (req, res) => {
  const [f, p] = hf(req, 'l.hostel_id');
  const links = all(`SELECT l.*, h.name hostel, (SELECT COUNT(*) FROM members m WHERE m.source='link' AND m.hostel_id=l.hostel_id) registrations
    FROM reg_links l JOIN hostels h ON h.id=l.hostel_id WHERE l.active=1 ${f} ORDER BY l.id DESC`, ...p);
  res.json(await Promise.all(links.map(async (l) => ({ ...l, url: regUrl(l.token), qr: await qr(regUrl(l.token)) }))));
});
app.post('/api/reglinks', (req, res) => {
  need(hostelOf(req.body.hostel_id), 'Choose a hostel');
  const token = newToken();
  run('INSERT INTO reg_links(hostel_id,token,label) VALUES(?,?,?)', req.body.hostel_id, token, req.body.label);
  res.json({ token, url: regUrl(token) });
});
app.delete('/api/reglinks/:id', (req, res) => {
  run('UPDATE reg_links SET active=0 WHERE id=?', req.params.id);
  res.json({ ok: true });
});
app.post('/api/reglinks/:id/send', (req, res) => {
  const l = get('SELECT * FROM reg_links WHERE id=? AND active=1', req.params.id);
  need(l, 'Link not found');
  need(normalizePhone(req.body.phone).length >= 11, 'Enter a valid WhatsApp number');
  const h = hostelOf(l.hostel_id);
  const body = `Assalam o Alaikum${req.body.name ? ' ' + req.body.name : ''}! Please register for ${h.name} here and choose your room & bed: ${regUrl(l.token)}`;
  res.json({ id: queueMessage({ hostel_id: h.id, member_id: null, phone: req.body.phone, kind: 'custom', body }) });
});

app.get('/api/settings', (req, res) => {
  res.json({
    auto_send: setting('auto_send') === '1',
    public_url: publicBase(),
    public_url_custom: setting('public_url'),
    last_jobs_run: setting('last_jobs_run'),
    lan_ip: lanIp(),
    port: PORT,
    whatsapp: {
      configured: waConfigured(),
      phone_number_id: process.env.WA_PHONE_NUMBER_ID ? '••••' + process.env.WA_PHONE_NUMBER_ID.slice(-4) : '',
      template: process.env.WA_TEMPLATE_NAME || '',
      webhook: !!process.env.WA_VERIFY_TOKEN,
    },
    admin: ADMIN_USER,
  });
});
app.put('/api/settings', (req, res) => {
  if ('auto_send' in req.body) setSetting('auto_send', req.body.auto_send ? '1' : '0');
  if ('public_url' in req.body) setSetting('public_url', String(req.body.public_url || '').trim());
  res.json({ ok: true });
});
app.post('/api/jobs/run', (req, res) => res.json(runJobs()));

// =====================================================================
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
// Old links from the first version of the app
app.get('/member.html', (req, res) => res.redirect(301, '/portal?t=' + encodeURIComponent(req.query.t || '')));
app.get('/register.html', (req, res) => res.redirect(301, '/register?t=' + encodeURIComponent(req.query.t || '')));
// Single-page app: every other GET returns the React app
app.get(/^\/(?!api\/|webhook).*/, (req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) res.status(500).send('The web app is not built yet. Run: npm run build');
  });
});
app.use((err, req, res, next) => {
  if (!err.status || err.status >= 500) console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

app.listen(PORT, () => {
  console.log(`\n  Hostel Management running:`);
  console.log(`  ▸ This computer:  http://localhost:${PORT}`);
  console.log(`  ▸ Links/QR use:   ${publicBase()}`);
  console.log(`  ▸ WhatsApp API:   ${waConfigured() ? 'connected' : 'not configured (manual wa.me mode)'}\n`);
  try { runJobs(); } catch (e) { console.error('Jobs failed', e); }
  setInterval(() => { try { runJobs(); } catch (e) { console.error('Jobs failed', e); } }, 60 * 60 * 1000);
});
