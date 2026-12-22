/* HostelHub admin app — vanilla JS single-page app (hash routing). */
const S = {
  token: localStorage.getItem('hm_token'),
  user: localStorage.getItem('hm_user') || 'Admin',
  hostelId: localStorage.getItem('hm_hostel') || '',
  hostels: [],
  counts: {},
  settings: null,
  tabs: {},
  q: '',
};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const V = () => $('#view');

const METHODS = ['Cash', 'Bank transfer', 'JazzCash', 'EasyPaisa', 'Card', 'Other'];
const EXPENSE_CATS = ['Electricity', 'Gas', 'Water', 'Internet', 'Staff salaries', 'Groceries / mess', 'Building rent', 'Maintenance & repairs', 'Cleaning & laundry', 'Furniture & bedding', 'Taxes & fees', 'Other'];
const TYPE_LABEL = { rent: 'Monthly fee', security: 'Security deposit', mattress: 'Mattress', fine: 'Fine', other: 'Other', admin: 'Payment', claim: 'Claim approved', deposit: 'From deposit' };
const KIND_BADGE = { due: 'amber', fine: 'red', receipt: 'green', welcome: 'violet', deposit: 'blue', announcement: 'violet', custom: 'gray', claim: 'red' };

// ---------------------------------------------------------------- API
async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') { signOut(true); throw new Error('Please sign in again'); }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
const post = (p, body = {}) => api(p, { method: 'POST', body });
const put = (p, body = {}) => api(p, { method: 'PUT', body });
const del = (p) => api(p, { method: 'DELETE' });
function hq(extra = {}) {
  const p = new URLSearchParams(Object.entries(extra).filter(([, v]) => v !== '' && v != null));
  if (S.hostelId && !p.has('hostel_id')) p.set('hostel_id', S.hostelId);
  const s = p.toString();
  return s ? '?' + s : '';
}

// ---------------------------------------------------------------- UI helpers
const field = (label, control, opt = {}) =>
  `<label class="field ${opt.full ? 'full' : ''}"><span>${label}</span>${control}${opt.hint ? `<small>${opt.hint}</small>` : ''}</label>`;
const inp = (name, value = '', type = 'text', extra = '') =>
  `<input name="${name}" type="${type}" value="${esc(value ?? '')}" ${extra}>`;
const sel = (name, options, value, extra = '') =>
  `<select name="${name}" ${extra}>${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const hostelOpts = (all = false) => [...(all ? [['', 'All hostels']] : []), ...S.hostels.map((h) => [h.id, h.name])];
const hostelName = (id) => S.hostels.find((h) => String(h.id) === String(id))?.name || '';
const defaultHostel = () => S.hostelId || S.hostels[0]?.id || '';
const statusBadge = (s) => `<span class="badge ${{ active: 'green', pending: 'amber', left: 'gray', rejected: 'red' }[s] || 'gray'}">${esc(s)}</span>`;
const balCell = (b) => (b > 0 ? `<span class="money-neg">${pkr(b)}</span>` : b < 0 ? `<span class="money-pos">${pkr(-b)} adv.</span>` : `<span class="dim">—</span>`);
const mealBadge = (meal) => (meal ? `<span class="badge violet">${icon('meal', 13)} With meal</span>` : `<span class="badge gray">No meal</span>`);
const emptyState = (title, text, ic = 'spark', action = '') =>
  `<div class="empty"><div class="ic">${icon(ic, 26)}</div><b>${title}</b><div>${text}</div>${action ? `<div style="margin-top:14px">${action}</div>` : ''}</div>`;

function modal({ title, body, submit = 'Save', onSubmit, wide = false, footer = '' }) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<form class="modal glass ${wide ? 'wide' : ''}" novalidate>
    <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn sm" data-close>${icon('x', 16)}</button></div>
    <div class="modal-body">${body}</div>
    ${onSubmit ? `<div class="modal-foot">${footer}<button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary" type="submit">${submit}</button></div>` : ''}
  </form>`;
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
  const close = () => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 220); };
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  const form = wrap.querySelector('form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!onSubmit) return;
    const data = Object.fromEntries(new FormData(form));
    $$('input[type=checkbox]', form).forEach((c) => { data[c.name] = c.checked; });
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try { await onSubmit(data, close, form); } catch (err) { toast(err.message, 'error'); } finally { btn.disabled = false; }
  });
  setTimeout(() => form.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), textarea')?.focus(), 60);
  return { wrap, form, close };
}

function confirmBox(title, text, ok = 'Confirm', danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const { close, wrap } = modal({
      title, body: `<p class="muted" style="margin:0 0 8px">${text}</p>`, submit: ok,
      onSubmit: (d, c) => { done = true; resolve(true); c(); },
    });
    if (danger) wrap.querySelector('[type=submit]').className = 'btn danger';
    const obs = new MutationObserver(() => { if (!document.body.contains(wrap)) { obs.disconnect(); if (!done) resolve(false); } });
    obs.observe(document.body, { childList: true });
    void close;
  });
}

/** Approve & send a WhatsApp outbox message. */
async function sendMsg(id) {
  const r = await post(`/messages/${id}/send`);
  if (r.mode === 'manual') {
    window.open(r.link, '_blank', 'noopener');
    toast('WhatsApp opened with the message — press Send there');
  } else toast('Sent on WhatsApp ✓');
  refreshCounts();
}
function queuedToast(what) {
  toast(S.settings?.auto_send && S.settings?.whatsapp?.configured
    ? `${what} · WhatsApp message sent automatically`
    : `${what} · WhatsApp message waiting for your approval`);
}

// ---------------------------------------------------------------- Charts
function barChart(series, keys, height = 230) {
  const W = 640, H = height, pad = { l: 46, r: 8, t: 10, b: 28 };
  const max = Math.max(1, ...series.flatMap((s) => keys.map((k) => s[k[0]] || 0)));
  const nice = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / nice) * nice;
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const gw = iw / series.length, bw = Math.min(16, (gw - 14) / keys.length);
  const y = (v) => pad.t + ih - (v / top) * ih;
  const short = (v) => (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : v);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}"><defs>
    ${keys.map((k, i) => `<linearGradient id="bg${i}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${k[2]}"/><stop offset="1" stop-color="${k[2]}" stop-opacity=".25"/></linearGradient>`).join('')}
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  for (let i = 0; i <= 4; i++) {
    const v = (top / 4) * i, yy = y(v);
    s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}" stroke="rgba(255,255,255,.06)" stroke-dasharray="3 5"/><text x="${pad.l - 8}" y="${yy + 4}" text-anchor="end">${short(v)}</text>`;
  }
  series.forEach((row, i) => {
    const gx = pad.l + i * gw + (gw - bw * keys.length - 4 * (keys.length - 1)) / 2;
    keys.forEach((k, j) => {
      const v = row[k[0]] || 0, x = gx + j * (bw + 4), yy = y(v), h = Math.max(0, pad.t + ih - yy);
      s += `<rect x="${x}" y="${yy}" width="${bw}" height="${h}" rx="${Math.min(5, bw / 2)}" fill="url(#bg${j})" ${j === 0 ? 'filter="url(#glow)"' : ''}><title>${esc(k[1])} ${monthName(row.month)}: ${pkr(v)}</title></rect>`;
    });
    s += `<text x="${pad.l + i * gw + gw / 2}" y="${H - 8}" text-anchor="middle">${monthName(row.month)}</text>`;
  });
  return s + '</svg>';
}
const legend = (keys) => `<div class="legend">${keys.map((k) => `<span><i style="background:${k[2]};box-shadow:0 0 8px ${k[2]}"></i>${k[1]}</span>`).join('')}</div>`;
const FIN_KEYS = [['revenue', 'Billed', '#a78bfa'], ['collected', 'Collected', '#60a5fa'], ['expenses', 'Expenses', '#f472b6']];

function ring(pct, label) {
  const r = 62, c = 2 * Math.PI * r, off = c * (1 - Math.min(100, pct) / 100);
  return `<div class="ring"><svg viewBox="0 0 150 150" width="150" height="150">
    <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#c4b5fd"/></linearGradient></defs>
    <circle cx="75" cy="75" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="12"/>
    <circle cx="75" cy="75" r="${r}" fill="none" stroke="url(#rg)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 75 75)" style="filter:drop-shadow(0 0 8px rgba(139,92,246,.9))"/>
  </svg><div class="center"><div><b>${pct}%</b><small>${label}</small></div></div></div>`;
}

function hbars(rows, labelKey, valueKey = 'amount') {
  if (!rows.length) return `<div class="empty sm">Nothing recorded in this period</div>`;
  const max = Math.max(...rows.map((r) => r[valueKey]));
  return rows.map((r) => `<div class="hbar"><span title="${esc(r[labelKey])}">${esc(TYPE_LABEL[r[labelKey]] || r[labelKey])}</span>
    <div class="progress"><i style="width:${(r[valueKey] / max) * 100}%"></i></div><b class="nowrap">${pkr(r[valueKey])}</b></div>`).join('');
}

// ---------------------------------------------------------------- Shell, auth, routing
const NAV = [
  ['dashboard', 'Dashboard', 'home'],
  ['hostels', 'Hostels', 'building'],
  ['rooms', 'Rooms & Beds', 'bed'],
  ['members', 'Members', 'users', 'pending_members'],
  ['fees', 'Fees & Dues', 'wallet', 'pending_claims'],
  ['expenses', 'Expenses', 'receipt'],
  ['whatsapp', 'WhatsApp', 'chat', 'pending_messages'],
  ['reports', 'Reports', 'chart'],
  ['registration', 'QR Registration', 'qr'],
  ['settings', 'Settings', 'settings'],
];

function renderLogin() {
  document.getElementById('root').innerHTML = `<div class="center-page">
    <form class="glass login" id="loginForm">
      <div class="brand-logo" style="width:54px;height:54px;border-radius:17px">${icon('building', 28)}</div>
      <h1>Welcome back</h1><p>Sign in to manage your hostels.</p>
      <div class="form-grid" style="grid-template-columns:1fr">
        ${field('Username', inp('username', 'admin', 'text', 'autocomplete="username" required'))}
        ${field('Password', inp('password', '', 'password', 'autocomplete="current-password" required'))}
        <button class="btn primary block" style="height:46px;margin-top:6px">Sign in</button>
      </div>
    </form></div>`;
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api('/login', { method: 'POST', body: d });
      S.token = r.token; S.user = r.user;
      localStorage.setItem('hm_token', r.token); localStorage.setItem('hm_user', r.user);
      boot();
    } catch (err) { toast(err.message, 'error'); }
  });
}

function signOut(silent) {
  if (!silent) post('/logout').catch(() => {});
  localStorage.removeItem('hm_token');
  S.token = null;
  renderLogin();
}

function renderShell() {
  document.getElementById('root').innerHTML = `<div class="app">
    <aside class="sidebar glass" id="sidebar">
      <div class="brand"><div class="brand-logo">${icon('building', 21)}</div><div><b>HostelHub</b><small>Multi-hostel manager</small></div></div>
      <div class="profile-chip">${avatar(S.user)}<div><b>${esc(S.user)}</b><small>Administrator</small></div></div>
      <nav class="nav" id="nav"></nav>
      <div class="sidebar-foot"><button class="btn ghost block" data-act="logout">${icon('logout', 18)} Sign out</button></div>
    </aside>
    <main class="main">
      <header class="topbar glass">
        <button class="icon-btn sm menu-btn" style="display:none" data-act="menu">${icon('menu', 18)}</button>
        <h1 id="pageTitle">Dashboard</h1>
        <div class="spacer"></div>
        <label class="search">${icon('search', 18)}<input id="gsearch" placeholder="Search members, phone, CNIC, room…"><kbd>/</kbd></label>
        <select class="input select-pill" id="hostelSel"></select>
        <button class="icon-btn" data-go="whatsapp" title="WhatsApp approvals">${icon('bell', 19)}<span class="dot" id="bellDot" hidden></span></button>
      </header>
      <div id="view"></div>
    </main>
    <nav class="bottombar glass">
      <a href="#/dashboard" data-nav="dashboard">${icon('home', 22)}</a>
      <a href="#/members" data-nav="members">${icon('users', 22)}</a>
      <a class="plus" data-act="addMember">${icon('plus', 24)}</a>
      <a href="#/whatsapp" data-nav="whatsapp">${icon('chat', 22)}</a>
      <a href="#/reports" data-nav="reports">${icon('chart', 22)}</a>
    </nav>
  </div>`;
  $('#hostelSel').addEventListener('change', (e) => {
    S.hostelId = e.target.value;
    localStorage.setItem('hm_hostel', S.hostelId);
    route();
  });
  $('#gsearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { S.q = e.target.value.trim(); S.tabs.members = 'all'; location.hash === '#/members' ? route() : (location.hash = '#/members'); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#gsearch')?.focus(); }
  });
}

function renderNav() {
  const page = S.page;
  const active = page === 'member' ? 'members' : page;
  $('#nav').innerHTML = NAV.map(([k, l, ic, c]) =>
    `<a href="#/${k}" class="${active === k ? 'active' : ''}">${icon(ic, 19)}<span>${l}</span>${c && S.counts[c] ? `<span class="count">${S.counts[c]}</span>` : ''}</a>`).join('');
  $$('.bottombar [data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === active));
  $('#pageTitle').textContent = NAV.find((n) => n[0] === active)?.[1] || 'Dashboard';
  const s = $('#hostelSel');
  s.innerHTML = hostelOpts(true).map(([v, l]) => `<option value="${v}" ${String(v) === String(S.hostelId) ? 'selected' : ''}>${esc(l)}</option>`).join('');
  $('#bellDot').hidden = !S.counts.pending_messages;
}

async function refreshCounts() {
  try { S.counts = await api('/counts'); renderNav(); } catch { /* ignore */ }
}
async function loadHostels() {
  S.hostels = await api('/hostels');
  if (S.hostelId && !S.hostels.some((h) => String(h.id) === String(S.hostelId))) { S.hostelId = ''; localStorage.removeItem('hm_hostel'); }
}

const PAGES = {};
async function route(soft = false) {
  const [page = 'dashboard', arg] = location.hash.replace(/^#\/?/, '').split('/');
  S.page = PAGES[page] ? page : 'dashboard';
  renderNav();
  $('#sidebar')?.classList.remove('open');
  const v = V();
  if (!soft) v.innerHTML = '<div class="spinner"></div>';
  try {
    await PAGES[S.page](arg ? decodeURIComponent(arg) : undefined);
    if (!soft) { v.classList.remove('view'); void v.offsetWidth; v.classList.add('view'); }
  } catch (e) {
    v.innerHTML = `<div class="glass card">${emptyState('Something went wrong', esc(e.message), 'alert')}</div>`;
  }
  refreshCounts();
}
const reload = async () => { await loadHostels(); return route(true); };

async function boot() {
  if (!S.token) return renderLogin();
  renderShell();
  try {
    await loadHostels();
    S.settings = await api('/settings');
  } catch { return; }
  route();
}
window.addEventListener('hashchange', () => S.token && route());

// Delegated clicks: data-act="name" calls ACT[name](dataset, element); data-go navigates.
const ACT = {};
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (a) {
    e.preventDefault();
    e.stopPropagation();
    const fn = ACT[a.dataset.act];
    if (fn) Promise.resolve(fn(a.dataset, a)).catch((err) => toast(err.message, 'error'));
    return;
  }
  const g = e.target.closest('[data-go]');
  if (g) location.hash = '#/' + g.dataset.go;
});

ACT.logout = () => signOut();
ACT.menu = () => $('#sidebar').classList.toggle('open');
ACT.runJobs = async () => {
  const r = await post('/jobs/run');
  toast(r.rent || r.fines ? `Created ${r.rent} monthly fee(s) and ${r.fines} late fine(s)` : 'All monthly fees and fines are up to date');
  reload();
};

// ================================================================ DASHBOARD
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
}

PAGES.dashboard = async () => {
  if (!S.hostels.length) {
    V().innerHTML = `<div class="glass card" style="max-width:640px;margin:40px auto">${emptyState('Create your first hostel',
      'Add a hostel, then its rooms and beds. After that you can add members, collect fees and send WhatsApp messages.', 'building',
      `<button class="btn primary" data-act="addHostel">${icon('plus', 16)} Add hostel</button>`)}</div>`;
    return;
  }
  const d = await api('/dashboard' + hq());
  const f = d.finance, o = d.occupancy, b = d.balances;
  const monthLabel = new Date(d.month + '-01T00:00:00').toLocaleString('en-GB', { month: 'long', year: 'numeric' });
  V().innerHTML = `
  <div class="page-head">
    <div><div class="hello">${greeting()},</div><h2>${esc(S.user[0].toUpperCase() + S.user.slice(1))} · ${S.hostelId ? esc(hostelName(S.hostelId)) : 'All hostels'}</h2></div>
    <div class="btn-row">
      <button class="btn" data-act="runJobs">${icon('refresh', 16)} Generate dues</button>
      <button class="btn" data-act="announce">${icon('megaphone', 16)} Announcement</button>
      <button class="btn primary" data-act="addMember">${icon('plus', 16)} Add member</button>
    </div>
  </div>
  ${d.whatsapp ? '' : `<div class="notice" style="margin-bottom:18px">${icon('chat', 20)}<div><b>WhatsApp is in manual mode.</b> Approving a message opens WhatsApp with the text ready to send. Connect the Meta Cloud API in <a href="#/settings">Settings</a> to send automatically.</div></div>`}
  <div class="grid g-4">
    <div class="glass stat hero"><div class="label"><span class="ic">${icon('cash', 18)}</span>Collected · ${monthLabel}</div>
      <div class="value"><small>PKR</small>${num(f.collected)}</div>
      <div class="foot">Billed ${pkr(f.revenue)} this month</div><div class="bar"></div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('alert', 18)}</span>Outstanding dues</div>
      <div class="value ${b.dues ? 'down' : ''}"><small>PKR</small>${num(b.dues)}</div>
      <div class="foot">${b.defaulters} member(s) with unpaid balance</div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('receipt', 18)}</span>Expenses this month</div>
      <div class="value"><small>PKR</small>${num(f.expenses)}</div>
      <div class="foot"><a href="#/expenses">Manage expenses →</a></div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('chart', 18)}</span>Gross profit</div>
      <div class="value ${f.profit < 0 ? 'down' : 'up'}"><small>PKR</small>${num(f.profit)}</div>
      <div class="foot">Gross margin <b class="${f.margin < 0 ? 'down' : 'up'}">${f.margin}%</b></div></div>
  </div>

  <div class="grid g-main mt">
    <div class="glass card">
      <div class="card-head"><div><h3>Revenue vs expenses</h3><p>Last 6 months</p></div>${legend(FIN_KEYS)}</div>
      ${barChart(d.series, FIN_KEYS)}
    </div>
    <div class="glass card">
      <div class="card-head"><div><h3>Occupancy</h3><p>${o.taken} of ${o.total} beds filled</p></div><a class="btn sm" href="#/rooms">Rooms</a></div>
      ${ring(o.pct, 'occupied')}
      <div class="grid g-2" style="gap:10px;margin-top:18px">
        <div class="list-item"><div class="grow"><small>Active members</small><b>${d.members.n}</b></div></div>
        <div class="list-item"><div class="grow"><small>Free beds</small><b class="up">${o.free}</b></div></div>
        <div class="list-item"><div class="grow"><small>Without meal</small><b>${d.members.no_meal}</b></div></div>
        <div class="list-item"><div class="grow"><small>Deposits held</small><b>${pkr(b.deposits)}</b></div></div>
      </div>
    </div>
  </div>

  <div class="grid g-3 mt">
    <div class="glass card">
      <div class="card-head"><div><h3>Highest dues</h3><p>Send a WhatsApp reminder</p></div>${d.top_dues.length ? `<button class="btn sm" data-act="remindAll">${icon('send', 14)} Remind all</button>` : ''}</div>
      <div class="list">${d.top_dues.map((m) => `<div class="list-item">${avatar(m.name, 'sm')}
        <div class="grow"><b><a href="#/members/${m.id}">${esc(m.name)}</a></b><small>Room ${esc(m.room || '—')} · ${esc(m.hostel)}</small></div>
        <b class="money-neg nowrap">${pkr(m.balance)}</b>
        <button class="icon-btn sm" title="Send due reminder" data-act="remind" data-id="${m.id}">${icon('send', 14)}</button></div>`).join('') || emptyState('No dues 🎉', 'Everyone has paid.', 'check')}</div>
    </div>
    <div class="glass card">
      <div class="card-head"><div><h3>Recent payments</h3><p>Latest money received</p></div><a class="btn sm" href="#/fees">All</a></div>
      <div class="list">${d.recent_payments.map((p) => `<div class="list-item"><span class="avatar sm" style="--h:150">${icon('cash', 15)}</span>
        <div class="grow"><b>${esc(p.member)}</b><small>${fmtDate(p.date)} · ${esc(p.method || TYPE_LABEL[p.source])}</small></div>
        <b class="money-pos nowrap">${pkr(p.amount)}</b></div>`).join('') || emptyState('No payments yet', 'Record a payment from a member’s page.', 'cash')}</div>
    </div>
    <div class="glass card">
      <div class="card-head"><div><h3>Needs your approval</h3><p>Registrations, claims and messages</p></div></div>
      <div class="list">
        ${d.pending_members.map((m) => `<div class="list-item">${avatar(m.name, 'sm')}<div class="grow"><b>${esc(m.name)}</b><small>New registration · Room ${esc(m.room || '—')} ${esc(m.slot || '')}</small></div>
          <button class="icon-btn sm glow" title="Approve" data-act="approveMember" data-id="${m.id}">${icon('check', 15)}</button></div>`).join('')}
        <a class="list-item" href="#/fees"><span class="avatar sm" style="--h:40">${icon('wallet', 15)}</span><div class="grow"><b>Payment claims</b><small>Members who say they paid</small></div><span class="badge ${S.counts.pending_claims ? 'amber' : 'gray'}">${S.counts.pending_claims || 0}</span></a>
        <a class="list-item" href="#/whatsapp"><span class="avatar sm" style="--h:130">${icon('chat', 15)}</span><div class="grow"><b>WhatsApp outbox</b><small>Messages waiting to be sent</small></div><span class="badge ${S.counts.pending_messages ? 'amber' : 'gray'}">${S.counts.pending_messages || 0}</span></a>
      </div>
    </div>
  </div>`;
};

// ================================================================ HOSTELS
PAGES.hostels = async () => {
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">Your properties</div><h2>Hostels</h2></div>
    <button class="btn primary" data-act="addHostel">${icon('plus', 16)} Add hostel</button></div>
  ${S.hostels.length ? `<div class="grid g-3">${S.hostels.map((h) => {
    const pct = h.slots ? Math.round((h.members / h.slots) * 100) : 0;
    return `<div class="glass card">
      <div class="card-head"><div class="row"><div class="brand-logo">${icon('building', 20)}</div><div><h3>${esc(h.name)}</h3><p>${esc(h.address || 'No address')}</p></div></div>
        <div class="btn-row"><button class="icon-btn sm" data-act="editHostel" data-id="${h.id}" title="Edit">${icon('edit', 15)}</button><button class="icon-btn sm" data-act="deleteHostel" data-id="${h.id}" title="Delete">${icon('trash', 15)}</button></div></div>
      <div class="grid g-3" style="gap:10px">
        <div class="list-item"><div class="grow"><small>Rooms</small><b>${h.rooms}</b></div></div>
        <div class="list-item"><div class="grow"><small>Beds</small><b>${h.slots}</b></div></div>
        <div class="list-item"><div class="grow"><small>Members</small><b>${h.members}</b></div></div>
      </div>
      <div style="margin:16px 0 6px" class="row between small"><span class="muted">Occupancy</span><b>${pct}%</b></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <dl class="kv" style="margin-top:16px;grid-template-columns:150px 1fr">
        <dt>Outstanding dues</dt><dd class="${h.dues ? 'money-neg' : ''}">${pkr(h.dues)}</dd>
        <dt>Fee due day</dt><dd>${h.due_day} of every month</dd>
        <dt>Late fine</dt><dd>${pkr(h.late_fine)}</dd>
        <dt>Without-meal discount</dt><dd>${pkr(h.meal_deduction)}</dd>
        <dt>Default deposit</dt><dd>${pkr(h.default_deposit)}</dd>
      </dl>
      <div class="btn-row" style="margin-top:16px">
        <button class="btn sm" data-act="openHostel" data-id="${h.id}">${icon('home', 14)} Open dashboard</button>
        <button class="btn sm" data-act="openHostel" data-id="${h.id}" data-to="rooms">${icon('bed', 14)} Rooms</button>
      </div></div>`;
  }).join('')}</div>` : `<div class="glass card">${emptyState('No hostels yet', 'Add your first hostel to get started.', 'building')}</div>`}`;
};

function hostelForm(h = {}) {
  modal({
    title: h.id ? 'Edit hostel' : 'Add hostel', wide: true, submit: h.id ? 'Save changes' : 'Create hostel',
    body: `<div class="form-grid">
      ${field('Hostel name', inp('name', h.name, 'text', 'required placeholder="e.g. Green Valley Boys Hostel"'), { full: true })}
      ${field('Address', inp('address', h.address))}
      ${field('Office phone', inp('phone', h.phone, 'tel', 'placeholder="0300 1234567"'))}
      <div class="form-section">Fee rules (PKR)</div>
      ${field('Fee due day', inp('due_day', h.due_day ?? 10, 'number', 'min="1" max="28"'), { hint: 'Fees must be paid by this day each month' })}
      ${field('Late fine', inp('late_fine', h.late_fine ?? 500, 'number', 'min="0"'), { hint: 'Added automatically once a month after the due day' })}
      ${field('Without-meal deduction', inp('meal_deduction', h.meal_deduction ?? 5000, 'number', 'min="0"'), { hint: 'Subtracted from bed rent for members without meal' })}
      ${field('Default security deposit', inp('default_deposit', h.default_deposit ?? 10000, 'number', 'min="0"'))}
      ${field('Default mattress charges', inp('default_mattress', h.default_mattress ?? 0, 'number', 'min="0"'))}
      ${field('Payment instructions for members', `<textarea name="payment_info" placeholder="e.g. JazzCash 0300-1234567 (Ali Khan) · Meezan Bank IBAN PK00…">${esc(h.payment_info || '')}</textarea>`, { full: true, hint: 'Shown on the member portal so members know where to pay' })}
    </div>`,
    onSubmit: async (d, close) => {
      if (h.id) await put('/hostels/' + h.id, d); else {
        const r = await post('/hostels', d);
        if (!S.hostels.length) { S.hostelId = String(r.id); localStorage.setItem('hm_hostel', S.hostelId); }
      }
      close(); toast('Hostel saved'); reload();
    },
  });
}
ACT.addHostel = () => hostelForm();
ACT.editHostel = (d) => hostelForm(S.hostels.find((h) => h.id == d.id));
ACT.deleteHostel = async (d) => {
  if (!(await confirmBox('Delete hostel?', `This removes <b>${esc(hostelName(d.id))}</b> with its rooms, beds and expenses.`, 'Delete', true))) return;
  await del('/hostels/' + d.id); toast('Hostel deleted'); reload();
};
ACT.openHostel = (d) => {
  S.hostelId = String(d.id); localStorage.setItem('hm_hostel', S.hostelId);
  location.hash = '#/' + (d.to || 'dashboard');
  route();
};

// ================================================================ ROOMS
PAGES.rooms = async () => {
  if (!S.hostels.length) { location.hash = '#/hostels'; return; }
  const rooms = await api('/rooms' + hq());
  const beds = rooms.flatMap((r) => r.slots);
  const taken = beds.filter((s) => s.member_id).length;
  const groups = {};
  rooms.forEach((r) => (groups[r.hostel] ||= []).push(r));
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">${beds.length} beds · ${taken} occupied · <span class="up">${beds.length - taken} free</span></div><h2>Rooms & beds</h2></div>
    <button class="btn primary" data-act="addRoom">${icon('plus', 16)} Add room</button></div>
  ${rooms.length ? Object.entries(groups).map(([hn, list]) => `
    ${S.hostelId ? '' : `<h3 style="margin:22px 4px 12px" class="row">${icon('building', 18)} ${esc(hn)}</h3>`}
    <div class="rooms-grid">${list.map((r) => {
      const free = r.slots.filter((s) => !s.member_id).length;
      return `<div class="glass room-card">
        <div class="top"><div><div class="dim small">ROOM</div><h4>${esc(r.number)}</h4><div class="meta">${r.floor ? esc(r.floor) + ' · ' : ''}${pkr(r.rent_per_slot)} / bed</div></div>
          <div class="btn-row"><span class="badge ${free ? 'green' : 'gray'}">${free ? free + ' free' : 'Full'}</span>
          <button class="icon-btn sm" data-act="editRoom" data-id="${r.id}" title="Edit">${icon('edit', 14)}</button>
          <button class="icon-btn sm" data-act="deleteRoom" data-id="${r.id}" title="Delete">${icon('trash', 14)}</button></div></div>
        <div class="beds">${r.slots.map((s) => s.member_id
          ? `<button class="bed-tile taken ${s.member_status === 'pending' ? 'pending' : ''}" data-go="members/${s.member_id}">${avatar(s.member_name, 'sm')}<span class="t"><b>${esc(s.member_name)}</b><small>${esc(s.label)}${s.member_status === 'pending' ? ' · pending' : ''}</small></span></button>`
          : `<button class="bed-tile" data-act="addMember" data-slot="${s.id}" data-hostel="${r.hostel_id}">${icon('plus', 16)}<span class="t"><b>${esc(s.label)}</b><small>Free · add member</small></span></button>`).join('')}</div>
      </div>`;
    }).join('')}</div>`).join('') : `<div class="glass card">${emptyState('No rooms yet', 'Add rooms and set how many beds (slots) each one has.', 'bed', `<button class="btn primary" data-act="addRoom">${icon('plus', 16)} Add room</button>`)}</div>`}`;
  S.rooms = rooms;
};

function roomForm(r = {}) {
  modal({
    title: r.id ? `Edit room ${r.number}` : 'Add room', submit: r.id ? 'Save' : 'Add room',
    body: `<div class="form-grid">
      ${r.id ? '' : field('Hostel', sel('hostel_id', hostelOpts(), defaultHostel()), { full: true })}
      ${field('Room number', inp('number', r.number, 'text', 'required placeholder="e.g. 101"'))}
      ${field('Floor', inp('floor', r.floor, 'text', 'placeholder="e.g. Ground floor"'))}
      ${field('Beds (slots)', inp('slots', r.slots?.length ?? 2, 'number', 'min="1" max="20"'))}
      ${field('Rent per bed (with meal)', inp('rent_per_slot', r.rent_per_slot ?? '', 'number', 'min="0" placeholder="e.g. 18000"'), { hint: 'Members without meal pay this minus the hostel’s meal deduction' })}
      ${field('Notes', inp('notes', r.notes, 'text', 'placeholder="AC, attached bath…"'), { full: true })}
    </div>`,
    onSubmit: async (d, close) => {
      if (r.id) await put('/rooms/' + r.id, d); else await post('/rooms', d);
      close(); toast('Room saved'); reload();
    },
  });
}
ACT.addRoom = () => roomForm();
ACT.editRoom = (d) => roomForm(S.rooms.find((r) => r.id == d.id));
ACT.deleteRoom = async (d) => {
  if (!(await confirmBox('Delete room?', 'The room and its beds will be removed.', 'Delete', true))) return;
  await del('/rooms/' + d.id); toast('Room deleted'); reload();
};

// ================================================================ MEMBERS
PAGES.members = async (id) => {
  if (id) return memberDetail(id);
  const list = await api('/members' + hq());
  const tab = S.tabs.members || 'active';
  const counts = { active: 0, pending: 0, left: 0, all: 0 };
  list.forEach((m) => { if (counts[m.status] != null) counts[m.status]++; if (m.status !== 'rejected') counts.all++; });
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">${counts.active} active · ${counts.pending} waiting for approval</div><h2>Members</h2></div>
    <div class="btn-row"><button class="btn" data-go="registration">${icon('qr', 16)} Registration QR</button><button class="btn primary" data-act="addMember">${icon('plus', 16)} Add member</button></div></div>
  <div class="row between wrap" style="margin-bottom:6px">
    <div class="tabs">${[['active', 'Active'], ['pending', 'Pending'], ['left', 'Left'], ['all', 'All']].map(([k, l]) =>
      `<button class="tab ${tab === k ? 'active' : ''}" data-act="memberTab" data-tab="${k}">${l}<span class="count">${counts[k]}</span></button>`).join('')}</div>
    <label class="search" style="max-width:320px">${icon('search', 17)}<input id="mq" placeholder="Filter by name, phone, room…" value="${esc(S.q)}"></label>
  </div>
  <div class="glass card" style="padding:12px 16px"><div class="table-wrap" id="mtable"></div></div>`;
  const draw = () => {
    const q = S.q.toLowerCase();
    const rows = list.filter((m) => (tab === 'all' ? m.status !== 'rejected' : m.status === tab) &&
      (!q || [m.name, m.phone, m.cnic, m.room, m.father_name, m.institute].some((x) => String(x || '').toLowerCase().includes(q))));
    $('#mtable').innerHTML = rows.length ? `<table class="table"><thead><tr><th>Member</th><th>Room / bed</th><th>Meal</th><th class="r">Monthly fee</th><th class="r">Balance</th><th class="r">Deposit held</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((m) => `<tr class="click" data-go="members/${m.id}">
        <td><div class="person">${avatar(m.name)}<div><b>${esc(m.name)}</b><small>${esc(m.phone)}${S.hostelId ? '' : ' · ' + esc(m.hostel)}</small></div></div></td>
        <td>${m.room ? `Room ${esc(m.room)} <span class="dim">· ${esc(m.slot)}</span>` : '<span class="dim">—</span>'}</td>
        <td>${mealBadge(m.meal)}</td>
        <td class="r nowrap">${pkr(m.monthly_fee)}</td>
        <td class="r nowrap">${balCell(m.balance)}</td>
        <td class="r nowrap">${pkr(m.deposit_held)}</td>
        <td>${statusBadge(m.status)}</td>
        <td class="actions">${m.status === 'pending'
          ? `<button class="btn sm green" data-act="approveMember" data-id="${m.id}">${icon('check', 14)} Approve</button> <button class="btn sm danger" data-act="rejectMember" data-id="${m.id}">${icon('x', 14)}</button>`
          : m.status === 'active' ? `<button class="btn sm" data-act="payment" data-id="${m.id}">${icon('cash', 14)} Pay</button>` : ''}</td>
      </tr>`).join('')}</tbody></table>` : emptyState('No members here', S.q ? 'Nothing matches your search.' : 'Add a member or share the registration QR code.', 'users');
  };
  draw();
  $('#mq').addEventListener('input', (e) => { S.q = e.target.value; draw(); });
};
ACT.memberTab = (d) => { S.tabs.members = d.tab; route(true); };

ACT.approveMember = async (d) => {
  const m = (await api('/members/' + d.id)).member;
  modal({
    title: `Approve ${m.name}`, submit: 'Approve & activate',
    body: `<div class="notice" style="margin-bottom:14px">${icon('bed', 20)}<div>Room <b>${esc(m.room)}</b> · ${esc(m.slot)} at ${esc(m.hostel)} · ${m.meal ? 'With meal' : 'Without meal'}</div></div>
    <dl class="kv"><dt>Phone</dt><dd>${esc(m.phone)}</dd><dt>CNIC</dt><dd>${esc(m.cnic || '—')}</dd><dt>Guardian</dt><dd>${esc(m.guardian_phone || '—')}</dd>
      <dt>Monthly fee</dt><dd>${pkr(m.monthly_fee)}</dd><dt>Security deposit</dt><dd>${pkr(m.security_deposit)}</dd><dt>Mattress</dt><dd>${pkr(m.mattress)}</dd></dl>
    <p class="small dim">To change fees or the bed first, use “Edit” on the member page. Approving creates the deposit, mattress and first-month charges.</p>
    <label class="check"><input type="checkbox" name="send_welcome" checked> Send welcome message on WhatsApp</label>`,
    onSubmit: async (f, close) => { await post(`/members/${d.id}/approve`, f); close(); queuedToast('Member approved'); reload(); },
  });
};
ACT.rejectMember = async (d) => {
  if (!(await confirmBox('Reject registration?', 'The bed will be released for others.', 'Reject', true))) return;
  await post(`/members/${d.id}/reject`); toast('Registration rejected'); reload();
};

/** Admin form for adding/editing a member with visual room & bed selection. */
async function memberForm(m = null, preset = {}) {
  if (!S.hostels.length) { toast('Create a hostel first', 'error'); location.hash = '#/hostels'; return; }
  const hid = m?.hostel_id || preset.hostel || defaultHostel();
  const H = (id) => S.hostels.find((h) => String(h.id) === String(id));
  let hostel = H(hid);
  let slotId = m?.slot_id || (preset.slot ? Number(preset.slot) : null);
  let rent = 0, rooms = [];
  const meal = m ? m.meal : 1;
  const { form } = modal({
    title: m ? `Edit ${m.name}` : 'Add member', wide: true, submit: m ? 'Save changes' : 'Add member',
    body: `<div class="form-grid">
      ${m ? '' : field('Hostel', sel('hostel_id', hostelOpts(), hid), { full: true })}
      <div class="form-section">Room & bed</div>
      <div class="full" id="bedPick"><div class="spinner" style="margin:10px auto"></div></div>
      <input type="hidden" name="slot_id" value="${slotId || ''}">
      <div class="form-section">Personal details</div>
      ${field('Full name', inp('name', m?.name, 'text', 'required'))}
      ${field('Father’s name', inp('father_name', m?.father_name))}
      ${field('WhatsApp number', inp('phone', m?.phone, 'tel', 'required placeholder="03001234567"'), { hint: 'Reminders and receipts go to this number' })}
      ${field('Guardian phone', inp('guardian_phone', m?.guardian_phone, 'tel'))}
      ${field('CNIC / B-Form', inp('cnic', m?.cnic, 'text', 'placeholder="35202-1234567-1"'))}
      ${field('Email', inp('email', m?.email, 'email'))}
      ${field('Institute / workplace', inp('institute', m?.institute))}
      ${field('Join date', inp('join_date', m?.join_date || todayStr(), 'date'))}
      ${field('Home address', inp('address', m?.address), { full: true })}
      <div class="form-section">Fees (PKR)</div>
      <div class="field full"><span>Meal plan</span><div class="seg">
        <label><input type="radio" name="meal" value="1" ${meal ? 'checked' : ''}><span>${icon('meal', 15)} With meal</span></label>
        <label><input type="radio" name="meal" value="0" ${meal ? '' : 'checked'}><span>Without meal <b id="dedLbl"></b></span></label></div></div>
      ${field('Monthly fee', inp('monthly_fee', m?.monthly_fee ?? '', 'number', 'min="0"'), { hint: '<span id="feeHint">Bed rent minus meal deduction — you can change it</span>' })}
      ${m && m.status !== 'pending' ? '' : `
        ${field('Security deposit', inp('security_deposit', m?.security_deposit ?? hostel.default_deposit, 'number', 'min="0"'))}
        ${field('Mattress charges', inp('mattress', m?.mattress ?? hostel.default_mattress, 'number', 'min="0"'))}
        ${m ? '' : field('Other one-time charges', inp('other_charges', 0, 'number', 'min="0"'))}
        ${m ? '' : field('Other charges description', inp('other_desc', '', 'text', 'placeholder="e.g. Admission fee"'))}`}
      ${field('Notes', `<textarea name="notes" style="min-height:70px">${esc(m?.notes || '')}</textarea>`, { full: true })}
      ${m ? '' : `<label class="check full"><input type="checkbox" name="send_welcome" checked> Send welcome message with portal link on WhatsApp</label>`}
    </div>`,
    onSubmit: async (d, close) => {
      d.meal = d.meal === '1';
      if (!d.slot_id) throw new Error('Select a room and bed');
      if (m) { await put('/members/' + m.id, d); close(); toast('Member updated'); reload(); }
      else {
        const r = await post('/members', d);
        close(); queuedToast('Member added'); location.hash = '#/members/' + r.id;
        await loadHostels();
      }
    },
  });
  const feeInput = form.querySelector('[name=monthly_fee]');
  const recalc = () => {
    const withMeal = form.querySelector('[name=meal]:checked').value === '1';
    if (rent) feeInput.value = Math.max(0, rent - (withMeal ? 0 : hostel.meal_deduction));
    $('#feeHint', form).textContent = rent ? `Bed rent ${pkr(rent)}${withMeal ? '' : ` − ${pkr(hostel.meal_deduction)} (no meal)`}` : 'Select a bed to calculate';
  };
  const loadBeds = async () => {
    $('#dedLbl', form).textContent = `(−${num(hostel.meal_deduction)})`;
    rooms = await api('/rooms?hostel_id=' + hostel.id);
    const cur = rooms.find((r) => r.slots.some((s) => s.id === slotId));
    if (!cur) { slotId = null; form.querySelector('[name=slot_id]').value = ''; }
    rent = cur?.rent_per_slot || 0;
    renderBedPicker($('#bedPick', form), rooms, slotId, (sid, room) => {
      slotId = sid; form.querySelector('[name=slot_id]').value = sid; rent = room.rent_per_slot; recalc();
    });
    if (!m) recalc(); else if (rent) $('#feeHint', form).textContent = `Bed rent ${pkr(rent)} · ${pkr(hostel.meal_deduction)} less without meal`;
  };
  form.querySelectorAll('[name=meal]').forEach((r) => r.addEventListener('change', recalc));
  form.querySelector('[name=hostel_id]')?.addEventListener('change', (e) => {
    hostel = H(e.target.value);
    form.querySelector('[name=security_deposit]').value = hostel.default_deposit;
    form.querySelector('[name=mattress]').value = hostel.default_mattress;
    slotId = null; loadBeds();
  });
  loadBeds();
}
ACT.addMember = (d) => memberForm(null, d);

// ---------------------------------------------------------------- Member detail
async function memberDetail(id) {
  const d = await api('/members/' + id);
  const m = d.member;
  S.member = d;
  // Ledger: charges (debit) and payments (credit) with running balance
  const rows = [
    ...d.charges.map((c) => ({ ...c, kind: 'charge', debit: c.amount })),
    ...d.payments.map((p) => ({ ...p, kind: 'payment', credit: p.amount, type: p.source, description: [p.method, p.reference, p.note].filter(Boolean).join(' · ') })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? a.id - b.id : a.kind === 'charge' ? -1 : 1));
  let run = 0;
  rows.forEach((r) => { run += (r.debit || 0) - (r.credit || 0); r.bal = run; });
  const paid = d.payments.filter((p) => p.source !== 'deposit').reduce((a, p) => a + p.amount, 0);
  const active = m.status === 'active';
  V().innerHTML = `
  <a href="#/members" class="btn ghost sm" style="margin-bottom:12px">${icon('back', 15)} All members</a>
  <div class="glass profile-head">
    ${avatar(m.name, 'lg')}
    <div class="info">
      <h2>${esc(m.name)} ${statusBadge(m.status)} ${mealBadge(m.meal)}</h2>
      <div class="profile-meta">
        <span>${icon('phone', 15)} ${esc(m.phone)}</span>
        <span>${icon('bed', 15)} ${m.room ? `Room ${esc(m.room)} · ${esc(m.slot)}` : 'No bed'}</span>
        <span>${icon('building', 15)} ${esc(m.hostel)}</span>
        <span>${icon('clock', 15)} ${m.status === 'left' ? 'Left ' + fmtDate(m.leave_date) : 'Joined ' + fmtDate(m.join_date)}</span>
      </div>
    </div>
    <div class="btn-row">
      ${m.status === 'pending' ? `<button class="btn green" data-act="approveMember" data-id="${m.id}">${icon('check', 16)} Approve</button><button class="btn danger" data-act="rejectMember" data-id="${m.id}">Reject</button>` : ''}
      ${active ? `<button class="btn primary" data-act="payment" data-id="${m.id}">${icon('cash', 16)} Record payment</button>` : ''}
      ${m.status !== 'rejected' ? `<button class="btn" data-act="editMember">${icon('edit', 16)} Edit</button>` : ''}
    </div>
  </div>

  <div class="grid g-4 mt">
    <div class="glass stat hero"><div class="label"><span class="ic">${icon('wallet', 18)}</span>Balance due</div><div class="value ${m.balance > 0 ? 'down' : 'up'}"><small>PKR</small>${num(Math.max(m.balance, 0))}</div><div class="foot">${m.balance < 0 ? `Advance ${pkr(-m.balance)}` : m.balance > 0 ? 'Unpaid' : 'All clear'}</div><div class="bar"></div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('shield', 18)}</span>Security deposit held</div><div class="value"><small>PKR</small>${num(m.deposit_held)}</div><div class="foot">of ${pkr(m.security_deposit)}${m.deposit_refunded ? ` · refunded ${pkr(m.deposit_refunded)}` : ''}</div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('home', 18)}</span>Monthly fee</div><div class="value"><small>PKR</small>${num(m.monthly_fee)}</div><div class="foot">${m.meal ? 'Including meal' : `Without meal (−${pkr(d.hostel.meal_deduction)})`}</div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('cash', 18)}</span>Total paid</div><div class="value"><small>PKR</small>${num(paid)}</div><div class="foot">${d.payments.length} payment(s)</div></div>
  </div>

  ${active ? `<div class="glass card mt" style="padding:14px 16px"><div class="btn-row">
    <button class="btn sm" data-act="fine" data-id="${m.id}">${icon('alert', 14)} Add fine</button>
    <button class="btn sm" data-act="charge" data-id="${m.id}">${icon('plus', 14)} Add charge</button>
    <button class="btn sm" data-act="deductDeposit" data-id="${m.id}" ${m.deposit_held > 0 ? '' : 'disabled'}>${icon('shield', 14)} Deduct from deposit</button>
    <button class="btn sm" data-act="remind" data-id="${m.id}" ${m.balance > 0 ? '' : 'disabled'}>${icon('send', 14)} Send due reminder</button>
    <button class="btn sm" data-act="messageMember" data-id="${m.id}">${icon('chat', 14)} WhatsApp message</button>
    <button class="btn sm" data-act="moveMember">${icon('move', 14)} Change room</button>
    <span style="flex:1"></span>
    <button class="btn sm danger" data-act="checkout" data-id="${m.id}">${icon('door', 14)} Checkout</button>
  </div></div>` : ''}

  <div class="grid g-main mt">
    <div class="glass card">
      <div class="card-head"><div><h3>Account ledger</h3><p>Every charge, fine and payment</p></div></div>
      <div class="table-wrap">${rows.length ? `<table class="table"><thead><tr><th>Date</th><th>Details</th><th class="r">Charge</th><th class="r">Paid</th><th class="r">Balance</th><th></th></tr></thead><tbody>
        ${rows.slice().reverse().map((r) => `<tr>
          <td class="nowrap">${fmtDate(r.date)}</td>
          <td><span class="badge ${r.kind === 'payment' ? (r.type === 'deposit' ? 'blue' : 'green') : r.type === 'fine' ? 'red' : r.type === 'security' ? 'blue' : 'violet'}">${TYPE_LABEL[r.type] || r.type}</span> <span class="muted small">${esc(r.kind === 'charge' && r.type !== 'fine' && r.description === TYPE_LABEL[r.type] ? '' : r.description || '')}</span></td>
          <td class="r nowrap">${r.debit ? pkr(r.debit) : ''}</td>
          <td class="r nowrap money-pos">${r.credit ? pkr(r.credit) : ''}</td>
          <td class="r nowrap">${balCell(r.bal)}</td>
          <td class="actions"><button class="icon-btn sm" title="${r.kind === 'charge' ? 'Remove / waive this charge' : 'Delete this payment'}" data-act="${r.kind === 'charge' ? 'delCharge' : 'delPayment'}" data-id="${r.id}">${icon('trash', 13)}</button></td>
        </tr>`).join('')}</tbody></table>` : emptyState('No transactions', 'Charges appear here once the member is approved.', 'receipt')}</div>
    </div>
    <div class="grid" style="align-content:start">
      ${m.status !== 'rejected' ? `<div class="glass card">
        <div class="card-head"><div><h3>Member portal</h3><p>Member checks dues and submits payment claims</p></div></div>
        <div class="qr-box"><img src="${d.portal.qr}" alt="Portal QR code"></div>
        <div class="linkbox" style="margin-top:14px"><code>${esc(d.portal.url)}</code><button class="icon-btn sm" data-act="copy" data-text="${esc(d.portal.url)}">${icon('copy', 14)}</button></div>
        <button class="btn sm block" style="margin-top:10px" data-act="sendPortal" data-id="${m.id}">${icon('send', 14)} Send portal link on WhatsApp</button>
      </div>` : ''}
      <div class="glass card"><div class="card-head"><h3>Details</h3></div>
        <dl class="kv">
          <dt>Father’s name</dt><dd>${esc(m.father_name || '—')}</dd>
          <dt>CNIC</dt><dd>${esc(m.cnic || '—')}</dd>
          <dt>Guardian phone</dt><dd>${esc(m.guardian_phone || '—')}</dd>
          <dt>Email</dt><dd>${esc(m.email || '—')}</dd>
          <dt>Institute / work</dt><dd>${esc(m.institute || '—')}</dd>
          <dt>Address</dt><dd>${esc(m.address || '—')}</dd>
          <dt>Registered via</dt><dd>${m.source === 'link' ? 'QR / link' : 'Admin form'}</dd>
          ${m.notes ? `<dt>Notes</dt><dd>${esc(m.notes)}</dd>` : ''}
        </dl></div>
      ${d.claims.length ? `<div class="glass card"><div class="card-head"><h3>Payment claims</h3></div><div class="list">${d.claims.map((c) => `<div class="list-item">
        <div class="grow"><b>${pkr(c.amount)} · ${esc(c.method || '')}</b><small>${esc(c.reference || '')} · ${fmtDate(c.created_at)}</small></div>
        ${c.status === 'pending' ? `<button class="icon-btn sm glow" data-act="approveClaim" data-id="${c.id}" data-amount="${c.amount}" title="Approve">${icon('check', 14)}</button><button class="icon-btn sm" data-act="rejectClaim" data-id="${c.id}" title="Reject">${icon('x', 14)}</button>` : statusBadge(c.status === 'approved' ? 'active' : 'rejected').replace(/active|rejected/, c.status)}</div>`).join('')}</div></div>` : ''}
      <div class="glass card"><div class="card-head"><h3>WhatsApp history</h3></div><div class="list">${d.messages.slice(0, 8).map((x) => `<div>
        <div class="row between small" style="margin-bottom:6px"><span class="badge ${KIND_BADGE[x.kind] || 'gray'}">${x.kind}</span><span class="dim">${fmtDate(x.created_at, true)} · ${x.status}</span></div>
        <div class="msg-bubble">${esc(x.body)}</div></div>`).join('') || '<div class="empty sm">No messages yet</div>'}</div></div>
    </div>
  </div>`;
}
PAGES.member = memberDetail;

ACT.editMember = () => memberForm(S.member.member);
ACT.moveMember = () => memberForm(S.member.member);
ACT.copy = (d) => copyText(d.text);
ACT.sendPortal = async (d) => {
  const m = S.member.member;
  const r = await post(`/members/${d.id}/message`, { body: `Dear ${m.name}, here is your ${m.hostel} member portal. Check your dues and submit payments here: ${S.member.portal.url}` });
  await sendMsg(r.id);
};

function paymentForm(memberId, member) {
  modal({
    title: `Record payment${member ? ' · ' + member.name : ''}`, submit: 'Save payment',
    body: `<div class="form-grid">
      ${member ? `<div class="full notice">${icon('wallet', 20)}<div>Current balance: <b>${pkr(Math.max(member.balance, 0))}</b></div></div>` : ''}
      ${field('Amount received (PKR)', inp('amount', member && member.balance > 0 ? member.balance : '', 'number', 'min="1" required'))}
      ${field('Date', inp('date', todayStr(), 'date'))}
      ${field('Method', sel('method', METHODS.map((x) => [x, x]), 'Cash'))}
      ${field('Reference / transaction ID', inp('reference'))}
      ${field('Note', inp('note'), { full: true })}
      <label class="check full"><input type="checkbox" name="notify" checked> Send payment receipt on WhatsApp</label>
    </div>`,
    onSubmit: async (f, close) => { await post('/payments', { ...f, member_id: memberId }); close(); queuedToast('Payment recorded'); reload(); },
  });
}
ACT.payment = async (d) => {
  const member = S.member?.member?.id == d.id ? S.member.member : (await api('/members/' + d.id)).member;
  paymentForm(d.id, member);
};
ACT.fine = (d) => modal({
  title: 'Add fine', submit: 'Add fine',
  body: `<div class="form-grid">
    ${field('Amount (PKR)', inp('amount', '', 'number', 'min="1" required'))}
    ${field('Date', inp('date', todayStr(), 'date'))}
    ${field('Reason', inp('description', '', 'text', 'placeholder="e.g. Late night entry, damage to furniture"'), { full: true })}
    <label class="check full"><input type="checkbox" name="notify" checked> Notify member on WhatsApp</label></div>`,
  onSubmit: async (f, close) => { await post('/charges', { ...f, type: 'fine', member_id: d.id }); close(); queuedToast('Fine added'); reload(); },
});
ACT.charge = (d) => modal({
  title: 'Add charge', submit: 'Add charge',
  body: `<div class="form-grid">
    ${field('Type', sel('type', [['other', 'Other'], ['mattress', 'Mattress'], ['rent', 'Monthly fee / rent']], 'other'))}
    ${field('Amount (PKR)', inp('amount', '', 'number', 'min="1" required'))}
    ${field('Description', inp('description', '', 'text', 'placeholder="e.g. Electricity share, laundry"'), { full: true })}
    ${field('Date', inp('date', todayStr(), 'date'))}</div>`,
  onSubmit: async (f, close) => { await post('/charges', { ...f, member_id: d.id }); close(); toast('Charge added'); reload(); },
});
ACT.deductDeposit = (d) => {
  const m = S.member.member;
  modal({
    title: 'Deduct from security deposit', submit: 'Deduct',
    body: `<div class="form-grid">
      <div class="full notice">${icon('shield', 20)}<div>Deposit held: <b>${pkr(m.deposit_held)}</b> · Balance due: <b>${pkr(Math.max(m.balance, 0))}</b><br><span class="small">The amount is moved from the deposit to pay off dues and fines.</span></div></div>
      ${field('Amount (PKR)', inp('amount', Math.min(Math.max(m.balance, 0), m.deposit_held) || '', 'number', `min="1" max="${m.deposit_held}" required`))}
      ${field('Note', inp('note', 'Fine/dues adjusted from security deposit'))}
      <label class="check full"><input type="checkbox" name="notify" checked> Notify member on WhatsApp</label></div>`,
    onSubmit: async (f, close) => { await post(`/members/${d.id}/deduct-deposit`, f); close(); queuedToast('Deducted from deposit'); reload(); },
  });
};
ACT.remind = async (d) => { await post(`/members/${d.id}/remind`); queuedToast('Due reminder created'); refreshCounts(); if (S.page === 'members') reload(); };
ACT.remindAll = async () => {
  const r = await post('/dues/remind-all', { hostel_id: S.hostelId });
  queuedToast(`${r.count} due reminder(s) created`); refreshCounts();
};
ACT.messageMember = (d) => {
  const m = S.member.member;
  modal({
    title: `WhatsApp ${m.name}`, submit: 'Send',
    body: `<div class="form-grid">
      ${field('Send to', sel('to', [['member', `Member · ${m.phone}`], ...(m.guardian_phone ? [['guardian', `Guardian · ${m.guardian_phone}`]] : [])], 'member'), { full: true })}
      ${field('Message', '<textarea name="body" required placeholder="Type your message…"></textarea>', { full: true })}</div>`,
    onSubmit: async (f, close) => { const r = await post(`/members/${d.id}/message`, f); close(); await sendMsg(r.id); reload(); },
  });
};
ACT.checkout = (d) => {
  const m = S.member.member;
  const cut = Math.min(Math.max(m.balance, 0), m.deposit_held);
  modal({
    title: `Checkout ${m.name}`, submit: 'Complete checkout',
    body: `<div class="form-grid">
      <div class="full notice amber">${icon('door', 20)}<div>
        Balance due: <b>${pkr(Math.max(m.balance, 0))}</b> · Deposit held: <b>${pkr(m.deposit_held)}</b><br>
        ${cut ? `${pkr(cut)} will be deducted from the deposit. ` : ''}Refund to member: <b>${pkr(m.deposit_held - cut)}</b>
        ${m.balance - cut > 0 ? `<br>Still unpaid after deposit: <b>${pkr(m.balance - cut)}</b>` : ''}</div></div>
      ${field('Leaving date', inp('leave_date', todayStr(), 'date'))}
      <label class="check full"><input type="checkbox" name="notify" checked> Send checkout message on WhatsApp</label></div>`,
    onSubmit: async (f, close) => { const r = await post(`/members/${d.id}/checkout`, f); close(); toast(`Checked out · refund ${pkr(r.refund)}`); reload(); },
  });
};
ACT.delCharge = async (d) => {
  if (!(await confirmBox('Remove this charge?', 'Use this to waive a fine or fix a mistake.', 'Remove', true))) return;
  await del('/charges/' + d.id); toast('Charge removed'); reload();
};
ACT.delPayment = async (d) => {
  if (!(await confirmBox('Delete this payment?', 'The amount will be added back to the member’s balance.', 'Delete', true))) return;
  await del('/payments/' + d.id); toast('Payment deleted'); reload();
};

// ================================================================ FEES & DUES
PAGES.fees = async () => {
  const tab = S.tabs.fees || 'dues';
  const [dues, claims] = await Promise.all([api('/dues' + hq()), api('/claims' + hq({ status: 'pending' }))]);
  const total = dues.reduce((a, m) => a + m.balance, 0);
  let body = '';
  if (tab === 'dues') {
    body = dues.length ? `<table class="table"><thead><tr><th>Member</th><th>Room</th><th class="r">Monthly fee</th><th>Last payment</th><th class="r">Balance due</th><th></th></tr></thead><tbody>
      ${dues.map((m) => `<tr class="click" data-go="members/${m.id}">
        <td><div class="person">${avatar(m.name)}<div><b>${esc(m.name)}</b><small>${esc(m.phone)}</small></div></div></td>
        <td>${m.room ? 'Room ' + esc(m.room) : '—'} <span class="dim small">${S.hostelId ? '' : esc(m.hostel)}</span></td>
        <td class="r nowrap">${pkr(m.monthly_fee)}</td>
        <td class="nowrap">${m.last_payment ? `${pkr(m.last_payment.amount)} <span class="dim small">· ${fmtDate(m.last_payment.date)}</span>` : '<span class="dim">Never</span>'}</td>
        <td class="r nowrap money-neg">${pkr(m.balance)}</td>
        <td class="actions">
          <button class="btn sm" data-act="remind" data-id="${m.id}">${icon('send', 13)} Remind</button>
          ${m.deposit_held > 0 ? `<button class="btn sm" data-act="deductFromList" data-id="${m.id}" title="Deduct from deposit">${icon('shield', 13)}</button>` : ''}
          <button class="btn sm primary" data-act="payment" data-id="${m.id}">${icon('cash', 13)} Pay</button></td></tr>`).join('')}</tbody></table>`
      : emptyState('No dues', 'All active members are fully paid.', 'check');
  } else if (tab === 'claims') {
    body = claims.length ? `<table class="table"><thead><tr><th>Member</th><th class="r">Amount</th><th>Method / reference</th><th>Note</th><th>Submitted</th><th class="r">Balance</th><th></th></tr></thead><tbody>
      ${claims.map((c) => `<tr>
        <td><div class="person">${avatar(c.member)}<div><b><a href="#/members/${c.member_id}">${esc(c.member)}</a></b><small>Room ${esc(c.room || '—')} · ${esc(c.hostel)}</small></div></div></td>
        <td class="r nowrap"><b>${pkr(c.amount)}</b></td>
        <td>${esc(c.method || '—')}<br><span class="dim small">${esc(c.reference || '')}</span></td>
        <td class="small muted">${esc(c.note || '')}</td>
        <td class="nowrap small">${fmtDate(c.created_at, true)}</td>
        <td class="r nowrap">${balCell(c.balance)}</td>
        <td class="actions"><button class="btn sm green" data-act="approveClaim" data-id="${c.id}" data-amount="${c.amount}">${icon('check', 13)} Approve</button>
          <button class="btn sm danger" data-act="rejectClaim" data-id="${c.id}">${icon('x', 13)}</button></td></tr>`).join('')}</tbody></table>`
      : emptyState('No payment claims', 'When members pay online and submit a claim from their portal, it appears here for approval.', 'wallet');
  } else {
    const pays = await api('/payments' + hq());
    body = pays.length ? `<table class="table"><thead><tr><th>Date</th><th>Member</th><th>Method</th><th>Reference</th><th>Source</th><th class="r">Amount</th><th></th></tr></thead><tbody>
      ${pays.map((p) => `<tr><td class="nowrap">${fmtDate(p.date)}</td><td><a href="#/members/${p.member_id}">${esc(p.member)}</a> <span class="dim small">${S.hostelId ? '' : esc(p.hostel)}</span></td>
        <td>${esc(p.method || '—')}</td><td class="small muted">${esc(p.reference || '')}</td>
        <td><span class="badge ${p.source === 'deposit' ? 'blue' : p.source === 'claim' ? 'violet' : 'green'}">${TYPE_LABEL[p.source]}</span></td>
        <td class="r nowrap money-pos">${pkr(p.amount)}</td>
        <td class="actions"><button class="icon-btn sm" data-act="delPayment" data-id="${p.id}">${icon('trash', 13)}</button></td></tr>`).join('')}</tbody></table>`
      : emptyState('No payments yet', 'Payments you record will be listed here.', 'cash');
  }
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">${dues.length} member(s) owe <b class="down">${pkr(total)}</b></div><h2>Fees & dues</h2></div>
    <div class="btn-row"><button class="btn" data-act="runJobs">${icon('refresh', 16)} Generate monthly fees & fines</button>
      <button class="btn primary" data-act="remindAll" ${dues.length ? '' : 'disabled'}>${icon('send', 16)} Remind everyone with dues</button></div></div>
  <div class="tabs" style="margin-bottom:6px">
    <button class="tab ${tab === 'dues' ? 'active' : ''}" data-act="feesTab" data-tab="dues">Dues<span class="count">${dues.length}</span></button>
    <button class="tab ${tab === 'claims' ? 'active' : ''}" data-act="feesTab" data-tab="claims">Payment claims<span class="count">${claims.length}</span></button>
    <button class="tab ${tab === 'payments' ? 'active' : ''}" data-act="feesTab" data-tab="payments">Payments received</button>
  </div>
  <div class="glass card" style="padding:12px 16px"><div class="table-wrap">${body}</div></div>
  <p class="small dim" style="margin:12px 4px">Monthly fees are created automatically on the 1st of each month, and the late fine is added once after each hostel’s due day. Every reminder goes to the WhatsApp outbox for your approval.</p>`;
};
ACT.feesTab = (d) => { S.tabs.fees = d.tab; route(true); };
ACT.deductFromList = async (d) => { S.member = await api('/members/' + d.id); ACT.deductDeposit(d); };
ACT.approveClaim = (d) => modal({
  title: 'Approve payment claim', submit: 'Approve',
  body: `<div class="form-grid">
    <div class="full notice">${icon('check', 20)}<div>Check that the money has arrived in your account before approving.</div></div>
    ${field('Amount received (PKR)', inp('amount', d.amount, 'number', 'min="1" required'), { full: true })}
    <label class="check full"><input type="checkbox" name="notify" checked> Send payment receipt on WhatsApp</label></div>`,
  onSubmit: async (f, close) => { await post(`/claims/${d.id}/approve`, f); close(); queuedToast('Claim approved'); reload(); },
});
ACT.rejectClaim = async (d) => {
  if (!(await confirmBox('Reject this claim?', 'The member will be told the payment could not be verified.', 'Reject', true))) return;
  await post(`/claims/${d.id}/reject`); queuedToast('Claim rejected'); reload();
};

// ================================================================ EXPENSES
PAGES.expenses = async () => {
  const now = todayStr();
  S.expFrom ||= now.slice(0, 7) + '-01';
  S.expTo ||= now;
  const list = await api('/expenses' + hq({ from: S.expFrom, to: S.expTo }));
  const total = list.reduce((a, e) => a + e.amount, 0);
  const byCat = Object.entries(list.reduce((a, e) => ((a[e.category] = (a[e.category] || 0) + e.amount), a), {}))
    .map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">Total for the period</div><h2>${pkr(total)}</h2></div>
    <div class="btn-row">
      <label class="field"><input type="date" id="exFrom" value="${S.expFrom}"></label>
      <label class="field"><input type="date" id="exTo" value="${S.expTo}"></label>
      <button class="btn primary" data-act="addExpense">${icon('plus', 16)} Add expense</button></div></div>
  <div class="grid g-main">
    <div class="glass card" style="padding:12px 16px"><div class="table-wrap">${list.length ? `<table class="table"><thead><tr><th>Date</th><th>Category</th><th>Description</th>${S.hostelId ? '' : '<th>Hostel</th>'}<th class="r">Amount</th><th></th></tr></thead><tbody>
      ${list.map((e) => `<tr><td class="nowrap">${fmtDate(e.date)}</td><td><span class="badge violet">${esc(e.category)}</span></td><td class="muted">${esc(e.description || '')}</td>
        ${S.hostelId ? '' : `<td class="small">${esc(e.hostel)}</td>`}<td class="r nowrap"><b>${pkr(e.amount)}</b></td>
        <td class="actions"><button class="icon-btn sm" data-act="delExpense" data-id="${e.id}">${icon('trash', 13)}</button></td></tr>`).join('')}</tbody></table>`
      : emptyState('No expenses in this period', 'Add electricity, salaries, groceries and other costs to see your real profit.', 'receipt')}</div></div>
    <div class="glass card"><div class="card-head"><h3>By category</h3></div>${hbars(byCat, 'category')}</div>
  </div>`;
  const onDate = () => { S.expFrom = $('#exFrom').value; S.expTo = $('#exTo').value; route(true); };
  $('#exFrom').addEventListener('change', onDate);
  $('#exTo').addEventListener('change', onDate);
};
ACT.addExpense = () => modal({
  title: 'Add expense', submit: 'Save expense',
  body: `<div class="form-grid">
    ${field('Hostel', sel('hostel_id', hostelOpts(), defaultHostel()))}
    ${field('Date', inp('date', todayStr(), 'date'))}
    ${field('Category', sel('category', EXPENSE_CATS.map((c) => [c, c]), 'Electricity'))}
    ${field('Amount (PKR)', inp('amount', '', 'number', 'min="1" required'))}
    ${field('Description', inp('description', '', 'text', 'placeholder="e.g. LESCO bill March"'), { full: true })}</div>`,
  onSubmit: async (f, close) => { await post('/expenses', f); close(); toast('Expense saved'); reload(); },
});
ACT.delExpense = async (d) => {
  if (!(await confirmBox('Delete expense?', 'This cannot be undone.', 'Delete', true))) return;
  await del('/expenses/' + d.id); toast('Expense deleted'); reload();
};

// ================================================================ WHATSAPP
PAGES.whatsapp = async () => {
  const tab = S.tabs.wa || 'pending';
  S.settings = await api('/settings');
  const wa = S.settings.whatsapp;
  let body = '';
  if (tab === 'pending' || tab === 'history') {
    const list = await api('/messages' + hq({ status: tab }));
    body = list.length ? `<div class="list">${list.map((x) => `<div class="list-item" style="align-items:flex-start">
      ${avatar(x.member || x.phone, 'sm')}
      <div class="grow">
        <div class="row wrap" style="gap:8px;margin-bottom:8px"><b>${esc(x.member || 'Not a member')}</b><span class="dim small">${esc(x.phone)} · ${esc(x.hostel || '')} · ${fmtDate(x.created_at, true)}</span>
          <span class="badge ${KIND_BADGE[x.kind] || 'gray'}">${x.kind}</span>
          ${x.status === 'failed' ? `<span class="badge red" title="${esc(x.error)}">failed: ${esc((x.error || '').slice(0, 60))}</span>` : tab === 'history' ? `<span class="badge ${x.status === 'skipped' ? 'gray' : 'green'}">${x.status}${x.channel ? ' · ' + x.channel : ''}</span>` : ''}</div>
        <div class="msg-bubble">${esc(x.body)}</div>
      </div>
      ${tab === 'pending' ? `<div class="btn-row" style="flex-direction:column;align-items:stretch">
        <button class="btn sm primary" data-act="sendOne" data-id="${x.id}">${icon('send', 13)} ${wa.configured ? 'Send' : 'Open & send'}</button>
        <button class="btn sm" data-act="editMsg" data-id="${x.id}">${icon('edit', 13)} Edit</button>
        <button class="btn sm ghost" data-act="skipMsg" data-id="${x.id}">Skip</button></div>` : ''}
    </div>`).join('')}</div>`
      : emptyState(tab === 'pending' ? 'Outbox is empty' : 'No messages sent yet', tab === 'pending' ? 'Due reminders, fines, receipts and announcements wait here for your approval.' : '', 'chat');
    S.msgs = list;
  } else if (tab === 'announce') {
    body = `<form id="annForm" class="form-grid" style="max-width:720px">
      ${field('Send to', sel('hostel_id', [['', 'All hostels'], ...S.hostels.map((h) => [h.id, h.name])], S.hostelId), { full: true })}
      ${field('Announcement', '<textarea name="body" required style="min-height:140px" placeholder="e.g. Water supply will be off on Sunday from 10am to 2pm."></textarea>', { full: true, hint: 'Each active member receives this on WhatsApp, starting with the hostel name.' })}
      <label class="check full"><input type="checkbox" name="include_guardians"> Also send to guardians</label>
      <div class="btn-row full">
        <button class="btn" name="mode" value="queue">${icon('inbox', 16)} Add to outbox for approval</button>
        ${wa.configured ? `<button class="btn primary" name="mode" value="now">${icon('send', 16)} Send now to everyone</button>` : ''}
      </div></form>`;
  } else {
    const inbox = await api('/incoming');
    body = inbox.length ? `<div class="list">${inbox.map((i) => `<div class="list-item">${avatar(i.member || i.name || i.phone, 'sm')}
      <div class="grow"><b>${esc(i.member || i.name || i.phone)}</b><small>${esc(i.phone)} · ${fmtDate(i.created_at, true)}</small><div class="msg-bubble" style="margin-top:6px;background:rgba(255,255,255,.04);border-color:var(--line);color:var(--text)">${esc(i.body)}</div></div>
      ${i.member_id ? `<a class="btn sm" href="#/members/${i.member_id}">Open</a>` : ''}</div>`).join('')}</div>`
      : emptyState('No incoming messages', wa.webhook ? 'Replies from members will show here.' : 'Set up the webhook (see Settings) to receive replies from members.', 'inbox');
  }
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">${wa.configured ? '<span class="up">● Cloud API connected</span>' : '<span class="warn">● Manual mode (wa.me links)</span>'}</div><h2>WhatsApp</h2></div>
    <div class="btn-row">
      <label class="switch" title="Send reminders, receipts and fines without waiting for approval"><input type="checkbox" id="autoSend" ${S.settings.auto_send ? 'checked' : ''} ${wa.configured ? '' : 'disabled'}><span class="track"></span><span class="muted small">Auto-send</span></label>
      ${tab === 'pending' && wa.configured && S.msgs?.length ? `<button class="btn primary" data-act="sendAll">${icon('send', 16)} Approve & send all (${S.msgs.length})</button>` : ''}
    </div></div>
  ${wa.configured ? '' : `<div class="notice amber" style="margin-bottom:14px">${icon('chat', 20)}<div>The WhatsApp Cloud API is not connected. Clicking <b>Open & send</b> opens WhatsApp with the message typed for you. Press send there. Bulk and automatic sending need the Cloud API (see <a href="#/settings">Settings</a>).</div></div>`}
  <div class="tabs" style="margin-bottom:12px">
    <button class="tab ${tab === 'pending' ? 'active' : ''}" data-act="waTab" data-tab="pending">${icon('inbox', 15)} Approval queue<span class="count">${S.counts.pending_messages || 0}</span></button>
    <button class="tab ${tab === 'announce' ? 'active' : ''}" data-act="waTab" data-tab="announce">${icon('megaphone', 15)} Announcement</button>
    <button class="tab ${tab === 'history' ? 'active' : ''}" data-act="waTab" data-tab="history">Sent</button>
    <button class="tab ${tab === 'inbox' ? 'active' : ''}" data-act="waTab" data-tab="inbox">Inbox</button>
  </div>
  <div class="glass card">${body}</div>`;
  $('#autoSend').addEventListener('change', async (e) => {
    await put('/settings', { auto_send: e.target.checked });
    S.settings.auto_send = e.target.checked;
    toast(e.target.checked ? 'Auto-send on: messages go out without approval' : 'Auto-send off: you approve every message');
  });
  $('#annForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    f.include_guardians = e.target.include_guardians.checked;
    f.send_now = e.submitter?.value === 'now';
    try {
      const r = await post('/announcements', f);
      toast(f.send_now ? `Sent ${r.sent} of ${r.queued} messages` : `${r.queued} message(s) added to the approval queue`);
      S.tabs.wa = 'pending'; route(true);
    } catch (err) { toast(err.message, 'error'); }
  });
};
ACT.waTab = (d) => { S.tabs.wa = d.tab; route(true); };
ACT.announce = () => { S.tabs.wa = 'announce'; location.hash = '#/whatsapp'; };
ACT.sendOne = async (d) => { await sendMsg(d.id); route(true); };
ACT.skipMsg = async (d) => { await post(`/messages/${d.id}/skip`); route(true); };
ACT.editMsg = (d) => {
  const x = S.msgs.find((m) => m.id == d.id);
  modal({
    title: 'Edit message', submit: 'Save',
    body: field('Message', `<textarea name="body" style="min-height:160px">${esc(x.body)}</textarea>`, { full: true }),
    onSubmit: async (f, close) => { await put('/messages/' + d.id, f); close(); route(true); },
  });
};
ACT.sendAll = async () => {
  const r = await post('/messages/send-pending', { hostel_id: S.hostelId });
  toast(`Sent ${r.sent}${r.failed ? `, ${r.failed} failed` : ''}`, r.failed ? 'error' : 'ok');
  route(true);
};

// ================================================================ REPORTS
PAGES.reports = async () => {
  const now = todayStr();
  S.repFrom ||= now.slice(0, 7) + '-01';
  S.repTo ||= now;
  const r = await api('/reports' + hq({ from: S.repFrom, to: S.repTo }));
  const f = r.finance, b = r.balances;
  const rate = f.revenue ? Math.round((f.collected / f.revenue) * 100) : 0;
  S.report = r;
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">${fmtDate(r.from)} → ${fmtDate(r.to)} · ${S.hostelId ? esc(hostelName(S.hostelId)) : 'All hostels'}</div><h2>Reports</h2></div>
    <div class="btn-row no-print">
      <div class="tabs">${[['month', 'This month'], ['last', 'Last month'], ['year', 'This year']].map(([k, l]) => `<button class="tab" data-act="repRange" data-r="${k}">${l}</button>`).join('')}</div>
      <label class="field"><input type="date" id="rFrom" value="${S.repFrom}"></label>
      <label class="field"><input type="date" id="rTo" value="${S.repTo}"></label>
      <button class="btn" data-act="exportCsv">${icon('receipt', 16)} CSV</button>
      <button class="btn primary" onclick="window.print()">${icon('printer', 16)} Print</button></div></div>

  <div class="grid g-4">
    <div class="glass stat hero"><div class="label"><span class="ic">${icon('chart', 18)}</span>Revenue (billed)</div><div class="value"><small>PKR</small>${num(f.revenue)}</div><div class="foot">Fees, fines and charges (deposits excluded)</div><div class="bar"></div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('cash', 18)}</span>Cash collected</div><div class="value"><small>PKR</small>${num(f.collected)}</div><div class="foot">Collection rate <b>${rate}%</b></div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('receipt', 18)}</span>Expenses</div><div class="value"><small>PKR</small>${num(f.expenses)}</div><div class="foot">${r.expense_by_category.length} categories</div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('spark', 18)}</span>Gross profit</div><div class="value ${f.profit < 0 ? 'down' : 'up'}"><small>PKR</small>${num(f.profit)}</div><div class="foot">Gross margin <b class="${f.margin < 0 ? 'down' : 'up'}">${f.margin}%</b></div></div>
  </div>
  <div class="grid g-4 mt">
    <div class="glass stat"><div class="label"><span class="ic">${icon('alert', 18)}</span>Outstanding dues (now)</div><div class="value down"><small>PKR</small>${num(b.dues)}</div><div class="foot">${b.defaulters} member(s)</div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('shield', 18)}</span>Security deposits held</div><div class="value"><small>PKR</small>${num(b.deposits)}</div><div class="foot">Refundable to members</div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('bed', 18)}</span>Occupancy</div><div class="value">${r.occupancy.pct}%</div><div class="foot">${r.occupancy.taken}/${r.occupancy.total} beds · ${r.occupancy.free} free</div></div>
    <div class="glass stat"><div class="label"><span class="ic">${icon('users', 18)}</span>Members in report</div><div class="value">${r.members.filter((m) => m.status === 'active').length}</div><div class="foot">${r.members.filter((m) => m.status === 'left').length} former member(s)</div></div>
  </div>

  <div class="glass card mt"><div class="card-head"><div><h3>Last 12 months</h3><p>Billed, collected and expenses</p></div>${legend(FIN_KEYS)}</div>${barChart(r.series, FIN_KEYS, 240)}</div>

  <div class="grid g-3 mt">
    <div class="glass card"><div class="card-head"><h3>Revenue by type</h3></div>${hbars(r.revenue_by_type, 'type')}</div>
    <div class="glass card"><div class="card-head"><h3>Expenses by category</h3></div>${hbars(r.expense_by_category, 'category')}</div>
    <div class="glass card"><div class="card-head"><h3>Collection by method</h3></div>${hbars(r.collection_by_method, 'method')}</div>
  </div>

  ${r.hostels.length > 1 ? `<div class="glass card mt"><div class="card-head"><h3>Hostel comparison</h3></div><div class="table-wrap"><table class="table">
    <thead><tr><th>Hostel</th><th class="r">Occupancy</th><th class="r">Revenue</th><th class="r">Collected</th><th class="r">Expenses</th><th class="r">Gross profit</th><th class="r">Margin</th><th class="r">Dues</th></tr></thead><tbody>
    ${r.hostels.map((h) => `<tr><td><b>${esc(h.name)}</b></td><td class="r">${h.occupancy.pct}%</td><td class="r">${pkr(h.revenue)}</td><td class="r">${pkr(h.collected)}</td><td class="r">${pkr(h.expenses)}</td>
      <td class="r ${h.profit < 0 ? 'down' : 'up'}"><b>${pkr(h.profit)}</b></td><td class="r">${h.margin}%</td><td class="r money-neg">${pkr(h.dues)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}

  <div class="glass card mt"><div class="card-head"><div><h3>Member statement</h3><p>Billed and paid in this period; balance and deposit as of today</p></div></div><div class="table-wrap"><table class="table">
    <thead><tr><th>Member</th><th>Room</th><th>Meal</th><th class="r">Monthly fee</th><th class="r">Billed</th><th class="r">Paid</th><th class="r">Fines (total)</th><th class="r">Deposit</th><th class="r">Balance</th></tr></thead><tbody>
    ${r.members.map((m) => `<tr class="click" data-go="members/${m.id}"><td><div class="person">${avatar(m.name, 'sm')}<div><b>${esc(m.name)}</b><small>${esc(m.phone)}${m.status === 'left' ? ' · left' : ''}</small></div></div></td>
      <td class="nowrap">${m.room ? esc(m.room) + ' · ' + esc(m.slot) : '—'}${S.hostelId ? '' : `<br><span class="dim small">${esc(m.hostel)}</span>`}</td><td>${m.meal ? 'Yes' : 'No'}</td>
      <td class="r nowrap">${pkr(m.monthly_fee)}</td><td class="r nowrap">${pkr(m.billed)}</td><td class="r nowrap money-pos">${pkr(m.paid)}</td>
      <td class="r nowrap">${m.fines ? pkr(m.fines) : '—'}</td><td class="r nowrap">${pkr(m.deposit_held)}</td><td class="r nowrap">${balCell(m.balance)}</td></tr>`).join('') || `<tr><td colspan="9">${emptyState('No members', '', 'users')}</td></tr>`}</tbody></table></div></div>`;
  const onDate = () => { S.repFrom = $('#rFrom').value; S.repTo = $('#rTo').value; route(true); };
  $('#rFrom').addEventListener('change', onDate);
  $('#rTo').addEventListener('change', onDate);
};
ACT.repRange = (d) => {
  const t = new Date();
  const iso = (x) => x.toLocaleDateString('en-CA');
  if (d.r === 'month') { S.repFrom = iso(new Date(t.getFullYear(), t.getMonth(), 1)); S.repTo = iso(t); }
  if (d.r === 'last') { S.repFrom = iso(new Date(t.getFullYear(), t.getMonth() - 1, 1)); S.repTo = iso(new Date(t.getFullYear(), t.getMonth(), 0)); }
  if (d.r === 'year') { S.repFrom = `${t.getFullYear()}-01-01`; S.repTo = iso(t); }
  route(true);
};
ACT.exportCsv = () => {
  const r = S.report;
  const head = ['Name', 'Phone', 'Hostel', 'Room', 'Bed', 'Status', 'Meal', 'Monthly fee', 'Billed', 'Paid', 'Fines total', 'Deposit held', 'Balance'];
  const rows = r.members.map((m) => [m.name, m.phone, m.hostel, m.room, m.slot, m.status, m.meal ? 'Yes' : 'No', m.monthly_fee, m.billed, m.paid, m.fines, m.deposit_held, m.balance]);
  const csv = [head, ...rows].map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `hostel-report-${r.from}-to-${r.to}.csv`;
  a.click();
};

// ================================================================ QR REGISTRATION
PAGES.registration = async () => {
  const [links, pending] = await Promise.all([api('/reglinks' + hq()), api('/members' + hq({ status: 'pending' }))]);
  S.links = links;
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">New members choose their own room & bed</div><h2>QR registration</h2></div>
    <button class="btn primary" data-act="newLink">${icon('plus', 16)} Generate link & QR</button></div>
  <div class="notice" style="margin-bottom:18px">${icon('qr', 20)}<div>Print the QR code at reception or send the link on WhatsApp. The member fills in their details and picks a free bed. The registration then appears under <b>Members → Pending</b> for you to approve.
    <br><span class="small">Links use <b>${esc(S.settings?.public_url || '')}</b>. Phones must be able to open this address. Change it in <a href="#/settings">Settings</a> after you deploy online.</span></div></div>
  <div class="grid g-main">
    <div class="grid g-2" style="align-content:start">${links.map((l) => `<div class="glass card">
      <div class="card-head"><div><h3>${esc(l.hostel)}</h3><p>${esc(l.label || 'Registration link')} · created ${fmtDate(l.created_at)}</p></div>
        <button class="icon-btn sm" data-act="delLink" data-id="${l.id}" title="Deactivate">${icon('trash', 14)}</button></div>
      <div class="qr-box"><img src="${l.qr}" alt="Registration QR"></div>
      <div class="linkbox" style="margin-top:14px"><code>${esc(l.url)}</code><button class="icon-btn sm" data-act="copy" data-text="${esc(l.url)}">${icon('copy', 14)}</button></div>
      <div class="btn-row" style="margin-top:10px">
        <button class="btn sm primary" data-act="sendLink" data-id="${l.id}">${icon('send', 13)} Send on WhatsApp</button>
        <a class="btn sm" href="${l.qr}" download="register-${esc(l.hostel)}.png">Download QR</a>
        <a class="btn sm" href="${esc(l.url)}" target="_blank">${icon('external', 13)} Open</a></div>
    </div>`).join('') || `<div class="glass card full" style="grid-column:1/-1">${emptyState('No registration links', 'Generate a link and QR code for a hostel.', 'qr')}</div>`}</div>
    <div class="glass card" style="align-self:start"><div class="card-head"><div><h3>Waiting for approval</h3><p>${pending.length} registration(s)</p></div></div>
      <div class="list">${pending.map((m) => `<div class="list-item">${avatar(m.name, 'sm')}<div class="grow"><b><a href="#/members/${m.id}">${esc(m.name)}</a></b><small>Room ${esc(m.room || '—')} · ${esc(m.slot || '')} · ${m.meal ? 'meal' : 'no meal'}</small></div>
        <button class="icon-btn sm glow" data-act="approveMember" data-id="${m.id}" title="Approve">${icon('check', 14)}</button>
        <button class="icon-btn sm" data-act="rejectMember" data-id="${m.id}" title="Reject">${icon('x', 14)}</button></div>`).join('') || '<div class="empty sm">No pending registrations</div>'}</div></div>
  </div>`;
};
ACT.newLink = () => modal({
  title: 'New registration link', submit: 'Generate',
  body: `<div class="form-grid">${field('Hostel', sel('hostel_id', hostelOpts(), defaultHostel()), { full: true })}
    ${field('Label (optional)', inp('label', '', 'text', 'placeholder="e.g. Reception poster, Spring intake"'), { full: true })}</div>`,
  onSubmit: async (f, close) => { await post('/reglinks', f); close(); toast('Link and QR created'); route(true); },
});
ACT.delLink = async (d) => {
  if (!(await confirmBox('Deactivate link?', 'The QR code and link will stop working.', 'Deactivate', true))) return;
  await del('/reglinks/' + d.id); route(true);
};
ACT.sendLink = (d) => modal({
  title: 'Send registration link', submit: 'Send',
  body: `<div class="form-grid">${field('Name (optional)', inp('name'))}${field('WhatsApp number', inp('phone', '', 'tel', 'required placeholder="03001234567"'))}</div>`,
  onSubmit: async (f, close) => { const r = await post(`/reglinks/${d.id}/send`, f); close(); await sendMsg(r.id); },
});

// ================================================================ SETTINGS
PAGES.settings = async () => {
  const s = (S.settings = await api('/settings'));
  const wa = s.whatsapp;
  V().innerHTML = `
  <div class="page-head"><div><div class="hello">Platform configuration</div><h2>Settings</h2></div></div>
  <div class="grid g-2">
    <div class="glass card">
      <div class="card-head"><div><h3>WhatsApp Cloud API</h3><p>Meta WhatsApp Business Platform</p></div><span class="badge ${wa.configured ? 'green' : 'amber'}">${wa.configured ? 'Connected' : 'Manual mode'}</span></div>
      <dl class="kv"><dt>Phone number ID</dt><dd>${esc(wa.phone_number_id || 'Not set')}</dd><dt>Message template</dt><dd>${esc(wa.template || 'None (text messages)')}</dd><dt>Webhook</dt><dd>${wa.webhook ? 'Verify token set · URL: ' + esc(s.public_url) + '/webhook' : 'Not set'}</dd></dl>
      <div class="notice" style="margin-top:16px">${icon('settings', 20)}<div style="font-size:12.5px">
        <b>To connect:</b> open the <code>.env</code> file in the project folder and fill in
        <code>WA_TOKEN</code>, <code>WA_PHONE_NUMBER_ID</code> (from developers.facebook.com → your app → WhatsApp → API Setup),
        optionally <code>WA_TEMPLATE_NAME</code> (an approved Utility template whose body is just <code>{{1}}</code>) and <code>WA_VERIFY_TOKEN</code> for the webhook. Then restart the server.
        <br><br>Without these, approving a message opens WhatsApp with the text typed in for you.</div></div>
      <div class="row between" style="margin-top:18px">
        <div><b>Auto-send</b><div class="small dim">Send reminders, fines and receipts without waiting for approval</div></div>
        <label class="switch"><input type="checkbox" id="setAuto" ${s.auto_send ? 'checked' : ''} ${wa.configured ? '' : 'disabled'}><span class="track"></span></label>
      </div>
    </div>
    <div class="grid" style="align-content:start">
      <div class="glass card">
        <div class="card-head"><div><h3>Public link address</h3><p>Used in QR codes and links sent to members</p></div></div>
        <form id="urlForm" class="row">
          <label class="field" style="flex:1"><input name="public_url" value="${esc(s.public_url_custom)}" placeholder="http://${esc(s.lan_ip)}:${s.port}"></label>
          <button class="btn primary">Save</button></form>
        <p class="small dim" style="margin:10px 0 0">Now: <b>${esc(s.public_url)}</b>. Leave empty to use this computer’s Wi-Fi address, which only works for phones on the same Wi-Fi. After you put the app online, enter your domain, e.g. <code>https://hostel.yourdomain.com</code>.</p>
      </div>
      <div class="glass card">
        <div class="card-head"><div><h3>Automatic billing</h3><p>Runs every hour while the server is on</p></div><button class="btn sm" data-act="runJobs">${icon('refresh', 14)} Run now</button></div>
        <p class="small muted" style="margin:0">On the 1st of each month every active member is charged their monthly fee and a due reminder is created. After each hostel’s due day, the late fine is added once to anyone still unpaid. Last run: <b>${s.last_jobs_run ? fmtDate(s.last_jobs_run, true) : 'never'}</b></p>
      </div>
      <div class="glass card"><div class="card-head"><div><h3>Admin account</h3><p>Signed in as <b>${esc(s.admin)}</b></p></div></div>
        <p class="small muted" style="margin:0">Change the username and password with <code>ADMIN_USER</code> / <code>ADMIN_PASSWORD</code> in the <code>.env</code> file.</p></div>
    </div>
  </div>`;
  $('#setAuto').addEventListener('change', async (e) => { await put('/settings', { auto_send: e.target.checked }); toast('Saved'); });
  $('#urlForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await put('/settings', { public_url: e.target.public_url.value });
    toast('Saved'); route(true);
  });
};

boot();
