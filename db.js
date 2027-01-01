import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.join(root, 'data', 'hostel.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);

const NOW = `(strftime('%Y-%m-%dT%H:%M:%SZ','now'))`;

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS hostels (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  due_day INTEGER NOT NULL DEFAULT 10,
  late_fine INTEGER NOT NULL DEFAULT 500,
  meal_deduction INTEGER NOT NULL DEFAULT 5000,
  default_deposit INTEGER NOT NULL DEFAULT 10000,
  default_mattress INTEGER NOT NULL DEFAULT 0,
  payment_info TEXT,
  created_at TEXT DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY,
  hostel_id INTEGER NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  number TEXT NOT NULL,
  floor TEXT,
  rent_per_slot INTEGER NOT NULL DEFAULT 0,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS slots (
  id INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY,
  hostel_id INTEGER NOT NULL REFERENCES hostels(id),
  slot_id INTEGER REFERENCES slots(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  father_name TEXT,
  cnic TEXT,
  phone TEXT NOT NULL,
  guardian_phone TEXT,
  email TEXT,
  address TEXT,
  institute TEXT,
  meal INTEGER NOT NULL DEFAULT 1,
  monthly_fee INTEGER NOT NULL DEFAULT 0,
  security_deposit INTEGER NOT NULL DEFAULT 0,
  deposit_held INTEGER NOT NULL DEFAULT 0,
  deposit_refunded INTEGER NOT NULL DEFAULT 0,
  mattress INTEGER NOT NULL DEFAULT 0,
  other_charges INTEGER NOT NULL DEFAULT 0,
  other_desc TEXT,
  join_date TEXT,
  leave_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | active | left | rejected
  source TEXT DEFAULT 'admin',              -- admin | link
  token TEXT UNIQUE,
  notes TEXT,
  created_at TEXT DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS charges (
  id INTEGER PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  hostel_id INTEGER NOT NULL,
  type TEXT NOT NULL,          -- rent | security | mattress | fine | other
  description TEXT,
  amount INTEGER NOT NULL,
  period TEXT,                 -- YYYY-MM for monthly rent / automatic late fines
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  hostel_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  method TEXT,
  reference TEXT,
  source TEXT NOT NULL DEFAULT 'admin',   -- admin | claim | deposit
  note TEXT,
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  hostel_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  method TEXT,
  reference TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  created_at TEXT DEFAULT ${NOW},
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  hostel_id INTEGER,
  member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  phone TEXT NOT NULL,
  kind TEXT NOT NULL,          -- due | fine | receipt | welcome | deposit | announcement | custom | claim
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | sent | delivered | read | failed | skipped
  channel TEXT,                -- api | manual
  error TEXT,
  wa_id TEXT,
  created_at TEXT DEFAULT ${NOW},
  sent_at TEXT
);

CREATE TABLE IF NOT EXISTS incoming (
  id INTEGER PRIMARY KEY,
  phone TEXT,
  name TEXT,
  body TEXT,
  member_id INTEGER,
  created_at TEXT DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY,
  hostel_id INTEGER NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT,
  amount INTEGER NOT NULL,
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reg_links (
  id INTEGER PRIMARY KEY,
  hostel_id INTEGER NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  label TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, created_at TEXT DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY,
  hostel_id INTEGER NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  phone TEXT,
  salary INTEGER NOT NULL DEFAULT 0,
  joining_date TEXT,
  status TEXT NOT NULL DEFAULT 'active',   -- active | left
  notes TEXT,
  created_at TEXT DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS salary_payments (
  id INTEGER PRIMARY KEY,
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  hostel_id INTEGER NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  month TEXT NOT NULL,                     -- YYYY-MM the salary is for
  method TEXT,
  date TEXT NOT NULL,
  note TEXT,
  expense_id INTEGER REFERENCES expenses(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT ${NOW}
);

CREATE INDEX IF NOT EXISTS ix_charges_member ON charges(member_id);
CREATE INDEX IF NOT EXISTS ix_payments_member ON payments(member_id);
CREATE INDEX IF NOT EXISTS ix_members_slot ON members(slot_id);
CREATE INDEX IF NOT EXISTS ix_messages_status ON messages(status);
CREATE INDEX IF NOT EXISTS ix_salary_staff ON salary_payments(staff_id);
`);

// Columns added after the first release; CREATE TABLE IF NOT EXISTS does not add them to existing databases.
function addColumn(table, column, type) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}
addColumn('members', 'member_code', 'TEXT');
addColumn('payments', 'charge_id', 'INTEGER'); // fine that a deposit deduction settled

// node:sqlite only binds numbers, strings, null, bigint and buffers.
const clean = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

export const all = (sql, ...p) => db.prepare(sql).all(...p.map(clean));
export const get = (sql, ...p) => db.prepare(sql).get(...p.map(clean));
export const run = (sql, ...p) => db.prepare(sql).run(...p.map(clean));

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function newMemberCode() {
  for (let digits = 5; ; digits++) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = `STU-${String(crypto.randomInt(10 ** digits)).padStart(digits, '0')}`;
      if (!get('SELECT 1 x FROM members WHERE member_code=? COLLATE NOCASE', code)) return code;
    }
  }
}

export function backfillMemberCodes() {
  for (const m of all(`SELECT id FROM members WHERE member_code IS NULL OR member_code=''`)) {
    run('UPDATE members SET member_code=? WHERE id=?', newMemberCode(), m.id);
  }
}
tx(backfillMemberCodes);
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS ux_members_code ON members(member_code COLLATE NOCASE)');

// SQL fragment: outstanding balance of member alias m (charges minus payments)
export const BAL = `((SELECT COALESCE(SUM(amount),0) FROM charges c WHERE c.member_id=m.id) -
  (SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.member_id=m.id))`;
