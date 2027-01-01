import { all, run, tx, backfillMemberCodes } from './db.js';

// Parents come before children, so rows can be inserted in this order and deleted in reverse.
// `sessions` is left out: backups never carry login tokens, and a restore keeps you signed in.
const TABLES = ['hostels', 'rooms', 'slots', 'members', 'charges', 'payments', 'claims', 'messages', 'incoming', 'expenses', 'reg_links', 'settings', 'staff', 'salary_payments'];
const REQUIRED = ['hostels', 'rooms', 'slots', 'members', 'charges', 'payments'];

const bad = (message) => {
  throw Object.assign(new Error(message), { status: 400 });
};

export const createBackup = () => ({
  app: 'hostelhub',
  version: 1,
  exported_at: new Date().toISOString(),
  tables: Object.fromEntries(TABLES.map((t) => [t, all(`SELECT * FROM ${t}`)])),
});

function validate(data) {
  if (data?.app !== 'hostelhub' || data.version !== 1 || !data.tables || typeof data.tables !== 'object') bad('This is not a HostelHub backup file');
  const unknown = Object.keys(data.tables).find((t) => !TABLES.includes(t));
  if (unknown) bad(`Unknown table in backup: ${unknown}`);
  for (const t of REQUIRED) if (!Array.isArray(data.tables[t])) bad(`Backup is missing the "${t}" table`);

  return TABLES.map((t) => {
    const rows = data.tables[t] ?? [];
    if (!Array.isArray(rows)) bad(`"${t}" must be a list`);
    // Column names are interpolated into SQL below, so only real columns are allowed through.
    const columns = new Set(all(`PRAGMA table_info(${t})`).map((c) => c.name));
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row) || !Object.keys(row).length) bad(`Invalid row in "${t}"`);
      for (const [key, value] of Object.entries(row)) {
        if (!columns.has(key)) bad(`Unknown column ${t}.${key}`);
        if (value !== null && typeof value !== 'string' && typeof value !== 'number') bad(`Invalid value in ${t}.${key}`);
      }
    }
    return [t, rows];
  });
}

/** Replaces all records with the backup's, all or nothing. Returns row counts per table. */
export function restoreBackup(data) {
  const plan = validate(data);
  try {
    tx(() => {
      for (const [t] of [...plan].reverse()) run(`DELETE FROM ${t}`);
      for (const [t, rows] of plan) {
        for (const row of rows) {
          const columns = Object.keys(row);
          run(`INSERT INTO ${t}(${columns}) VALUES(${columns.map(() => '?')})`, ...columns.map((c) => row[c]));
        }
      }
      backfillMemberCodes();
    });
  } catch (e) {
    bad(`Backup could not be restored, nothing was changed. ${e.message}`);
  }
  return Object.fromEntries(plan.map(([t, rows]) => [t, rows.length]));
}
