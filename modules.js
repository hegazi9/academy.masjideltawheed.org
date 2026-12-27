/* أكاديمية التوحيد العلمية — modules.js: الوحدات المشتركة بين اللوحات
   الحضور • طلاب الحلقات (إضافة/نقل/حذف) • أولياء الأمور (المعلم) • الدرجات • سجل الدروس • الواجبات والاختبارات الإلكترونية (المعلم + حل الطالب) • الكتب • الرسائل • الإعلانات • الإشعارات • بطاقة الطالب
   • تسميع المتون • المتون ومعايير التقييم (المدير) • مواعيد الاختبارات (ميلادي + هجري) • إضافة الصفحات الجديدة للوحات (Mod._inject) */
'use strict';
const Mod = {};
NTF_ICON.exam_new = '🗓️';

/* ── طلاب حلقة (من القيد) ── */
async function circleStudents(circleId) {
  const rows = await q(db.from('enrollments').select('student_id,status,level_id,students(code,status,users(full_name,is_active,phone))').eq('circle_id', circleId));
  return rows.map(r => ({
    id: r.student_id, enr: r.status, level_id: r.level_id,
    code: r.students && r.students.code, st: r.students && r.students.status,
    full_name: r.students && r.students.users ? r.students.users.full_name : '—', phone: r.students && r.students.users ? r.students.users.phone || '' : '',
    active: !!(r.students && r.students.users && r.students.users.is_active)
  })).filter(s => s.enr !== 'withdrawn' && s.st !== 'withdrawn').sort(byName);
}
function circleLabel(c) { return c.name + ' — ' + levelName(c.level_id) + ' • ' + secName(c.section_id).replace('قسم ', ''); }
function circleOpts(circles) { return circles.map(c => ({ v: c.id, t: circleLabel(c) })); }
/* الاختبارات الموحّدة للأكاديمية بس (اختبارات الحلقات مش هنا) */
async function yearExams(yearId) { return yearId ? q(db.from('exams').select('*').eq('year_id', yearId).is('circle_id', null).order('exam_date')) : []; }
/* الاختبارات الموحّدة + اختبارات حلقة معينة */
async function circleExams(yearId, circleId) {
  if (!yearId) return [];
  return q(db.from('exams').select('*').eq('year_id', yearId).or('circle_id.is.null,circle_id.eq.' + circleId).order('exam_date').order('created_at'));
}
/* التاريخ الهجري (تقويم أم القرى) — المتصفح اللي مابيدعموش = فاضي */
const HIJRI_FMT = (() => {
  try { const f = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' }); return /^islamic/.test(f.resolvedOptions().calendar) ? f : null; }
  catch (e) { return null; }
})();
function hijriDate(iso) { if (!HIJRI_FMT || !iso) return ''; const d = parseISO(iso); d.setHours(12); try { return HIJRI_FMT.format(d).replace(/\s*هـ\s*$/, '') + 'هـ'; } catch (e) { return ''; } }
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function daysUntil(iso) { return Math.round((parseISO(iso) - parseISO(today())) / 86400000); }
function untilAr(iso) { const n = daysUntil(iso); return n < 0 ? '' : n === 0 ? 'النهارده' : n === 1 ? 'بكرة' : 'بعد ' + arCount(n, 'يوم', 'يومين', 'أيام', 'يوم'); }
function addDaysISO(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return localISO(d); }
/* آخر يوم في فترة اختبار المتخلفين (الاختبار الموحّد بس) */
function makeupEnd(x) { return x && !x.circle_id && Number(x.makeup_days) > 0 ? addDaysISO(x.exam_date, Number(x.makeup_days)) : null; }
/* المواد اللي المستخدم يقدر يسجّل فيها لحلقة */
async function gradableSubjects(circle) {
  const subs = levelSubjects(circle.level_id);
  if (ME.role === 'admin' || ME.role === 'supervisor' || circleOwner(circle)) return subs;
  const mine = await q(db.from('circle_subject_teachers').select('subject_id').eq('circle_id', circle.id).eq('teacher_id', ME.id));
  const ids = mine.map(x => x.subject_id);
  return subs.filter(s => ids.indexOf(s.id) >= 0);
}
/* معلم الحلقة أو معلم مشارك فيها (نفس الصلاحيات كاملة) */
function circleOwner(c) { return !!c && !!ME && (c.teacher_id === ME.id || (c.co_teachers || []).indexOf(ME.id) >= 0); }
/* حالة الصفحة — أي مفتاح ناقص بياخد القيمة الافتراضية (الروابط السريعة بتحط الحلقة بس) */
function pickState(key, def) {
  const s = App.pageState[key] = App.pageState[key] || {};
  Object.keys(def).forEach(k => { if (s[k] === undefined) s[k] = def[k]; });
  return s;
}

/* ═════════════════ الحضور (حاضر • متأخر • غائب • بعذر + ملاحظة) ═════════════════ */
Mod.attendance = async function (el, circles) {
  const st = pickState('att', { circle: '', date: '', tab: 'day' });
  if (st.tab !== 'log') st.tab = 'day';
  const year = yearObj();
  if (!year) { el.innerHTML = '<div class="card">' + emptyHtml('أضف العام الدراسي الأول', '📅') + '</div>'; return; }
  if (!circles.length) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش حلقات في العام ده', '🕌') + '</div>'; return; }
  if (!circles.some(c => c.id === st.circle)) st.circle = circles[0].id;
  const exams = await yearExams(year.id);
  const days = fridaysOf(year, exams);
  if (!days.length) { el.innerHTML = '<div class="card">' + emptyHtml('لسه مفيش ولا جمعة في العام ده', '📅') + '</div>'; return; }
  if (days.indexOf(st.date) < 0) st.date = days[0];
  let dirtyCount = () => 0;
  const leaveOk = async () => !dirtyCount() || await confirmBox('فيه حضور لسه ما اتحفظش — تسيبه؟', 'أيوه سيبه', true);
  el.innerHTML = '<div class="tabs"><button class="tab ' + (st.tab === 'day' ? 'active' : '') + '" data-t="day">تسجيل الحضور</button><button class="tab ' + (st.tab === 'log' ? 'active' : '') + '" data-t="log">سجل الحضور</button></div>' +
    '<div class="card"><div class="card-head"><div class="filters"><select id="at-c">' + optHtml(circleOpts(circles), st.circle) + '</select>' +
    (st.tab === 'day' ? '<select id="at-d">' + optHtml(days.map(d => ({ v: d, t: fmtDate(d) + (exams.some(x => x.exam_date === d) ? ' (اختبار)' : '') })), st.date) + '</select>' : '') +
    '</div><div class="row" id="at-acts"></div></div><div class="card-body p0" id="at-body">' + loadingHtml() + '</div></div>';
  el.querySelectorAll('.tab').forEach(t => t.onclick = async () => { if (t.dataset.t === st.tab || !await leaveOk()) return; st.tab = t.dataset.t; Mod.attendance(el, circles); });
  el.querySelector('#at-c').onchange = async e => { if (!await leaveOk()) { e.target.value = st.circle; return; } st.circle = e.target.value; Mod.attendance(el, circles); };
  if (st.tab === 'log') return Mod._attLog(el, circles.find(c => c.id === st.circle), year, days);
  const dSel = el.querySelector('#at-d'); if (dSel) dSel.onchange = async e => { if (!await leaveOk()) { e.target.value = st.date; return; } st.date = e.target.value; Mod.attendance(el, circles); };
  const body = el.querySelector('#at-body');
  const studs = await circleStudents(st.circle);
  if (!studs.length) { body.innerHTML = emptyHtml('مفيش طلاب في الحلقة دي', '👥'); return; }
  const ids = studs.map(s => s.id);
  const ex = await q(db.from('attendance').select('*').eq('date', st.date).in('student_id', ids));
  const orig = {}; ex.forEach(a => orig[a.student_id] = { status: a.status, late: a.late_minutes, note: a.note || '' });
  const cur = {}; studs.forEach(s => cur[s.id] = Object.assign({ status: null, late: null, note: '' }, orig[s.id] || {}));
  const noteOpen = {};
  const dirty = id => { const a = orig[id] || { status: null, late: null, note: '' }, b = cur[id]; return a.status !== b.status || (b.status === 'late' && (a.late || null) !== (b.late || null)) || (a.note || '') !== (b.note || ''); };
  dirtyCount = () => studs.filter(s => dirty(s.id)).length;
  function rowHtml(s) {
    const c = cur[s.id], showNote = noteOpen[s.id] || !!c.note || c.status === 'excused';
    return '<div class="att-row ' + (dirty(s.id) ? 'dirty' : '') + '" data-id="' + s.id + '"><div class="nm">' + esc(s.full_name) + ' <small class="muted">' + esc(s.code || '') + '</small>' +
      ' <button class="att-nb' + (showNote ? ' on' : '') + '" data-nb title="ملاحظة">📝 ملاحظة</button></div>' +
      '<div class="att-opts">' + ['present', 'late', 'absent', 'excused'].map(k => '<button class="att-opt ' + k + (c.status === k ? ' on' : '') + '" data-s="' + k + '">' + ATT_AR[k] + '</button>').join('') + '</div>' +
      (c.status === 'late' || showNote ? '<div class="att-extra">' +
        (c.status === 'late' ? '<input type="text" class="att-min" inputmode="numeric" placeholder="دقائق التأخير" data-late value="' + esc(c.late == null ? '' : ar(c.late)) + '">' : '') +
        (showNote ? '<input type="text" placeholder="' + (c.status === 'excused' ? 'العذر (اختياري)' : 'ملاحظة (اختياري)') + '" maxlength="300" data-note value="' + esc(c.note || '') + '">' : '') + '</div>' : '') +
      '</div>';
  }
  function summary() {
    const n = { present: 0, late: 0, absent: 0, excused: 0, none: 0 };
    studs.forEach(s => n[cur[s.id].status || 'none']++);
    el.querySelector('#at-sum').innerHTML = ['present', 'late', 'absent', 'excused'].map(k => badge(ATT_AR[k] + ': ' + ar(n[k]), ATT_CLS[k])).join(' ') + (n.none ? ' ' + badge('مش متسجّل: ' + ar(n.none), 'bg-gray') : '');
    const d = dirtyCount();
    const sv = el.querySelector('#at-save'); sv.disabled = !d; sv.innerHTML = ic('check') + ' حفظ الحضور' + (d ? ' (' + ar(d) + ')' : '');
  }
  const isExam = exams.some(x => x.exam_date === st.date);
  body.innerHTML = (isExam ? '<div class="rc-hint" style="padding:8px 14px;font-size:.8rem;background:var(--gold-pale)">📝 يوم اختبار — ' + esc(fmtDate(st.date)) + '</div>' : '') +
    '<div id="at-rows">' + studs.map(rowHtml).join('') + '</div>' +
    '<div class="save-bar"><div class="sum" id="at-sum"></div><button class="btn btn-primary" id="at-save">' + ic('check') + ' حفظ الحضور</button></div>';
  el.querySelector('#at-acts').innerHTML = '<button class="btn btn-outline btn-sm" id="at-all">' + ic('checksq') + ' الكل حاضر</button>';
  const rows = body.querySelector('#at-rows');
  function redraw(id, focus) {
    const s = studs.find(x => x.id === id); const r = rows.querySelector('[data-id="' + id + '"]'); r.outerHTML = rowHtml(s); summary();
    if (focus) { const i = rows.querySelector('[data-id="' + id + '"] [data-' + focus + ']'); if (i) i.focus(); }
  }
  rows.addEventListener('click', e => {
    const nb = e.target.closest('[data-nb]');
    if (nb) { const id = nb.closest('.att-row').dataset.id; noteOpen[id] = !(noteOpen[id] || cur[id].note); redraw(id, noteOpen[id] ? 'note' : null); return; }
    const b = e.target.closest('.att-opt'); if (!b) return;
    const id = b.closest('.att-row').dataset.id; const c = cur[id];
    c.status = c.status === b.dataset.s ? null : b.dataset.s;
    if (c.status !== 'late') c.late = null;
    redraw(id, c.status === 'late' ? 'late' : null);
  });
  rows.addEventListener('input', e => {
    const r = e.target.closest('.att-row'); if (!r) return; const c = cur[r.dataset.id];
    if (e.target.hasAttribute('data-late')) { const v = num(e.target.value); c.late = v == null || isNaN(v) ? null : Math.max(0, Math.min(300, Math.round(v))); }
    if (e.target.hasAttribute('data-note')) c.note = e.target.value;
    r.classList.toggle('dirty', dirty(r.dataset.id)); summary();
  });
  el.querySelector('#at-all').onclick = () => { let n = 0; studs.forEach(s => { if (!cur[s.id].status) { cur[s.id].status = 'present'; n++; } }); rows.innerHTML = studs.map(rowHtml).join(''); summary(); toast(n ? 'اتعلّم ' + ar(n) + ' حاضر — عدّل الغايب والمتأخر وبعدين «حفظ»' : 'كل الطلاب متسجّلين', n ? 'ok' : ''); };
  el.querySelector('#at-save').onclick = async () => {
    const ch = studs.filter(s => dirty(s.id));
    const up = ch.filter(s => cur[s.id].status).map(s => ({ student_id: s.id, date: st.date, status: cur[s.id].status, late_minutes: cur[s.id].status === 'late' ? cur[s.id].late : null, note: (cur[s.id].note || '').trim() || null }));
    const del = ch.filter(s => !cur[s.id].status && orig[s.id]).map(s => s.id);
    if (!up.length && !del.length) return;
    const btn = el.querySelector('#at-save'); btn.disabled = true; btn.innerHTML = '⏳ جاري الحفظ…';
    try {
      if (up.length) { const r = await q(db.from('attendance').upsert(up, { onConflict: 'student_id,date' }).select('id')); if (!r || r.length !== up.length) throw new Error('اتحفظ ' + ar(r ? r.length : 0) + ' من ' + ar(up.length) + ' بس — راجع الصلاحية'); }
      if (del.length) { const r = await q(db.from('attendance').delete().eq('date', st.date).in('student_id', del).select('id')); if (!r || r.length !== del.length) throw new Error('مسح الحضور ما تمّش'); }
      dirtyCount = () => 0;
      toast('اتحفظ الحضور ✓ (' + ar(up.length + del.length) + ')', 'ok');
      Mod.attendance(el, circles);
    } catch (e) { toast(e.message, 'err'); summary(); }
  };
  summary();
};
Mod._attLog = async function (el, circle, year, days) {
  const body = el.querySelector('#at-body');
  const studs = await circleStudents(circle.id);
  if (!studs.length) { body.innerHTML = emptyHtml('مفيش طلاب في الحلقة دي', '👥'); return; }
  const rows = await selectAll(() => db.from('attendance').select('student_id,date,status,late_minutes').in('student_id', studs.map(s => s.id)).gte('date', year.start_date).lte('date', year.end_date).order('date').order('id'));
  const map = {}; rows.forEach(r => map[r.student_id + r.date] = r);
  const ds = days.slice().reverse();
  const sym = { present: '<span class="q-ok">✓</span>', late: '<span style="color:var(--gold);font-weight:800">⏰</span>', absent: '<span class="q-bad">✗</span>', excused: '<span style="color:var(--blue);font-weight:800">ع</span>' };
  body.innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الطالب</th>' + ds.map(d => '<th class="num" title="' + esc(fmtDate(d)) + '">' + ar(parseISO(d).getDate() + '/' + (parseISO(d).getMonth() + 1)) + '</th>').join('') + '<th class="num">النسبة</th></tr></thead><tbody>' +
    studs.map(s => {
      let p = 0, t = 0;
      const cells = ds.map(d => { const a = map[s.id + d]; if (a && a.status !== 'excused') { t++; if (a.status !== 'absent') p++; } return '<td class="num">' + (a ? sym[a.status] : '<span class="muted">·</span>') + '</td>'; }).join('');
      const pc = pct(p, t);
      return '<tr><td style="white-space:nowrap">' + esc(s.full_name) + '</td>' + cells + '<td class="num">' + (pc == null ? '—' : badge(fmtNum(pc) + '٪', pc >= 75 ? 'bg-green' : pc >= 50 ? 'bg-gold' : 'bg-red')) + '</td></tr>';
    }).join('') + '</tbody></table></div><p class="muted" style="padding:10px 14px">✓ حاضر • ⏰ متأخر • ✗ غائب • ع بعذر (مش محسوب في النسبة)</p>';
};

/* ═════════════════ الدرجات: كل حلقة بتحدد مواد الاختبار والدرجة النهائية • اختبارات الحلقة (المعلم) ═════════════════ */
function grCss() {
  if (document.getElementById('gr-css')) return;
  const s = document.createElement('style'); s.id = 'gr-css';
  s.textContent =
    '.gr-info{padding:12px 14px;border-bottom:1px solid var(--border);background:#fafcfb}' +
    '.gr-info .t{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.gr-info .t b{font-size:1rem;color:var(--forest);overflow-wrap:anywhere}' +
    '.gr-when{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px;font-size:.84rem;color:var(--mid)}.gr-when .hj{color:var(--emerald);font-weight:700}' +
    '.gr-note{font-size:.8rem;margin-top:6px;line-height:1.7}' +
    '.gr-acts2{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}' +
    '.gr-setup{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:10px 14px;border-bottom:1px solid var(--border)}' +
    '.gr-chip{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:99px;background:var(--pale);border:1px solid var(--border);font-size:.8rem;font-weight:700;color:var(--emerald)}.gr-chip small{color:var(--mid);font-weight:500}' +
    '.gr-prompt{padding:26px 16px;text-align:center}.gr-prompt p{margin:8px auto 14px;max-width:480px;line-height:1.8;color:var(--mid)}' +
    '.es-list{display:flex;flex-direction:column;gap:6px}' +
    '.es-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border:1.5px solid var(--border);border-radius:10px;background:#fff;cursor:pointer;min-height:46px}' +
    '.es-row.on{border-color:var(--jade);background:var(--pale)}.es-row input[type=checkbox]{width:19px;height:19px;flex-shrink:0;accent-color:var(--emerald)}' +
    '.es-row .nm{flex:1;min-width:0;font-weight:600;overflow-wrap:anywhere}.es-row .mx{display:flex;align-items:center;gap:5px;font-size:.82rem;color:var(--mid);white-space:nowrap}' +
    '.es-row .mx input,.es-fill input{width:70px;text-align:center;font-weight:700;padding:6px;border:1.5px solid var(--border);border-radius:8px;font-family:inherit}' +
    '.es-fill{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px;font-size:.84rem;color:var(--mid)}' +
    '@media(max-width:900px){.es-row .mx input,.es-fill input{font-size:16px}}';
  document.head.appendChild(s);
}
/* اختيار مواد الاختبار + الدرجة النهائية لكل مادة — cur = { subject_id: الدرجة النهائية } */
function esPickerHtml(subs, cur) {
  return '<div class="es-fill"><span>نفس الدرجة النهائية لكل المواد المعلَّمة:</span><input data-fill inputmode="decimal" placeholder="مثلاً ٢٠" aria-label="الدرجة النهائية لكل المواد"><button type="button" class="btn btn-xs btn-outline" data-fillgo>تطبيق</button></div>' +
    '<div class="es-list">' + subs.map(s => {
      const on = cur[s.id] != null;
      return '<label class="es-row' + (on ? ' on' : '') + '"><input type="checkbox" data-s="' + s.id + '"' + (on ? ' checked' : '') + '><span class="nm">' + esc(s.name) + '</span>' +
        '<span class="mx">من <input data-m="' + s.id + '" inputmode="decimal" value="' + (on ? esc(ar(cur[s.id])) : '') + '" placeholder="—" aria-label="الدرجة النهائية — ' + esc(s.name) + '"></span></label>';
    }).join('') + '</div>';
}
function esPickerBind(root) {
  root.addEventListener('change', e => {
    const c = e.target.closest('[data-s]'); if (!c) return;
    const row = c.closest('.es-row'); row.classList.toggle('on', c.checked);
    if (c.checked) { const m = row.querySelector('[data-m]'); if (!m.value.trim()) m.focus(); }
  });
  root.addEventListener('input', e => {
    const m = e.target.closest('[data-m]'); if (!m) return;
    const c = m.closest('.es-row').querySelector('[data-s]');
    if (m.value.trim() && !c.checked) { c.checked = true; c.closest('.es-row').classList.add('on'); }
  });
  root.addEventListener('click', e => {
    if (!e.target.closest('[data-fillgo]')) return;
    const v = num(root.querySelector('[data-fill]').value);
    if (v == null || isNaN(v) || v <= 0 || v > 1000) return toast('اكتب الدرجة النهائية الأول (رقم أكبر من صفر)', 'err');
    let n = 0; root.querySelectorAll('.es-row').forEach(r => { if (r.querySelector('[data-s]').checked) { r.querySelector('[data-m]').value = ar(v); n++; } });
    if (!n) toast('علّم المواد الأول', 'err');
  });
}
function esPickerRead(root) {
  const out = [];
  root.querySelectorAll('.es-row').forEach(r => {
    const c = r.querySelector('[data-s]'); if (!c.checked) return;
    const v = num(r.querySelector('[data-m]').value);
    if (v == null || isNaN(v) || v <= 0 || v > 1000) throw new Error('اكتب الدرجة النهائية لـ«' + r.querySelector('.nm').textContent + '» (الاختبار من كام)');
    out.push({ subject_id: c.dataset.s, max_grade: v });
  });
  return out;
}
/* نافذة «المواد والدرجة النهائية» لاختبار × حلقة */
Mod.examSetup = function (exam, circle, subs, setup, done) {
  grCss();
  const others = Object.keys(setup).filter(id => !subs.some(s => s.id === id));
  const mine = Object.keys(setup).filter(id => subs.some(s => s.id === id));
  const body = document.createElement('div');
  body.innerHTML = '<p class="muted mb">' + esc(exam.name) + ' • ' + esc(circle.name) + '<br>علّم المواد اللي الحلقة اتختبرت فيها، واكتب الاختبار من كام في كل مادة.</p>' + esPickerHtml(subs, setup) +
    (others.length ? '<p class="small muted mt">مواد حددها معلم تاني: ' + others.map(id => esc(subjName(id)) + ' (من ' + ar(setup[id]) + ')').join('، ') + '</p>' : '') +
    '<p class="small muted mt">💡 لو غيّرت الدرجة النهائية بعد ما الدرجات اتكتبت، النسبة بتتحسب على الجديدة • المادة اللي عليها درجات ماتتشالش قبل ما درجاتها تتمسح.</p>';
  esPickerBind(body);
  modal({
    title: 'مواد الاختبار والدرجة النهائية', body, sticky: true,
    actions: [{
      label: 'حفظ', cls: 'btn-primary', onClick: async () => {
        const rows = esPickerRead(body);
        if (!rows.length && !mine.length) throw new Error('علّم مادة واحدة على الأقل واكتب الاختبار من كام');
        if (!rows.length && !await confirmBox('هتشيل كل مواد الاختبار للحلقة دي — متأكد؟', 'أيوه شيلها', true)) return false;
        await rpc('exam_setup_save', { p_exam: exam.id, p_circle: circle.id, p_rows: rows });
        toast(rows.length ? 'اتحفظت مواد الاختبار ✓ (' + ar(rows.length) + ')' : 'اتشالت مواد الاختبار', 'ok');
        if (done) done(); return true;
      }
    }, { label: 'إلغاء', cls: 'btn-outline', close: true }]
  });
};
/* أيام الجمعة في العام كله (للاختبارات اللي جاية كمان) */
function yearFridays(year) {
  const out = []; if (!year) return out;
  const d = parseISO(year.start_date); while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  for (; localISO(d) <= year.end_date; d.setDate(d.getDate() + 7)) out.push(localISO(d));
  return out;
}
/* اختبار خاص بالحلقة (المعلم بيعمله): إضافة / تعديل */
Mod.circleExamForm = function (circle, exam, subs, setup, done) {
  grCss();
  const year = yearObj(circle.year_id) || yearObj();
  const fr = yearFridays(year);
  if (exam && fr.indexOf(exam.exam_date) < 0) { fr.push(exam.exam_date); fr.sort(); }
  const next = fr.find(x => x >= today()) || fr[fr.length - 1] || today();
  const body = document.createElement('div');
  body.innerHTML = '<div class="form-grid">' +
    fieldHtml({ k: 'name', l: 'اسم الاختبار', v: exam ? exam.name : '', req: true, full: true, ph: 'مثلاً: اختبار شهر يناير', attrs: 'maxlength="120"' }) +
    fieldHtml({ k: 'exam_date', l: 'يوم الاختبار (الجمعة)', t: 'select', o: fr.map(x => ({ v: x, t: fmtDate(x) + (hijriDate(x) ? ' — ' + hijriDate(x) : '') })), v: exam ? exam.exam_date : next, req: true, full: true }) +
    fieldHtml({ k: 'notes', l: 'ملاحظات (اختياري)', v: exam ? exam.notes : '', full: true, ph: 'مثلاً: المقرر من باب … لحد باب …', attrs: 'maxlength="300"' }) + '</div>' +
    '<h4 class="mt mb" style="color:var(--forest)">مواد الاختبار والدرجة النهائية</h4>' + esPickerHtml(subs, setup) +
    (exam ? '' : '<p class="small muted mt">🔔 لو الاختبار لسه جاي: الطلاب' + (circle.has_parents ? ' وأولياء أمورهم' : '') + ' هيوصلهم إشعار بالميعاد.</p>');
  esPickerBind(body);
  modal({
    title: (exam ? 'تعديل اختبار' : 'اختبار جديد للحلقة') + ' — ' + circle.name, body, sticky: true,
    actions: [{
      label: 'حفظ الاختبار', cls: 'btn-primary', onClick: async () => {
        const name = body.querySelector('#f_name').value.replace(/\s+/g, ' ').trim();
        if (name.length < 2) throw new Error('اكتب اسم الاختبار');
        const rows = esPickerRead(body);
        if (!rows.length && !(exam && Object.keys(setup).some(id => !subs.some(s => s.id === id)))) throw new Error('علّم مادة واحدة على الأقل واكتب الاختبار من كام');
        const id = await rpc('circle_exam_save', { p_id: exam ? exam.id : null, p_data: { circle_id: circle.id, name, exam_date: body.querySelector('#f_exam_date').value, notes: body.querySelector('#f_notes').value, subjects: rows } });
        toast('اتحفظ الاختبار ✓', 'ok'); if (done) done(id || (exam && exam.id)); return true;
      }
    }, { label: 'إلغاء', cls: 'btn-outline', close: true }]
  });
};
Mod.grades = async function (el, circles, opts) {
  opts = opts || {};
  grCss();
  const st = pickState('gr', { circle: '', exam: '' });
  const year = yearObj();
  if (!year) { el.innerHTML = '<div class="card">' + emptyHtml('أضف العام الدراسي الأول', '📅') + '</div>'; return; }
  if (!circles.length) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش حلقات في العام ده', '🕌') + '</div>'; return; }
  if (!circles.some(c => c.id === st.circle)) st.circle = circles[0].id;
  const circle = circles.find(c => c.id === st.circle);
  const reload = () => Mod.grades(el, circles, opts);
  const [exams, subs] = await Promise.all([circleExams(year.id, circle.id), gradableSubjects(circle)]);
  if (!exams.some(x => x.id === st.exam)) { const past = exams.filter(x => x.exam_date <= today()); st.exam = past.length ? past[past.length - 1].id : exams[0] ? exams[0].id : ''; }
  const exam = exams.find(x => x.id === st.exam);
  const exLabel = x => (x.circle_id ? '📌 ' : '') + x.name + ' — ' + fmtDate(x.exam_date, false);
  el.innerHTML = '<div class="card"><div class="card-head"><div class="filters"><select id="gr-c" aria-label="الحلقة">' + optHtml(circleOpts(circles), st.circle) + '</select>' +
    (exams.length ? '<select id="gr-e" aria-label="الاختبار">' + optHtml(exams.map(x => ({ v: x.id, t: exLabel(x) })), st.exam) + '</select>' : '') + '</div>' +
    '<div class="row" id="gr-acts">' + (subs.length ? '<button class="btn btn-outline btn-sm" id="gr-new">' + ic('plus') + ' اختبار للحلقة</button>' : '') + '</div></div>' +
    '<div class="card-body p0" id="gr-body">' + loadingHtml() + '</div></div>' +
    '<p class="muted small">💡 📌 = اختبار خاص بالحلقة • من غير 📌 = الاختبار الموحّد للأكاديمية • كل حلقة بتحدد المواد اللي اتختبرت فيها والاختبار من كام.</p>';
  el.querySelector('#gr-c').onchange = e => { st.circle = e.target.value; reload(); };
  const eSel = el.querySelector('#gr-e'); if (eSel) eSel.onchange = e => { st.exam = e.target.value; reload(); };
  const nb = el.querySelector('#gr-new'); if (nb) nb.onclick = () => Mod.circleExamForm(circle, null, subs, {}, id => { if (id) st.exam = id; reload(); });
  const body = el.querySelector('#gr-body');
  if (!exam) { body.innerHTML = emptyHtml('مفيش اختبارات في العام ده لسه' + (subs.length ? ' — لو عملت اختبار لطلابك دوس «اختبار للحلقة»' : ''), '📝'); return; }
  const [studs, setupRows] = await Promise.all([circleStudents(circle.id), q(db.from('exam_subjects').select('subject_id,max_grade').eq('exam_id', exam.id).eq('circle_id', circle.id))]);
  const grades = studs.length ? await q(db.from('exam_grades').select('*').eq('exam_id', exam.id).in('student_id', studs.map(s => s.id))) : [];
  const setup = {}; setupRows.forEach(r => setup[r.subject_id] = Number(r.max_grade));
  const isAdmin = ME.role === 'admin', isCircleEx = !!exam.circle_id;
  const canSetup = subs.length > 0 && (isAdmin || !exam.results_published);
  const locked = !isAdmin && (exam.results_published || exam.exam_date > today());
  /* الأعمدة = مواد الاختبار للحلقة (+ أي مادة عليها درجات قديمة من غير تحديد — للعرض بس) */
  const legacy = {}; grades.forEach(g => { if (setup[g.subject_id] == null) legacy[g.subject_id] = Number(g.max_grade); });
  const cols = levelSubjects(circle.level_id, true).filter(sb => setup[sb.id] != null || legacy[sb.id] != null);
  const maxOf = sb => setup[sb.id] != null ? setup[sb.id] : legacy[sb.id];
  const editable = sb => !locked && setup[sb.id] != null && subs.some(x => x.id === sb.id);
  const mk = makeupEnd(exam), hj = hijriDate(exam.exam_date), until = untilAr(exam.exam_date);
  const lockMsg = exam.results_published ? '🔒 النتيجة اتنشرت — التعديل ' + (isCircleEx && !isAdmin ? 'بعد «إلغاء نشر النتيجة»' : 'من المدير بس') :
    exam.exam_date > today() ? '⏳ الاختبار لسه ما جاش — كتابة الدرجات بتفتح يوم ' + fmtDate(exam.exam_date) + (canSetup ? ' • تقدر تحدد المواد والدرجة النهائية من دلوقتي' : '') : '';
  const pubLbl = 'نشر النتيجة للطلاب' + (circle.has_parents ? ' وأولياء الأمور' : '');
  const info = '<div class="gr-info"><div class="t"><b>' + esc(exam.name) + '</b>' + (isCircleEx ? badge('اختبار الحلقة', 'bg-purple') : badge('الاختبار الموحّد', 'bg-blue')) +
    (exam.results_published ? badge('النتيجة منشورة', 'bg-green') : '') + '</div>' +
    '<div class="gr-when"><span>📅 ' + esc(fmtDate(exam.exam_date)) + '</span>' + (hj ? '<span class="hj">🌙 ' + esc(hj) + '</span>' : '') + (until ? '<span>⏳ ' + esc(until) + '</span>' : '') + '</div>' +
    (exam.notes ? '<div class="gr-note muted">' + esc(exam.notes) + '</div>' : '') +
    (mk && today() > exam.exam_date && today() <= mk ? '<div class="gr-note" style="color:#8a6200">📝 فترة اختبار المتخلفين لحد ' + esc(fmtDate(mk)) + ' — الطالب اللي غاب واختبر بعدين: شيل «غ» واكتب درجته.</div>' : '') +
    (isCircleEx && subs.length ? '<div class="gr-acts2">' +
      (!exam.results_published || isAdmin ? '<button class="btn btn-xs btn-outline" data-ce="edit">' + ic('edit') + ' تعديل الاختبار</button><button class="btn btn-xs btn-ghost" data-ce="del">' + ic('trash') + ' حذف</button>' : '') +
      (exam.results_published ? '<button class="btn btn-xs btn-ghost" data-ce="unpub">إلغاء نشر النتيجة</button>' : exam.exam_date <= today() && cols.length ? '<button class="btn btn-xs btn-primary" data-ce="pub">' + esc(pubLbl) + '</button>' : '') + '</div>' : '') + '</div>';
  const bar = '<div class="gr-setup"><span class="small muted">مواد الاختبار:</span>' + (cols.length ? cols.map(sb => '<span class="gr-chip">' + esc(sb.name) + ' <small>من ' + ar(maxOf(sb)) + '</small></span>').join('') : '<span class="small">لسه ما اتحددتش</span>') +
    (canSetup && cols.length ? '<button class="btn btn-xs btn-outline" id="gr-setup">⚙️ المواد والدرجة النهائية</button>' : '') + '</div>';
  const lock = lockMsg ? '<div style="padding:10px 14px;background:var(--gold-pale);color:#8a6200;font-weight:700;font-size:.86rem">' + lockMsg + '</div>' : '';
  const bindTop = () => {
    const open = () => Mod.examSetup(exam, circle, subs, setup, reload);
    body.querySelectorAll('#gr-setup,#gr-setup2').forEach(b => b.onclick = open);
    body.querySelectorAll('[data-ce]').forEach(b => b.onclick = async () => {
      const k = b.dataset.ce;
      try {
        if (k === 'edit') return Mod.circleExamForm(circle, exam, subs, setup, reload);
        if (k === 'del') {
          if (grades.length) return toast('الاختبار ده عليه ' + ar(grades.length) + ' درجة — امسح الدرجات الأول', 'err');
          if (!await confirmBox('حذف «' + esc(exam.name) + '»؟', 'حذف', true)) return;
          await rpc('circle_exam_delete', { p_id: exam.id }); st.exam = ''; toast('اتحذف الاختبار', 'ok'); reload();
        }
        if (k === 'pub') {
          if (!await confirmBox('نشر نتيجة «' + esc(exam.name) + '»؟<br>الطلاب' + (circle.has_parents ? ' وأولياء الأمور' : '') + ' هيشوفوا الدرجات ويوصلهم إشعار.', 'نشر')) return;
          await rpc('exam_publish', { p_exam: exam.id, p_on: true }); toast('اتنشرت النتيجة ✓', 'ok'); reload();
        }
        if (k === 'unpub') {
          if (!await confirmBox('إلغاء نشر النتيجة؟ الطلاب مش هيشوفوها لحد ما تنشرها تاني.', 'إلغاء النشر', true)) return;
          await rpc('exam_publish', { p_exam: exam.id, p_on: false }); toast('اتلغى نشر النتيجة', 'ok'); reload();
        }
      } catch (x) { toast(x.message, 'err'); }
    });
  };
  if (!cols.length) {
    body.innerHTML = info + bar + '<div class="gr-prompt"><div style="font-size:2rem">📋</div><p>' + (canSetup ? 'الأول حدد المواد اللي «' + esc(circle.name) + '» اتختبرت فيها في «' + esc(exam.name) + '» والاختبار من كام في كل مادة — وبعدين اكتب درجات الطلاب.' : 'لسه ما اتحددتش مواد الاختبار للحلقة دي.') + '</p>' +
      (canSetup ? '<button class="btn btn-primary" id="gr-setup2">⚙️ حدد المواد والدرجة النهائية</button>' : '') + '</div>';
    bindTop(); return;
  }
  if (!studs.length) { body.innerHTML = info + bar + emptyHtml('مفيش طلاب في الحلقة دي', '👥'); bindTop(); return; }
  const orig = {}; grades.forEach(g => orig[g.student_id + '|' + g.subject_id] = { g: g.grade == null ? '' : String(g.grade), a: g.absent });
  const cur = {}; studs.forEach(s => cols.forEach(sb => { const k = s.id + '|' + sb.id; cur[k] = Object.assign({ g: '', a: false }, orig[k] || {}); }));
  const isDirty = k => { const a = orig[k] || { g: '', a: false }, b = cur[k]; return String(a.g) !== String(b.g) || !!a.a !== !!b.a; };
  function totals(s) {
    let got = 0, max = 0, n = 0;
    cols.forEach(sb => { const c = cur[s.id + '|' + sb.id]; const v = num(c.g); if (c.a) { max += maxOf(sb); n++; } else if (v != null && !isNaN(v)) { got += v; max += maxOf(sb); n++; } });
    return { got, max, n, p: pct(got, max) };
  }
  body.innerHTML = info + bar + lock +
    '<div class="tbl-wrap"><table class="tbl" id="gr-t"><thead><tr><th>الطالب</th>' + cols.map(sb => '<th class="num">' + esc(sb.name) + '<br><small class="muted">من ' + ar(maxOf(sb)) + '</small></th>').join('') + '<th class="num">المجموع</th><th class="num">النسبة</th></tr></thead><tbody>' +
    studs.map(s => '<tr data-s="' + s.id + '"><td style="white-space:nowrap">' + esc(s.full_name) + '</td>' + cols.map(sb => {
      const k = s.id + '|' + sb.id, c = cur[k];
      if (!editable(sb)) return '<td class="num">' + (c.a ? badge('غائب', 'bg-red') : c.g !== '' ? '<b>' + ar(c.g) + '</b>' : '<span class="muted">—</span>') + '</td>';
      return '<td class="num gr-cell"><input class="gr-in" data-k="' + k + '" data-max="' + maxOf(sb) + '" value="' + esc(c.a ? '' : c.g) + '"' + (c.a ? ' disabled' : '') + ' inputmode="decimal" aria-label="' + esc(s.full_name + ' — ' + sb.name) + '"><span class="gr-abs ' + (c.a ? 'on' : '') + '" data-abs="' + k + '" title="غائب">غ</span></td>';
    }).join('') + '<td class="num" data-tot></td><td class="num" data-pct></td></tr>').join('') + '</tbody></table></div>';
  bindTop();
  const t = body.querySelector('#gr-t');
  function refreshRow(sid) {
    const s = studs.find(x => x.id === sid); const tt = totals(s); const tr = t.querySelector('tr[data-s="' + sid + '"]');
    tr.querySelector('[data-tot]').innerHTML = tt.n ? fmtNum(tt.got, 2) + ' / ' + ar(tt.max) : '—';
    tr.querySelector('[data-pct]').innerHTML = tt.p == null ? '—' : badge(fmtNum(tt.p) + '٪', tt.p >= (yearObj().pass_percent || 50) ? 'bg-green' : 'bg-red');
  }
  function updSave() { const d = Object.keys(cur).filter(isDirty).length; const b = el.querySelector('#gr-save'); if (b) { b.disabled = !d; b.innerHTML = ic('check') + ' حفظ' + (d ? ' (' + ar(d) + ')' : ''); } }
  studs.forEach(s => refreshRow(s.id));
  t.addEventListener('input', e => {
    const i = e.target.closest('.gr-in'); if (!i) return; const k = i.dataset.k; cur[k].g = en(i.value).trim();
    const v = num(i.value); i.classList.toggle('bad', i.value.trim() !== '' && (isNaN(v) || v < 0 || v > Number(i.dataset.max)));
    i.classList.toggle('dirty', isDirty(k)); refreshRow(k.split('|')[0]); updSave();
  });
  t.addEventListener('click', e => {
    const a = e.target.closest('.gr-abs'); if (!a) return; const k = a.dataset.abs; cur[k].a = !cur[k].a;
    const i = t.querySelector('.gr-in[data-k="' + k + '"]'); a.classList.toggle('on', cur[k].a); i.disabled = cur[k].a; if (cur[k].a) i.value = ''; else i.value = cur[k].g;
    i.classList.toggle('dirty', isDirty(k)); refreshRow(k.split('|')[0]); updSave();
  });
  t.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('gr-in')) { const all = Array.from(t.querySelectorAll('.gr-in:not([disabled])')); const i = all.indexOf(e.target); if (all[i + 1]) all[i + 1].focus(); e.preventDefault(); } });
  const canSave = !locked && cols.some(editable);
  el.querySelector('#gr-acts').insertAdjacentHTML('beforeend', '<button class="btn btn-outline btn-sm" id="gr-csv">' + ic('download') + ' Excel</button>' + (canSave ? '<button class="btn btn-primary btn-sm" id="gr-save" disabled>' + ic('check') + ' حفظ</button>' : ''));
  el.querySelector('#gr-csv').onclick = () => {
    const head = ['الطالب', 'الكود'].concat(cols.map(s => s.name + ' (' + maxOf(s) + ')'), ['المجموع', 'النسبة']);
    const lines = studs.map(s => { const tt = totals(s); return [s.full_name, s.code || ''].concat(cols.map(sb => { const c = cur[s.id + '|' + sb.id]; return c.a ? 'غائب' : c.g; }), [tt.n ? tt.got + '/' + tt.max : '', tt.p == null ? '' : tt.p + '%']); });
    downloadCSV(exam.name + ' - ' + circle.name + '.csv', [head].concat(lines));
  };
  const sv = el.querySelector('#gr-save');
  if (sv) sv.onclick = async () => {
    const ks = Object.keys(cur).filter(isDirty);
    for (const k of ks) { const c = cur[k]; const v = num(c.g); const sb = cols.find(x => x.id === k.split('|')[1]); if (!c.a && c.g !== '' && (isNaN(v) || v < 0 || v > maxOf(sb))) { toast('فيه درجة غلط في «' + sb.name + '» (لازم من ٠ لـ ' + ar(maxOf(sb)) + ')', 'err'); return; } }
    const rows = ks.map(k => { const [sid, sbid] = k.split('|'); const c = cur[k]; return { student_id: sid, subject_id: sbid, grade: c.a ? null : (c.g === '' ? null : num(c.g)), absent: !!c.a }; });
    sv.disabled = true; sv.innerHTML = '⏳ جاري الحفظ…';
    try { const n = await rpc('grades_save', { p_exam: exam.id, p_rows: rows }); toast('اتحفظ ' + ar(n) + ' درجة ✓', 'ok'); reload(); }
    catch (e) { toast(e.message, 'err'); updSave(); }
  };
};
function downloadCSV(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ═════════════════ سجل الدروس ═════════════════ */
Mod.lessons = async function (el, circles) {
  const st = pickState('ll', { circle: '' });
  const year = yearObj();
  if (!year || !circles.length) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش حلقات في العام ده', '🕌') + '</div>'; return; }
  if (!circles.some(c => c.id === st.circle)) st.circle = circles[0].id;
  const circle = circles.find(c => c.id === st.circle);
  const subs = await gradableSubjects(circle);
  el.innerHTML = '<div class="card"><div class="card-head"><div class="filters"><select id="ll-c">' + optHtml(circleOpts(circles), st.circle) + '</select></div>' +
    (subs.length ? '<button class="btn btn-primary btn-sm" id="ll-add">' + ic('plus') + ' تسجيل درس</button>' : '') + '</div><div class="card-body p0" id="ll-body">' + loadingHtml() + '</div></div>';
  el.querySelector('#ll-c').onchange = e => { st.circle = e.target.value; Mod.lessons(el, circles); };
  const rows = await q(db.from('lesson_logs').select('*').eq('circle_id', circle.id).order('date', { ascending: false }).order('created_at', { ascending: false }).limit(300));
  const canEdit = r => subs.some(s => s.id === r.subject_id);
  el.querySelector('#ll-body').innerHTML = tableHtml([
    { h: 'التاريخ', f: r => '<span style="white-space:nowrap">' + esc(fmtDate(r.date)) + '</span>' },
    { h: 'المادة', f: r => badge(subjName(r.subject_id), 'bg-blue') },
    { h: 'الدرس', f: r => '<b>' + esc(r.title) + '</b>' + (r.summary ? '<div class="muted">' + esc(r.summary) + '</div>' : '') },
    { h: 'الصفحات', f: r => esc(r.pages || '—') },
    { h: 'الواجب', f: r => esc(r.homework || '—') },
    { h: '', cls: 'acts', f: r => canEdit(r) ? '<button class="icon-btn" data-ed="' + r.id + '">' + ic('edit') + '</button><button class="icon-btn" data-del="' + r.id + '">' + ic('trash') + '</button>' : '' }
  ], rows, { empty: 'لسه مفيش دروس متسجّلة للحلقة دي', emptyIcon: '📖' });
  const days = fridaysOf(year, []).concat([]);
  const nextFri = (() => { const d = new Date(); while (d.getDay() !== 5) d.setDate(d.getDate() + 1); return localISO(d); })();
  if (days.indexOf(nextFri) < 0 && nextFri <= year.end_date) days.unshift(nextFri);
  function form(r) {
    formModal({
      title: r ? 'تعديل الدرس' : 'تسجيل درس — ' + circle.name,
      fields: [
        { k: 'subject_id', l: 'المادة', t: 'select', o: subs.map(s => ({ v: s.id, t: s.name })), v: r ? r.subject_id : (subs[0] && subs[0].id), req: true },
        { k: 'date', l: 'اليوم', t: 'select', o: days.map(d => ({ v: d, t: fmtDate(d) })), v: r ? r.date : days[0], req: true },
        { k: 'title', l: 'عنوان الدرس', v: r && r.title, req: true, full: true, ph: 'مثال: باب فضل التوحيد' },
        { k: 'pages', l: 'الصفحات / المقرر', v: r && r.pages, ph: 'من ص ١٠ لـ ص ١٥' },
        { k: 'homework', l: 'المطلوب للجمعة الجاية', v: r && r.homework },
        { k: 'summary', l: 'ملخص / ملاحظات', t: 'textarea', v: r && r.summary, full: true }
      ],
      onSubmit: async v => {
        const row = { circle_id: circle.id, subject_id: v.subject_id, date: v.date, title: v.title, pages: v.pages || null, homework: v.homework || null, summary: v.summary || null };
        let res;
        if (r) res = await q(db.from('lesson_logs').update(row).eq('id', r.id).select('id'));
        else res = await q(db.from('lesson_logs').upsert(row, { onConflict: 'circle_id,subject_id,date' }).select('id'));
        if (!res || !res.length) throw new Error('ما اتحفظش — راجع صلاحيتك');
        toast('اتحفظ الدرس ✓', 'ok'); Mod.lessons(el, circles);
      }
    });
  }
  const add = el.querySelector('#ll-add'); if (add) add.onclick = () => form(null);
  el.querySelector('#ll-body').onclick = async e => {
    const ed = e.target.closest('[data-ed]'), dl = e.target.closest('[data-del]');
    if (ed) form(rows.find(r => r.id === ed.dataset.ed));
    if (dl && await confirmBox('حذف الدرس ده؟', 'حذف', true)) {
      try { const r = await q(db.from('lesson_logs').delete().eq('id', dl.dataset.del).select('id')); if (!r.length) throw new Error('ما اتحذفش'); toast('اتحذف', 'ok'); Mod.lessons(el, circles); } catch (x) { toast(x.message, 'err'); }
    }
  };
};

/* ═════════════════ الواجبات والاختبارات الإلكترونية ═════════════════ */
const ASG_KIND = { homework: 'واجب', quiz: 'اختبار إلكتروني' };
const ASG_ST = { draft: ['مسودة', 'bg-gray'], published: ['منشور', 'bg-green'], closed: ['مقفول', 'bg-red'] };
const SUB_ST = { started: ['بدأ ولسه', 'bg-gold'], submitted: ['سلّم — مستني التصحيح', 'bg-blue'], graded: ['اتصحّح', 'bg-green'] };
const Q_TYPES = { mcq: 'اختيار من متعدد', tf: 'صح وخطأ', short: 'إجابة قصيرة', essay: 'مقالي' };
Mod.assignments = async function (el, circles) {
  const st = pickState('asg', { circle: 'all' });
  if (!circles.length) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش حلقات في العام ده', '🕌') + '</div>'; return; }
  const ids = st.circle === 'all' ? circles.map(c => c.id) : [st.circle];
  el.innerHTML = '<div class="card"><div class="card-head"><div class="filters"><select id="as-c"><option value="all">كل الحلقات</option>' + optHtml(circleOpts(circles), st.circle) + '</select></div>' +
    '<div class="row"><button class="btn btn-outline btn-sm" id="as-hw">' + ic('pen') + ' واجب جديد</button><button class="btn btn-primary btn-sm" id="as-qz">' + ic('quiz') + ' اختبار إلكتروني جديد</button></div></div><div class="card-body p0" id="as-body">' + loadingHtml() + '</div></div>';
  el.querySelector('#as-c').onchange = e => { st.circle = e.target.value; Mod.assignments(el, circles); };
  el.querySelector('#as-hw').onclick = () => Mod.asgEditor(null, 'homework', circles, () => Mod.assignments(el, circles));
  el.querySelector('#as-qz').onclick = () => Mod.asgEditor(null, 'quiz', circles, () => Mod.assignments(el, circles));
  const list = await q(db.from('assignments').select('*').in('circle_id', ids).order('created_at', { ascending: false }).limit(300));
  const subsAll = list.length ? await q(db.from('submissions').select('assignment_id,status').in('assignment_id', list.map(a => a.id))) : [];
  const cnt = groupBy(subsAll, s => s.assignment_id);
  const cmap = {}; circles.forEach(c => cmap[c.id] = c);
  el.querySelector('#as-body').innerHTML = tableHtml([
    { h: 'العنوان', f: a => '<b>' + esc(a.title) + '</b><div class="muted">' + esc(ASG_KIND[a.kind]) + (a.subject_id ? ' • ' + esc(subjName(a.subject_id)) : '') + '</div>' },
    { h: 'الحلقة', f: a => esc(cmap[a.circle_id] ? cmap[a.circle_id].name : '—') },
    { h: 'الحالة', f: a => badge(ASG_ST[a.status][0], ASG_ST[a.status][1]) },
    { h: 'آخر موعد', f: a => '<span style="white-space:nowrap">' + (a.due_at ? esc(fmtDT(a.due_at)) : '—') + '</span>' },
    { h: 'الدرجة', cls: 'num', f: a => ar(a.total_points) },
    { h: 'التسليمات', cls: 'num', f: a => { const s = cnt[a.id] || []; const sub = s.filter(x => x.status !== 'started').length, wait = s.filter(x => x.status === 'submitted').length; return ar(sub) + (wait ? ' ' + badge(ar(wait) + ' للتصحيح', 'bg-blue') : ''); } },
    {
      h: '', cls: 'acts', f: a => '<button class="btn btn-xs btn-outline" data-subs="' + a.id + '">التسليمات</button> ' +
        (a.status === 'draft' ? '<button class="btn btn-xs btn-primary" data-pub="' + a.id + '">نشر</button> ' : a.status === 'published' ? '<button class="btn btn-xs btn-ghost" data-close="' + a.id + '">قفل</button> ' : '<button class="btn btn-xs btn-ghost" data-pub="' + a.id + '">فتح</button> ') +
        '<button class="icon-btn" data-ed="' + a.id + '">' + ic('edit') + '</button><button class="icon-btn" data-del="' + a.id + '">' + ic('trash') + '</button>'
    }
  ], list, { empty: 'لسه مفيش واجبات أو اختبارات', emptyIcon: '📝' });
  el.querySelector('#as-body').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.dataset.subs || b.dataset.pub || b.dataset.close || b.dataset.ed || b.dataset.del; const a = list.find(x => x.id === id); if (!a) return;
    try {
      if (b.dataset.subs) Mod.asgSubmissions(a, cmap[a.circle_id]);
      if (b.dataset.ed) Mod.asgEditor(a, a.kind, circles, () => Mod.assignments(el, circles));
      if (b.dataset.pub) { if (!await confirmBox('نشر «' + esc(a.title) + '»؟ الطلاب وأولياء الأمور هيوصلهم إشعار.', 'نشر')) return; await rpc('assignment_set_status', { p_id: id, p_status: 'published' }); toast('اتنشر ✓', 'ok'); Mod.assignments(el, circles); }
      if (b.dataset.close) { await rpc('assignment_set_status', { p_id: id, p_status: 'closed' }); toast('اتقفل', 'ok'); Mod.assignments(el, circles); }
      if (b.dataset.del) { if (!await confirmBox('حذف «' + esc(a.title) + '» نهائياً؟', 'حذف', true)) return; await rpc('assignment_delete', { p_id: id }); if (a.attachment_path) db.storage.from('attachments').remove([a.attachment_path]); toast('اتحذف', 'ok'); Mod.assignments(el, circles); }
    } catch (x) { toast(x.message, 'err'); }
  };
};
/* محرر الأسئلة (مشترك: واجبات الأكاديمية + اختبارات الرحلة) — root فيه #q-list و#q-total وزراير [data-addq]
   locked = فيه طلاب بدأوا الحل: الاختيارات القديمة تتغيّر بس ماتتشالش (الإجابات متسجّلة برقم الاختيار) */
Mod.qEditor = function (root, qs, o) {
  const qList = root.querySelector('#q-list');
  qs.forEach(x => { x._n = (x.options || []).length; });
  function qHtml(x, i) {
    let inner = '';
    if (x.type === 'mcq') {
      inner = (x.options || []).map((op, j) => '<div class="q-opt"><input type="radio" name="qa' + i + '" data-ans="' + j + '"' + (Number(x.answer) === j && x.answer !== undefined && x.answer !== null ? ' checked' : '') + ' title="الإجابة الصح"><input type="text" class="inp" data-opt="' + j + '" value="' + esc(op) + '" placeholder="اختيار ' + ar(j + 1) + '">' + (o.locked && j < (x._n || 0) ? '' : '<button class="icon-btn" data-delopt="' + j + '" aria-label="شيل الاختيار">' + ic('x') + '</button>') + '</div>').join('') +
        ((x.options || []).length < 8 ? '<button class="btn btn-xs btn-ghost" data-addopt>+ اختيار</button>' : '') + '<div class="hint">علّم الدايرة جنب الإجابة الصح</div>';
    } else if (x.type === 'tf') {
      inner = '<div class="row"><label class="chk"><input type="radio" name="qa' + i + '" data-tf="1"' + (x.answer === true ? ' checked' : '') + '> صح</label><label class="chk"><input type="radio" name="qa' + i + '" data-tf="0"' + (x.answer === false ? ' checked' : '') + '> خطأ</label></div>';
    } else if (x.type === 'short') {
      inner = '<input type="text" class="inp" data-short value="' + esc(Array.isArray(x.answer) ? x.answer.join(' | ') : (x.answer || '')) + '" placeholder="الإجابات المقبولة — افصل بينها بـ |  (فاضي = تصحيح يدوي)">';
    } else inner = '<div class="hint">بيتصحّح يدوي من المعلم</div>';
    return '<div class="q-card" data-i="' + i + '"><div class="q-head"><span class="q-num">' + ar(i + 1) + '</span>' + badge(Q_TYPES[x.type], 'bg-blue') +
      '<span class="grow"></span><label class="small">الدرجة <input type="text" class="gr-in" data-pts value="' + esc(x.points == null ? 1 : x.points) + '" inputmode="decimal"></label>' +
      '<button class="icon-btn" data-up title="لفوق">↑</button><button class="icon-btn" data-delq>' + ic('trash') + '</button></div>' +
      '<textarea class="inp" data-text rows="2" placeholder="نص السؤال" style="width:100%;margin-bottom:6px">' + esc(x.text || '') + '</textarea>' + inner + '</div>';
  }
  function draw() { qList.innerHTML = qs.length ? qs.map(qHtml).join('') : emptyHtml(o.empty || 'ضيف أول سؤال', '❓'); total(); }
  function total() { const t = qs.reduce((s, x) => s + (num(x.points) || 0), 0); root.querySelector('#q-total').textContent = qs.length ? 'المجموع: ' + ar(t) : ''; }
  qList.addEventListener('input', e => {
    const c = e.target.closest('.q-card'); if (!c) return; const x = qs[+c.dataset.i];
    if (e.target.hasAttribute('data-text')) x.text = e.target.value;
    if (e.target.hasAttribute('data-pts')) { x.points = num(e.target.value); total(); }
    if (e.target.hasAttribute('data-opt')) x.options[+e.target.dataset.opt] = e.target.value;
    if (e.target.hasAttribute('data-short')) x.answer = e.target.value.split('|').map(s => s.trim()).filter(Boolean);
  });
  qList.addEventListener('change', e => {
    const c = e.target.closest('.q-card'); if (!c) return; const x = qs[+c.dataset.i];
    if (e.target.hasAttribute('data-ans')) x.answer = +e.target.dataset.ans;
    if (e.target.hasAttribute('data-tf')) x.answer = e.target.dataset.tf === '1';
  });
  qList.addEventListener('click', e => {
    const c = e.target.closest('.q-card'); if (!c) return; const i = +c.dataset.i, x = qs[i];
    if (e.target.closest('[data-delq]')) { qs.splice(i, 1); draw(); }
    else if (e.target.closest('[data-up]') && i > 0) { qs.splice(i - 1, 0, qs.splice(i, 1)[0]); draw(); }
    else if (e.target.closest('[data-addopt]')) { x.options.push(''); draw(); }
    else if (e.target.closest('[data-delopt]')) { const j = +e.target.closest('[data-delopt]').dataset.delopt; if (x.options.length <= 2) return toast('لازم اختيارين على الأقل', 'err'); x.options.splice(j, 1); if (x.answer === j) x.answer = null; else if (x.answer > j) x.answer--; draw(); }
  });
  root.querySelectorAll('[data-addq]').forEach(b => b.onclick = () => { const t = b.dataset.addq; qs.push({ id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: t, text: '', points: t === 'essay' ? 5 : 1, options: t === 'mcq' ? ['', '', ''] : undefined, answer: t === 'tf' ? true : null }); draw(); const cs = qList.querySelectorAll('[data-text]'); if (cs.length) cs[cs.length - 1].focus(); });
  draw();
  return { draw };
};
/* الأسئلة بالشكل اللي بيتبعت للسيرفر */
Mod.qOut = qs => qs.map(x => ({ id: x.id, type: x.type, text: x.text, options: x.options, points: x.points, answer: x.answer }));
Mod.asgEditor = async function (a, kind, circles, done) {
  let keys = {};
  if (a) { const k = await q(db.from('assignment_keys').select('answers').eq('assignment_id', a.id)); keys = (k[0] && k[0].answers) || {}; }
  const qs = a ? a.questions.map(x => Object.assign({}, x, { answer: keys[x.id] })) : [];
  const isQuiz = kind === 'quiz';
  const nSub = a ? ((await db.from('submissions').select('id', { count: 'exact', head: true }).eq('assignment_id', a.id).neq('status', 'started')).count || 0) : 0, hasSub = nSub > 0;
  const body = document.createElement('div');
  const circ = a ? a.circle_id : (App.pageState.asg && App.pageState.asg.circle !== 'all' ? App.pageState.asg.circle : circles[0].id);
  body.innerHTML = '<div class="form-grid">' +
    fieldHtml({ k: 'circle_id', l: 'الحلقة', t: 'select', o: circleOpts(circles), v: circ, req: true }) +
    '<div class="fld"><label>المادة</label><select id="f_subject_id"></select></div>' +
    fieldHtml({ k: 'title', l: 'العنوان', v: a && a.title, req: true, full: true }) +
    fieldHtml({ k: 'instructions', l: 'التعليمات / المطلوب', t: 'textarea', v: a && a.instructions, full: true }) +
    fieldHtml({ k: 'open_at', l: 'يفتح من', t: 'datetime', v: toLocalInput(a ? a.open_at : new Date().toISOString()) }) +
    fieldHtml({ k: 'due_at', l: 'آخر موعد', t: 'datetime', v: a && a.due_at ? toLocalInput(a.due_at) : '' }) +
    (isQuiz ? fieldHtml({ k: 'time_limit_min', l: 'مدة الاختبار (دقائق)', t: 'number', v: a ? a.time_limit_min : 20, hint: 'فاضي = من غير وقت' }) :
      fieldHtml({ k: 'total_points', l: 'الدرجة الكلية', t: 'number', v: a ? a.total_points : 10, hint: 'لو أضفت أسئلة تحت، الدرجة = مجموعها' })) +
    fieldHtml({ k: 'attachment_url', l: 'رابط مرفق (اختياري)', t: 'url', v: a && a.attachment_url, ph: 'https://' }) +
    fieldHtml({ k: 'file', l: 'ملف مرفق (اختياري — ٢٠ ميجا)', t: 'file', hint: a && a.attachment_name ? 'الحالي: ' + esc(a.attachment_name) : '' }) +
    fieldHtml({ k: 'allow_late', l: 'يقبل التسليم بعد الميعاد (بيتعلّم متأخر)', t: 'check', v: a ? a.allow_late : false }) +
    fieldHtml({ k: 'show_results', l: 'الطالب يشوف الإجابات الصح بعد التصحيح/الميعاد', t: 'check', v: a ? a.show_results : true }) +
    '</div><div class="row between mt"><h3 style="font-size:.98rem;color:var(--forest)">الأسئلة ' + (isQuiz ? '' : '<small class="muted">(اختياري للواجب)</small>') + ' <span id="q-total" class="badge bg-green"></span></h3>' +
    '<div class="row">' + Object.keys(Q_TYPES).map(t => '<button class="btn btn-xs btn-outline" data-addq="' + t + '">+ ' + Q_TYPES[t] + '</button>').join('') + '</div></div><div id="q-list" class="mt"></div><div class="form-err"></div>';
  const err = body.querySelector('.form-err');
  if (hasSub) body.insertAdjacentHTML('afterbegin', '<div class="rc-hint mb" style="padding:10px 12px;border-radius:10px;background:var(--gold-pale);color:#6b4a00;line-height:1.7">فيه ' + arCount(nSub, 'طالب واحد سلّم', 'طالبين سلّموا', 'طلاب سلّموا', 'طالب سلّموا') + '. عدّل الأسئلة والإجابات زي ما تحب' + (isQuiz ? '، وأول ما تحفظ هيتعاد التصحيح لوحده. السؤال الجديد هيتحسب عليهم صفر' : '') + '.</div>');
  function fillSubjects() {
    const c = circles.find(x => x.id === body.querySelector('#f_circle_id').value);
    gradableSubjects(c).then(subs => {
      const sel = body.querySelector('#f_subject_id'); const cur = sel.value || (a && a.subject_id) || '';
      const own = circleOwner(c) || ME.role !== 'teacher';
      sel.innerHTML = (own ? '<option value="">— عام —</option>' : '') + subs.map(s => '<option value="' + s.id + '">' + esc(s.name) + '</option>').join('');
      if (subs.some(s => s.id === cur)) sel.value = cur;
    });
  }
  Mod.qEditor(body, qs, { empty: isQuiz ? '' : 'من غير أسئلة — الطالب هيكتب إجابته أو يرفع ملف', locked: hasSub });
  const saveLbl = hasSub && isQuiz ? 'حفظ وإعادة التصحيح' : a && a.status !== 'draft' ? 'حفظ' : 'حفظ كمسودة';
  const m = modal({
    title: (a ? 'تعديل ' : '') + (isQuiz ? 'اختبار إلكتروني' : 'واجب') + (a ? ': ' + a.title : ' جديد'), body, wide: true, sticky: true,
    actions: [{
      label: saveLbl, cls: 'btn-primary', onClick: async (mm, btn) => {
        err.classList.remove('show');
        const g = k => readField(body, { k, t: { open_at: 'datetime', due_at: 'datetime', time_limit_min: 'number', total_points: 'number', allow_late: 'check', show_results: 'check', file: 'file' }[k] });
        try {
          const file = g('file');
          let attPath, attName;
          if (file) { attPath = body.querySelector('#f_circle_id').value + '/' + safeFileName(file.name); btn.innerHTML = '⏳ رفع الملف…'; await uploadFile('attachments', attPath, file, 20); attName = file.name; }
          const data = {
            circle_id: body.querySelector('#f_circle_id').value, subject_id: body.querySelector('#f_subject_id').value || null, kind,
            title: g('title'), instructions: g('instructions'), open_at: g('open_at'), due_at: g('due_at'),
            time_limit_min: isQuiz ? g('time_limit_min') : null, total_points: isQuiz ? null : g('total_points'),
            attachment_url: g('attachment_url'), allow_late: g('allow_late'), show_results: g('show_results'),
            questions: Mod.qOut(qs)
          };
          if (attPath) { data.attachment_path = attPath; data.attachment_name = attName; }
          btn.innerHTML = '⏳ جاري الحفظ…';
          await rpc('assignment_save', { p_id: a ? a.id : null, p_data: data });
          if (attPath && a && a.attachment_path) db.storage.from('attachments').remove([a.attachment_path]);
          toast(hasSub && isQuiz ? 'اتحفظ واتعاد التصحيح ✓' : a && a.status !== 'draft' ? 'اتحفظ ✓' : 'اتحفظ ✓ — دوس «نشر» عشان يوصل للطلاب', 'ok'); done && done(); return true;
        } catch (e) { err.textContent = e.message; err.classList.add('show'); btn.innerHTML = saveLbl; return false; }
      }
    }, { label: 'إلغاء', cls: 'btn-outline', close: true }]
  });
  body.querySelector('#f_circle_id').onchange = fillSubjects;
  fillSubjects();
  return m;
};
Mod.asgSubmissions = async function (a, circle) {
  const m = modal({ title: 'تسليمات: ' + a.title, body: loadingHtml(), wide: true });
  const draw = async () => {
    try {
      const [studs, subs] = await Promise.all([circleStudents(a.circle_id), q(db.from('submissions').select('*').eq('assignment_id', a.id))]);
      const map = {}; subs.forEach(s => map[s.student_id] = s);
      const done = subs.filter(s => s.status !== 'started').length;
      m.body.innerHTML = '<div class="row mb">' + badge('سلّم: ' + ar(done) + ' من ' + ar(studs.length), 'bg-green') + ' ' + badge('مستني التصحيح: ' + ar(subs.filter(s => s.status === 'submitted').length), 'bg-blue') +
        (a.attachment_path ? ' <button class="btn btn-xs btn-outline" data-att>' + ic('file') + ' المرفق</button>' : '') + '</div>' +
        tableHtml([
          { h: 'الطالب', f: s => esc(s.full_name) },
          { h: 'الحالة', f: s => { const x = map[s.id]; return x ? badge(SUB_ST[x.status][0], SUB_ST[x.status][1]) + (x.is_late ? ' ' + badge('متأخر', 'bg-red') : '') : badge('ما بدأش', 'bg-gray'); } },
          { h: 'وقت التسليم', f: s => { const x = map[s.id]; return x && x.submitted_at ? esc(fmtDT(x.submitted_at)) : '—'; } },
          { h: 'الدرجة', cls: 'num', f: s => { const x = map[s.id]; return x && x.score != null ? '<b>' + ar(x.score) + '</b> / ' + ar(a.total_points) : x && x.auto_score != null ? ar(x.auto_score) + ' (تلقائي)' : '—'; } },
          { h: '', cls: 'acts', f: s => map[s.id] && map[s.id].status !== 'started' ? '<button class="btn btn-xs btn-primary" data-g="' + map[s.id].id + '">' + (map[s.id].status === 'graded' ? 'مراجعة' : 'تصحيح') + '</button>' : '' }
        ], studs, { empty: 'مفيش طلاب' });
      m.body.onclick = e => {
        const g = e.target.closest('[data-g]'); if (g) Mod.asgGrade(a, subs.find(s => s.id === g.dataset.g), studs.find(s => s.id === subs.find(x => x.id === g.dataset.g).student_id), draw);
        if (e.target.closest('[data-att]')) openFile('attachments', a.attachment_path);
      };
    } catch (e) { m.body.innerHTML = emptyHtml(e.message, '⚠️'); }
  };
  draw();
};
/* إجابة سؤال + علامة الصح والغلط (للمعلم في التصحيح وللطالب في النتيجة) — من غير key = من غير علامة */
function asgMark(x, ans, key) {
  const ok = '<span class="q-ok">✓</span>', bad = '<span class="q-bad">✗</span>', hint = (l, v) => ' <small class="muted">' + l + ': ' + esc(v) + '</small>';
  const empty = ans == null || ans === ''; let shown = '—', mark = '';
  if (x.type === 'mcq') { if (!empty) shown = esc((x.options || [])[ans] || ''); if (key != null) mark = !empty && Number(ans) === Number(key) ? ok : bad + hint('الصح', (x.options || [])[key] || ''); }
  else if (x.type === 'tf') { if (!empty) shown = ans ? 'صح' : 'خطأ'; if (key != null) mark = ans === key ? ok : bad + hint('الصح', key ? 'صح' : 'خطأ'); }
  else {
    if (!empty) shown = esc(ans);
    if (x.type === 'short' && key) { const n = v => normAr(v).replace(/[\s.,،؛:!؟?-]+/g, ''); mark = key.some(v => n(v) && n(v) === n(ans || '')) ? ok : bad + hint('المقبول', key.join(' / ')); }
  }
  return { shown, mark, empty };
}
Mod.asgGrade = async function (a, s, stud, done) {
  const k = await q(db.from('assignment_keys').select('answers').eq('assignment_id', a.id));
  const keys = (k[0] && k[0].answers) || {};
  const manual = Object.assign({}, s.manual_scores || {});
  let html = '<div class="row mb">' + badge(stud ? stud.full_name : '', 'bg-blue') + (s.is_late ? badge('متأخر', 'bg-red') : '') + '<span class="muted">' + esc(fmtDT(s.submitted_at)) + '</span></div>';
  if (a.questions.length) {
    html += a.questions.map((x, i) => {
      const ans = (s.answers || {})[x.id]; const key = keys[x.id];
      const { shown, mark } = asgMark(x, ans, key);
      const isManual = x.type === 'essay' || (x.type === 'short' && !key);
      return '<div class="q-card"><div class="q-head"><span class="q-num">' + ar(i + 1) + '</span><b class="grow">' + esc(x.text) + '</b><small class="muted">' + ar(x.points) + ' درجة</small></div>' +
        '<div style="white-space:pre-wrap;background:#fff;border-radius:8px;padding:8px;border:1px solid var(--border)">' + shown + '</div><div class="mt">' + mark +
        (isManual ? ' <label class="small">الدرجة: <input class="gr-in" data-m="' + esc(x.id) + '" data-max="' + x.points + '" value="' + esc(manual[x.id] == null ? '' : manual[x.id]) + '" inputmode="decimal"> من ' + ar(x.points) + '</label>' : '') + '</div></div>';
    }).join('');
  }
  if (s.text_answer) html += '<div class="fld mt"><label>إجابة الطالب</label><div style="white-space:pre-wrap;background:#fff;border-radius:8px;padding:10px;border:1px solid var(--border)">' + esc(s.text_answer) + '</div></div>';
  if (s.attachment_path) html += '<button class="btn btn-outline btn-sm mt" data-file>' + ic('file') + ' ملف الطالب: ' + esc(s.attachment_name || '') + '</button>';
  const isQuiz = a.kind === 'quiz' && a.questions.length;
  html += '<div class="form-grid mt">' + (isQuiz ? '<div class="fld"><label>التلقائي</label><div><b>' + ar(s.auto_score || 0) + '</b></div></div>' :
    fieldHtml({ k: 'score', l: 'الدرجة (من ' + a.total_points + ')', t: 'number', v: s.score })) + fieldHtml({ k: 'feedback', l: 'ملاحظة للطالب', t: 'textarea', v: s.feedback, full: true }) + '</div>';
  const body = document.createElement('div'); body.innerHTML = html;
  const f = body.querySelector('[data-file]'); if (f) f.onclick = () => openFile('submissions', s.attachment_path);
  modal({
    title: 'تصحيح: ' + a.title, body, wide: true, actions: [{
      label: 'حفظ الدرجة', cls: 'btn-primary', onClick: async () => {
        const mm = {}; let bad = false;
        body.querySelectorAll('[data-m]').forEach(i => { const v = num(i.value); if (i.value.trim() !== '' && (isNaN(v) || v < 0 || v > Number(i.dataset.max))) bad = true; mm[i.dataset.m] = i.value.trim() === '' ? null : v; });
        if (bad) throw new Error('فيه درجة سؤال غلط');
        const sc = isQuiz ? null : num(body.querySelector('#f_score').value);
        await rpc('submission_grade', { p_submission: s.id, p_manual: mm, p_score: sc, p_feedback: body.querySelector('#f_feedback').value });
        toast('اتصحّح ✓ — الطالب وولي الأمر هيوصلهم إشعار', 'ok'); done && done(); return true;
      }
    }, { label: 'إغلاق', cls: 'btn-outline', close: true }]
  });
};

/* ═════════════════ الواجبات عند الطالب: القايمة • الحل • النتيجة ═════════════════ */
const ASG_COLS = 'id,circle_id,subject_id,kind,title,instructions,attachment_path,attachment_name,attachment_url,total_points,open_at,due_at,time_limit_min,allow_late,show_results,status,created_at';
const ASG_GRACE = 120000;   // السماح بعد الوقت (نفس اللي على السيرفر: دقيقتين)
function asgCss() {
  if (document.getElementById('as-css')) return;
  const s = document.createElement('style'); s.id = 'as-css';
  s.textContent =
    '.as-item{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;padding:14px;border-bottom:1px solid #eef3ef}.as-item:last-child{border-bottom:none}' +
    '.as-item .nm{flex:1 1 220px;min-width:0}.as-item .nm b{display:block;color:var(--forest);font-size:.98rem;overflow-wrap:anywhere}' +
    '.as-meta{display:flex;flex-wrap:wrap;gap:4px 6px;margin-top:5px;font-size:.8rem;color:var(--mid);align-items:center}' +
    '.as-item .btn{min-height:42px;justify-content:center}' +
    '.as-txt{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8}' +
    '.as-ins{background:#f6faf7;border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-top:10px}' +
    '.as-q{border:1.5px solid var(--border);border-radius:12px;padding:12px;margin-bottom:12px;background:#fbfdfc}' +
    '.as-q .q-t{display:flex;gap:8px;align-items:flex-start;margin-bottom:10px}.as-q .q-t b{flex:1;min-width:0;overflow-wrap:anywhere;white-space:pre-wrap;line-height:1.7}' +
    '.as-q .q-t small{white-space:nowrap}.as-q .q-num{background:var(--emerald);color:#fff;border-radius:7px;padding:1px 8px;font-weight:800;font-size:.78rem;margin-top:3px}' +
    '.as-opt{display:flex;align-items:center;gap:10px;padding:10px 12px;min-height:46px;border:1.5px solid var(--border);border-radius:10px;background:#fff;cursor:pointer;margin-bottom:7px;font-weight:500}' +
    '.as-opt span{flex:1;min-width:0;overflow-wrap:anywhere}.as-opt input{width:19px;height:19px;flex-shrink:0;accent-color:var(--emerald)}' +
    '.as-opt.on{border-color:var(--jade);background:var(--pale);font-weight:700}.as-opt:focus-within{box-shadow:0 0 0 3px rgba(45,122,80,.15)}' +
    '.as-tf{display:grid;grid-template-columns:1fr 1fr;gap:8px}.as-tf .as-opt{margin:0}' +
    '.as-q .inp{width:100%}.as-q textarea.inp,.as-big{min-height:110px;resize:vertical;line-height:1.8}' +
    '.as-ans{white-space:pre-wrap;overflow-wrap:anywhere;background:#fff;border-radius:8px;padding:8px 10px;border:1px solid var(--border);margin-bottom:6px}' +
    '.as-time{font-weight:800;font-size:1.05rem;color:var(--emerald);display:inline-flex;align-items:center;gap:5px;font-variant-numeric:tabular-nums}.as-time.low{color:var(--red)}' +
    '.as-score{font-size:2rem;font-weight:800;color:var(--forest);line-height:1.2}.as-score small{font-size:1rem;color:var(--mid)}' +
    '.as-note{padding:10px 12px;border-radius:10px;font-size:.88rem;line-height:1.7;background:var(--gold-pale);color:#6b4c00;margin-top:10px}.as-note.red{background:var(--red-pale);color:var(--red)}' +
    '.as-up{position:relative}.as-up input[type=file]{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}.as-up label.btn{display:inline-flex;margin:0;min-height:42px;font-size:.86rem;color:var(--emerald)}.as-up input:focus-visible+label{box-shadow:0 0 0 3px rgba(45,122,80,.25)}' +
    '@media(max-width:900px){.as-item .btn{flex:1 1 100%}}';
  document.head.appendChild(s);
}
function arCount(n, one, two, few, many) { return n === 1 ? one : n === 2 ? two : ar(n) + ' ' + (n % 100 >= 3 && n % 100 <= 10 ? few : many); }
function minsAr(n) { return arCount(n, 'دقيقة واحدة', 'دقيقتين', 'دقايق', 'دقيقة'); }
function leftAr(ms) {
  const m = Math.floor(ms / 60000); if (m < 1) return 'أقل من دقيقة';
  if (m < 60) return minsAr(m);
  if (m < 1440) return arCount(Math.floor(m / 60), 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  return arCount(Math.floor(m / 1440), 'يوم', 'يومين', 'أيام', 'يوم');
}
function asgDue(a) {
  if (!a.due_at) return 'من غير آخر موعد';
  const left = new Date(a.due_at).getTime() - Date.now();
  return 'آخر موعد: ' + DAYS_AR[new Date(a.due_at).getDay()] + ' ' + fmtDT(a.due_at) + (left > 0 ? ' (فاضل ' + leftAr(left) + ')' : '');
}
/* حالة الواجب بالنسبة للطالب — tab: todo (مطلوب) / done (السابقة) • can: ينفع يحل أو يعدّل */
function asgState(a, s) {
  const now = Date.now(), over = !!a.due_at && now > new Date(a.due_at).getTime();
  const open = a.status === 'published' && (!over || a.allow_late), quiz = a.kind === 'quiz';
  if (s && s.status === 'graded') return { tab: 'done', can: false, label: 'اتصحّح', cls: 'bg-green' };
  if (s && s.status === 'submitted') return { tab: 'done', can: !quiz && open, label: 'اتسلّم — مستني التصحيح', cls: 'bg-blue' };
  if (s && quiz && a.time_limit_min && now > new Date(s.started_at).getTime() + a.time_limit_min * 60000 + ASG_GRACE) return { tab: 'done', can: false, missed: 'time', label: 'الوقت خلص من غير تسليم', cls: 'bg-red' };
  if (!open) return { tab: 'done', can: false, missed: a.status === 'closed' ? 'closed' : 'due', label: a.status === 'closed' ? 'اتقفل من غير تسليم' : 'فات الميعاد', cls: 'bg-red' };
  if (s && quiz) return { tab: 'todo', can: true, started: true, label: 'بدأته ولسه ما سلّمتش', cls: 'bg-gold' };
  return { tab: 'todo', can: true, late: over, label: over ? 'متأخر — لسه تقدر تسلّم' : 'مطلوب', cls: over ? 'bg-red' : 'bg-gold' };
}
function asgGoLabel(a, t) { return t.started ? 'كمّل الاختبار' : a.kind === 'quiz' ? 'ادخل الاختبار' : 'حل الواجب'; }
function asgMeta(a, t) {
  return '<div class="as-meta">' + badge(ASG_KIND[a.kind], a.kind === 'quiz' ? 'bg-purple' : 'bg-blue') + (a.subject_id ? badge(subjName(a.subject_id), 'bg-gray') : '') + (t ? badge(t.label, t.cls) : '') +
    '</div><div class="as-meta"><span>' + esc(asgDue(a)) + '</span><span>• الدرجة ' + ar(a.total_points) + '</span>' + (a.kind === 'quiz' && a.time_limit_min ? '<span>• المدة ' + minsAr(a.time_limit_min) + '</span>' : '') + '</div>';
}
/* المسودة: الإجابات بتتحفظ على جهاز الطالب لحد ما يسلّم */
const AsgDraft = {
  mem: {},
  key(id) { return 'aca_asg_' + ME.id + '_' + id; },
  get(id) { if (this.mem[id]) return this.mem[id]; try { return JSON.parse(localStorage.getItem(this.key(id)) || 'null'); } catch (e) { return null; } },
  set(id, d) { d.ts = Date.now(); this.mem[id] = d; try { localStorage.setItem(this.key(id), JSON.stringify(d)); } catch (e) { } },
  clear(id) { delete this.mem[id]; try { localStorage.removeItem(this.key(id)); } catch (e) { } }
};
/* صور الموبايل بتتصغّر قبل الرفع (مساحة الموقع محدودة) — أي مشكلة = الملف الأصلي */
async function shrinkImage(file) {
  const heic = /hei[cf]$/i.test(file.type) || /\.hei[cf]$/i.test(file.name || '');
  if (!heic && (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400 * 1024)) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('img')); i.src = url; });
    const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .8));
    if (!blob || (!heic && blob.size >= file.size)) return file;
    return new File([blob], (file.name || 'صورة').replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch (e) { return file; } finally { URL.revokeObjectURL(url); }
}
async function asgMine() {
  const [list, subs] = await Promise.all([
    q(db.from('assignments').select(ASG_COLS).neq('status', 'draft').order('created_at', { ascending: false }).limit(200)),
    q(db.from('submissions').select('id,assignment_id,status,started_at,submitted_at,is_late,score').eq('student_id', ME.id).order('created_at', { ascending: false }).limit(1000))
  ]);
  const sm = {}; subs.forEach(s => sm[s.assignment_id] = s);
  const rows = list.map(a => ({ a, s: sm[a.id], t: asgState(a, sm[a.id]) }));
  const due = r => r.a.due_at ? new Date(r.a.due_at).getTime() : Infinity;
  const todo = rows.filter(r => r.t.tab === 'todo').sort((x, y) => (y.t.started ? 1 : 0) - (x.t.started ? 1 : 0) || (due(x) === due(y) ? 0 : due(x) - due(y)));
  App.badge('assignments', todo.length);
  return { todo, done: rows.filter(r => r.t.tab === 'done') };
}
/* كارت «المطلوب منك» في الرئيسية */
Mod.myAsgHome = async function (box) {
  asgCss();
  const { todo } = await asgMine();
  if (!document.body.contains(box)) return;
  box.innerHTML = '<div class="card"><div class="card-head"><h3>' + ic('clipboard') + ' الواجبات المطلوبة ' + (todo.length ? badge(ar(todo.length), 'bg-gold') : '') + '</h3><a class="btn btn-xs btn-outline" href="#assignments">الكل</a></div><div class="card-body p0">' +
    (todo.length ? todo.slice(0, 3).map(r => '<div class="as-item"><div class="nm"><b>' + esc(r.a.title) + '</b>' + asgMeta(r.a, r.t) + '</div><button class="btn btn-primary" data-go="' + r.a.id + '">' + asgGoLabel(r.a, r.t) + '</button></div>').join('') :
      '<p class="muted" style="padding:14px">مفيش واجبات مطلوبة منك دلوقتي ✓</p>') + '</div></div>';
  box.onclick = e => { const b = e.target.closest('[data-go]'); if (b) { App.pageState.myas = { tab: 'todo', open: b.dataset.go }; location.hash = 'assignments'; } };
};
Mod._asLive = function () { const k = Mod._asTok = (Mod._asTok || 0) + 1; return () => App.cur === 'assignments' && k === Mod._asTok; };
Mod.myAssignments = async function (el) {
  asgCss();
  const st = pickState('myas', { tab: 'todo', open: null });
  if (st.open) { const id = st.open; st.open = null; return Mod.asgOpen(el, id); }
  const live = Mod._asLive();
  el.innerHTML = loadingHtml();
  const d = await asgMine(); if (!live()) return;
  const draw = () => {
    const list = d[st.tab] || [];
    el.innerHTML = '<div class="tabs"><button class="tab ' + (st.tab === 'todo' ? 'active' : '') + '" data-t="todo">المطلوب' + (d.todo.length ? ' ' + badge(ar(d.todo.length), 'bg-gold') : '') + '</button><button class="tab ' + (st.tab === 'done' ? 'active' : '') + '" data-t="done">السابقة' + (d.done.length ? ' ' + badge(ar(d.done.length), 'bg-gray') : '') + '</button></div>' +
      '<div class="card"><div class="card-body p0">' + (list.length ? list.map(r => '<div class="as-item"><div class="nm"><b>' + esc(r.a.title) + '</b>' + asgMeta(r.a, r.t) +
        (r.s && r.s.status === 'graded' ? '<div class="as-meta"><b style="display:inline">درجتك: ' + ar(r.s.score) + ' من ' + ar(r.a.total_points) + '</b></div>' : '') + '</div>' +
        '<button class="btn ' + (r.t.tab === 'todo' ? 'btn-primary' : 'btn-outline') + '" data-go="' + r.a.id + '">' + (r.t.tab === 'todo' ? asgGoLabel(r.a, r.t) : r.s && r.s.status === 'graded' ? 'شوف النتيجة' : r.t.missed ? 'التفاصيل' : 'شوف إجابتك') + '</button></div>').join('') :
        emptyHtml(st.tab === 'todo' ? 'مفيش واجبات مطلوبة منك دلوقتي' : 'لسه ما سلّمتش أي واجب', st.tab === 'todo' ? '✅' : '📝')) + '</div></div>';
    el.querySelectorAll('.tab').forEach(t => t.onclick = () => { st.tab = t.dataset.t; draw(); });
    el.querySelector('.card').onclick = e => { const b = e.target.closest('[data-go]'); if (b) Mod.asgOpen(el, b.dataset.go).catch(x => { toast(x.message, 'err'); if (App.cur === 'assignments') Mod.myAssignments(el); }); };
  };
  draw();
};
/* فتح واجب: مقدمة الاختبار ← الحل ← النتيجة حسب حالته */
Mod.asgOpen = async function (el, id, edit) {
  asgCss();
  const live = Mod._asLive();
  el.innerHTML = loadingHtml();
  const [al, sl] = await Promise.all([q(db.from('assignments').select('*').eq('id', id)), q(db.from('submissions').select('*').eq('assignment_id', id).eq('student_id', ME.id))]);
  if (!live()) return;
  const a = al[0], s = sl[0] || null;
  if (!a) { el.innerHTML = '<div class="card">' + emptyHtml('الواجب ده مش متاح — ممكن المعلم يكون مسحه', '📝') + '<div style="text-align:center;padding-bottom:18px"><button class="btn btn-outline" id="as-back">رجوع للواجبات</button></div></div>'; el.querySelector('#as-back').onclick = () => Mod.myAssignments(el); return; }
  const t = asgState(a, s);
  window.scrollTo(0, 0);
  if (t.can && (t.tab === 'todo' || edit)) {
    if (a.kind !== 'quiz') return Mod._asgSolve(el, a, s, t, null);
    if (t.started) return Mod._asgBegin(el, a, s, t, live);
    return Mod._asgIntro(el, a, t, live);
  }
  return Mod._asgResult(el, a, s, t, live);
};
function asgTopHtml(a, t, noIns) {
  const url = /^https?:\/\//i.test(a.attachment_url || '') ? a.attachment_url : '';
  return '<button class="btn btn-ghost btn-sm mb" id="as-back"><span aria-hidden="true">→</span> ' + (a._io ? 'رجوع' : 'رجوع للواجبات') + '</button><div class="card"><div class="card-body"><h2 style="font-size:1.15rem;color:var(--forest);overflow-wrap:anywhere">' + esc(a.title) + '</h2>' + asgMeta(a, t) +
    (!noIns && a.instructions ? '<div class="as-ins as-txt">' + esc(a.instructions) + '</div>' : '') +
    (!noIns && (a.attachment_path || url) ? '<div class="row mt">' + (a.attachment_path ? '<button class="btn btn-outline btn-sm" id="as-att">' + ic('file') + ' ' + esc(a.attachment_name || 'ملف المعلم') + '</button>' : '') +
      (url ? '<a class="btn btn-outline btn-sm" target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + ic('link') + ' افتح الرابط المرفق</a>' : '') + '</div>' : '');
}
function asgTopBind(el, a) {
  el.querySelector('#as-back').onclick = () => a._io ? a._io.back() : Mod.myAssignments(el);
  const f = el.querySelector('#as-att'); if (f) f.onclick = () => openFile('attachments', a.attachment_path);
}
Mod._asgIntro = function (el, a, t, live) {
  const n = a.questions.length;
  el.innerHTML = asgTopHtml(a, t) + '<div class="as-note">' +
    '• الاختبار ' + arCount(n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال') + '.<br>' +
    (a.time_limit_min ? '• أول ما تدوس «ابدأ» العدّاد بيشتغل (' + minsAr(a.time_limit_min) + ') ومابيقفش لو قفلت الصفحة.<br>• لما الوقت يخلص إجاباتك بتتسلّم لوحدها.<br>' : '') +
    '• التسليم مرة واحدة بس.</div><button class="btn btn-primary mt" id="as-start" style="width:100%;justify-content:center;min-height:46px">ابدأ الاختبار</button></div></div>';
  asgTopBind(el, a);
  el.querySelector('#as-start').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = '⏳ لحظة…';
    try { await Mod._asgBegin(el, a, null, t, live); } catch (x) { toast(x.message, 'err'); b.disabled = false; b.textContent = 'ابدأ الاختبار'; }
  };
};
/* بداية الاختبار (أو الرجوع له): وقت السيرفر هو اللي بيحسب */
Mod._asgBegin = async function (el, a, s, t, live) {
  const r = await rpc('submission_start', { p_assignment: a.id });
  if (!live()) return;
  if (r.status !== 'started') return Mod.asgOpen(el, a.id);
  return Mod._asgSolve(el, a, s, t, { deadline: r.deadline ? new Date(r.deadline).getTime() : null, off: new Date(r.server_now).getTime() - Date.now() });
};
Mod._asgSolve = function (el, a, s, t, run) {
  const quiz = a.kind === 'quiz', qs = a.questions || [];
  const old = s && s.status === 'submitted' ? s : null, dr = AsgDraft.get(a.id);
  const useDraft = dr && (!old || dr.ts > new Date(old.submitted_at).getTime());
  const ans = Object.assign({}, useDraft ? dr.ans : old ? old.answers : {});
  let text = useDraft ? dr.text || '' : old ? old.text_answer || '' : '';
  let file = null, up = { file: null }, busy = false, done = false, nextTry = 0;
  const has = x => { const v = ans[x.id]; return x.type === 'mcq' ? Number.isInteger(v) && v >= 0 && v < (x.options || []).length : x.type === 'tf' ? typeof v === 'boolean' : typeof v === 'string' && !!v.trim(); };
  const opt = (i, v, on, label) => '<label class="as-opt' + (on ? ' on' : '') + '"><input type="radio" name="aq' + i + '" data-i="' + i + '" data-v="' + v + '"' + (on ? ' checked' : '') + '><span>' + esc(label) + '</span></label>';
  const qHtml = (x, i) => '<div class="as-q" data-q="' + i + '"><div class="q-t"><span class="q-num">' + ar(i + 1) + '</span><b>' + esc(x.text) + '</b><small class="muted">' + ar(x.points) + ' ' + (x.points >= 3 && x.points <= 10 ? 'درجات' : 'درجة') + '</small></div>' +
    (x.type === 'mcq' ? (x.options || []).map((o, j) => opt(i, j, ans[x.id] === j, o)).join('') :
      x.type === 'tf' ? '<div class="as-tf">' + opt(i, 1, ans[x.id] === true, 'صح') + opt(i, 0, ans[x.id] === false, 'خطأ') + '</div>' :
        x.type === 'short' ? '<input type="text" class="inp" data-i="' + i + '" maxlength="500" placeholder="اكتب إجابتك" aria-label="إجابة السؤال ' + ar(i + 1) + '" value="' + esc(ans[x.id] || '') + '">' :
          '<textarea class="inp" data-i="' + i + '" maxlength="10000" placeholder="اكتب إجابتك" aria-label="إجابة السؤال ' + ar(i + 1) + '">' + esc(ans[x.id] || '') + '</textarea>') + '</div>';
  el.innerHTML = asgTopHtml(a, t) +
    (t.late ? '<div class="as-note red">آخر موعد فات — تقدر تسلّم بس هيتسجّل «متأخر».</div>' : '') + (old ? '<div class="as-note">بتعدّل إجابة سلّمتها قبل كده — لازم تدوس «تسليم» تاني عشان التعديل يوصل.</div>' : '') + '</div></div>' +
    '<div class="card"><div class="card-body">' + qs.map(qHtml).join('') +
    (quiz ? '' : '<div class="fld"><label for="as-text">' + (qs.length ? 'ملاحظة للمعلم (اختياري)' : 'إجابتك') + '</label><textarea class="as-big" id="as-text" maxlength="20000" placeholder="اكتب هنا…">' + esc(text) + '</textarea></div>' +
      '<div class="fld mt as-up"><input type="file" id="as-file"><label class="btn btn-outline" for="as-file">' + ic('upload') + ' ' + (qs.length ? 'صورة أو ملف (اختياري)' : 'أو ارفع صورة / ملف') + '</label><div class="hint" id="as-fh">' + (old && old.attachment_path ? 'الملف الحالي: ' + esc(old.attachment_name || 'ملف') + ' — لو اخترت غيره هيتبدّل' : 'ملف واحد لحد ٢٠ ميجا • تقدر تصوّر الكراسة على طول') + '</div></div>') +
    '<div class="form-err" id="as-err"></div></div><div class="save-bar"><div class="sum"><span class="as-time" id="as-time" role="timer"></span><span class="muted small" id="as-prog"></span></div><button class="btn btn-primary" id="as-send">' + ic('send') + ' تسليم</button></div></div>';
  asgTopBind(el, a);
  const root = el.lastElementChild, btn = root.querySelector('#as-send'), err = root.querySelector('#as-err'), tm = root.querySelector('#as-time');
  const shown = () => document.body.contains(root);
  const prog = () => { if (qs.length) root.querySelector('#as-prog').textContent = 'جاوبت ' + ar(qs.filter(has).length) + ' من ' + ar(qs.length); };
  const save = () => AsgDraft.set(a.id, { ans, text });
  root.addEventListener('input', e => {
    const i = e.target.dataset.i;
    if (i != null) {
      const x = qs[+i];
      if (e.target.type === 'radio') { ans[x.id] = x.type === 'tf' ? e.target.dataset.v === '1' : +e.target.dataset.v; e.target.closest('.as-q').querySelectorAll('.as-opt').forEach(o => o.classList.toggle('on', o.contains(e.target))); }
      else ans[x.id] = e.target.value;
    } else if (e.target.id === 'as-text') text = e.target.value;
    else return;
    err.classList.remove('show'); save(); prog();
  });
  const fi = root.querySelector('#as-file');
  if (fi) fi.onchange = () => { file = fi.files && fi.files[0] || null; err.classList.remove('show'); if (file) root.querySelector('#as-fh').textContent = 'هيتبعت مع التسليم: ' + file.name + (file.size ? ' (' + fmtSize(file.size) + ')' : ''); };
  const fail = m => { if (shown()) { err.textContent = m; err.classList.add('show'); err.scrollIntoView({ block: 'center' }); } else toast(m, 'err'); };
  /* missed = السيرفر رفض عشان الوقت: المسودة بتفضل (المعلم ممكن يزوّد المدة) */
  function finish(msg, type, missed) {
    done = true; clearInterval(Mod._quizTimer); if (!missed) AsgDraft.clear(a.id);
    _modals.slice().forEach(m => m.close());
    toast(msg, type);
    if (a._io) { if (shown()) a._io.done(missed); return; }
    if (App.cur === 'assignments' && shown()) (missed ? Mod._asgResult(el, a, null, { tab: 'done', can: false, missed, label: 'الوقت خلص من غير تسليم', cls: 'bg-red' }, Mod._asLive()) : Mod.asgOpen(el, a.id)).catch(x => toast(x.message, 'err'));
    asgMine().catch(console.warn);
  }
  async function submit(auto) {
    if (busy || done) return;
    const out = {}; qs.forEach(x => { if (has(x)) out[x.id] = typeof ans[x.id] === 'string' ? ans[x.id].trim() : ans[x.id]; });
    const n = Object.keys(out).length, txt = quiz ? '' : text.trim();
    if (!auto) {
      if (!quiz && !n && !txt && !file && !(old && old.attachment_path)) return fail('اكتب إجابتك أو ارفع ملف الأول');
      const miss = qs.length - n;
      const msg = (miss ? '⚠️ فاضل ' + arCount(miss, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال') + ' من غير إجابة.<br>' : '') + (quiz ? 'التسليم مرة واحدة ومش هتقدر تعدّل بعده. تسلّم الاختبار؟' : t.late ? 'هيتسجّل «متأخر». تسلّم الواجب؟' : 'تسلّم الواجب؟ تقدر تعدّله لحد ما المعلم يصحّحه' + (a.due_at && !a.allow_late ? ' أو الميعاد يخلص' : '') + '.');
      if (!await confirmBox(msg, 'تسليم')) return;
      if (busy || done) return;
    }
    busy = true; btn.disabled = true; btn.textContent = '⏳ جاري التسليم…'; err.classList.remove('show');
    try {
      let path = old ? old.attachment_path : null, name = old ? old.attachment_name : null;
      if (file) {
        if (up.file !== file) { btn.textContent = '⏳ رفع الملف…'; const f = await shrinkImage(file); const p = ME.id + '/' + safeFileName(f.name); await uploadFile('submissions', p, f, 20); up = { file, path: p, name: f.name }; }
        path = up.path; name = up.name; btn.textContent = '⏳ جاري التسليم…';
      }
      if (a._io) { const msg = await a._io.submit(out); return finish((auto ? 'الوقت خلص — ' : '') + msg, 'ok'); }
      const r = await rpc('submission_submit', { p_assignment: a.id, p_answers: out, p_text: txt || null, p_file_path: path, p_file_name: name });
      if (old && old.attachment_path && old.attachment_path !== path) db.storage.from('submissions').remove([old.attachment_path]);
      finish((auto ? 'الوقت خلص — ' : '') + (r.status === 'graded' ? 'اتسلّم ✓ درجتك ' + ar(r.score) + ' من ' + ar(r.total) : 'اتسلّم ✓ هيوصلك إشعار لما يتصحّح'), 'ok');
    } catch (x) {
      if (/اتصحّح خلاص/.test(x.message) && !quiz) finish('المعلم صحّحه خلاص — التعديل ما اتسجّلش', 'err');
      else if (/اتسلّم قبل كده|اتصحّح خلاص/.test(x.message)) finish('اتسلّم ✓', 'ok');   // المحاولة الأولى وصلت والرد ضاع
      else if (quiz && /وقت الاختبار خلص|الميعاد خلص|مش متاح ليك/.test(x.message)) finish(x.message, 'err', /وقت الاختبار/.test(x.message) ? 'time' : /الميعاد/.test(x.message) ? 'due' : 'closed');
      else { nextTry = Date.now() + 8000; fail(x.message + (quiz ? ' — إجاباتك محفوظة على جهازك' : '')); }
    } finally { busy = false; btn.disabled = false; btn.innerHTML = ic('send') + ' تسليم'; }
  }
  btn.onclick = () => submit(false);
  clearInterval(Mod._quizTimer);
  if (run && run.deadline) {
    const tick = () => {
      if (done) return clearInterval(Mod._quizTimer);
      const left = Math.max(0, Math.ceil((run.deadline - Date.now() - run.off) / 1000));
      if (left < 86400) { const z = v => String(v).padStart(2, '0'), h = Math.floor(left / 3600); tm.innerHTML = ic('clock') + '<span dir="ltr">' + ar((h ? h + ':' : '') + z(Math.floor(left % 3600 / 60)) + ':' + z(left % 60)) + '</span>'; tm.classList.toggle('low', left <= 60); }
      if (!left && Date.now() >= nextTry) submit(true);
    };
    Mod._quizTimer = setInterval(tick, 1000); tick();
  }
  prog();
};
Mod._asgResult = async function (el, a, s, t, live) {
  const sent = s && s.status !== 'started';
  const keys = sent && a.questions.length ? (await rpc('assignment_review', { p_assignment: a.id })).keys : null;
  if (!live()) return;
  const graded = sent && s.status === 'graded', man = sent ? s.manual_scores || {} : {};
  const why = { time: 'وقت الاختبار خلص قبل ما تسلّم.', due: 'آخر موعد خلص من غير ما تسلّم.', closed: 'المعلم قفل التسليم وإنت ما سلّمتش.' }[t.missed];
  el.innerHTML = asgTopHtml(a, t, t.missed && a.kind === 'quiz') +
    (graded ? '<div class="mt"><div class="muted small">درجتك</div><div class="as-score">' + ar(s.score) + ' <small>من ' + ar(a.total_points) + '</small></div><div class="bar mt"><i style="width:' + Math.min(100, pct(Number(s.score), Number(a.total_points)) || 0) + '%"></i></div></div>' : '') +
    (sent ? '<div class="muted small mt">سلّمته ' + esc(fmtDT(s.submitted_at)) + (s.is_late ? ' ' + badge('متأخر', 'bg-red') : '') + '</div>' : '') +
    (s && s.feedback ? '<div class="as-ins"><b>ملاحظة المعلم</b><div class="as-txt">' + esc(s.feedback) + '</div></div>' : '') +
    (why ? '<div class="as-note red">' + why + ' كلّم معلمك لو محتاج فرصة تانية.</div><a class="btn btn-outline mt" href="#messages">' + ic('mail') + ' الرسائل</a>' : '') +
    (t.can ? '<button class="btn btn-outline mt" id="as-edit">' + ic('edit') + ' عدّل إجابتك</button>' : '') + '</div></div>' +
    (sent ? '<div class="card"><div class="card-head"><h3>إجاباتك</h3></div><div class="card-body">' +
      (a.questions.length && !keys && a.show_results && !graded ? '<div class="as-note mb" style="margin-top:0">الإجابات الصح هتظهر هنا بعد التصحيح' + (a.due_at ? ' أو بعد آخر موعد' : '') + '.</div>' : '') +
      a.questions.map((x, i) => {
        const r = asgMark(x, (s.answers || {})[x.id], keys ? keys[x.id] : null);
        return '<div class="as-q"><div class="q-t"><span class="q-num">' + ar(i + 1) + '</span><b>' + esc(x.text) + '</b></div><div class="as-ans">' + (r.empty ? '<span class="muted">ما جاوبتش</span>' : r.shown) + '</div>' + r.mark +
          (graded && man[x.id] != null ? '<div class="small">درجة السؤال: <b>' + ar(man[x.id]) + '</b> من ' + ar(x.points) + '</div>' : '') + '</div>';
      }).join('') + (s.text_answer ? '<div class="as-ans">' + esc(s.text_answer) + '</div>' : '') +
      (s.attachment_path ? '<button class="btn btn-outline btn-sm" id="as-mine">' + ic('file') + ' ' + esc(s.attachment_name || 'ملفك') + '</button>' : '') + '</div></div>' : '');
  asgTopBind(el, a);
  const ed = el.querySelector('#as-edit'); if (ed) ed.onclick = () => Mod.asgOpen(el, a.id, true).catch(x => toast(x.message, 'err'));
  const mf = el.querySelector('#as-mine'); if (mf) mf.onclick = () => openFile('submissions', s.attachment_path);
};

/* ═════════════════ الكتب (مكتبة بالأغلفة — ملفات أو لينكات Google Drive) ═════════════════ */
const BOOK_KIND = { book: 'متن / كتاب', explanation: 'شرح', summary: 'ملخص', other: 'أخرى' };
function driveId(url) {
  const m = String(url || '').match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/);
  return m ? m[1] : null;
}
function bookCover(b) { const id = driveId(b.external_url); return id ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w480' : null; }
function bookCss() {
  if (document.getElementById('bk-css')) return;
  const s = document.createElement('style'); s.id = 'bk-css';
  s.textContent = '.bk-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}' +
    '.bk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:14px}' +
    '.bk-card{background:#fff;border:1px solid var(--border);border-radius:12px;overflow:hidden;display:flex;flex-direction:column;cursor:pointer;transition:transform .15s,box-shadow .15s}' +
    '.bk-card:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(15,35,24,.13)}' +
    '.bk-card.off{opacity:.55}' +
    '.bk-cov{position:relative;aspect-ratio:3/4;background:linear-gradient(135deg,var(--forest),var(--emerald));overflow:hidden}' +
    '.bk-cov .ph{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#fff;text-align:center;padding:12px;font-family:Amiri,serif;font-size:1rem;line-height:1.6}' +
    '.bk-cov .ph i{font-style:normal;font-size:1.9rem}' +
    '.bk-cov img{position:relative;z-index:1;width:100%;height:100%;object-fit:cover;object-position:top;display:block;background:#fff}' +
    '.bk-cov .kd{position:absolute;top:8px;right:8px;z-index:2}' +
    '.bk-info{padding:8px 10px 4px;display:flex;flex-direction:column;gap:3px;flex:1}' +
    '.bk-info b{font-size:.84rem;line-height:1.5;color:var(--forest)}' +
    '.bk-info small{color:#6b7a70;font-size:.74rem}' +
    '.bk-acts{display:flex;gap:2px;justify-content:flex-end;padding:0 6px 6px}' +
    '.bk-view{width:100%;height:76vh;border:0;border-radius:8px;background:#f4f6f5;display:block}' +
    '@media(max-width:900px){.bk-grid{grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:10px}.bk-view{height:70vh}}';
  document.head.appendChild(s);
}
function openBook(b) {
  if (b.storage_path) return openFile('books', b.storage_path);
  const id = driveId(b.external_url);
  if (!id) return window.open(b.external_url, '_blank', 'noopener');
  const view = 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view';
  modal({
    title: b.title, wide: 'x',
    body: '<iframe class="bk-view" src="https://drive.google.com/file/d/' + encodeURIComponent(id) + '/preview" allow="autoplay" allowfullscreen></iframe>' +
      '<p class="muted small mt">لو الكتاب ما ظهرش: دوس «فتح في Drive».</p>',
    actions: [
      { html: ic('link') + ' فتح في Drive', cls: 'btn-outline', onClick: () => { window.open(view, '_blank', 'noopener'); } },
      { label: 'إغلاق', cls: 'btn-primary', close: true }
    ]
  });
}
Mod.books = async function (el, canManage, onlyLevels) {
  bookCss();
  const st = pickState('bk', { level: '', sub: '' });
  const levels = REF.levels.filter(l => !onlyLevels || onlyLevels.indexOf(l.id) >= 0);
  if (!levels.length) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش مستويات', '📚') + '</div>'; return; }
  if (!levels.some(l => l.id === st.level)) { st.level = levels[0].id; st.sub = ''; }
  const books = await q(db.from('books').select('*').eq('level_id', st.level).order('ord').order('created_at'));
  const keyOf = b => b.subject_id || 'gen';
  const present = uniq(books.map(keyOf));
  if (st.sub && present.indexOf(st.sub) < 0) st.sub = '';
  const chipKeys = levelSubjects(st.level, true).map(s => s.id).filter(id => present.indexOf(id) >= 0).concat(present.indexOf('gen') >= 0 ? ['gen'] : []);
  const shown = books.filter(b => !st.sub || keyOf(b) === st.sub);
  const chip = (v, t, n) => '<button class="btn btn-xs ' + (st.sub === v ? 'btn-primary' : 'btn-outline') + '" data-sub="' + v + '">' + esc(t) + ' <small>(' + ar(n) + ')</small></button>';
  const cardHtml = b => {
    const cov = bookCover(b);
    return '<div class="bk-card' + (b.is_active ? '' : ' off') + '" data-open="' + b.id + '" title="' + esc(b.title) + '">' +
      '<div class="bk-cov"><div class="ph"><i>📖</i>' + esc(b.title) + '</div>' +
      (cov ? '<img src="' + esc(cov) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') +
      '<span class="kd">' + badge(BOOK_KIND[b.kind] || '', b.kind === 'explanation' ? 'bg-blue' : 'bg-gold') + '</span></div>' +
      '<div class="bk-info"><b>' + esc(b.title) + '</b><small>' + esc(b.subject_id ? subjName(b.subject_id) : 'عام للمستوى') +
      (b.file_size ? ' • ' + fmtSize(b.file_size) : '') + (b.is_active ? '' : ' • مخفي') + '</small></div>' +
      (canManage ? '<div class="bk-acts"><button class="icon-btn" data-ed="' + b.id + '" title="تعديل">' + ic('edit') + '</button><button class="icon-btn" data-del="' + b.id + '" title="حذف">' + ic('trash') + '</button></div>' : '') +
      '</div>';
  };
  el.innerHTML = '<div class="tabs">' + levels.map(l => '<button class="tab ' + (l.id === st.level ? 'active' : '') + '" data-l="' + l.id + '">' + esc(l.name) + '</button>').join('') + '</div>' +
    '<div class="card"><div class="card-head"><h3>' + ic('book') + ' مكتبة ' + esc(levelName(st.level)) + ' ' + badge(ar(books.length), 'bg-gray') + '</h3>' + (canManage ? '<button class="btn btn-primary btn-sm" id="bk-add">' + ic('plus') + ' إضافة كتاب</button>' : '') + '</div>' +
    '<div class="card-body">' + (books.length ?
      (chipKeys.length > 1 ? '<div class="bk-chips">' + chip('', 'الكل', books.length) + chipKeys.map(k => chip(k, k === 'gen' ? 'عام' : subjName(k), books.filter(b => keyOf(b) === k).length)).join('') + '</div>' : '') +
      '<div class="bk-grid">' + shown.map(cardHtml).join('') + '</div>' : emptyHtml('لسه مفيش كتب للمستوى ده', '📚')) + '</div></div>';
  el.querySelectorAll('.tab').forEach(t => t.onclick = () => { st.level = t.dataset.l; st.sub = ''; Mod.books(el, canManage, onlyLevels); });
  const subsOf = lid => [{ v: '', t: '— عام للمستوى —' }].concat(levelSubjects(lid, true).map(s => ({ v: s.id, t: s.name })));
  function form(b) {
    formModal({
      title: b ? 'تعديل الكتاب' : 'إضافة كتاب — ' + levelName(st.level),
      fields: [
        { k: 'title', l: 'اسم الكتاب', v: b && b.title, req: true, full: true },
        { k: 'subject_id', l: 'المادة', t: 'select', o: subsOf(st.level), v: b ? b.subject_id || '' : '' },
        { k: 'kind', l: 'النوع', t: 'select', o: Object.keys(BOOK_KIND).map(k => ({ v: k, t: BOOK_KIND[k] })), v: b ? b.kind : 'book' },
        { k: 'external_url', l: 'لينك الملف على Google Drive', t: 'url', v: b && b.external_url, full: true, ph: 'https://drive.google.com/file/d/…', hint: 'لينك الملف نفسه (مش الفولدر) • لازم يكون «أي حد معاه اللينك يقدر يشوف»' },
        { k: 'file', l: b ? 'أو استبدال بملف (اختياري)' : 'أو ارفع ملف صغير بدل اللينك (لحد ٥٠ ميجا)', t: 'file', full: true, attrs: 'accept=".pdf,.doc,.docx,.ppt,.pptx,image/*"', hint: 'الأفضل لينك Drive علشان مساحة الموقع' },
        { k: 'ord', l: 'الترتيب', t: 'number', v: b ? b.ord : books.length + 1 },
        { k: 'is_active', l: 'ظاهر للطلاب', t: 'check', v: b ? b.is_active : true }
      ],
      onSubmit: async v => {
        if (v.external_url && /drive\.google\.com\/drive\/(u\/\d+\/)?folders\//.test(v.external_url)) throw new Error('ده لينك فولدر — حط لينك الملف نفسه (افتح الملف ← مشاركة ← نسخ الرابط)');
        if (v.external_url && /drive\.google\.com/.test(v.external_url) && !driveId(v.external_url)) throw new Error('لينك Drive مش مفهوم — انسخ رابط الملف من «مشاركة»');
        let path = b ? b.storage_path : null, fname = b ? b.file_name : null, fsize = b ? b.file_size : null;
        if (v.file) { path = 'level' + (levelObj(st.level).ord) + '/' + safeFileName(v.file.name); await uploadFile('books', path, v.file, 50); fname = v.file.name; fsize = v.file.size; }
        else if (v.external_url && b && b.storage_path && v.external_url !== b.external_url) { path = null; fname = null; fsize = null; }
        if (!path && !v.external_url) throw new Error('حط لينك Drive أو ارفع ملف');
        const row = { level_id: st.level, subject_id: v.subject_id || null, title: v.title, kind: v.kind, storage_path: path, external_url: v.external_url || null, file_name: fname, file_size: fsize, ord: v.ord || 0, is_active: v.is_active };
        let res;
        if (b) res = await q(db.from('books').update(row).eq('id', b.id).select('id'));
        else { row.uploaded_by = ME.id; res = await q(db.from('books').insert(row).select('id')); }
        if (!res.length) throw new Error('ما اتحفظش');
        if (b && b.storage_path && b.storage_path !== path) db.storage.from('books').remove([b.storage_path]);
        toast('اتحفظ ✓', 'ok'); Mod.books(el, canManage, onlyLevels);
      }
    });
  }
  const add = el.querySelector('#bk-add'); if (add) add.onclick = () => form(null);
  el.querySelector('.card-body').onclick = async e => {
    const sb = e.target.closest('[data-sub]');
    if (sb) { st.sub = sb.dataset.sub; Mod.books(el, canManage, onlyLevels); return; }
    const ed = e.target.closest('[data-ed]'), dl = e.target.closest('[data-del]'), o = e.target.closest('[data-open]');
    const id = ed ? ed.dataset.ed : dl ? dl.dataset.del : o ? o.dataset.open : null;
    const b = books.find(x => x.id === id);
    if (!b) return;
    if (ed) return form(b);
    if (dl) {
      if (!await confirmBox('حذف «' + esc(b.title) + '» من المكتبة؟' + (b.external_url && !b.storage_path ? '<br><small>الملف نفسه هيفضل على Drive.</small>' : ''), 'حذف', true)) return;
      try { const r = await q(db.from('books').delete().eq('id', b.id).select('id')); if (!r.length) throw new Error('ما اتحذفش'); if (b.storage_path) await db.storage.from('books').remove([b.storage_path]); toast('اتحذف', 'ok'); Mod.books(el, canManage, onlyLevels); } catch (x) { toast(x.message, 'err'); }
      return;
    }
    openBook(b);
  };
};

/* ═════════════════ الرسائل ═════════════════ */
Mod.messages = async function (el) {
  const st = pickState('msg', { peer: null, peerName: '', peerRole: '' });
  el.innerHTML = '<div class="card"><div class="msg-wrap ' + (st.peer ? 'has-peer' : '') + '" id="mw"><div class="msg-list"><div style="padding:10px;border-bottom:1px solid var(--border)"><button class="btn btn-primary btn-sm" style="width:100%" id="m-new">' + ic('plus') + ' رسالة جديدة</button></div><div id="m-threads">' + loadingHtml() + '</div></div>' +
    '<div class="msg-pane" id="m-pane">' + emptyHtml('اختار محادثة', '💬') + '</div></div></div>';
  el.querySelector('#m-new').onclick = () => Mod._msgPick(p => { st.peer = p.id; st.peerName = p.full_name; st.peerRole = p.role; Mod.messages(el); });
  const threads = await rpc('my_threads');
  const tl = el.querySelector('#m-threads');
  tl.innerHTML = threads.length ? threads.map(t => '<div class="msg-th ' + (t.peer_id === st.peer ? 'active' : '') + '" data-p="' + t.peer_id + '"><span class="avatar">' + initials(t.peer_name) + '</span><div class="t"><b>' + esc(t.peer_name) + ' <small class="muted">' + esc(ROLE_AR[t.peer_role] || '') + '</small></b><small>' + (t.last_from_me ? 'إنت: ' : '') + esc(t.last_body) + '</small></div>' +
    (t.unread ? '<span class="sb-badge">' + ar(t.unread) + '</span>' : '<small class="muted">' + esc(ago(t.last_at)) + '</small>') + '</div>').join('') : emptyHtml('مفيش رسايل لسه', '✉️');
  tl.onclick = e => { const r = e.target.closest('[data-p]'); if (!r) return; const t = threads.find(x => x.peer_id === r.dataset.p); st.peer = t.peer_id; st.peerName = t.peer_name; st.peerRole = t.peer_role; Mod.messages(el); };
  if (st.peer) await Mod._msgOpen(el, st);
};
Mod._msgOpen = async function (el, st) {
  const pane = el.querySelector('#m-pane');
  pane.innerHTML = '<div class="row" style="padding:10px 14px;border-bottom:1px solid var(--border)"><button class="icon-btn" id="m-back" title="رجوع">' + ic('arrow') + '</button><span class="avatar">' + initials(st.peerName) + '</span><div><b>' + esc(st.peerName) + '</b><div class="muted small">' + esc(ROLE_AR[st.peerRole] || '') + '</div></div></div>' +
    '<div class="msg-body" id="m-body">' + loadingHtml() + '</div><div class="msg-send"><textarea id="m-txt" placeholder="اكتب رسالتك…" maxlength="4000"></textarea><button class="btn btn-primary" id="m-send">' + ic('send') + '</button></div>';
  pane.querySelector('#m-back').onclick = () => { st.peer = null; Mod.messages(el); };
  const bodyEl = pane.querySelector('#m-body');
  let lastId = null;
  async function load() {
    const rows = await q(db.from('messages').select('*').or('and(sender_id.eq.' + ME.id + ',to_id.eq.' + st.peer + '),and(sender_id.eq.' + st.peer + ',to_id.eq.' + ME.id + ')').order('created_at', { ascending: false }).limit(200));
    rows.reverse();
    const nl = rows.length ? rows[rows.length - 1].id : null;
    if (nl === lastId) return; lastId = nl;
    bodyEl.innerHTML = rows.length ? rows.map(m => '<div class="bubble ' + (m.sender_id === ME.id ? 'me' : 'them') + '">' + esc(m.body) + '<small>' + esc(fmtDT(m.created_at)) + (m.sender_id === ME.id && m.read_at ? ' ✓✓' : '') + '</small></div>').join('') : emptyHtml('ابدأ المحادثة', '👋');
    bodyEl.scrollTop = bodyEl.scrollHeight;
    if (rows.some(m => m.to_id === ME.id && !m.read_at)) { await rpc('messages_mark_read', { p_peer: st.peer }); Notif.count(); }
  }
  await load();
  const txt = pane.querySelector('#m-txt'), send = pane.querySelector('#m-send');
  async function doSend() {
    const b = txt.value.trim(); if (!b) return;
    send.disabled = true;
    try { const r = await q(db.from('messages').insert({ sender_id: ME.id, to_id: st.peer, body: b }).select('id')); if (!r.length) throw new Error('ما اتبعتتش'); txt.value = ''; await load(); }
    catch (e) { toast(e.message, 'err'); } finally { send.disabled = false; txt.focus(); }
  }
  send.onclick = doSend;
  txt.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 900) { e.preventDefault(); doSend(); } });
  clearInterval(Mod._msgTimer);
  Mod._msgTimer = setInterval(() => { if (App.cur !== 'messages' || !document.body.contains(bodyEl)) return clearInterval(Mod._msgTimer); if (!document.hidden) load().catch(console.warn); }, 15000);
};
Mod._msgPick = function (cb) {
  const body = document.createElement('div');
  body.innerHTML = '<div class="search"><input class="inp" id="mp-q" placeholder="ابحث بالاسم…">' + ic('search') + '</div><div id="mp-list" class="mt">' + loadingHtml() + '</div>';
  const m = modal({ title: 'رسالة جديدة', body });
  const list = body.querySelector('#mp-list');
  const run = debounce(async () => {
    try {
      const rows = await rpc('message_contacts', { p_q: body.querySelector('#mp-q').value });
      list.innerHTML = rows.length ? rows.map(r => '<div class="msg-th" data-id="' + r.id + '"><span class="avatar">' + initials(r.full_name) + '</span><div class="t"><b>' + esc(r.full_name) + '</b><small>' + esc(ROLE_AR[r.role] || '') + (r.info ? ' • ' + esc(r.info) : '') + '</small></div></div>').join('') : emptyHtml('مفيش حد بالاسم ده تقدر تراسله', '🔍');
      list.onclick = e => { const x = e.target.closest('[data-id]'); if (!x) return; const r = rows.find(y => y.id === x.dataset.id); m.close(); cb(r); };
    } catch (e) { list.innerHTML = emptyHtml(e.message, '⚠️'); }
  }, 300);
  body.querySelector('#mp-q').oninput = run; run();
  setTimeout(() => body.querySelector('#mp-q').focus(), 50);
};
async function unreadMessages() {
  const r = await db.from('messages').select('id', { count: 'exact', head: true }).eq('to_id', ME.id).is('read_at', null);
  return r.error ? 0 : (r.count || 0);
}

/* ═════════════════ الإعلانات ═════════════════ */
const AUD_AR = { all: 'الكل', staff: 'الطاقم', teachers: 'المعلمين والمشرفين', students: 'الطلاب', parents: 'أولياء الأمور', students_parents: 'الطلاب وأولياء الأمور' };
Mod.announcements = async function (el, opts) {
  opts = opts || {};
  const rows = await q(db.from('announcements').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(100));
  el.innerHTML = '<div class="card"><div class="card-head"><h3>' + ic('megaphone') + ' الإعلانات</h3>' + (opts.canPost ? '<button class="btn btn-primary btn-sm" id="an-add">' + ic('plus') + ' إعلان جديد</button>' : '') + '</div><div class="card-body" id="an-list">' +
    (rows.length ? rows.map(a => '<div class="mini mb" style="' + (a.pinned ? 'border-color:var(--gold);background:var(--gold-pale)' : '') + '"><div class="row between"><h4>' + (a.pinned ? '📌 ' : '') + esc(a.title) + '</h4>' +
      ((a.author_id === ME.id || ME.role === 'admin') ? '<div class="row" style="gap:4px">' + (!a.expires_at || new Date(a.expires_at) > new Date() ? '<button class="icon-btn" data-rn="' + a.id + '" title="تذكير: إشعار تاني لكل اللي وصلهم">' + ic('bell') + '</button>' : '') + '<button class="icon-btn" data-del="' + a.id + '" title="حذف">' + ic('trash') + '</button></div>' : '') + '</div>' +
      '<div style="white-space:pre-wrap;margin:6px 0">' + esc(a.body) + '</div><div class="row small muted">' + esc(a.author_name || '') + ' • ' + esc(fmtDT(a.created_at)) + ' • ' + badge(AUD_AR[a.audience], 'bg-blue') +
      (a.section_id ? badge(secName(a.section_id), 'bg-gray') : '') + (a.level_id ? badge(levelName(a.level_id), 'bg-gray') : '') + (a.expires_at ? badge('لحد ' + fmtDate(a.expires_at.slice(0, 10), false), 'bg-gold') : '') + '</div></div>').join('') : emptyHtml('مفيش إعلانات', '📢')) + '</div></div>';
  el.querySelector('#an-list').onclick = async e => {
    const rn = e.target.closest('[data-rn]');
    if (rn) {
      if (!await confirmBox('تبعت تذكير بالإعلان ده؟ هيوصل إشعار تاني لكل اللي اتبعتلهم (وعلى الموبايل للي مفعّل الإشعارات).', 'ابعت التذكير')) return;
      try { const n = await rpc('announcement_renotify', { p_id: rn.dataset.rn }); toast('اتبعت التذكير لـ ' + ar(n) + ' ✓', 'ok'); } catch (x) { toast(x.message, 'err'); }
      return;
    }
    const d = e.target.closest('[data-del]'); if (!d) return;
    if (!await confirmBox('حذف الإعلان؟', 'حذف', true)) return;
    try { const r = await q(db.from('announcements').delete().eq('id', d.dataset.del).select('id')); if (!r.length) throw new Error('ما اتحذفش'); toast('اتحذف', 'ok'); Mod.announcements(el, opts); } catch (x) { toast(x.message, 'err'); }
  };
  const add = el.querySelector('#an-add');
  if (add) add.onclick = () => {
    const role = ME.role, circles = opts.circles || [];
    const tAuds = c => c && c.has_parents ? ['students_parents', 'students', 'parents'] : ['students'];
    const auds = role === 'teacher' ? tAuds(circles[0]) : ['all', 'staff', 'teachers', 'students_parents', 'students', 'parents'];
    const secs = role === 'supervisor' ? REF.sections.filter(s => (ME.scope_sections || []).indexOf(s.id) >= 0) : REF.sections;
    const fields = [
      { k: 'title', l: 'العنوان', req: true, full: true },
      { k: 'body', l: 'النص', t: 'textarea', req: true, full: true },
      { k: 'audience', l: 'موجّه لـ', t: 'select', o: auds.map(a => ({ v: a, t: AUD_AR[a] })), v: auds[0] }
    ];
    if (role === 'teacher') fields.push({ k: 'circle_id', l: 'الحلقة', t: 'select', o: circleOpts(circles), req: true });
    else {
      fields.push({ k: 'section_id', l: 'القسم', t: 'select', o: (role === 'admin' ? [{ v: '', t: 'كل الأقسام' }] : []).concat(secs.map(s => ({ v: s.id, t: s.name }))), req: role !== 'admin' });
      fields.push({ k: 'level_id', l: 'المستوى', t: 'select', o: [{ v: '', t: 'كل المستويات' }].concat(REF.levels.map(l => ({ v: l.id, t: l.name }))) });
      fields.push({ k: 'circle_id', l: 'حلقة معينة (اختياري)', t: 'select', o: [{ v: '', t: '—' }].concat(circleOpts(circles)) });
      fields.push({ k: 'expires', l: 'يختفي بعد (اختياري)', t: 'date' });
      fields.push({ k: 'pinned', l: '📌 تثبيت فوق', t: 'check' });
    }
    formModal({
      title: 'إعلان جديد', fields,
      onOpen: body => {
        if (role !== 'teacher') return;
        const cs = body.querySelector('#f_circle_id'), au = body.querySelector('#f_audience');
        cs.onchange = () => { const c = circles.find(x => x.id === cs.value); au.innerHTML = optHtml(tAuds(c).map(a => ({ v: a, t: AUD_AR[a] })), tAuds(c)[0]); };
      },
      onSubmit: async v => {
        await rpc('announcement_post', {
          p_title: v.title, p_body: v.body, p_audience: v.audience, p_section: v.section_id || null, p_level: v.level_id || null,
          p_circle: v.circle_id || null, p_pinned: !!v.pinned, p_expires: v.expires ? new Date(v.expires + 'T23:59:00').toISOString() : null
        });
        toast('اتنشر الإعلان ✓', 'ok'); Mod.announcements(el, opts);
      }
    });
  };
};

/* ═════════════════ صفحة الإشعارات ═════════════════ */
Mod.notifications = async function (el) {
  const rows = await q(db.from('notifications').select('*').eq('user_id', ME.id).order('created_at', { ascending: false }).limit(200));
  el.innerHTML = '<div class="card"><div class="card-head"><h3>' + ic('bell') + ' الإشعارات</h3><div class="row"><button class="btn btn-outline btn-sm" id="nt-read">قراءة الكل</button><button class="btn btn-ghost btn-sm" id="nt-clear">مسح المقروء</button></div></div><div class="card-body p0" id="nt-list">' +
    (rows.length ? rows.map(n => '<div class="ntf-row ' + (n.read_at ? '' : 'unread') + '" data-id="' + n.id + '" data-link="' + esc(n.link || '') + '"><b>' + (NTF_ICON[n.type] || '🔔') + ' ' + esc(n.title) + '</b>' + (n.body ? '<div>' + esc(n.body) + '</div>' : '') + '<small>' + esc(fmtDT(n.created_at)) + (n.actor_name ? ' • ' + esc(n.actor_name) : '') + '</small></div>').join('') : emptyHtml('مفيش إشعارات', '🔔')) + '</div></div>';
  el.querySelector('#nt-list').onclick = e => { const r = e.target.closest('.ntf-row'); if (r) Notif.open(r.dataset.id, r.dataset.link); };
  el.querySelector('#nt-read').onclick = async () => { try { await rpc('notif_mark_read', { p_ids: null }); Notif.count(); Mod.notifications(el); } catch (e) { toast(e.message, 'err'); } };
  el.querySelector('#nt-clear').onclick = async () => { try { await q(db.from('notifications').delete().eq('user_id', ME.id).not('read_at', 'is', null).select('id')); Mod.notifications(el); } catch (e) { toast(e.message, 'err'); } };
};

/* ═════════════════ بطاقة الطالب ═════════════════ */
Mod.studentCard = async function (sid) {
  recCss();
  const m = modal({ title: 'ملف الطالب', body: loadingHtml(), wide: true });
  try {
    const info = await rpc('learner_info', { p_student: sid });
    const s = info.student || {}, c = info.current || {};
    const year = yearObj(c.year_id) || yearObj();
    let [att, grades, exams, stu] = await Promise.all([
      year ? q(db.from('attendance').select('status,date').eq('student_id', sid).gte('date', year.start_date).lte('date', year.end_date)) : [],
      q(db.from('exam_grades').select('*').eq('student_id', sid)),
      year ? q(db.from('exams').select('*').eq('year_id', year.id).order('exam_date')) : [],
      q(db.from('students').select('*').eq('id', sid))
    ]);
    const sx = stu[0] || {};
    exams = exams.filter(x => !x.circle_id || grades.some(g => g.exam_id === x.id));
    const n = { present: 0, late: 0, absent: 0, excused: 0 }; att.forEach(a => n[a.status]++);
    const ap = pct(n.present + n.late, n.present + n.late + n.absent);
    const subs = info.subjects || [];
    const gmap = {}; grades.forEach(g => gmap[g.exam_id + '|' + g.subject_id] = g);
    m.body.innerHTML = '<div class="grid-2"><div><h3 style="color:var(--forest)">' + esc(s.full_name) + '</h3><div class="muted">' + esc(s.code || '') + ' • ' + esc(s.section || '') + '</div>' +
      '<dl class="kv mt"><dt>المستوى</dt><dd>' + esc(s.level || '—') + '</dd><dt>الحلقة</dt><dd>' + esc(c.circle || 'من غير حلقة') + '</dd><dt>المعلم</dt><dd>' + esc(c.teacher || '—') + '</dd>' +
      '<dt>الحالة</dt><dd>' + badge(STU_AR[s.status] || '', s.status === 'active' ? 'bg-green' : 'bg-gray') + '</dd>' +
      (sx.dob ? '<dt>الميلاد</dt><dd>' + esc(fmtDate(sx.dob, false)) + '</dd>' : '') + (sx.school ? '<dt>المدرسة</dt><dd>' + esc(sx.school) + (sx.grade ? ' — ' + esc(sx.grade) : '') + '</dd>' : '') +
      (sx.father_phone ? '<dt>هاتف الأب</dt><dd dir="ltr" style="text-align:right">' + esc(sx.father_phone) + '</dd>' : '') + (sx.mother_phone ? '<dt>هاتف الأم</dt><dd dir="ltr" style="text-align:right">' + esc(sx.mother_phone) + '</dd>' : '') +
      (sx.notes ? '<dt>ملاحظات</dt><dd>' + esc(sx.notes) + '</dd>' : '') + '</dl></div>' +
      '<div><h4 style="color:var(--forest)">الحضور ' + (year ? '(' + esc(year.name) + ')' : '') + '</h4><div class="row mt">' + ['present', 'late', 'absent', 'excused'].map(k => badge(ATT_AR[k] + ': ' + ar(n[k]), ATT_CLS[k])).join(' ') + '</div>' +
      (ap != null ? '<div class="bar mt"><i style="width:' + ap + '%"></i></div><div class="muted small">نسبة الحضور ' + fmtNum(ap) + '٪</div>' : '') +
      '<h4 style="color:var(--forest)" class="mt">السجل</h4>' + (info.history || []).map(h => '<div class="small">' + esc(h.year) + ' — ' + esc(h.level) + (h.circle ? ' • ' + esc(h.circle) : '') + ' ' + badge(ENR_AR[h.status] || h.status, ENR_CLS[h.status]) + '</div>').join('') + '</div></div>' +
      '<h4 style="color:var(--forest)" class="mt">درجات الاختبارات</h4>' +
      (exams.length && subs.length ? tableHtml([{ h: 'الاختبار', f: x => esc(x.name) + (x.circle_id ? ' ' + badge('الحلقة', 'bg-purple') : '') + (x.results_published ? '' : ' <small class="muted">(مش منشور)</small>') }].concat(subs.map(sb => ({ h: sb.name, cls: 'num', f: x => { const g = gmap[x.id + '|' + sb.id]; return g ? (g.absent ? badge('غائب', 'bg-red') : ar(g.grade) + '<small class="muted">/' + ar(g.max_grade) + '</small>') : '—'; } }))), exams) : emptyHtml('مفيش درجات', '📝'));
    const extra = await Mod._cardMutun(sid, year);
    if (extra) m.body.insertAdjacentHTML('beforeend', extra);
  } catch (e) { m.body.innerHTML = emptyHtml(e.message, '⚠️'); }
};

/* ═════════════════ تسميع المتون ═════════════════ */
const MATN_UNIT = { verse: ['بيت', 'الأبيات'], hadith: ['حديث', 'الأحاديث'], page: ['صفحة', 'الصفحات'], line: ['سطر', 'الأسطر'], issue: ['مسألة', 'المسائل'], chapter: ['باب', 'الأبواب'] };
const REC_GRADE = { excellent: ['ممتاز', 'bg-green'], very_good: ['جيد جدًا', 'bg-blue'], good: ['جيد', 'bg-gold'], pass: ['مقبول', 'bg-gray'], repeat: ['يُعاد', 'bg-red'] };
const REC_KIND = { new: 'حفظ جديد', review: 'مراجعة' };
function matnEnd(m) { return m.start_no + m.total - 1; }
function unitAr(m, plural) { const u = MATN_UNIT[m && m.unit] || ['', '']; return plural ? u[1] : u[0]; }
function matnSpan(m) { return (m.unit === 'page' ? 'ص ' : '') + ar(m.start_no) + '–' + ar(matnEnd(m)); }
function recRange(r, m) { const p = m && m.unit === 'page' ? 'ص ' : ''; return p + (r.from_no === r.to_no ? ar(r.from_no) : ar(r.from_no) + '–' + ar(r.to_no)); }
function recGrade(g) { const x = REC_GRADE[g] || [g, 'bg-gray']; return badge(x[0], x[1]); }
/* المحفوظ = كل اللي اتسمّع بتقدير مقبول أو أعلى (جديد أو مراجعة) */
function recCovered(recs) { const s = new Set(); recs.forEach(r => { if (r.grade === 'repeat') return; for (let i = r.from_no; i <= r.to_no; i++) s.add(i); }); return s.size; }
/* أول رقم بعد آخر حفظ جديد ناجح (null = خلّص المتن) */
function recNext(recs, m) { let mx = 0; recs.forEach(r => { if (r.kind === 'new' && r.grade !== 'repeat' && r.to_no > mx) mx = r.to_no; }); const n = mx ? mx + 1 : m.start_no; return n > matnEnd(m) ? null : n; }
function progBar(done, total) { const p = total ? Math.min(100, Math.round(done * 100 / total)) : 0; return '<div class="rc-bar" title="' + ar(p) + '٪"><i style="width:' + p + '%"></i></div>'; }
async function levelMutun(levelId, all) {
  let b = db.from('mutun').select('*').eq('level_id', levelId);
  if (!all) b = b.eq('is_active', true);
  return q(b.order('ord').order('name'));
}
async function evalCriteria(all) {
  try { const r = await q(db.from('eval_criteria').select('*').order('ord').order('name')); return all ? r : r.filter(k => k.is_active); }
  catch (e) { console.warn('eval_criteria', e); return []; }
}
/* حلقات المستخدم في العام المعروض (المدير: الكل • المشرف: نطاقه • المعلم: حلقاته + حلقات مواده) */
Mod.roleCircles = async function () {
  const y = viewYear(); if (!y) return [];
  const rows = await q(db.from('circles').select('*').eq('year_id', y).order('name'));
  if (ME.role === 'admin') return rows;
  if (ME.role === 'supervisor') {
    const sc = ME.scope_sections || [], sl = ME.scope_levels || [];
    return rows.filter(c => sc.indexOf(c.section_id) >= 0 && (!sl.length || sl.indexOf(c.level_id) >= 0));
  }
  const cst = await q(db.from('circle_subject_teachers').select('circle_id').eq('teacher_id', ME.id));
  const ids = cst.map(x => x.circle_id);
  return rows.filter(c => circleOwner(c) || ids.indexOf(c.id) >= 0);
};
function recCss() {
  if (document.getElementById('rc-css')) return;
  const s = document.createElement('style'); s.id = 'rc-css';
  s.textContent =
    '.rc-chips{display:flex;gap:6px;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid var(--border);background:#fafcfb}' +
    '.rc-chip{padding:6px 12px;border-radius:99px;border:1.5px solid var(--border);background:#fff;cursor:pointer;font-weight:700;font-size:.8rem;color:var(--mid);font-family:inherit}' +
    '.rc-chip small{font-weight:500;opacity:.8}.rc-chip.on{background:var(--emerald);border-color:var(--emerald);color:#fff}' +
    '.rc-hint{padding:8px 14px;font-size:.78rem;color:var(--mid);border-bottom:1px solid var(--border)}' +
    '.rc-row{padding:10px 14px;border-bottom:1px solid #eef3ef}.rc-row.dirty{background:#fffbea}.rc-row.err{background:var(--red-pale)}' +
    '.rc-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.rc-top .nm{flex:1;min-width:150px;font-weight:600}' +
    '.rc-meta{font-size:.76rem;color:var(--mid);display:flex;align-items:center;gap:8px;min-width:200px}' +
    '.rc-bar{flex:1;min-width:60px;max-width:130px;height:7px;border-radius:99px;background:#e6efe9;overflow:hidden}' +
    '.rc-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--jade),var(--emerald))}' +
    '.rc-pt{min-width:110px}.rc-pt .rc-bar{max-width:none}' +
    '.rc-in{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:7px}' +
    '.rc-in input,.rc-in select{padding:5px 7px;border:1.5px solid var(--border);border-radius:7px;font-size:.8rem;font-family:inherit}' +
    '.rc-in .rc-n{width:58px;text-align:center;font-weight:700}' +
    '.rc-g{padding:5px 9px;border-radius:8px;border:1.5px solid var(--border);background:#fff;cursor:pointer;font-weight:700;font-size:.76rem;color:var(--mid);font-family:inherit}' +
    '.rc-g.on.excellent{background:var(--pale);border-color:var(--jade);color:var(--emerald)}.rc-g.on.very_good{background:var(--blue-pale);border-color:var(--blue);color:var(--blue)}' +
    '.rc-g.on.good{background:var(--gold-pale);border-color:var(--gold);color:#8a6200}.rc-g.on.pass{background:#eef1ef;border-color:var(--mid);color:var(--mid)}.rc-g.on.repeat{background:var(--red-pale);border-color:var(--red);color:var(--red)}' +
    '.rc-today{display:flex;gap:5px;flex-wrap:wrap;margin-top:6px}' +
    '.rc-done{display:inline-flex;align-items:center;gap:5px;font-size:.74rem;background:#f3f8f5;border:1px solid var(--border);border-radius:99px;padding:2px 4px 2px 9px}' +
    '.rc-done button{border:none;background:none;cursor:pointer;color:var(--red);font-size:.8rem;padding:0 4px}' +
    '.ev-box{display:flex;gap:6px;flex-wrap:wrap;width:100%}' +
    '.ev-i{display:inline-flex;align-items:center;gap:4px;font-size:.74rem;color:var(--mid);background:#f6faf7;border:1px solid var(--border);border-radius:8px;padding:2px 4px 2px 8px}' +
    '.ev-i.empty{border-color:var(--purple);background:var(--purple-pale)}' +
    '.ev-i select{padding:3px 4px;border:1.5px solid var(--border);border-radius:6px;font-size:.8rem;font-weight:700;font-family:inherit}' +
    '.mt-kv{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px dashed #e3ece6;font-size:.84rem}.mt-kv b{min-width:140px}' +
    '@media(max-width:900px){.rc-meta{min-width:0;width:100%}.rc-in input,.rc-in select,.ev-i select{font-size:16px}.rc-in .rc-n{width:56px}.mt-kv{flex-wrap:wrap}.mt-kv b{min-width:0;width:100%}}';
  document.head.appendChild(s);
}

Mod.recitations = async function (el, circles) {
  recCss();
  const st = pickState('rec', { circle: '', date: '', tab: 'day', matn: '', fm: '' });
  const year = yearObj();
  if (!year) { el.innerHTML = '<div class="card">' + emptyHtml('أضف العام الدراسي الأول', '📅') + '</div>'; return; }
  if (!circles.length) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش حلقات في العام ده', '🕌') + '</div>'; return; }
  if (!circles.some(c => c.id === st.circle)) st.circle = circles[0].id;
  const circle = circles.find(c => c.id === st.circle);
  const [exams, mutun] = await Promise.all([yearExams(year.id), levelMutun(circle.level_id)]);
  const days = fridaysOf(year, exams);
  if (days.indexOf(st.date) < 0) st.date = days[0] || '';
  const tabs = [['day', 'تسميع اليوم'], ['prog', 'متابعة المتون'], ['log', 'سجل التسميع']];
  el.innerHTML = '<div class="tabs">' + tabs.map(t => '<button class="tab ' + (st.tab === t[0] ? 'active' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
    '<div class="card"><div class="card-head"><div class="filters"><select id="rc-c">' + optHtml(circleOpts(circles), st.circle) + '</select>' +
    (st.tab === 'day' && days.length ? '<select id="rc-d">' + optHtml(days.map(d => ({ v: d, t: fmtDate(d) + (exams.some(x => x.exam_date === d) ? ' (اختبار)' : '') })), st.date) + '</select>' : '') +
    '</div><div class="row" id="rc-acts"></div></div><div class="card-body p0" id="rc-body">' + loadingHtml() + '</div></div>';
  el.querySelectorAll('.tab').forEach(t => t.onclick = () => { st.tab = t.dataset.t; Mod.recitations(el, circles); });
  el.querySelector('#rc-c').onchange = e => { st.circle = e.target.value; Mod.recitations(el, circles); };
  const dSel = el.querySelector('#rc-d'); if (dSel) dSel.onchange = e => { st.date = e.target.value; Mod.recitations(el, circles); };
  const body = el.querySelector('#rc-body');
  if (!mutun.length) { body.innerHTML = emptyHtml('مفيش متون متسجّلة لـ«' + levelName(circle.level_id) + '»' + (ME.role === 'admin' ? ' — أضفها من صفحة «المتون والتقييم»' : ' — كلّم الإدارة'), '📜'); return; }
  const studs = await circleStudents(circle.id);
  if (!studs.length) { body.innerHTML = emptyHtml('مفيش طلاب في الحلقة دي', '👥'); return; }
  if (st.tab === 'prog') return Mod._recProg(el, body, circle, studs, mutun);
  if (st.tab === 'log') return Mod._recLog(el, body, circle, circles, studs, mutun, days);
  if (!days.length) { body.innerHTML = emptyHtml('لسه مفيش ولا جمعة في العام ده', '📅'); return; }
  return Mod._recDay(el, body, circle, circles, studs, mutun);
};

/* ── تسميع اليوم: متن واحد × كل طلاب الحلقة ── */
Mod._recDay = async function (el, body, circle, circles, studs, mutun) {
  const st = App.pageState.rec;
  if (!mutun.some(m => m.id === st.matn)) st.matn = mutun[0].id;
  const m = mutun.find(x => x.id === st.matn);
  const ids = studs.map(s => s.id), end = matnEnd(m);
  const [recs, att] = await Promise.all([
    selectAll(() => db.from('recitations').select('*').eq('matn_id', m.id).in('student_id', ids).order('date').order('created_at').order('id')),
    q(db.from('attendance').select('student_id,status').eq('date', st.date).in('student_id', ids))
  ]);
  const rs = groupBy(recs, r => r.student_id);
  const am = {}; att.forEach(a => am[a.student_id] = a.status);
  const cur = {};
  const fresh = sid => { const n = recNext(rs[sid] || [], m); return { kind: 'new', from: n == null ? '' : n, to: '', grade: null, note: '', err: '' }; };
  studs.forEach(s => cur[s.id] = fresh(s.id));
  const filled = sid => { const c = cur[sid]; return !!c.grade || c.to !== '' || !!c.note.trim(); };
  const vIn = v => v === '' || v == null || (typeof v === 'number' && isNaN(v)) ? '' : ar(v);
  function rowHtml(s) {
    const c = cur[s.id], list = rs[s.id] || [], done = recCovered(list), last = list[list.length - 1], a = am[s.id];
    const todays = list.filter(r => r.date === st.date), next = recNext(list, m);
    return '<div class="rc-row' + (c.err ? ' err' : filled(s.id) ? ' dirty' : '') + '" data-id="' + s.id + '">' +
      '<div class="rc-top"><div class="nm">' + esc(s.full_name) + ' <small class="muted">' + esc(s.code || '') + '</small>' + (a ? ' ' + badge(ATT_AR[a], ATT_CLS[a]) : '') + '</div>' +
      '<div class="rc-meta">' + progBar(done, m.total) + '<span>' + ar(done) + '/' + ar(m.total) + '</span>' + (last ? '<span>• آخر: ' + esc(fmtDate(last.date, false)) + ' ' + esc(recRange(last, m)) + '</span>' : '<span>• لسه ما بدأش</span>') + '</div></div>' +
      (todays.length ? '<div class="rc-today">' + todays.map(r => '<span class="rc-done">' + esc(REC_KIND[r.kind] || '') + ' ' + esc(recRange(r, m)) + ' ' + recGrade(r.grade) + (r.note ? ' <small class="muted">' + esc(r.note) + '</small>' : '') + '<button data-del="' + r.id + '" title="حذف">✕</button></span>').join('') + '</div>' : '') +
      '<div class="rc-in"><select data-k="kind">' + optHtml(Object.keys(REC_KIND).map(k => ({ v: k, t: REC_KIND[k] })), c.kind) + '</select>' +
      '<span class="muted small">من</span><input class="rc-n" data-k="from" inputmode="numeric" value="' + vIn(c.from) + '">' +
      '<span class="muted small">إلى</span><input class="rc-n" data-k="to" inputmode="numeric" placeholder="' + vIn(c.from) + '" value="' + vIn(c.to) + '">' +
      Object.keys(REC_GRADE).map(g => '<button class="rc-g ' + g + (c.grade === g ? ' on' : '') + '" data-g="' + g + '">' + REC_GRADE[g][0] + '</button>').join('') +
      '<input data-k="note" placeholder="ملاحظة" style="width:140px" value="' + esc(c.note) + '">' +
      (c.err ? '<span class="q-bad small">' + esc(c.err) + '</span>' : next == null ? '<span class="q-ok small">✓ خلّص المتن</span>' : '') + '</div></div>';
  }
  const pending = () => studs.filter(s => filled(s.id)).length;
  function summary() { const n = pending(), b = el.querySelector('#rc-save'); b.disabled = !n; b.innerHTML = ic('check') + ' حفظ' + (n ? ' (' + ar(n) + ')' : ''); }
  body.innerHTML = '<div class="rc-chips">' + mutun.map(x => '<button class="rc-chip' + (x.id === m.id ? ' on' : '') + '" data-m="' + x.id + '">' + esc(x.name) + ' <small>' + ar(x.total) + ' ' + esc(unitAr(x, false)) + '</small></button>').join('') + '</div>' +
    '<div class="rc-hint">📜 <b>' + esc(m.name) + '</b> — ' + esc(unitAr(m, true)) + ' ' + matnSpan(m) + ' • اكتب «من / إلى» واختار التقدير لكل طالب سمّع، وبعدين «حفظ» • «إلى» فاضية = ' + esc(unitAr(m, false)) + ' واحد</div>' +
    '<div id="rc-rows">' + studs.map(rowHtml).join('') + '</div>';
  el.querySelector('#rc-acts').innerHTML = '<button class="btn btn-outline btn-sm" id="rc-print">' + ic('print') + ' كشف ورقي</button><button class="btn btn-primary btn-sm" id="rc-save">' + ic('check') + ' حفظ</button>';
  const rows = body.querySelector('#rc-rows');
  const redraw = id => { const r = rows.querySelector('[data-id="' + id + '"]'); r.outerHTML = rowHtml(studs.find(x => x.id === id)); summary(); };
  body.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
    if (pending() && !await confirmBox('فيه تسميع لسه ما اتحفظش — تسيبه وتغيّر المتن؟', 'أيوه')) return;
    st.matn = b.dataset.m; Mod.recitations(el, circles);
  });
  rows.addEventListener('click', async e => {
    const g = e.target.closest('[data-g]'), dl = e.target.closest('[data-del]');
    if (g) { const id = g.closest('.rc-row').dataset.id, c = cur[id]; c.grade = c.grade === g.dataset.g ? null : g.dataset.g; c.err = ''; redraw(id); return; }
    if (dl) {
      if (!await confirmBox('حذف التسميع ده؟', 'حذف', true)) return;
      try { const r = await q(db.from('recitations').delete().eq('id', dl.dataset.del).select('id')); if (!r.length) throw new Error('ما اتحذفش — راجع صلاحيتك'); toast('اتحذف', 'ok'); Mod.recitations(el, circles); } catch (x) { toast(x.message, 'err'); }
    }
  });
  rows.addEventListener('input', e => {
    const k = e.target.dataset.k; if (!k || k === 'kind') return;
    const r = e.target.closest('.rc-row'), c = cur[r.dataset.id];
    if (k === 'note') c.note = e.target.value;
    else { const v = num(e.target.value); c[k] = v == null ? '' : isNaN(v) ? NaN : v; if (k === 'from') { const t = r.querySelector('[data-k="to"]'); if (t) t.placeholder = vIn(isNaN(c.from) ? '' : c.from); } }
    c.err = ''; r.classList.remove('err'); r.classList.toggle('dirty', filled(r.dataset.id)); summary();
  });
  rows.addEventListener('change', e => {
    if (e.target.dataset.k !== 'kind') return;
    const id = e.target.closest('.rc-row').dataset.id, c = cur[id];
    c.kind = e.target.value;
    if (c.kind === 'new') { const n = recNext(rs[id] || [], m); c.from = n == null ? '' : n; c.to = ''; } else { c.from = ''; c.to = ''; }
    redraw(id);
  });
  el.querySelector('#rc-print').onclick = () => Mod.printRoster({ circle, date: st.date, matn: m, studs, recs: rs });
  el.querySelector('#rc-save').onclick = async () => {
    const out = []; let bad = 0;
    studs.forEach(s => {
      const c = cur[s.id]; if (!filled(s.id)) return;
      const f = c.from, t = c.to === '' ? c.from : c.to;
      c.err = '';
      if (!c.grade) c.err = 'اختار التقدير';
      else if (f === '' || isNaN(f) || isNaN(t) || !Number.isInteger(f) || !Number.isInteger(t)) c.err = 'اكتب «من» و«إلى» أرقام صحيحة';
      else if (f < m.start_no || t > end) c.err = 'المقطع لازم بين ' + ar(m.start_no) + ' و ' + ar(end);
      else if (t < f) c.err = '«إلى» لازم أكبر من «من»';
      if (c.err) { bad++; return; }
      out.push({ student_id: s.id, matn_id: m.id, circle_id: circle.id, date: st.date, kind: c.kind, from_no: f, to_no: t, grade: c.grade, note: c.note.trim() || null });
    });
    if (bad) { rows.innerHTML = studs.map(rowHtml).join(''); summary(); toast('راجع الصفوف اللي باللون الأحمر (' + ar(bad) + ')', 'err'); return; }
    if (!out.length) return;
    const btn = el.querySelector('#rc-save'); btn.disabled = true; btn.innerHTML = '⏳ جاري الحفظ…';
    try {
      const r = await q(db.from('recitations').insert(out).select('id'));
      if (!r || r.length !== out.length) throw new Error('اتحفظ ' + ar(r ? r.length : 0) + ' من ' + ar(out.length) + ' بس');
      toast('اتحفظ تسميع ' + ar(out.length) + ' طالب ✓', 'ok');
      Mod.recitations(el, circles);
    } catch (x) { toast(x.message, 'err'); summary(); }
  };
  summary();
};

/* ── متابعة المتون: نسبة الحفظ لكل طالب في كل متن ── */
Mod._recProg = async function (el, body, circle, studs, mutun) {
  const ids = studs.map(s => s.id);
  const recs = await selectAll(() => db.from('recitations').select('id,student_id,matn_id,from_no,to_no,grade,kind,date').in('student_id', ids).in('matn_id', mutun.map(m => m.id)).order('date').order('id'));
  const g = groupBy(recs, r => r.student_id + '|' + r.matn_id);
  const cov = (s, m) => recCovered(g[s.id + '|' + m.id] || []);
  const lastOf = s => { let d = ''; mutun.forEach(m => (g[s.id + '|' + m.id] || []).forEach(r => { if (r.date > d) d = r.date; })); return d; };
  const avg = {}; mutun.forEach(m => { let t = 0; studs.forEach(s => t += cov(s, m)); avg[m.id] = t / studs.length; });
  body.innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الطالب</th>' + mutun.map(m => '<th class="num">' + esc(m.name) + '<div class="muted small">' + ar(m.total) + ' ' + esc(unitAr(m, false)) + '</div></th>').join('') + '<th class="num">آخر تسميع</th></tr></thead><tbody>' +
    studs.map(s => {
      const ld = lastOf(s);
      return '<tr><td style="white-space:nowrap"><a href="#" data-card="' + s.id + '">' + esc(s.full_name) + '</a></td>' +
        mutun.map(m => { const d = cov(s, m); return '<td class="rc-pt">' + progBar(d, m.total) + '<div class="small muted">' + ar(d) + '/' + ar(m.total) + '</div></td>'; }).join('') +
        '<td class="num small">' + (ld ? esc(fmtDate(ld, false)) : '—') + '</td></tr>';
    }).join('') +
    '<tr style="background:#f3f8f5;font-weight:700"><td>متوسط الحلقة</td>' + mutun.map(m => '<td class="rc-pt">' + progBar(avg[m.id], m.total) + '<div class="small">' + fmtNum(avg[m.id] * 100 / m.total) + '٪</div></td>').join('') + '<td></td></tr></tbody></table></div>' +
    '<p class="muted small" style="padding:10px 14px">المحسوب = اللي اتسمّع بتقدير «مقبول» أو أعلى (حفظ جديد أو مراجعة) — «يُعاد» مش محسوب.</p>';
  body.onclick = e => { const b = e.target.closest('[data-card]'); if (b) { e.preventDefault(); Mod.studentCard(b.dataset.card); } };
  el.querySelector('#rc-acts').innerHTML = '<button class="btn btn-outline btn-sm" id="rc-csv">' + ic('download') + ' تصدير Excel</button>';
  el.querySelector('#rc-csv').onclick = () => {
    const head = ['الطالب', 'الكود'].concat(mutun.map(m => m.name + ' (' + m.total + ')'), ['آخر تسميع']);
    downloadCSV('متابعة المتون - ' + circle.name + '.csv', [head].concat(studs.map(s => [s.full_name, s.code || ''].concat(mutun.map(m => cov(s, m)), [lastOf(s)]))));
  };
};

/* ── سجل التسميع (تعديل وحذف) ── */
Mod._recLog = async function (el, body, circle, circles, studs, mutun, days) {
  const st = App.pageState.rec;
  const ids = studs.map(s => s.id);
  const all = await q(db.from('recitations').select('*,mutun(name,unit,start_no,total)').in('student_id', ids).order('date', { ascending: false }).order('created_at', { ascending: false }).limit(600));
  const sm = {}; studs.forEach(s => sm[s.id] = s);
  const mm = {}; mutun.forEach(m => mm[m.id] = m);
  const mine = circles.map(c => c.id);
  const canEdit = r => ME.role === 'admin' || mine.indexOf(r.circle_id) >= 0;
  if (st.fm && !mm[st.fm]) st.fm = '';
  el.querySelector('#rc-acts').innerHTML = '<select id="rc-fm">' + optHtml([{ v: '', t: 'كل المتون' }].concat(mutun.map(m => ({ v: m.id, t: m.name }))), st.fm) + '</select>';
  const draw = () => {
    const list = all.filter(r => !st.fm || r.matn_id === st.fm);
    body.innerHTML = tableHtml([
      { h: 'التاريخ', f: r => '<span style="white-space:nowrap">' + esc(fmtDate(r.date)) + '</span>' },
      { h: 'الطالب', f: r => esc(sm[r.student_id] ? sm[r.student_id].full_name : '—') },
      { h: 'المتن', f: r => esc(r.mutun ? r.mutun.name : '—') },
      { h: 'النوع', f: r => badge(REC_KIND[r.kind] || r.kind, r.kind === 'new' ? 'bg-green' : 'bg-blue') },
      { h: 'المقطع', cls: 'num', f: r => '<b>' + esc(recRange(r, r.mutun)) + '</b>' },
      { h: 'التقدير', cls: 'num', f: r => recGrade(r.grade) },
      { h: 'ملاحظة', f: r => esc(r.note || '') },
      { h: '', cls: 'acts', f: r => canEdit(r) ? (mm[r.matn_id] ? '<button class="icon-btn" data-ed="' + r.id + '" title="تعديل">' + ic('edit') + '</button>' : '') + '<button class="icon-btn" data-del="' + r.id + '" title="حذف">' + ic('trash') + '</button>' : '' }
    ], list, { empty: 'لسه مفيش تسميع متسجّل', emptyIcon: '📜' }) + (all.length >= 600 ? '<p class="muted small" style="padding:10px 14px">بيظهر آخر ٦٠٠ تسميع بس</p>' : '');
  };
  draw();
  el.querySelector('#rc-fm').onchange = e => { st.fm = e.target.value; draw(); };
  function form(r) {
    const s = sm[r.student_id];
    const dayList = days.indexOf(r.date) >= 0 ? days : [r.date].concat(days);
    formModal({
      title: 'تعديل التسميع — ' + (s ? s.full_name : ''),
      fields: [
        { k: 'matn_id', l: 'المتن', t: 'select', o: mutun.map(m => ({ v: m.id, t: m.name + ' (' + unitAr(m, true) + ' ' + m.start_no + '–' + matnEnd(m) + ')' })), v: r.matn_id, req: true, full: true },
        { k: 'date', l: 'اليوم', t: 'select', o: dayList.map(d => ({ v: d, t: fmtDate(d) })), v: r.date, req: true },
        { k: 'kind', l: 'النوع', t: 'select', o: Object.keys(REC_KIND).map(k => ({ v: k, t: REC_KIND[k] })), v: r.kind, req: true },
        { k: 'from_no', l: 'من', t: 'number', v: r.from_no, req: true },
        { k: 'to_no', l: 'إلى', t: 'number', v: r.to_no, req: true },
        { k: 'grade', l: 'التقدير', t: 'select', o: Object.keys(REC_GRADE).map(k => ({ v: k, t: REC_GRADE[k][0] })), v: r.grade, req: true },
        { k: 'note', l: 'ملاحظة', v: r.note || '', full: true }
      ],
      onSubmit: async v => {
        const m = mm[v.matn_id];
        if (!Number.isInteger(v.from_no) || !Number.isInteger(v.to_no)) throw new Error('«من» و«إلى» لازم أرقام صحيحة');
        if (v.from_no < m.start_no || v.to_no > matnEnd(m)) throw new Error('المقطع لازم بين ' + ar(m.start_no) + ' و ' + ar(matnEnd(m)));
        if (v.to_no < v.from_no) throw new Error('«إلى» لازم أكبر من «من»');
        const res = await q(db.from('recitations').update({ matn_id: v.matn_id, date: v.date, kind: v.kind, from_no: v.from_no, to_no: v.to_no, grade: v.grade, note: v.note || null }).eq('id', r.id).select('id'));
        if (!res || !res.length) throw new Error('ما اتحفظش — راجع صلاحيتك');
        toast('اتعدّل ✓', 'ok'); Mod.recitations(el, circles);
      }
    });
  }
  body.onclick = async e => {
    const ed = e.target.closest('[data-ed]'), dl = e.target.closest('[data-del]');
    if (ed) form(all.find(r => r.id === ed.dataset.ed));
    if (dl && await confirmBox('حذف التسميع ده؟', 'حذف', true)) {
      try { const r = await q(db.from('recitations').delete().eq('id', dl.dataset.del).select('id')); if (!r.length) throw new Error('ما اتحذفش — راجع صلاحيتك'); toast('اتحذف', 'ok'); Mod.recitations(el, circles); } catch (x) { toast(x.message, 'err'); }
    }
  };
};

/* ── كشف ورقي للجمعة (حضور + تسميع) ── */
Mod.printRoster = function (o) {
  const w = window.open('', '_blank');
  if (!w) { toast('المتصفح منع النافذة — اسمح بالنوافذ المنبثقة', 'err'); return; }
  const m = o.matn, crit = o.crit || [];
  const head = '<tr><th style="width:26px">م</th><th>الطالب</th><th style="width:44px">الحضور</th><th style="width:48px">من</th><th style="width:48px">إلى</th><th style="width:64px">التقدير</th>' +
    crit.map(k => '<th style="width:52px">' + esc(k.name) + '<br><small>من ' + ar(k.max_score) + '</small></th>').join('') + '<th>ملاحظات</th></tr>';
  const body = o.studs.map((s, i) => { const n = recNext((o.recs || {})[s.id] || [], m); return '<tr><td>' + ar(i + 1) + '</td><td class="nm">' + esc(s.full_name) + '</td><td></td><td class="sg">' + (n == null ? '✓' : ar(n)) + '</td><td></td><td></td>' + crit.map(() => '<td></td>').join('') + '<td></td></tr>'; }).join('');
  w.document.write('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف الجمعة — ' + esc(o.circle.name) + '</title><style>' +
    '@page{size:A4 landscape;margin:9mm}body{font-family:Tahoma,Arial;margin:0;color:#0f2318}h2{margin:0 0 4px;font-size:17px}.sub{font-size:12px;color:#444;margin-bottom:8px}' +
    'table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #555;padding:6px 4px;text-align:center}th{background:#e9f2ec}td.nm{text-align:right;white-space:nowrap;font-weight:bold}td.sg{color:#999}' +
    '.lg{margin-top:8px;font-size:11px;color:#333}.sig{margin-top:14px;font-size:12px}' +
    '</style></head><body><h2>أكاديمية التوحيد العلمية — كشف الجمعة</h2>' +
    '<div class="sub"><b>' + esc(o.circle.name) + '</b> • ' + esc(levelName(o.circle.level_id)) + ' • ' + esc(fmtDate(o.date)) + ' • المتن: <b>' + esc(m.name) + '</b> (' + esc(unitAr(m, true)) + ' ' + matnSpan(m) + ')</div>' +
    '<table><thead>' + head + '</thead><tbody>' + body + '</tbody></table>' +
    '<div class="lg">الحضور: ح حاضر • ت متأخر • غ غائب • ع بعذر &nbsp;|&nbsp; التقدير: ممتاز • جيد جدًا • جيد • مقبول • يُعاد &nbsp;|&nbsp; الرقم الرمادي في «من» = المقترح (بعد آخر حفظ)</div>' +
    '<div class="sig">توقيع المعلم: ..............................</div>' +
    '<script>setTimeout(function(){print()},300)<\/script></body></html>');
  w.document.close();
};

/* ═════════════════ المتون (المدير) ═════════════════ */
Mod.mutunAdmin = async function (el) {
  recCss();
  const st = pickState('mta', { level: '' });
  if (!REF.levels.length) { el.innerHTML = '<div class="card">' + emptyHtml('أضف المستويات الأول', '📚') + '</div>'; return; }
  if (!REF.levels.some(l => l.id === st.level)) st.level = REF.levels[0].id;
  const [mutun, books] = await Promise.all([
    levelMutun(st.level, true),
    q(db.from('books').select('id,title,subject_id').eq('level_id', st.level).order('ord').order('title'))
  ]);
  const bookOf = id => books.find(b => b.id === id);
  el.innerHTML = '<div class="tabs">' + REF.levels.map(l => '<button class="tab ' + (l.id === st.level ? 'active' : '') + '" data-l="' + l.id + '">' + esc(l.name) + '</button>').join('') + '</div>' +
    '<div class="card"><div class="card-head"><h3>' + ic('file') + ' متون ' + esc(levelName(st.level)) + '</h3><button class="btn btn-primary btn-sm" id="mt-add">' + ic('plus') + ' متن جديد</button></div><div class="card-body p0" id="mt-l">' +
    tableHtml([
      { h: 'المتن', f: m => '<b>' + esc(m.name) + '</b>' + (m.author ? '<div class="muted small">' + esc(m.author) + '</div>' : '') + (m.notes ? '<div class="muted small">' + esc(m.notes) + '</div>' : '') },
      { h: 'التقسيم', cls: 'num', f: m => '<b>' + ar(m.total) + '</b> ' + esc(unitAr(m, false)) + '<div class="muted small">' + matnSpan(m) + '</div>' },
      { h: 'المادة', f: m => m.subject_id ? badge(subjName(m.subject_id), 'bg-blue') : '—' },
      { h: 'الكتاب في المكتبة', f: m => { const b = bookOf(m.book_id); return b ? esc(b.title) : '—'; } },
      { h: 'الحالة', f: m => m.is_active ? badge('مفعّل', 'bg-green') : badge('موقوف', 'bg-gray') },
      { h: '', cls: 'acts', f: m => '<button class="icon-btn" data-ed="' + m.id + '" title="تعديل">' + ic('edit') + '</button><button class="icon-btn" data-del="' + m.id + '" title="حذف">' + ic('trash') + '</button>' }
    ], mutun, { empty: 'مفيش متون للمستوى ده', emptyIcon: '📜' }) +
    '<p class="muted small" style="padding:10px 14px">التقسيم = اللي المعلم بيسجّل بيه التسميع (أبيات / أحاديث / صفحات…). للصفحات: الترقيم هو رقم الصفحة في الكتيّب.</p></div></div>';
  el.querySelectorAll('[data-l]').forEach(t => t.onclick = () => { st.level = t.dataset.l; Mod.mutunAdmin(el); });
  const reload = () => Mod.mutunAdmin(el);
  function matnForm(m) {
    formModal({
      title: m ? 'تعديل المتن' : 'متن جديد — ' + levelName(st.level),
      fields: [
        { k: 'name', l: 'اسم المتن', v: m && m.name, req: true, full: true },
        { k: 'author', l: 'المؤلف', v: m && m.author },
        { k: 'unit', l: 'التسميع بـ', t: 'select', o: Object.keys(MATN_UNIT).map(k => ({ v: k, t: MATN_UNIT[k][1] })), v: m ? m.unit : 'verse', req: true },
        { k: 'total', l: 'العدد الكلي', t: 'number', v: m ? m.total : '', req: true, hint: 'عدد الأبيات / الأحاديث / الصفحات' },
        { k: 'start_no', l: 'يبدأ من رقم', t: 'number', v: m ? m.start_no : 1, req: true, hint: 'للصفحات: رقم أول صفحة في الكتيّب' },
        { k: 'subject_id', l: 'المادة', t: 'select', o: [{ v: '', t: '— من غير مادة —' }].concat(levelSubjects(st.level, true).map(s => ({ v: s.id, t: s.name }))), v: m ? m.subject_id || '' : '' },
        { k: 'book_id', l: 'الكتاب في المكتبة', t: 'select', o: [{ v: '', t: '— مفيش —' }].concat(books.map(b => ({ v: b.id, t: b.title }))), v: m ? m.book_id || '' : '' },
        { k: 'ord', l: 'الترتيب', t: 'number', v: m ? m.ord : mutun.length + 1 },
        { k: 'is_active', l: 'مفعّل (يظهر للمعلمين)', t: 'check', v: m ? m.is_active : true },
        { k: 'notes', l: 'ملاحظات', t: 'textarea', v: m && m.notes, full: true }
      ],
      onSubmit: async v => {
        if (!Number.isInteger(v.total) || v.total < 1 || v.total > 10000) throw new Error('العدد الكلي رقم صحيح من ١ لـ ١٠٠٠٠');
        if (!Number.isInteger(v.start_no) || v.start_no < 1 || v.start_no > 10000) throw new Error('«يبدأ من» رقم صحيح من ١');
        const row = { level_id: st.level, name: v.name, author: v.author || null, unit: v.unit, total: v.total, start_no: v.start_no, subject_id: v.subject_id || null, book_id: v.book_id || null, ord: Number.isInteger(v.ord) ? v.ord : 0, is_active: v.is_active, notes: v.notes || null };
        const res = m ? await q(db.from('mutun').update(row).eq('id', m.id).select('id')) : await q(db.from('mutun').insert(row).select('id'));
        if (!res || !res.length) throw new Error('ما اتحفظش — راجع صلاحيتك');
        toast('اتحفظ المتن ✓', 'ok'); reload();
      }
    });
  }
  async function del(table, id, label, inUse) {
    if (!await confirmBox('حذف «' + esc(label) + '»؟', 'حذف', true)) return;
    try { const r = await q(db.from(table).delete().eq('id', id).select('id')); if (!r.length) throw new Error('ما اتحذفش'); toast('اتحذف', 'ok'); reload(); }
    catch (x) { toast(/مرتبط/.test(x.message) ? inUse : x.message, 'err'); }
  }
  el.querySelector('#mt-add').onclick = () => matnForm(null);
  el.querySelector('#mt-l').onclick = e => {
    const ed = e.target.closest('[data-ed]'), dl = e.target.closest('[data-del]');
    if (ed) matnForm(mutun.find(m => m.id === ed.dataset.ed));
    if (dl) { const m = mutun.find(x => x.id === dl.dataset.del); del('mutun', m.id, m.name, 'المتن ده عليه تسميع متسجّل — أوقفه (شيل علامة «مفعّل») بدل الحذف'); }
  };
};

/* ── المتون في ملف الطالب ── */
Mod._cardMutun = async function (sid, year) {
  try {
    const enr = year ? await q(db.from('enrollments').select('level_id').eq('student_id', sid).eq('year_id', year.id)) : [];
    const lvl = enr[0] && enr[0].level_id;
    const [mutun, recs] = await Promise.all([
      lvl ? levelMutun(lvl) : [],
      q(db.from('recitations').select('matn_id,from_no,to_no,grade,kind,date').eq('student_id', sid).order('date').order('created_at'))
    ]);
    const g = groupBy(recs, r => r.matn_id);
    let h = '<h4 style="color:var(--forest)" class="mt">تسميع المتون</h4>';
    h += mutun.length ? mutun.map(m => {
      const list = g[m.id] || [], d = recCovered(list), last = list[list.length - 1];
      return '<div class="mt-kv"><b>' + esc(m.name) + '</b>' + progBar(d, m.total) + '<span class="small">' + ar(d) + '/' + ar(m.total) + ' ' + esc(unitAr(m, false)) + '</span>' +
        (last ? '<span class="small muted">آخر: ' + esc(fmtDate(last.date, false)) + ' ' + esc(recRange(last, m)) + ' ' + recGrade(last.grade) + '</span>' : '<span class="small muted">لسه ما بدأش</span>') + '</div>';
    }).join('') : emptyHtml('مفيش متون لمستوى الطالب', '📜');
    return h;
  } catch (e) { console.warn('cardMutun', e); return ''; }
};

/* ═════════════════ طلاب الحلقات (المدير والمشرف): إضافة بالاسم ثلاثي والهاتف • نقل • حذف ═════════════════ */
function nameWords(n) { return String(n || '').trim().split(/\s+/).filter(Boolean).length; }
function cleanPhone(p) { return en(p || '').replace(/\D/g, ''); }
Mod.quickAddStudent = function (circles, curId, done) {
  const act = circles.filter(c => c.is_active !== false);
  if (!act.length) { toast('مفيش حلقات — أضف حلقة الأول', 'err'); return; }
  formModal({
    title: 'إضافة طالب جديد',
    intro: '<p class="muted mb">الاسم ثلاثي ورقم الهاتف بس — الكود وكلمة المرور بيطلعوا لوحدهم.</p>',
    fields: [
      { k: 'name', l: 'اسم الطالب ثلاثي', req: true, full: true, ph: 'مثال: عمر خالد محمود' },
      { k: 'phone', l: 'رقم الهاتف', t: 'tel', req: true, full: true, ph: '01xxxxxxxxx' },
      { k: 'circle', l: 'الحلقة', t: 'select', o: circleOpts(act), v: act.some(c => c.id === curId) ? curId : act[0].id, req: true, full: true }
    ],
    onSubmit: async v => {
      const name = v.name.replace(/\s+/g, ' ').trim();
      if (nameWords(name) < 3) throw new Error('اكتب اسم الطالب ثلاثي (٣ أسماء على الأقل)');
      const ph = cleanPhone(v.phone);
      if (ph.length < 10 || ph.length > 15) throw new Error('رقم الهاتف غير صحيح — مثال: 01001234567');
      const c = act.find(x => x.id === v.circle); if (!c) throw new Error('اختار الحلقة');
      const dup = await q(db.from('users').select('username').eq('role', 'student').eq('full_name', name).limit(3)).catch(() => []);
      if (dup.length && !await confirmBox('فيه طالب مسجّل بنفس الاسم (' + esc(dup.map(loginOf).join('، ')) + ') — تضيفه برضه؟', 'أيوه أضفه')) return false;
      const r = await rpc('add_student', { p_name: name, p_section: c.section_id, p_level: c.level_id, p_circle: c.id, p_data: { phone: ph } });
      if (done) done(c.id);
      showCreds({ title: 'اتضاف الطالب ✓', name: r.full_name, login: r.code, password: r.password, phone: ph, note: 'الطالب يدخل من زرار «طالب» بالكود ده • ' + c.name });
    }
  });
};
Mod.manageStudents = async function (el, circles) {
  const st = pickState('mgs', { circle: '', q: '' });
  const act = circles.filter(c => c.is_active !== false);
  if (!yearObj()) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش عام دراسي متسجّل لسه', '📅') + '</div>'; return; }
  if (!act.length) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش حلقات في العام ده', '🕌') + '</div>'; return; }
  if (!act.some(c => c.id === st.circle)) st.circle = act[0].id;
  const circle = act.find(c => c.id === st.circle);
  const reload = () => Mod.manageStudents(el, circles);
  el.innerHTML = '<div class="card"><div class="card-head"><div class="filters"><select id="mg-c">' + optHtml(circleOpts(act), st.circle) + '</select>' +
    '<div class="search"><input id="mg-q" placeholder="بحث بالاسم أو الكود…" value="' + esc(st.q) + '">' + ic('search') + '</div></div>' +
    '<div class="row"><button class="btn btn-primary btn-sm" id="mg-add">' + ic('plus') + ' إضافة طالب</button></div></div>' +
    '<div class="row" style="padding:8px 14px;border-bottom:1px solid var(--border)"><label class="chk"><input type="checkbox" id="mg-all"> تحديد الكل</label><span class="muted small" id="mg-n"></span><span class="grow"></span>' +
    '<button class="btn btn-xs btn-outline" id="mg-mvs" disabled>' + ic('move') + ' نقل المحددين</button></div>' +
    '<div class="card-body p0" id="mg-l">' + loadingHtml() + '</div></div>' +
    '<p class="muted small">💡 النقل لحلقة من مستوى تاني بينقل الطالب للمستوى ده • الطالب اللي ليه حضور أو درجات: ' + (ME.role === 'admin' ? 'الحذف النهائي بيمسح سجلاته — الأفضل «منسحب»' : 'بيتسجّل «منسحب» بدل الحذف') + '.</p>';
  el.querySelector('#mg-c').onchange = e => { st.circle = e.target.value; reload(); };
  el.querySelector('#mg-add').onclick = () => Mod.quickAddStudent(act, st.circle, cid => { st.circle = cid; reload(); });
  const studs = await circleStudents(circle.id);
  const list = el.querySelector('#mg-l');
  const sel = new Set();
  function draw() {
    const shown = studs.filter(s => matches(s.full_name + ' ' + (s.code || '') + ' ' + (s.phone || ''), st.q));
    el.querySelector('#mg-n').textContent = ar(studs.length) + ' طالب' + (sel.size ? ' • محدد ' + ar(sel.size) : '');
    el.querySelector('#mg-mvs').disabled = !sel.size;
    el.querySelector('#mg-all').checked = shown.length > 0 && shown.every(s => sel.has(s.id));
    list.innerHTML = shown.length ? shown.map(s => '<div class="stu-row"><input type="checkbox" data-sel="' + s.id + '"' + (sel.has(s.id) ? ' checked' : '') + '>' +
      '<div class="nm"><b>' + esc(s.full_name) + '</b><span class="muted small">' + esc(s.code || '') + (s.phone ? ' • <span dir="ltr">' + esc(s.phone) + '</span>' : '') + (s.active ? '' : ' • ' + badge('موقوف الدخول', 'bg-red')) + '</span></div>' +
      '<div class="acts"><button class="icon-btn" data-card="' + s.id + '" title="الملف">' + ic('eye') + '</button><button class="btn btn-xs btn-outline" data-mv="' + s.id + '">' + ic('move') + ' نقل</button><button class="btn btn-xs btn-danger" data-del="' + s.id + '">' + ic('trash') + ' حذف</button></div></div>').join('')
      : emptyHtml(studs.length ? 'مفيش نتايج للبحث' : 'لسه مفيش طلاب في الحلقة دي — دوس «إضافة طالب»', '👥');
  }
  draw();
  el.querySelector('#mg-q').oninput = debounce(e => { st.q = el.querySelector('#mg-q').value; draw(); }, 200);
  el.querySelector('#mg-all').onchange = e => { studs.filter(s => matches(s.full_name + ' ' + (s.code || '') + ' ' + (s.phone || ''), st.q)).forEach(s => e.target.checked ? sel.add(s.id) : sel.delete(s.id)); draw(); };
  function moveDlg(ids) {
    const targets = act.filter(c => c.id !== circle.id && c.section_id === circle.section_id);
    if (!targets.length) return toast('مفيش حلقة تانية في نفس القسم', 'err');
    const names = studs.filter(s => ids.indexOf(s.id) >= 0).map(s => s.full_name);
    formModal({
      title: ids.length > 1 ? 'نقل ' + ar(ids.length) + ' طالب' : 'نقل ' + names[0],
      intro: '<p class="muted mb">من «' + esc(circle.name) + '» (' + esc(levelName(circle.level_id)) + ')</p>',
      fields: [{ k: 'to', l: 'للحلقة', t: 'select', o: targets.map(c => ({ v: c.id, t: c.name + ' — ' + levelName(c.level_id) })), req: true, full: true }],
      onSubmit: async v => {
        const to = targets.find(c => c.id === v.to);
        if (to.level_id !== circle.level_id && !await confirmBox('الحلقة دي من «' + esc(levelName(to.level_id)) + '» — الطالب هيتنقل للمستوى ده. موافق؟', 'نقل')) return false;
        const n = await rpc('enroll_set_circle', { p_students: ids, p_circle: to.id });
        toast('اتنقل ' + ar(n) + ' طالب لـ«' + to.name + '» ✓', 'ok'); sel.clear(); reload();
      }
    });
  }
  el.querySelector('#mg-mvs').onclick = () => moveDlg(Array.from(sel));
  list.onclick = async e => {
    const cb = e.target.closest('[data-sel]');
    if (cb) { cb.checked ? sel.add(cb.dataset.sel) : sel.delete(cb.dataset.sel); draw(); return; }
    const b = e.target.closest('button'); if (!b) return;
    const s = studs.find(x => x.id === (b.dataset.card || b.dataset.mv || b.dataset.del)); if (!s) return;
    if (b.dataset.card) return Mod.studentCard(s.id);
    if (b.dataset.mv) return moveDlg([s.id]);
    if (b.dataset.del) {
      if (!await confirmBox('حذف الطالب «' + esc(s.full_name) + '» (' + esc(s.code || '') + ')؟', 'حذف', true)) return;
      try { await rpc('admin_delete_user', { p_user: s.id, p_force: false }); toast('اتحذف ✓', 'ok'); reload(); }
      catch (er) {
        if (!/سجلات/.test(er.message)) return toast(er.message, 'err');
        if (ME.role === 'admin') {
          if (!await confirmBox('⚠️ الطالب ده ليه سجلات (حضور/درجات/تسميع).<br><b>الحذف النهائي هيمسحها كلها.</b> الأفضل تخلّيه «منسحب». تكمّل الحذف النهائي؟', 'حذف نهائي', true)) return;
          try { await rpc('admin_delete_user', { p_user: s.id, p_force: true }); toast('اتحذف نهائياً', 'ok'); reload(); } catch (x) { toast(x.message, 'err'); }
        } else {
          if (!await confirmBox('الطالب ده ليه سجلات (حضور/درجات/تسميع) فمش هينفع يتحذف.<br>نسجّله <b>منسحب</b>؟ (بيختفي من الحلقة وسجلاته بتفضل محفوظة)', 'تسجيله منسحب')) return;
          try { await rpc('student_update', { p_student: s.id, p_data: { status: 'withdrawn' } }); toast('اتسجّل منسحب ✓', 'ok'); reload(); } catch (x) { toast(x.message, 'err'); }
        }
      }
    }
  };
};

/* ═════════════════ أولياء الأمور (المعلم — الحلقات اللي فيها أولياء أمور بس) ═════════════════ */
Mod.parentsPage = async function (el, circles) {
  const pc = circles.filter(c => c.has_parents);
  if (!pc.length) { el.innerHTML = '<div class="card">' + emptyHtml('الحلقات بتاعتك مالهاش أولياء أمور (الطلاب كبار)', '👨‍👦') + '</div>'; return; }
  const st = pickState('tpar', { circle: '' });
  if (!pc.some(c => c.id === st.circle)) st.circle = pc[0].id;
  const c = pc.find(x => x.id === st.circle);
  el.innerHTML = '<div class="card"><div class="card-head"><div class="filters"><select id="tp-c">' + optHtml(circleOpts(pc), st.circle) + '</select></div>' +
    '<div class="row"><button class="btn btn-primary btn-sm" id="tp-ann">' + ic('megaphone') + ' إعلان لأولياء أمور الحلقة</button></div></div><div class="card-body p0" id="tp-l">' + loadingHtml() + '</div></div>' +
    '<p class="muted small">💡 حسابات أولياء الأمور بتتعمل من الإدارة • لو ولي الأمر ليه حساب تقدر تراسله من هنا — وإلا كلّمه تليفون أو واتساب.</p>';
  el.querySelector('#tp-c').onchange = e => { st.circle = e.target.value; Mod.parentsPage(el, circles); };
  el.querySelector('#tp-ann').onclick = () => formModal({
    title: 'إعلان لأولياء أمور ' + c.name,
    fields: [{ k: 'title', l: 'العنوان', req: true, full: true }, { k: 'body', l: 'النص', t: 'textarea', req: true, full: true },
      { k: 'aud', l: 'موجّه لـ', t: 'select', o: [{ v: 'parents', t: 'أولياء الأمور' }, { v: 'students_parents', t: 'الطلاب وأولياء الأمور' }], v: 'parents' }],
    onSubmit: async v => { await rpc('announcement_post', { p_title: v.title, p_body: v.body, p_audience: v.aud, p_circle: c.id }); toast('اتنشر الإعلان ✓', 'ok'); }
  });
  const studs = await circleStudents(c.id);
  const list = el.querySelector('#tp-l');
  if (!studs.length) { list.innerHTML = emptyHtml('مفيش طلاب في الحلقة دي', '👥'); return; }
  const ids = studs.map(s => s.id);
  const [info, links] = await Promise.all([
    q(db.from('students').select('id,father_phone,mother_phone').in('id', ids)),
    q(db.from('parent_students').select('parent_id,student_id').in('student_id', ids))
  ]);
  const pids = uniq(links.map(l => l.parent_id));
  const parents = pids.length ? await q(db.from('users').select('id,full_name,phone,username').in('id', pids)) : [];
  const im = {}; info.forEach(i => im[i.id] = i);
  const pm = {}; parents.forEach(p => pm[p.id] = p);
  const lm = {}; links.forEach(l => lm[l.student_id] = pm[l.parent_id]);
  const phoneOf = s => { const i = im[s.id] || {}, p = lm[s.id]; return i.father_phone || i.mother_phone || (p && p.phone) || s.phone || ''; };
  list.innerHTML = studs.map(s => {
    const p = lm[s.id], ph = phoneOf(s), i = im[s.id] || {};
    return '<div class="stu-row par-row"><div class="nm"><b>' + esc(s.full_name) + '</b><span class="muted small">' +
      (p ? 'ولي الأمر: ' + esc(p.full_name) + ' (' + esc(loginOf(p)) + ')' : 'لسه مالوش حساب ولي أمر') +
      (i.father_phone ? ' • الأب: <span class="ph">' + esc(i.father_phone) + '</span>' : '') + (i.mother_phone ? ' • الأم: <span class="ph">' + esc(i.mother_phone) + '</span>' : '') +
      (!i.father_phone && !i.mother_phone && ph ? ' • <span class="ph">' + esc(ph) + '</span>' : '') + '</span></div><div class="acts">' +
      (ph ? '<a class="icon-btn" href="tel:' + esc(cleanPhone(ph)) + '" title="اتصال">📞</a><a class="btn btn-xs btn-outline" target="_blank" rel="noopener" href="' + esc(waLink(ph, 'السلام عليكم ورحمة الله\nبخصوص الطالب ' + s.full_name + ' — ' + c.name)) + '">' + ic('whatsapp') + ' واتساب</a>' : '') +
      (p ? '<button class="btn btn-xs btn-primary" data-msg="' + p.id + '">' + ic('mail') + ' رسالة</button>' : '') + '</div></div>';
  }).join('');
  list.onclick = e => {
    const m = e.target.closest('[data-msg]'); if (!m) return;
    const p = pm[m.dataset.msg]; App.pageState.msg = { peer: p.id, peerName: p.full_name, peerRole: 'parent' }; location.hash = 'messages';
  };
};

/* ═════════════════ مواعيد الاختبارات (ميلادي + هجري) — لكل الأدوار ═════════════════ */
function schCss() {
  if (document.getElementById('sch-css')) return;
  const s = document.createElement('style'); s.id = 'sch-css';
  s.textContent =
    '.sch-item{display:flex;align-items:center;gap:12px;padding:12px 14px;border-bottom:1px solid #eef3ef}.sch-item:last-child{border-bottom:none}' +
    '.sch-item.next{background:linear-gradient(90deg,rgba(200,146,10,.07),transparent)}' +
    '.sch-day{flex-shrink:0;width:58px;text-align:center;border-radius:12px;background:var(--pale);border:1px solid var(--border);padding:6px 0;line-height:1.2}' +
    '.sch-day b{display:block;font-size:1.35rem;color:var(--forest)}.sch-day span{font-size:.72rem;color:var(--mid);font-weight:700}' +
    '.sch-item.next .sch-day{background:var(--gold-pale);border-color:var(--gold)}.sch-item.past .sch-day{opacity:.6}' +
    '.sch-main{flex:1;min-width:0}.sch-main .t{display:flex;align-items:center;flex-wrap:wrap;gap:5px}.sch-main .t b{color:var(--forest);font-size:.98rem;overflow-wrap:anywhere}' +
    '.sch-l{font-size:.84rem;color:var(--mid);margin-top:3px;overflow-wrap:anywhere}.sch-l.hj{color:var(--emerald);font-weight:700}' +
    '.sch-l.mk{color:#8a6200}.sch-l.gr{color:var(--forest);background:#f3f8f5;border-radius:8px;padding:5px 8px;margin-top:6px}' +
    '.sch-cd{flex-shrink:0;font-weight:800;font-size:.86rem;color:var(--emerald);text-align:center;min-width:74px}.sch-item.next .sch-cd{color:#8a6200}' +
    '@media(max-width:900px){.sch-item{flex-wrap:wrap}.sch-cd{min-width:0;width:100%;text-align:right;padding-right:70px}}';
  document.head.appendChild(s);
}
async function scheduleData() {
  const y = yearObj(); if (!y) return { year: null, list: [], cmap: {} };
  const [list, circles] = await Promise.all([
    q(db.from('exams').select('*').eq('year_id', y.id).order('exam_date').order('created_at')),
    ['admin', 'supervisor', 'teacher', 'employee'].indexOf(ME.role) >= 0 ? q(db.from('circles').select('id,name').eq('year_id', y.id)).catch(() => []) : Promise.resolve([])
  ]);
  const cmap = {}; circles.forEach(c => cmap[c.id] = c.name);
  return { year: y, list, cmap };
}
function schItemHtml(x, o) {
  o = o || {};
  const d = parseISO(x.exam_date), hj = hijriDate(x.exam_date), mk = makeupEnd(x), until = untilAr(x.exam_date);
  const kind = x.circle_id ? badge(o.cmap && o.cmap[x.circle_id] ? o.cmap[x.circle_id] : 'اختبار الحلقة', 'bg-purple') : '';
  let res = '';
  if (o.past) {
    const g = (o.grades || {})[x.id];
    if (g && g.length) {
      const got = g.reduce((t, r) => t + (r.absent ? 0 : Number(r.grade || 0)), 0), mx = g.reduce((t, r) => t + Number(r.max_grade), 0), p = pct(got, mx);
      res = '<div class="sch-l gr">درجتك: ' + g.map(r => esc(subjName(r.subject_id)) + ' ' + (r.absent ? 'غائب' : ar(Number(r.grade)) + '/' + ar(Number(r.max_grade)))).join(' • ') +
        (g.length > 1 ? ' — <b>المجموع ' + fmtNum(got, 2) + '/' + ar(mx) + '</b>' : '') + (p != null ? ' (' + fmtNum(p) + '٪)' : '') + '</div>';
    } else res = '<div class="sch-l">' + (x.results_published ? '✅ النتيجة اتنشرت' : '⏳ النتيجة لسه ما اتنشرتش') + '</div>';
  }
  return '<div class="sch-item' + (o.past ? ' past' : o.next ? ' next' : '') + '"><div class="sch-day"><b>' + ar(d.getDate()) + '</b><span>' + MONTHS_AR[d.getMonth()] + '</span></div>' +
    '<div class="sch-main"><div class="t"><b>' + esc(x.name) + '</b>' + kind + (o.next ? badge('الجاي', 'bg-gold') : '') + '</div>' +
    '<div class="sch-l">📅 ' + esc(fmtDate(x.exam_date)) + '</div>' + (hj ? '<div class="sch-l hj">🌙 ' + esc(hj) + '</div>' : '') +
    (x.notes ? '<div class="sch-l">' + esc(x.notes) + '</div>' : '') +
    (mk && !o.past && !o.compact ? '<div class="sch-l mk">📝 اللي يغيب: اختبار المتخلفين خلال ' + arCount(Number(x.makeup_days), 'يوم', 'يومين', 'أيام', 'يوم') + ' (لحد ' + esc(fmtDate(mk)) + ')</div>' : '') + res + '</div>' +
    (!o.past && until ? '<div class="sch-cd">' + esc(until) + '</div>' : '') + '</div>';
}
/* نص المواعيد للواتساب (الموحّدة + اختبارات حلقات المعلم) */
function scheduleText(year, list, cmap) {
  const lines = list.map(x => '• ' + x.name + (x.circle_id && cmap[x.circle_id] ? ' (' + cmap[x.circle_id] + ')' : '') + ': ' + fmtDate(x.exam_date) + (hijriDate(x.exam_date) ? ' — ' + hijriDate(x.exam_date) : ''));
  const mk = list.find(x => makeupEnd(x));
  return '📅 مواعيد اختبارات أكاديمية التوحيد العلمية — ' + year.name + '\n' + lines.join('\n') +
    (mk ? '\n\n📝 اللي يغيب عن الاختبار: اختبار المتخلفين خلال ' + arCount(Number(mk.makeup_days), 'يوم', 'يومين', 'أيام', 'يوم') + ' بعده.' : '') +
    '\n\n' + location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html';
}
Mod.examSchedule = async function (el) {
  schCss();
  const { year, list, cmap } = await scheduleData();
  if (!year) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش عام دراسي متسجّل لسه', '📅') + '</div>'; return; }
  const t = today();
  const up = list.filter(x => x.exam_date >= t), past = list.filter(x => x.exam_date < t).reverse();
  let grades = {};
  if (ME.role === 'student' && past.some(x => x.results_published)) {
    const g = await q(db.from('exam_grades').select('exam_id,subject_id,grade,max_grade,absent').eq('student_id', ME.id)).catch(() => []);
    grades = groupBy(g, r => r.exam_id);
  }
  const staff = ['admin', 'supervisor', 'teacher', 'employee'].indexOf(ME.role) >= 0;
  const forCopy = up.filter(x => !x.circle_id || ME.role === 'teacher');
  el.innerHTML = '<div class="card"><div class="card-head"><h3>' + ic('calendar') + ' الاختبارات الجاية — ' + esc(year.name) + '</h3>' +
    (staff && forCopy.length ? '<button class="btn btn-outline btn-sm" id="sch-copy">' + ic('copy') + ' نسخ المواعيد للواتساب</button>' : '') + '</div><div class="card-body p0">' +
    (up.length ? up.map((x, i) => schItemHtml(x, { next: i === 0, cmap })).join('') : emptyHtml('مفيش اختبارات جاية متسجّلة', '📅')) + '</div></div>' +
    (past.length ? '<div class="card"><div class="card-head"><h3>' + ic('check') + ' اللي فاتت</h3></div><div class="card-body p0">' + past.map(x => schItemHtml(x, { past: true, cmap, grades })).join('') + '</div></div>' : '') +
    '<p class="muted small">' + (HIJRI_FMT ? '🌙 التاريخ الهجري بتقويم أم القرى — ممكن يفرق يوم حسب رؤية الهلال. ' : '') + (staff ? 'المواعيد بيحطها المدير من «الأعوام والاختبارات» • اختبار الحلقة بيحطه المعلم من «الدرجات».' : '') + '</p>';
  const cp = el.querySelector('#sch-copy');
  if (cp) cp.onclick = () => copyText(scheduleText(year, forCopy, cmap));
};
/* كارت «الاختبارات الجاية» في الرئيسية */
Mod.examScheduleCard = async function (box) {
  schCss();
  const { year, list, cmap } = await scheduleData();
  if (!document.body.contains(box)) return;
  const up = year ? list.filter(x => x.exam_date >= today()) : [];
  if (!up.length) { box.remove(); return; }
  box.innerHTML = '<div class="card"><div class="card-head"><h3>' + ic('calendar') + ' الاختبارات الجاية</h3><a class="btn btn-xs btn-outline" href="#exams">كل المواعيد</a></div><div class="card-body p0">' +
    up.slice(0, 3).map((x, i) => schItemHtml(x, { next: i === 0, compact: true, cmap })).join('') + '</div></div>';
};

/* ═════════════════ إضافة الصفحات الجديدة للوحات (من غير تعديل ملفات اللوحات) ═════════════════ */
Mod._inject = function (o) {
  if (!o || !o.nav || !o.pages || !ME || o.plain) return;   // plain = لوحات رحلة كتاب التوحيد (مالهاش صفحات الأكاديمية)
  const after = (id, item) => { const i = o.nav.findIndex(n => n.id === id); if (i >= 0) o.nav.splice(i + 1, 0, item); else o.nav.push(item); };
  if (['admin', 'supervisor', 'teacher'].indexOf(ME.role) >= 0 && o.pages.attendance && !o.pages.recite) {
    after('attendance', { id: 'recite', icon: 'pen', label: 'تسميع المتون' });
    o.pages.recite = {
      title: 'تسميع المتون', render: async el => {
        if (!yearObj()) { el.innerHTML = '<div class="card">' + emptyHtml('مفيش عام دراسي متسجّل لسه', '📅') + '</div>'; return; }
        const c = await Mod.roleCircles();
        if (!c.length) { el.innerHTML = '<div class="card">' + emptyHtml(ME.role === 'teacher' ? 'مفيش حلقات متسجّلة باسمك في العام ده — كلّم الإدارة' : 'مفيش حلقات في العام ده', '🕌') + '</div>'; return; }
        await Mod.recitations(el, c);
      }
    };
  }
  if (ME.role === 'admin' && o.pages.levels && !o.pages.mutun) {
    after('levels', { id: 'mutun', icon: 'file', label: 'المتون' });
    o.pages.mutun = { title: 'المتون', render: Mod.mutunAdmin };
  }
  /* مواعيد الاختبارات: صفحة لكل الأدوار (بعد الرئيسية) + كارت في الرئيسية (غير المدير) */
  if (o.pages.home && !o.pages.exams) {
    after('home', { id: 'exams', icon: 'calendar', label: 'مواعيد الاختبارات' });
    o.pages.exams = { title: 'مواعيد الاختبارات', render: Mod.examSchedule };
    if (ME.role !== 'admin') {
      const home = o.pages.home.render;
      o.pages.home.render = async el => {
        await home(el);
        if (App.cur !== 'home' || !document.body.contains(el)) return;
        const box = document.createElement('div');
        const anchor = el.querySelector('#hm-asg') || el.querySelector('.stats-row') || el.querySelector('.welcome');
        if (anchor) anchor.after(box); else el.appendChild(box);
        try { await Mod.examScheduleCard(box); } catch (e) { console.warn('schedule', e); box.remove(); }
      };
    }
  }
};
(function () {
  const init = App.init;
  App.init = function (o) {
    try { Mod._inject(o); } catch (e) { console.warn('inject', e); }
    return init.call(this, o);
  };
})();

/* ═════════════════ الإعدادات (لكل الأدوار) ═════════════════ */
Mod.settings = function (el, extra) {
  el.innerHTML = '<div class="card"><div class="card-head"><h3>' + ic('user') + ' حسابي</h3></div><div class="card-body"><dl class="kv"><dt>الاسم</dt><dd>' + esc(ME.full_name) + '</dd><dt>اسم الدخول</dt><dd dir="ltr" style="text-align:right">' + esc(loginOf(ME)) + '</dd><dt>الدور</dt><dd>' + esc(ROLE_AR[ME.role]) + '</dd></dl>' +
    '<button class="btn btn-primary mt" id="st-pw">' + ic('key') + ' تغيير كلمة المرور</button></div></div><div id="st-pwa"></div><div id="st-extra"></div>';
  el.querySelector('#st-pw').onclick = changeMyPassword;
  if (window.PWA && PWA.settingsCard) PWA.settingsCard(el.querySelector('#st-pwa'));
  if (extra) extra(el.querySelector('#st-extra'));
};
