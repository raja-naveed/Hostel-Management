// Fills an EMPTY database with demo hostels, rooms, members, payments and expenses.
// Usage: npm run seed      (to start over: stop the server, delete the data folder, run again)
import './env.js';
import { all, get, run, newMemberCode } from './db.js';
import { newToken, period, recordSalary } from './core.js';

if (get('SELECT COUNT(*) n FROM hostels').n) {
  console.log('Database already has data. Delete the "data" folder first to re-seed.');
  process.exit(0);
}

const months = (n) => {
  const d = new Date();
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(d.getFullYear(), d.getMonth() - (n - 1 - i), 1);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
  });
};
const M = months(6);
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

const hostels = [
  { name: 'Green Valley Boys Hostel', address: 'Block C, Johar Town, Lahore', phone: '0300 1112233', rent: [18000, 22000], rooms: 8,
    staff: [['Rashid Mehmood', 'Chef', 24000], ['Akram Ali', 'Guard', 13000], ['Naveed Iqbal', 'Cleaner', 8000]] },
  { name: 'Al-Noor Girls Hostel', address: 'Gulberg III, Lahore', phone: '0321 4445566', rent: [20000, 25000], rooms: 6,
    staff: [['Shazia Bibi', 'Chef', 23000], ['Ghulam Abbas', 'Guard', 14000], ['Rukhsana Kausar', 'Helper', 9000]] },
];
const names = ['Ali Raza', 'Usman Tariq', 'Hamza Sheikh', 'Bilal Ahmed', 'Saad Malik', 'Zain Abbas', 'Ahmed Khan', 'Hassan Iqbal', 'Fahad Javed', 'Omer Farooq',
  'Ayesha Noor', 'Fatima Zahra', 'Hira Aslam', 'Maryam Ali', 'Sana Tariq', 'Iqra Shahid', 'Zainab Hussain', 'Amna Khalid'];
const institutes = ['UCP', 'FAST NUCES', 'UET Lahore', 'LUMS', 'Punjab University', 'Systems Ltd'];
let ni = 0;

for (const H of hostels) {
  const hid = Number(run(`INSERT INTO hostels(name,address,phone,due_day,late_fine,meal_deduction,default_deposit,default_mattress,payment_info) VALUES(?,?,?,?,?,?,?,?,?)`,
    H.name, H.address, H.phone, 10, 500, 5000, 10000, 1500, 'JazzCash: 0300-1112233 (Hostel Office)\nMeezan Bank: PK00 MEZN 0000 0000 0000 0000').lastInsertRowid);
  const slots = [];
  for (let r = 1; r <= H.rooms; r++) {
    const beds = [2, 3, 3, 4][r % 4];
    const rent = H.rent[0] + (4 - beds) * 2000;
    const rid = Number(run('INSERT INTO rooms(hostel_id,number,floor,rent_per_slot) VALUES(?,?,?,?)', hid, String((r <= 4 ? 100 : 200) + ((r - 1) % 4) + 1), r <= 4 ? 'Ground floor' : 'First floor', rent).lastInsertRowid);
    for (let b = 1; b <= beds; b++) slots.push({ id: Number(run('INSERT INTO slots(room_id,label) VALUES(?,?)', rid, `Bed ${b}`).lastInsertRowid), rent });
  }
  const count = H.rooms === 8 ? 10 : 8;
  for (let i = 0; i < count && ni < names.length; i++, ni++) {
    const s = slots[i * 2 % slots.length];
    const meal = i % 4 === 3 ? 0 : 1;
    const fee = s.rent - (meal ? 0 : 5000);
    const joinMonth = M[rnd(0, 3)];
    const join = `${joinMonth}-0${rnd(1, 9)}`;
    const mid = Number(run(`INSERT INTO members(hostel_id,slot_id,name,father_name,cnic,phone,guardian_phone,institute,meal,monthly_fee,security_deposit,deposit_held,mattress,join_date,status,token,member_code)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?)`,
      hid, s.id, names[ni], 'Muhammad ' + names[ni].split(' ')[1], `35202-${rnd(1000000, 9999999)}-${rnd(1, 9)}`, `030${rnd(0, 9)}${rnd(1000000, 9999999)}`,
      `032${rnd(0, 9)}${rnd(1000000, 9999999)}`, institutes[ni % institutes.length], meal, fee, 10000, 10000, 1500, join, newToken(), newMemberCode()).lastInsertRowid);
    const charge = (type, desc, amt, per, date) => run('INSERT INTO charges(member_id,hostel_id,type,description,amount,period,date) VALUES(?,?,?,?,?,?,?)', mid, hid, type, desc, amt, per, date);
    const pay = (amt, date, method) => run('INSERT INTO payments(member_id,hostel_id,amount,method,source,date) VALUES(?,?,?,?,?,?)', mid, hid, amt, method, 'admin', date);
    charge('security', 'Security deposit (refundable)', 10000, null, join);
    charge('mattress', 'Mattress charges', 1500, null, join);
    pay(11500, join, 'Cash');
    for (const mo of M.filter((x) => x >= joinMonth)) {
      charge('rent', `Monthly fee ${mo}${meal ? '' : ' (without meal)'}`, fee, mo, mo === joinMonth ? join : `${mo}-01`);
      const current = mo === period();
      if (!current || i % 3 === 0) pay(fee, `${mo}-0${rnd(3, 9)}`, ['Cash', 'JazzCash', 'EasyPaisa', 'Bank transfer'][rnd(0, 3)]);
      else if (i % 3 === 1 && !current) charge('fine', `Late payment fine ${mo}`, 500, mo, `${mo}-12`);
    }
    if (i === 4) run(`INSERT INTO claims(member_id,hostel_id,amount,method,reference,note) VALUES(?,?,?,?,?,?)`, mid, hid, fee, 'JazzCash', 'TID 8291736451', 'Paid this month fee');
  }
  const todayDay = new Date().getDate();
  for (const mo of M) {
    const maxDay = mo === period() ? Math.max(1, todayDay) : 25; // no future-dated expenses
    const e = (cat, desc, amt) => run('INSERT INTO expenses(hostel_id,category,description,amount,date) VALUES(?,?,?,?,?)', hid, cat, desc, amt, `${mo}-${String(rnd(1, maxDay)).padStart(2, '0')}`);
    e('Electricity', 'LESCO bill', rnd(15000, 24000));
    e('Gas', 'SNGPL bill', rnd(4000, 8000));
    e('Internet', 'Fiber 100 Mbps', 4500);
    e('Groceries / mess', 'Monthly ration', rnd(38000, 52000));
    if (rnd(0, 1)) e('Maintenance & repairs', 'Plumbing / electrical', rnd(2000, 8000));
  }
  // Past months are fully paid; this month only the chef has been paid so far.
  for (const [name, role, salary] of H.staff) {
    const staff = { hostel_id: hid, name, role };
    staff.id = Number(run('INSERT INTO staff(hostel_id,name,role,phone,salary,joining_date) VALUES(?,?,?,?,?,?)',
      hid, name, role, `030${rnd(0, 9)}${rnd(1000000, 9999999)}`, salary, `${M[0]}-01`).lastInsertRowid);
    for (const mo of M) {
      const current = mo === period();
      if (current && role !== 'Chef') continue;
      recordSalary(staff, { amount: salary, month: mo, method: 'Cash', date: current ? `${mo}-01` : `${mo}-28`, note: '' });
    }
  }
  run('INSERT INTO reg_links(hostel_id,token,label) VALUES(?,?,?)', hid, newToken(), 'Reception poster');
}

// One pending registration from the QR link
const h1 = get('SELECT id FROM hostels ORDER BY id LIMIT 1').id;
const free = get(`SELECT s.id, r.rent_per_slot FROM slots s JOIN rooms r ON r.id=s.room_id WHERE r.hostel_id=? AND NOT EXISTS(SELECT 1 FROM members m WHERE m.slot_id=s.id) LIMIT 1`, h1);
run(`INSERT INTO members(hostel_id,slot_id,name,father_name,phone,institute,meal,monthly_fee,security_deposit,mattress,status,source,token,member_code) VALUES(?,?,?,?,?,?,?,?,?,?,'pending','link',?,?)`,
  h1, free.id, 'Danish Mehmood', 'Mehmood Akhtar', '03111234567', 'UCP', 0, free.rent_per_slot - 5000, 10000, 1500, newToken(), newMemberCode());

console.log(`Seeded ${all('SELECT id FROM hostels').length} hostels, ${get('SELECT COUNT(*) n FROM members').n} members.`);
