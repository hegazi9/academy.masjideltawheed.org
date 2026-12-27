/* أكاديمية التوحيد العلمية — core.js: الأدوات المشتركة لكل اللوحات
   (الاتصال • الدخول • الأيقونات • النوافذ • الفورم • الجداول • البيانات المرجعية • هيكل اللوحة) */
'use strict';

/* ════════ الاتصال ════════ */
const CFG = window.ACA_CONFIG || {};
const SB_READY = !!(CFG.url && CFG.key && !/PUT_|YOUR_|xxxx/i.test(CFG.url + CFG.key));
function _safeFetch(input, init) {
  init = init || {};
  const url = typeof input === 'string' ? input : (input && input.url) || '';
  const ms = /\/storage\/v1\/object/.test(url) ? 15 * 60 * 1000 : 45000;   // رفع الكتب بياخد وقت
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  if (init.signal) init.signal.addEventListener('abort', () => ctrl.abort());
  return fetch(input, Object.assign({}, init, { signal: ctrl.signal })).finally(() => clearTimeout(t));
}
const db = SB_READY ? supabase.createClient(CFG.url, CFG.key, { global: { fetch: _safeFetch } }) : null;
const DOMAIN = 'tawheed-academy.edu';
const DASH = {
  admin: 'dashboard_admin.html', supervisor: 'dashboard_supervisor.html', teacher: 'dashboard_teacher.html',
  student: 'dashboard_student.html', parent: 'dashboard_parent.html', employee: 'dashboard_staff.html', project: 'dashboard_project.html'
};
const ROLE_AR = { admin: 'مدير', supervisor: 'مشرف', teacher: 'معلم', student: 'طالب', parent: 'ولي أمر', employee: 'موظف', project: 'فريق رحلة كتاب التوحيد' };
const ATT_AR = { present: 'حاضر', late: 'متأخر', absent: 'غائب', excused: 'بعذر' };
const ATT_CLS = { present: 'bg-green', late: 'bg-gold', absent: 'bg-red', excused: 'bg-blue' };
const ENR_AR = { studying: 'يدرس', promoted: 'انتقل', repeated: 'يعيد المستوى', graduated: 'تخرّج', withdrawn: 'منسحب' };
const ENR_CLS = { studying: 'bg-green', promoted: 'bg-blue', repeated: 'bg-gold', graduated: 'bg-purple', withdrawn: 'bg-gray' };
const STU_AR = { active: 'نشط', graduated: 'متخرج', withdrawn: 'منسحب' };
const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
let ME = null;

/* ════════ أدوات عامة ════════ */
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
}
function ar(n) { return String(n == null ? '' : n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }
function en(v) { return String(v == null ? '' : v).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x0660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x06F0); }
function num(v) { const s = en(v).trim().replace(',', '.'); if (s === '') return null; const n = Number(s); return isFinite(n) ? n : NaN; }
function fmtNum(n, d) { if (n == null || n === '' || isNaN(n)) return '—'; const f = Math.pow(10, d == null ? 1 : d); return ar(Math.round(Number(n) * f) / f); }
function pct(a, b) { return b ? Math.round(a * 1000 / b) / 10 : null; }
function localISO(d) { d = d || new Date(); const z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
function parseISO(s) { if (!s) return null; const p = String(s).slice(0, 10).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function today() { return localISO(new Date()); }
function fmtDate(s, withDay) {
  const d = parseISO(s); if (!d) return '—';
  return (withDay === false ? '' : DAYS_AR[d.getDay()] + ' ') + ar(d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear());
}
function fmtDT(ts) {
  if (!ts) return '—'; const d = new Date(ts);
  let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0'); const ap = h >= 12 ? 'م' : 'ص'; h = h % 12 || 12;
  return ar(d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear() + ' — ' + h + ':' + m) + ' ' + ap;
}
function ago(ts) {
  if (!ts) return ''; const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 60) return 'دلوقتي'; if (s < 3600) return 'من ' + ar(Math.floor(s / 60)) + ' د';
  if (s < 86400) return 'من ' + ar(Math.floor(s / 3600)) + ' س'; if (s < 7 * 86400) return 'من ' + ar(Math.floor(s / 86400)) + ' يوم';
  return fmtDT(ts);
}
function toLocalInput(ts) { if (!ts) return ''; const d = new Date(ts); const z = n => String(n).padStart(2, '0'); return localISO(d) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); }
function fromLocalInput(v) { return v ? new Date(v).toISOString() : null; }
function initials(name) { const w = String(name || '').replace(/^(د\.|أ\.|الشيخ)\s*/, '').trim().split(/\s+/); return esc((w[0] || '؟').charAt(0)); }
function normAr(s) { return String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); }
function matches(hay, needle) { needle = normAr(needle); return !needle || normAr(hay).indexOf(needle) >= 0; }
function byName(a, b) { return String(a.full_name || a.name || '').localeCompare(String(b.full_name || b.name || ''), 'ar'); }
function uniq(arr) { return Array.from(new Set(arr)); }
function groupBy(arr, fn) { const m = {}; arr.forEach(x => { const k = fn(x); (m[k] = m[k] || []).push(x); }); return m; }
function debounce(fn, ms) { let t; return function () { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms || 250); }; }
function waLink(phone, text) {
  let p = en(phone || '').replace(/\D/g, ''); if (p.startsWith('0')) p = '2' + p;
  return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text);
}
function copyText(t) {
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('اتنسخ ✓', 'ok')).catch(() => {
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('اتنسخ ✓', 'ok'); } catch (e) { toast('انسخ يدوي', 'err'); } ta.remove();
  });
}

/* ════════ الأخطاء والقاعدة ════════ */
function errMsg(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e || '');
  if (/failed to fetch|networkerror|load failed|aborted/i.test(m)) return 'الشبكة مقطوعة أو بطيئة — جرّب تاني';
  if (/row-level security|permission denied|violates row/i.test(m)) return 'مش مسموح لك تعمل كده';
  if (/jwt|token|refresh/i.test(m) && /expired|invalid/i.test(m)) { setTimeout(() => location.replace('login.html'), 1500); return 'الجلسة خلصت — سجّل دخول تاني'; }
  if (/duplicate key/i.test(m)) return 'البيان ده موجود قبل كده';
  if (/violates foreign key/i.test(m)) return 'مرتبط ببيانات تانية — ماينفعش يتحذف';
  if (/check constraint/i.test(m)) return 'فيه قيمة مش مقبولة';
  if (/payload too large|exceeded the maximum allowed size|entity too large/i.test(m)) return 'الملف أكبر من المسموح';
  return m.replace(/^.*?ERROR:\s*/i, '');
}
async function q(builder) { const r = await builder; if (r.error) throw new Error(errMsg(r.error)); return r.data; }
async function rpc(fn, args) { const r = await db.rpc(fn, args || {}); if (r.error) throw new Error(errMsg(r.error)); return r.data; }
async function selectAll(make) {   // make() لازم يرجّع query جديدة بترتيب ثابت
  let out = [], from = 0; const size = 1000;
  for (let i = 0; i < 200; i++) {
    const rows = await q(make().range(from, from + size - 1));
    out = out.concat(rows || []);
    if (!rows || rows.length < size) break;
    from += size;
  }
  return out;
}
function loadWarn(e) { console.warn(e); toast('تعذّر التحميل: ' + (e && e.message ? e.message : e), 'err'); }

/* ════════ الأيقونات ════════ */
const ICONS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  family: '<circle cx="8" cy="6" r="3"/><path d="M2 21v-2a5 5 0 0 1 10 0v2"/><circle cx="17" cy="10" r="2.5"/><path d="M13 21v-1.5a4 4 0 0 1 8 0V21"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  layers: '<path d="M12 2l10 5-10 5L2 7l10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  checksq: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><path d="M22 6l-10 7L2 6"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M16 8a5 5 0 0 1 0 8"/><path d="M19 5a9 9 0 0 1 0 14"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  grad: '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
  chart: '<path d="M18 20V10M12 20V4M6 20v-6"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  menu: '<path d="M3 12h18M3 6h18M3 18h18"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="M21 2l-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  refresh: '<path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/>',
  star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
  print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  arrow: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  move: '<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  quiz: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  whatsapp: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
};
function ic(name, size) {
  return '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
}

/* ════════ التوست والنوافذ ════════ */
function toast(msg, type) {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast ' + (type || ''); t.textContent = msg;
  box.appendChild(t); setTimeout(() => t.remove(), type === 'err' ? 6000 : 3200);
}
const _modals = [];
function modal(o) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.innerHTML = '<div class="modal ' + (o.wide === 'x' ? 'xwide' : o.wide ? 'wide' : '') + '">' +
    '<div class="modal-head"><h3>' + esc(o.title || '') + '</h3><button class="icon-btn" data-x>' + ic('x') + '</button></div>' +
    '<div class="modal-body"></div>' + (o.noFoot ? '' : '<div class="modal-foot"></div>') + '</div>';
  const body = ov.querySelector('.modal-body');
  if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
  const foot = ov.querySelector('.modal-foot');
  const m = {
    el: ov, body, foot,
    close() { const i = _modals.indexOf(m); if (i >= 0) _modals.splice(i, 1); ov.remove(); if (o.onClose) o.onClose(); }
  };
  (o.actions || [{ label: 'إغلاق', cls: 'btn-outline', close: true }]).forEach(a => {
    if (!foot) return;
    const b = document.createElement('button'); b.className = 'btn ' + (a.cls || 'btn-outline'); b.innerHTML = a.html || esc(a.label);
    b.onclick = async () => {
      if (a.close) return m.close();
      if (!a.onClick) return;
      const all = foot.querySelectorAll('button'); all.forEach(x => x.disabled = true);
      try { const r = await a.onClick(m, b); if (r === true) m.close(); }
      catch (e) { toast(e.message || String(e), 'err'); }
      finally { all.forEach(x => x.disabled = false); }
    };
    foot.appendChild(b);
  });
  ov.querySelector('[data-x]').onclick = () => m.close();
  ov.addEventListener('mousedown', e => { if (e.target === ov && !o.sticky) m.close(); });
  document.body.appendChild(ov); _modals.push(m);
  return m;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && _modals.length) _modals[_modals.length - 1].close(); });
function confirmBox(msg, okLabel, danger) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title: 'تأكيد', body: '<p style="font-size:.95rem;line-height:1.8">' + msg + '</p>',
      onClose: () => { if (!done) res(false); },
      actions: [
        { label: okLabel || 'تأكيد', cls: danger ? 'btn-danger' : 'btn-primary', onClick: () => { done = true; res(true); return true; } },
        { label: 'إلغاء', cls: 'btn-outline', close: true }
      ]
    });
    return m;
  });
}

/* ════════ الفورم العام ════════
   fields: [{k, l, t:'text|number|date|datetime|select|multi|textarea|check|tel|password|url|file|html', o:[{v,t}], req, v, ph, full, hint, attrs}] */
function fieldHtml(f) {
  const id = 'f_' + f.k, val = f.v == null ? '' : f.v;
  const lab = f.l ? '<label for="' + id + '">' + esc(f.l) + (f.req ? ' <span class="req">*</span>' : '') + '</label>' : '';
  let inp = '';
  const at = f.attrs || '';
  if (f.t === 'select') {
    inp = '<select id="' + id + '" ' + at + '>' + (f.o || []).map(o => '<option value="' + esc(o.v) + '"' + (String(o.v) === String(val) ? ' selected' : '') + '>' + esc(o.t) + '</option>').join('') + '</select>';
  } else if (f.t === 'multi') {
    const vs = (Array.isArray(val) ? val : []).map(String);
    inp = '<div class="chk-list" id="' + id + '">' + (f.o || []).map(o => '<label><input type="checkbox" value="' + esc(o.v) + '"' + (vs.indexOf(String(o.v)) >= 0 ? ' checked' : '') + '> ' + esc(o.t) + '</label>').join('') + (f.o && f.o.length ? '' : '<span class="muted">مفيش اختيارات</span>') + '</div>';
  } else if (f.t === 'textarea') {
    inp = '<textarea id="' + id + '" placeholder="' + esc(f.ph || '') + '" ' + at + '>' + esc(val) + '</textarea>';
  } else if (f.t === 'check') {
    return '<div class="fld ' + (f.full ? 'full' : '') + '"><label class="chk"><input type="checkbox" id="' + id + '"' + (val ? ' checked' : '') + ' ' + at + '> ' + esc(f.l) + '</label>' + (f.hint ? '<div class="hint">' + f.hint + '</div>' : '') + '</div>';
  } else if (f.t === 'html') {
    return '<div class="fld ' + (f.full ? 'full' : '') + '" id="' + id + '">' + lab + (f.html || '') + '</div>';
  } else if (f.t === 'file') {
    inp = '<input type="file" id="' + id + '" ' + at + '>';
  } else {
    const type = { number: 'text', datetime: 'datetime-local', tel: 'tel' }[f.t] || f.t || 'text';
    const mode = f.t === 'number' ? ' inputmode="decimal"' : f.t === 'tel' ? ' inputmode="tel" dir="ltr"' : '';
    inp = '<input type="' + type + '" id="' + id + '" value="' + esc(val) + '" placeholder="' + esc(f.ph || '') + '"' + mode + ' ' + at + '>';
  }
  return '<div class="fld ' + (f.full ? 'full' : '') + '">' + lab + inp + (f.hint ? '<div class="hint">' + f.hint + '</div>' : '') + '</div>';
}
function readField(root, f) {
  const el = root.querySelector('#f_' + f.k);
  if (!el) return undefined;
  if (f.t === 'multi') return Array.from(el.querySelectorAll('input:checked')).map(x => x.value);
  if (f.t === 'check') return el.checked;
  if (f.t === 'file') return el.files && el.files[0] || null;
  if (f.t === 'number') return num(el.value);
  if (f.t === 'datetime') return fromLocalInput(el.value);
  if (f.t === 'html') return undefined;
  return (el.value || '').trim();
}
function formModal(o) {
  const body = document.createElement('div');
  body.innerHTML = (o.intro || '') + '<div class="form-grid">' + o.fields.map(fieldHtml).join('') + '</div><div class="form-err"></div>';
  const err = body.querySelector('.form-err');
  const m = modal({
    title: o.title, body, wide: o.wide, sticky: true,
    actions: [
      {
        html: esc(o.submit || 'حفظ'), cls: o.danger ? 'btn-danger' : 'btn-primary', onClick: async (mm, btn) => {
          err.classList.remove('show');
          const vals = {};
          for (const f of o.fields) {
            if (f.t === 'html') continue;
            const v = readField(body, f); vals[f.k] = v;
            if (f.req && (v === '' || v == null || (Array.isArray(v) && !v.length))) { err.textContent = 'اكمل: ' + f.l; err.classList.add('show'); return false; }
            if (f.t === 'number' && Number.isNaN(v)) { err.textContent = 'رقم غير صحيح: ' + f.l; err.classList.add('show'); return false; }
          }
          const old = btn.innerHTML; btn.innerHTML = '⏳ جاري الحفظ…';
          try { const r = await o.onSubmit(vals, mm); if (r !== false) return true; }
          catch (e) { err.textContent = e.message || String(e); err.classList.add('show'); }
          finally { btn.innerHTML = old; }
          return false;
        }
      },
      { label: 'إلغاء', cls: 'btn-outline', close: true }
    ]
  });
  if (o.onOpen) o.onOpen(body, m);
  const first = body.querySelector('input:not([type=checkbox]),select,textarea'); if (first && !o.noFocus) setTimeout(() => first.focus(), 60);
  return m;
}

/* ════════ الجداول ════════ */
function tableHtml(cols, rows, opts) {
  opts = opts || {};
  if (!rows.length) return '<div class="empty"><div class="e-ic">' + (opts.emptyIcon || '📭') + '</div>' + esc(opts.empty || 'مفيش بيانات') + '</div>';
  return '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + cols.map(c => '<th class="' + (c.cls || '') + '">' + esc(c.h) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map((r, i) => '<tr class="' + (opts.rowCls ? opts.rowCls(r) : '') + '">' + cols.map(c => '<td class="' + (c.cls || '') + '">' + c.f(r, i) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>';
}
function emptyHtml(msg, icon) { return '<div class="empty"><div class="e-ic">' + (icon || '📭') + '</div>' + esc(msg) + '</div>'; }
function loadingHtml(msg) { return '<div class="loading"><div class="spin"></div>' + esc(msg || 'جاري التحميل…') + '</div>'; }
function badge(text, cls) { return '<span class="badge ' + (cls || 'bg-gray') + '">' + esc(text) + '</span>'; }
function opts(list, valKey, textFn, first) {
  const o = (first ? [{ v: '', t: first }] : []);
  return o.concat(list.map(x => ({ v: x[valKey || 'id'], t: typeof textFn === 'function' ? textFn(x) : x[textFn || 'name'] })));
}
function optHtml(list, sel) { return list.map(o => '<option value="' + esc(o.v) + '"' + (String(o.v) === String(sel == null ? '' : sel) ? ' selected' : '') + '>' + esc(o.t) + '</option>').join(''); }

/* ════════ الحسابات ════════ */
async function verifyMe(roles) {
  if (!db) { showSetup(); throw new Error('config'); }
  const s = await db.auth.getSession();
  const session = s && s.data && s.data.session;
  if (!session) { location.replace('login.html'); throw new Error('no session'); }
  let rows;
  try { rows = await q(db.from('users').select('*').eq('auth_id', session.user.id).limit(1)); }
  catch (e) { document.body.innerHTML = '<div class="setup-box"><h2>⚠️ تعذّر الاتصال</h2><p class="mt">' + esc(e.message) + '</p><button class="btn btn-primary mt" onclick="location.reload()">إعادة المحاولة</button></div>'; throw e; }
  const me = rows && rows[0];
  if (!me || !me.is_active) { await db.auth.signOut(); location.replace('login.html'); throw new Error('inactive'); }
  if (roles.indexOf(me.role) < 0) { location.replace(DASH[me.role] || 'login.html'); throw new Error('role'); }
  ME = me; window.ME = me;
  return me;
}
async function secureLogout() {
  try { if (window.PWA && PWA.beforeLogout) await Promise.race([PWA.beforeLogout(), new Promise(r => setTimeout(r, 2500))]); } catch (e) { console.warn(e); }   // الجهاز مايستقبلش إشعارات الحساب بعد الخروج
  try { await db.auth.signOut(); } catch (e) { console.warn(e); }
  try { sessionStorage.clear(); } catch (e) { }
  location.replace('login.html');
}
function showSetup() {
  document.body.innerHTML = '<div class="setup-box"><h2 class="amiri">أكاديمية التوحيد العلمية</h2><p class="mt">⚙️ الموقع لسه ما اتربطش بقاعدة البيانات.</p><p class="muted mt">ملف <b>config.js</b> محتاج رابط المشروع والمفتاح العام (anon key) من Supabase.</p></div>';
}
/* كلمة المرور بنفس طريقة صفحة الدخول بالظبط (login.html → loginPassword):
   الحروف الخفية بتتشال للكل • الطالب وولي الأمر: الأرقام العربي ← إنجليزي ومن غير مسافات */
const _INVIS_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u061C]/g;
function isCodeRole(role) { return role === 'student' || role === 'parent'; }
function loginPass(v, role) {
  const p = String(v == null ? '' : v).replace(_INVIS_RE, '').replace(/\u00A0/g, ' ');
  return isCodeRole(role) ? en(p).replace(/\s+/g, '') : p;
}
/* الدخول من صفحات رحلة كتاب التوحيد (tawheed.html / staff.html) — نفس نظام login.html ونفس الحسابات بالظبط */
async function signInAs(user, pass, roles) {
  if (!db) throw new Error('الموقع لسه ما اتربطش بقاعدة البيانات');
  const code = roles.indexOf('student') >= 0;
  let u = en(String(user || '').replace(_INVIS_RE, '')).toLowerCase().replace(/\s+/g, '').split('@')[0];
  if (!u) throw new Error(code ? 'اكتب كود الطالب' : 'اكتب اسم المستخدم');
  if (!pass) throw new Error('اكتب كلمة المرور');
  const m = u.match(/^([sp])[-_.]?(\d+)$/);
  if (m) u = m[1] + m[2]; else if (/^\d+$/.test(u)) u = 's' + u; else if (!code && !/^m-/.test(u) && /^[a-z]/.test(u)) u = 'm-' + u;
  const r = await db.auth.signInWithPassword({ email: u + '@' + DOMAIN, password: loginPass(pass, code ? 'student' : 'project') });
  if (r.error || !r.data || !r.data.user) {
    const t = (r.error && r.error.message) || '', st = r.error && r.error.status;
    if (/fetch|network|abort/i.test(t) || st === 0) throw new Error('الشبكة مقطوعة — تأكد من الاتصال');
    if (/rate|too many/i.test(t) || st === 429) throw new Error('محاولات كتير ورا بعض — استنى دقيقة وجرّب تاني');
    throw new Error(code ? 'الكود أو كلمة المرور غير صحيحة' : 'اسم المستخدم أو كلمة المرور غير صحيحة');
  }
  const rows = await q(db.from('users').select('id,full_name,role,is_active').eq('auth_id', r.data.user.id).limit(1));
  const me = rows && rows[0];
  if (!me || !me.is_active) { await db.auth.signOut(); throw new Error('الحساب غير مفعّل'); }
  if (roles.indexOf(me.role) < 0) { await db.auth.signOut(); throw new Error(code ? 'الدخول من هنا للطلاب بس' : 'الدخول من هنا لفريق رحلة كتاب التوحيد بس'); }
  return me;
}
function changeMyPassword() {
  const code = isCodeRole(ME && ME.role);
  formModal({
    title: 'تغيير كلمة المرور',
    fields: [
      { k: 'cur', l: 'كلمة المرور الحالية', t: 'password', req: true, full: true, attrs: 'autocomplete="current-password"' },
      { k: 'p1', l: 'كلمة المرور الجديدة', t: 'password', req: true, hint: code ? '٨ حروف أو أرقام على الأقل — الأرقام بس أسهل في الدخول من الموبايل' : '٨ حروف على الأقل', attrs: 'autocomplete="new-password"' },
      { k: 'p2', l: 'تأكيد كلمة المرور', t: 'password', req: true, attrs: 'autocomplete="new-password"' }
    ],
    onSubmit: async v => {
      const cur = loginPass(v.cur, ME.role), p1 = loginPass(v.p1, ME.role), p2 = loginPass(v.p2, ME.role);
      if (p1.length < 8) throw new Error('كلمة المرور الجديدة ٨ حروف على الأقل');
      if (p1 !== p2) throw new Error('التأكيد مش مطابق');
      const s = await db.auth.getSession(); const email = (ME.role === 'project' && ME.username) || s.data.session.user.email;   // فريق الرحلة بيغيّر اسم الدخول بنفسه
      const chk = await db.auth.signInWithPassword({ email, password: cur });
      if (chk.error) throw new Error('كلمة المرور الحالية غلط');
      const r = await db.auth.updateUser({ password: p1 });
      if (r.error) throw new Error(errMsg(r.error));
      toast('اتغيّرت كلمة المرور ✓', 'ok');
    }
  });
}
function loginOf(u) { return String(u && u.username || '').split('@')[0]; }
/* ترحيب الرئيسية حسب الحساب: «مرحبا بالمعلم …» */
const ROLE_WELCOME = { admin: ['بالمدير', 'بالمديرة'], supervisor: ['بالمشرف', 'بالمشرفة'], teacher: ['بالمعلم', 'بالمعلمة'], student: ['بالطالب', 'بالطالبة'], parent: ['بولي الأمر', 'بولي الأمر'], employee: ['بالموظف', 'بالموظفة'], project: ['بك يا', 'بك يا'] };
function welcomeText(u) { u = u || ME; return 'مرحبا ' + (ROLE_WELCOME[u.role] || ['', ''])[u.gender === 'female' ? 1 : 0] + ' ' + (u.full_name || ''); }
function welcomeHtml(sub) {
  const y = yearObj(), isFri = new Date().getDay() === 5;
  const line = sub != null ? sub : (isFri ? '🕌 النهارده الجمعة — يوم الأكاديمية' : 'اليوم ' + esc(fmtDate(today()))) + (y ? ' • ' + esc(y.name) : '');
  return '<div class="card welcome"><div class="card-body"><h2 class="amiri">' + esc(welcomeText()) + '</h2><div class="sub">' + line + '</div></div></div>';
}

/* بطاقة بيانات الدخول (بتظهر مرة واحدة) */
function showCreds(c) {
  const msg = (c.head || 'أكاديمية التوحيد العلمية') + '\n' + c.name + '\nاسم الدخول: ' + c.login + '\nكلمة المرور: ' + c.password + '\nالموقع: ' + location.origin + location.pathname.replace(/[^/]*$/, '') + (c.page || 'login.html');
  modal({
    title: c.title || 'بيانات الدخول', sticky: true,
    body: '<p class="muted">⚠️ كلمة المرور بتظهر <b>مرة واحدة بس</b> — انسخها أو اطبعها دلوقتي.</p>' +
      '<div class="cred-box"><div class="c-l">' + esc(c.name) + '</div></div>' +
      '<div class="grid-2"><div class="cred-box"><div class="c-l">اسم الدخول</div><div class="c-v">' + esc(c.login) + '</div></div>' +
      '<div class="cred-box"><div class="c-l">كلمة المرور</div><div class="c-v">' + esc(c.password) + '</div></div></div>' +
      (c.note ? '<p class="muted mt">' + esc(c.note) + '</p>' : ''),
    actions: [
      { html: ic('copy') + ' نسخ', cls: 'btn-primary', onClick: () => { copyText(msg); } },
      { html: ic('whatsapp') + ' واتساب', cls: 'btn-outline', onClick: () => { window.open(waLink(c.phone || '', msg), '_blank'); } },
      { html: ic('print') + ' طباعة', cls: 'btn-outline', onClick: () => { printSlips([c]); } },
      { label: 'تم', cls: 'btn-ghost', close: true }
    ]
  });
}
function printSlips(list) {
  const w = window.open('', '_blank');
  if (!w) { toast('المتصفح منع النافذة — اسمح بالنوافذ المنبثقة', 'err'); return; }
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  w.document.write('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>بيانات الدخول</title><style>' +
    'body{font-family:Tahoma,Arial;margin:12px}.s{display:inline-block;width:46%;margin:1%;border:2px dashed #1e5c36;border-radius:12px;padding:12px;vertical-align:top;page-break-inside:avoid}' +
    'h3{margin:0 0 6px;color:#0f2318;font-size:15px}.k{color:#555;font-size:12px}.v{font-family:monospace;font-size:18px;font-weight:bold;direction:ltr;text-align:right}small{color:#777}' +
    '</style></head><body>' + list.map(c => '<div class="s"><h3>' + esc(c.head || 'أكاديمية التوحيد العلمية') + '</h3><div><b>' + esc(c.name) + '</b>' + (c.extra ? ' — ' + esc(c.extra) : '') + '</div>' +
      '<div class="k">اسم الدخول</div><div class="v">' + esc(c.login) + '</div><div class="k">كلمة المرور</div><div class="v">' + esc(c.password) + '</div><small>' + esc(base + (c.page || 'login.html')) + '</small></div>').join('') +
    '<script>setTimeout(function(){print()},300)<\/script></body></html>');
  w.document.close();
}

/* ════════ الملفات ════════ */
async function uploadFile(bucket, path, file, maxMB) {
  if (!file) throw new Error('اختار ملف');
  if (file.size > (maxMB || 50) * 1024 * 1024) throw new Error('الملف أكبر من ' + ar(maxMB || 50) + ' ميجا');
  const r = await db.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' });
  if (r.error) throw new Error(errMsg(r.error));
  return path;
}
function safeFileName(name) {
  const ext = (String(name || '').match(/\.[a-zA-Z0-9]{1,6}$/) || [''])[0].toLowerCase();
  return Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8) + ext;
}
async function openFile(bucket, path) {
  const w = window.open('', '_blank');
  try {
    const r = await db.storage.from(bucket).createSignedUrl(path, 600);
    if (r.error) throw new Error(errMsg(r.error));
    if (w) w.location = r.data.signedUrl; else location.href = r.data.signedUrl;
  } catch (e) { if (w) w.close(); toast(e.message, 'err'); }
}
function fmtSize(b) { if (!b) return ''; if (b > 1048576) return ar((b / 1048576).toFixed(1)) + ' ميجا'; return ar(Math.round(b / 1024)) + ' ك.ب'; }

/* ════════ البيانات المرجعية ════════ */
const REF = { sections: [], levels: [], years: [], subjects: [], settings: {}, curYear: null };
async function loadRef() {
  const [sec, lev, yrs, sub, set, cy] = await Promise.all([
    q(db.from('sections').select('*').order('ord')),
    q(db.from('levels').select('*').order('ord')),
    q(db.from('academic_years').select('*').order('start_date', { ascending: false })),
    q(db.from('subjects').select('*').order('ord').order('name')),
    q(db.from('app_settings').select('*')),
    rpc('cur_year_id')
  ]);
  REF.sections = sec; REF.levels = lev; REF.years = yrs; REF.subjects = sub; REF.curYear = cy;
  REF.settings = {}; (set || []).forEach(r => REF.settings[r.k] = r.v);
}
function viewYear() {
  let v = null; try { v = sessionStorage.getItem('aca_year'); } catch (e) { }
  if (v && REF.years.some(y => y.id === v)) return v;
  return REF.curYear || (REF.years[0] && REF.years[0].id) || null;
}
function setViewYear(id) { try { sessionStorage.setItem('aca_year', id); } catch (e) { } }
function yearObj(id) { return REF.years.find(y => y.id === (id || viewYear())) || null; }
function secName(id) { const s = REF.sections.find(x => x.id === id); return s ? s.name : '—'; }
function secCode(id) { const s = REF.sections.find(x => x.id === id); return s ? s.code : ''; }
function levelObj(id) { return REF.levels.find(x => x.id === id) || null; }
function levelName(id) { const l = levelObj(id); return l ? l.name : '—'; }
function subjName(id) { const s = REF.subjects.find(x => x.id === id); return s ? s.name : '—'; }
function levelSubjects(levelId, all) { return REF.subjects.filter(s => s.level_id === levelId && (all || s.is_active)); }
function secBadge(id) { const c = secCode(id); return badge(secName(id), c === 'girls' ? 'bg-purple' : 'bg-blue'); }
/* أيام الجمعة في العام لحد النهارده (+ أيام الاختبارات) */
function fridaysOf(year, exams) {
  if (!year) return [];
  const out = new Set(); const end = parseISO(year.end_date < today() ? year.end_date : today());
  const d = parseISO(year.start_date);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  for (; d <= end; d.setDate(d.getDate() + 7)) out.add(localISO(d));
  (exams || []).forEach(x => { if (x.exam_date <= today() && x.exam_date >= year.start_date && x.exam_date <= year.end_date) out.add(x.exam_date); });
  return Array.from(out).sort().reverse();
}
function lastFriday() { const d = new Date(); while (d.getDay() !== 5) d.setDate(d.getDate() - 1); return localISO(d); }

/* ════════ هيكل اللوحة (سايدبار + توب بار + صفحات) ════════ */
const App = {
  o: null, cur: null, pageState: {},
  init(o) {
    this.o = o;
    const navHtml = o.nav.map(n => n.group ? '<div class="sb-group">' + esc(n.group) + '</div>' :
      '<button class="sb-item" data-page="' + n.id + '">' + ic(n.icon) + '<span>' + esc(n.label) + '</span><span class="sb-badge" id="nb-' + n.id + '"></span></button>').join('');
    const yearSel = o.yearSelect ? '<select class="tb-year" id="tb-year" title="العام الدراسي"></select>' : '';
    document.body.innerHTML =
      '<aside class="sidebar"><div class="sb-head"><img src="logo.png" alt=""><div><b>أكاديمية التوحيد العلمية</b><small>' + esc(o.subtitle || '') + '</small></div></div>' +
      '<nav class="sb-nav">' + navHtml + '</nav>' +
      '<div class="sb-foot"><span class="avatar">' + initials(ME.full_name) + '</span><div><b>' + esc(ME.full_name) + '</b><small>' + esc(ROLE_AR[ME.role] || '') + ' • ' + esc(loginOf(ME)) + '</small></div></div></aside>' +
      '<div class="scrim" id="scrim"></div>' +
      '<main class="main"><header class="topbar"><button class="tb-menu" id="tb-menu">' + ic('menu') + '</button><h1 id="tb-title"></h1>' +
      '<div class="tb-actions">' + yearSel +
      '<div style="position:relative"><button class="tb-btn" id="tb-bell" title="الإشعارات">' + ic('bell') + '<span class="tb-dot" id="tb-dot"></span></button></div>' +
      '<button class="tb-btn" id="tb-out" title="خروج">' + ic('logout') + '</button></div></header>' +
      '<div id="pwa-bar"></div><div class="content" id="content"></div></main><div id="toasts"></div>';
    document.querySelectorAll('.sb-item').forEach(b => b.onclick = () => { location.hash = b.dataset.page; document.body.classList.remove('sb-open'); });
    document.getElementById('tb-menu').onclick = () => document.body.classList.toggle('sb-open');
    document.getElementById('scrim').onclick = () => document.body.classList.remove('sb-open');
    document.getElementById('tb-out').onclick = async () => { if (await confirmBox('تسجيل الخروج؟', 'خروج')) secureLogout(); };
    document.getElementById('tb-bell').onclick = e => { e.stopPropagation(); Notif.toggle(); };
    if (o.yearSelect) {
      this.syncYears();
      document.getElementById('tb-year').onchange = e => { setViewYear(e.target.value); App.refresh(); };
    }
    window.addEventListener('hashchange', () => App.go(location.hash.slice(1)));
    App.go(location.hash.slice(1) || o.home);
    Notif.start();
  },
  go(id) {
    const o = this.o;
    if (!o.pages[id]) id = o.home;
    this.cur = id;
    document.querySelectorAll('.sb-item').forEach(b => b.classList.toggle('active', b.dataset.page === id));
    const p = o.pages[id];
    document.getElementById('tb-title').textContent = p.title;
    document.title = p.title + ' — أكاديمية التوحيد العلمية';
    this.render();
  },
  async render() {
    const id = this.cur, p = this.o.pages[id];
    const el = document.getElementById('content');
    el.onclick = null; el.onchange = null; el.oninput = null;   // ممنوع handlers صفحة قديمة تفضل شغالة
    el.innerHTML = loadingHtml();
    try { await p.render(el); }
    catch (e) {
      console.error(e);
      if (this.cur !== id) return;
      el.innerHTML = '<div class="card"><div class="empty"><div class="e-ic">⚠️</div>تعذّر تحميل الصفحة<br><small>' + esc(e.message || e) + '</small><br><button class="btn btn-primary mt" onclick="App.refresh()">' + ic('refresh') + ' إعادة المحاولة</button></div></div>';
    }
  },
  refresh() { this.render(); },
  syncYears() {
    const sel = document.getElementById('tb-year'); if (!sel) return;
    const narrow = window.innerWidth <= 900 && REF.years.length < 2;   // الموبايل: الاسم بس عشان يبان كامل
    sel.innerHTML = REF.years.map(y => '<option value="' + y.id + '">' + esc(y.name) + (y.id === REF.curYear && !narrow ? ' (الحالي)' : '') + '</option>').join('') || '<option value="">— مفيش عام —</option>';
    sel.value = viewYear() || '';
  },
  badge(id, n) { const b = document.getElementById('nb-' + id); if (b) b.textContent = n ? ar(n > 99 ? '99+' : n) : ''; }
};

/* ════════ الإشعارات (الجرس) ════════ */
const NTF_ICON = { message: '✉️', absence: '🚫', assignment: '📝', graded: '✅', exam_result: '📊', announcement: '📢', prj_open: '📘', prj_request: '📥', prj_accept: '📘', prj_lesson: '🎬', prj_exam: '📝', prj_result: '📊', prj_transcript: '📖' };
const Notif = {
  timer: null, pop: null,
  start() { this.count(); this.timer = setInterval(() => { if (!document.hidden) this.count(); }, 60000); document.addEventListener('click', () => this.close()); },
  async count() {
    try {
      const r = await db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', ME.id).is('read_at', null);
      if (r.error) throw r.error;
      document.getElementById('tb-dot').textContent = r.count ? ar(r.count > 99 ? '99+' : r.count) : '';
      if (App.o.onUnread) App.o.onUnread();
    } catch (e) { console.warn('notif', e); }
  },
  close() { if (this.pop) { this.pop.remove(); this.pop = null; } },
  async toggle() {
    if (this.pop) return this.close();
    const wrap = document.getElementById('tb-bell').parentElement;
    const pop = document.createElement('div'); pop.className = 'ntf-pop'; pop.onclick = e => e.stopPropagation();
    pop.innerHTML = '<div class="np-head"><span>الإشعارات</span><button class="btn btn-xs btn-outline" id="np-all">قراءة الكل</button></div><div id="np-list">' + loadingHtml() + '</div>';
    wrap.appendChild(pop); this.pop = pop;
    pop.querySelector('#np-all').onclick = async () => { try { await rpc('notif_mark_read', { p_ids: null }); this.close(); this.count(); } catch (e) { toast(e.message, 'err'); } };
    try {
      const rows = await q(db.from('notifications').select('*').eq('user_id', ME.id).order('created_at', { ascending: false }).limit(20));
      const list = pop.querySelector('#np-list');
      if (!rows.length) { list.innerHTML = emptyHtml('مفيش إشعارات', '🔔'); return; }
      list.innerHTML = rows.map(n => '<div class="ntf-row ' + (n.read_at ? '' : 'unread') + '" data-id="' + n.id + '" data-link="' + esc(n.link || '') + '">' +
        '<b>' + (NTF_ICON[n.type] || '🔔') + ' ' + esc(n.title) + '</b>' + (n.body ? '<div>' + esc(n.body) + '</div>' : '') + '<small>' + esc(ago(n.created_at)) + '</small></div>').join('') +
        '<div style="text-align:center;padding:8px"><button class="btn btn-xs btn-ghost" id="np-more">عرض الكل</button></div>';
      list.querySelectorAll('.ntf-row').forEach(r => r.onclick = () => Notif.open(r.dataset.id, r.dataset.link));
      const more = list.querySelector('#np-more'); if (more) more.onclick = () => { this.close(); location.hash = 'notifications'; };
    } catch (e) { pop.querySelector('#np-list').innerHTML = emptyHtml(e.message, '⚠️'); }
  },
  async open(id, link) {
    this.close();
    try { await rpc('notif_mark_read', { p_ids: [id] }); } catch (e) { console.warn(e); }
    this.count();
    const map = App.o.linkMap || {};
    const page = map[link] || (App.o.pages[link] ? link : null);
    if (page) { if (location.hash.slice(1) === page) App.refresh(); else location.hash = page; }
  }
};

window.addEventListener('unhandledrejection', e => {
  const m = e.reason && (e.reason.message || String(e.reason));
  if (m && ['config', 'no session', 'inactive', 'role'].indexOf(m) < 0) { console.warn(e.reason); toast(m, 'err'); }
});

/* تشغيل اللوحة: التحقق ← البيانات المرجعية ← الهيكل */
async function boot(roles, setup) {
  try {
    await verifyMe(roles);
    await loadRef();
    setup();
  } catch (e) {
    if (['config', 'no session', 'inactive', 'role'].indexOf(e.message) < 0) {
      console.error(e);
      if (!document.querySelector('.setup-box')) document.body.innerHTML = '<div class="setup-box"><h2>⚠️ حصلت مشكلة</h2><p class="mt">' + esc(e.message || e) + '</p><button class="btn btn-primary mt" onclick="location.reload()">إعادة المحاولة</button> <button class="btn btn-outline mt" onclick="secureLogout()">خروج</button></div>';
    }
  }
}
