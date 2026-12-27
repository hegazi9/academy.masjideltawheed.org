/* رحلة كتاب التوحيد — journey.js: وحدات المشروع (Prj.*)
   • بيتحمّل بعد modules.js في: لوحة الطالب • لوحة الرحلة (dashboard_journey) • لوحة الفريق (dashboard_project) • لوحة المدير
   • كل القراية والكتابة بدوال prj_* على السيرفر (الصلاحيات هناك — مش بإخفاء الزراير) */
'use strict';
const PRJ_NAME = 'رحلة كتاب التوحيد';
const PRJ_JOB = { manager: 'مدير المشروع', follow: 'مشرف متابعة', exams: 'مشرف أسئلة', scribe: 'مشرف تفريغ' };
const PRJ_JOB_CLS = { manager: 'bg-purple', follow: 'bg-green', exams: 'bg-blue', scribe: 'bg-gold' };
const Prj = {
  _me: null,
  async me(fresh) { if (!this._me || fresh) this._me = await rpc('prj_me'); return this._me; },
  cover(w) { return '<img class="pj-cover" src="kitab-altawheed.jpg" alt="غلاف كتاب التوحيد" style="width:' + w + 'px">'; },
  srcBadge(s) { return s === 'academy' ? badge('طالب في الأكاديمية', 'bg-blue') : badge('تسجيل جديد', 'bg-gold'); },
  /* الدرس الأول … التاسع والتسعون */
  ord(n) {
    const o = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'], t = ['', '', 'العشرون', 'الثلاثون', 'الأربعون', 'الخمسون', 'الستون', 'السبعون', 'الثمانون', 'التسعون'];
    if (n <= 10) return o[n] || 'رقم ' + ar(n); const u = n % 10, h = u === 1 ? 'الحادي' : o[u];
    return n < 20 ? h + ' عشر' : n < 100 ? (u ? h + ' و' : '') + t[(n - u) / 10] : 'رقم ' + ar(n);
  },
  when(ts) { const d = new Date(ts); return DAYS_AR[d.getDay()] + ' ' + fmtDT(ts).replace(' — ', ' الساعة '); },
  wa(phone, text, label) { return phone ? '<a class="btn btn-outline" target="_blank" rel="noopener" href="' + esc(waLink(phone, text)) + '">' + ic('whatsapp') + ' ' + (label || 'واتساب') + '</a>' : ''; },
  chat(id, name, role) { App.pageState.msg = { peer: id, peerName: name, peerRole: role }; if (App.cur === 'messages') App.refresh(); else location.hash = 'messages'; },
  phone(p) { return p ? '<span dir="ltr">' + esc(ar(p)) + '</span>' : 'من غير رقم'; }
};

/* ═══════════ الفيديو (يوتيوب / جوجل درايف) ═══════════ */
Prj.video = function (url) {
  const s = String(url || '');
  let m = s.match(/^https:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|live\/|shorts\/|embed\/)([\w-]{11})/i) || s.match(/^https:\/\/youtu\.be\/([\w-]{11})/i);
  if (m) return { kind: 'youtube', src: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0', thumb: 'https://i.ytimg.com/vi/' + m[1] + '/hqdefault.jpg', url: s };
  m = s.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?(?:[^#]*&)?id=|uc\?(?:[^#]*&)?id=)([\w-]{15,})/i);
  if (m) return { kind: 'drive', src: 'https://drive.google.com/file/d/' + m[1] + '/preview', thumb: 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w640', url: s };
  return null;
};
Prj.videoHtml = function (url, label) {
  const v = Prj.video(url); if (!v) return '';
  return '<button class="pj-video" type="button" data-play="' + esc(v.src) + '" aria-label="' + esc(label || 'شغّل الفيديو') + '">' +
    '<img src="' + esc(v.thumb) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()"><span class="pj-play"><svg width="26" height="26" viewBox="0 0 24 24" fill="#0f2318"><path d="M7 4v16l13-8z"/></svg></span></button>';
};
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-play]'); if (!b) return;
  const d = document.createElement('div'); d.className = 'pj-video';
  const f = document.createElement('iframe'); f.src = b.dataset.play; f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.title = 'فيديو الدرس';
  d.appendChild(f); b.replaceWith(d);
});
Prj.openLesson = function (l) {
  modal({
    title: 'الدرس ' + ar(l.no) + ': ' + l.title, wide: true, noFoot: false,
    body: Prj.videoHtml(l.video_url) + '<p class="pj-sub mt">درس ' + esc(fmtDate(l.lesson_date, true)) + '</p>',
    actions: [{ html: ic('link') + ' افتح اللينك', cls: 'btn-outline', onClick: () => { window.open(l.video_url, '_blank', 'noopener'); } }, { label: 'إغلاق', cls: 'btn-primary', close: true }]
  });
};

/* ═══════════ أيقونة الرحلة في رئيسية طالب الأكاديمية ═══════════ */
Prj.homeCard = async function (box) {
  const j = await Prj.me();
  if (!document.body.contains(box)) return;
  const head = '<div class="pj-row">' + Prj.cover(92) + '<div><h2>' + PRJ_NAME + '</h2><p>درس كل سبت بعد صلاة العشاء في المسجد، والفيديو بينزل هنا</p></div></div>';
  let acts = '';
  if (j.member === 'active') acts = '<a class="btn btn-gold" href="dashboard_journey.html">ادخل الرحلة</a>';
  else if (j.request === 'waiting') acts = '<div class="pj-note">طلبك وصل — ' + (j.full ? 'ترتيبك ' + ar(j.position) + ' في قايمة الانتظار' : 'في انتظار التسكين مع مشرف') + '</div><button class="pj-link" data-leave>سحب الطلب</button>';
  else if (j.can_join) acts = '<button class="btn btn-gold" data-join>انضم للرحلة</button><p style="text-align:center">' + (j.full ? 'الأماكن اكتملت — طلبك هيدخل قايمة الانتظار' : 'الاشتراك اختياري') + '</p>';
  else { box.innerHTML = ''; return; }
  box.innerHTML = '<section class="pj-card">' + head + '<div class="pj-acts">' + acts + '</div></section>';
  const bj = box.querySelector('[data-join]'), bl = box.querySelector('[data-leave]');
  if (bj) bj.onclick = async () => {
    if (!await confirmBox('تنضم لـ<b>' + PRJ_NAME + '</b>؟<br>الدرس كل سبت بعد صلاة العشاء، ومعاه متابعة واختبارات.', 'أيوه، انضم')) return;
    bj.disabled = true;
    try { Prj._me = await rpc('prj_join'); toast('طلبك وصل ✓', 'ok'); } catch (e) { toast(e.message, 'err'); Prj._me = null; }
    Prj.homeCard(box).catch(e => toast(e.message, 'err'));
  };
  if (bl) bl.onclick = async () => {
    if (!await confirmBox('تسحب طلب الانضمام؟ لو رجعت بعدين هتدخل في آخر القايمة.', 'أيوه، اسحبه', true)) return;
    try { Prj._me = await rpc('prj_leave'); toast('اتسحب الطلب', 'ok'); } catch (e) { toast(e.message, 'err'); }
    Prj.homeCard(box).catch(e => toast(e.message, 'err'));
  };
};

/* ═══════════ لوحة الطالب في الرحلة ═══════════ */
Prj.lessons = () => selectAll(() => db.from('prj_lessons').select('*').order('no', { ascending: false }).order('id'));
Prj.lessonRow = function (l, extra) {
  return '<button class="pj-li" type="button" data-les="' + l.id + '"><span class="no">' + ar(l.no) + '</span><span class="tx"><b>' + esc(l.title) + '</b><small>' + esc(fmtDate(l.lesson_date, true)) + '</small>' + (extra || '') + '</span>' + ic('eye') + '</button>';
};
/* حالة الاختبار عند الطالب — الدرجة بتوصل من السيرفر بعد القفل بس */
Prj.exSt = function (e) {
  const sent = e.status === 'submitted' || e.status === 'graded';
  if (e.closed) return sent ? (e.score == null ? { t: 'مستني التصحيح', c: 'bg-gold', res: true } : { t: 'درجتك ' + ar(e.score) + ' من ' + ar(e.total), c: 'bg-green', res: true }) : { t: 'فاتك', c: 'bg-red' };
  if (!e.open) return { t: 'لسه ما فتحش', c: 'bg-gray' };
  if (sent) return { t: 'سلّمته ✓', c: 'bg-green', wait: true };
  if (e.expired) return { t: 'الوقت خلص من غير تسليم', c: 'bg-red' };
  return { t: e.status === 'started' ? 'بدأته ولسه ما سلّمتش' : 'مطلوب', c: e.status === 'started' ? 'bg-gold' : 'bg-red', can: true, go: e.status === 'started' ? 'كمّل الاختبار' : 'ابدأ الاختبار' };
};
Prj.exRow = function (e) {
  const st = Prj.exSt(e);
  return '<div class="pj-ex"><div class="hd"><b>' + esc(e.title) + '</b>' + badge(st.t, st.c) + '</div><p class="pj-sub">' + arCount(e.n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال') + (e.limit ? ' • المدة ' + minsAr(e.limit) : '') + ' • الدرجة من ' + ar(e.total) + '<br>' +
    (e.closed ? 'قفل ' + esc(Prj.when(e.due_at)) : !e.open ? 'بيفتح ' + esc(Prj.when(e.open_at)) : st.wait ? 'درجتك والإجابات الصح هيظهروا أول ما الاختبار يقفل: ' + esc(Prj.when(e.due_at)) : 'متاح لحد ' + esc(Prj.when(e.due_at))) + '</p>' +
    (st.can ? '<button class="btn btn-gold" data-ex="' + e.id + '">' + st.go + '</button>' : st.res ? '<button class="btn btn-outline" data-ex="' + e.id + '">' + ic('eye') + ' شوف النتيجة</button>' : '') + '</div>';
};
Prj.goExam = function (e) { const b = e.target.closest('[data-ex]'); if (!b) return false; App.pageState.pjex = { open: b.dataset.ex }; if (App.cur === 'exams') App.refresh(); else location.hash = 'exams'; return true; };
Prj.studentHome = async function (el) {
  const d = await rpc('prj_journey'), list = d.lessons, last = list[0], sup = d.supervisor;
  const now = d.exams.filter(e => { const s = Prj.exSt(e); return s.can || s.wait || !e.open && !e.closed; }).reverse();
  const todo = now.filter(e => Prj.exSt(e).can).length; App.badge('exams', todo);
  const came = d.att.filter(a => a.status === 'present' || a.status === 'late').length, counted = d.att.filter(a => a.status !== 'excused').length;
  const score = l => { const e = d.exams.find(x => x.lesson_id === l.id && x.score != null); return e ? '<span class="pj-tags">' + badge('درجتك ' + ar(e.score) + ' من ' + ar(e.total), 'bg-green') + '</span>' : ''; };
  const fresh = last && last.published_at && Date.now() - new Date(last.published_at).getTime() < 6 * 86400000;
  const tr = list.slice(0, 3).sort((a, b) => a.no - b.no);
  el.innerHTML = '<section class="pj-card"><div class="pj-row">' + Prj.cover(66) + '<div><h2>' + PRJ_NAME + '</h2><p>أهلًا ' + esc(ME.full_name) + '</p></div></div></section>' +
    (last ? '<section class="pj-lesson">' + Prj.videoHtml(last.video_url, 'شغّل الدرس ' + last.no) + '<div class="in">' + (fresh ? '<span class="nw">' + badge('جديد', 'bg-gold') + '</span>' : '') + '<span class="pj-t">الدرس ' + esc(Prj.ord(last.no)) + '</span><b>' + esc(last.title) + '</b><small>درس ' + esc(fmtDate(last.lesson_date, true)) + '</small></div></section>' :
      '<div class="card">' + emptyHtml('لسه مفيش دروس — الفيديو بينزل يوم الأحد بعد درس السبت', '🎬') + '</div>') +
    now.map(e => '<div class="card">' + Prj.exRow(e) + '</div>').join('') +
    (tr.some(l => l.tr) ? '<div class="card"><div class="card-head"><h3>' + ic('file') + ' تفريغ الدروس</h3><a class="btn btn-xs btn-outline" href="#transcripts">الكل</a></div><div class="card-body"><div class="pj-covs">' + tr.map(l => l.tr ? '<button type="button" class="pj-cb" data-tr="' + l.id + '" aria-label="افتح تفريغ الدرس ' + l.no + '">' + Prj.trCover(l.no, true) + '</button>' : '<div class="pj-soon"><b>الدرس ' + esc(Prj.ord(l.no)) + '</b>قريب</div>').join('') + '</div><p class="pj-tn">الشيخ لم يراجع التفريغ</p></div></div>' : '') +
    '<div class="card"><div class="card-head"><h3>' + ic('checksq') + ' متابعتك</h3>' + (counted ? '<span class="pj-sub">حضرت ' + ar(came) + ' من ' + ar(counted) + '</span>' : '') + '</div><div class="card-body">' +
      (d.att.length ? '<div class="pj-att3">' + d.att.slice(0, 3).reverse().map(a => '<div><b>الدرس ' + ar(a.no) + '</b>' + badge(ATT_AR[a.status], ATT_CLS[a.status]) + '</div>').join('') + '</div>' : '<p class="muted">لسه مفيش حضور متسجّل</p>') +
      (sup ? '<div class="pj-supr"><div><small>مشرف المتابعة</small><b>' + esc(sup.name) + '</b></div><button class="btn btn-outline" id="pj-ms">' + ic('mail') + ' ابعتله رسالة</button></div>' : '') + '</div></div>' +
    (list.length > 1 ? '<div class="card"><div class="card-head"><h3>' + ic('book') + ' الدروس السابقة</h3></div><div class="card-body p0">' + list.slice(1).map(l => Prj.lessonRow(l, score(l))).join('') + '</div></div>' : '');
  const ms = el.querySelector('#pj-ms'); if (ms) ms.onclick = () => Prj.chat(sup.id, sup.name, 'project');
  el.onclick = e => {
    if (Prj.goExam(e)) return;
    const b = e.target.closest('[data-les]'), t = e.target.closest('[data-tr]');
    if (b) Prj.openLesson(list.find(l => l.id === b.dataset.les)); if (t) Prj.openTr(list.find(l => l.id === t.dataset.tr));
  };
};
/* ── اختبارات الطالب ── */
Prj.myExams = async function (el) {
  asgCss();
  const st = pickState('pjex', { open: null }), id = st.open; st.open = null;
  const d = await rpc('prj_journey'); App.badge('exams', d.exams.filter(e => Prj.exSt(e).can).length);
  const back = () => { if (App.cur === 'exams') Prj.myExams(el).catch(x => toast(x.message, 'err')); };
  const cur = id && d.exams.find(e => e.id === id);
  if (cur) { const s = Prj.exSt(cur); window.scrollTo(0, 0); if (s.can) return cur.status === 'started' ? Prj.examRun(el, cur, back) : Prj.examIntro(el, cur, back); if (s.res) return Prj.examResult(el, cur, back); }
  const a = d.exams.filter(e => !e.closed).reverse(), b = d.exams.filter(e => e.closed);
  el.innerHTML = (a.length ? a.map(e => '<div class="card">' + Prj.exRow(e) + '</div>').join('') : '<div class="card">' + emptyHtml('مفيش اختبارات مطلوبة منك دلوقتي', '✅') + '</div>') +
    (b.length ? '<div class="card"><div class="card-head"><h3>' + ic('clock') + ' اللي قفلت</h3></div><div class="card-body p0">' + b.map(Prj.exRow).join('') + '</div></div>' : '');
  el.onclick = Prj.goExam;
};
Prj._exObj = function (e, qs, back) {
  return { id: 'prj_' + e.id, kind: 'quiz', title: e.title, instructions: e.instructions, questions: qs, total_points: e.total, due_at: e.due_at, time_limit_min: e.limit,
    _io: { back, done: back, submit: async ans => { await rpc('prj_exam_submit', { p_id: e.id, p_answers: ans }); return 'اتسلّم ✓ درجتك هتظهر أول ما الاختبار يقفل'; } } };
};
Prj.examIntro = function (el, e, back) {
  const a = Prj._exObj(e, [], back);
  el.innerHTML = asgTopHtml(a, null) + '<div class="as-note">• الاختبار ' + arCount(e.n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال') + '.<br>' + (e.limit ? '• أول ما تدوس «ابدأ» العدّاد بيشتغل (' + minsAr(e.limit) + ') ومابيقفش لو قفلت الصفحة.<br>• لما الوقت يخلص إجاباتك بتتسلّم لوحدها.<br>' : '') +
    '• التسليم مرة واحدة بس.<br>• درجتك والإجابات الصح بيظهروا أول ما الاختبار يقفل: ' + esc(Prj.when(e.due_at)) + '.</div><button class="btn btn-primary mt" id="as-start" style="width:100%;justify-content:center;min-height:48px">ابدأ الاختبار</button></div></div>';
  el.querySelector('#as-back').onclick = back;
  el.querySelector('#as-start').onclick = async ev => { const b = ev.currentTarget; b.disabled = true; b.textContent = 'لحظة…'; try { await Prj.examRun(el, e, back); } catch (x) { toast(x.message, 'err'); b.disabled = false; b.textContent = 'ابدأ الاختبار'; } };
};
Prj.examRun = async function (el, e, back) {
  const r = await rpc('prj_exam_start', { p_id: e.id }); if (App.cur !== 'exams') return;
  Mod._asgSolve(el, Prj._exObj(e, r.questions, back), null, { label: 'شغّال', cls: 'bg-gold' }, { deadline: new Date(r.deadline).getTime(), off: new Date(r.server_now).getTime() - Date.now() });
};
Prj.examResult = async function (el, e, back) {
  const r = await rpc('prj_exam_review', { p_id: e.id }), man = r.manual || {}, a = r.answers || {};
  el.innerHTML = asgTopHtml(Prj._exObj(e, [], back), null, true) + '<div class="mt"><div class="muted small">درجتك</div>' + (r.score == null ? '<b>مستني التصحيح — هيوصلك إشعار</b>' : '<div class="as-score">' + ar(r.score) + ' <small>من ' + ar(r.total) + '</small></div><div class="bar mt"><i style="width:' + Math.min(100, pct(Number(r.score), Number(r.total)) || 0) + '%"></i></div>') + '</div>' +
    (r.feedback ? '<div class="as-ins"><b>ملاحظة المصحّح</b><div class="as-txt">' + esc(r.feedback) + '</div></div>' : '') + '</div></div><div class="card"><div class="card-head"><h3>إجاباتك</h3></div><div class="card-body">' +
    r.questions.map((x, i) => { const m = asgMark(x, a[x.id], r.keys[x.id]); return '<div class="as-q"><div class="q-t"><span class="q-num">' + ar(i + 1) + '</span><b>' + esc(x.text) + '</b></div><div class="as-ans">' + (m.empty ? '<span class="muted">ما جاوبتش</span>' : m.shown) + '</div>' + m.mark + (man[x.id] != null ? '<div class="small">درجة السؤال: <b>' + ar(man[x.id]) + '</b> من ' + ar(x.points) + '</div>' : '') + '</div>'; }).join('') + '</div></div>';
  el.querySelector('#as-back').onclick = back;
};
/* ── التفريغ: الغلاف + الجاليري ── */
Prj.trCover = function (no, small) {
  return '<span class="pj-cov c' + (no % 3) + (small ? ' sm' : '') + '"><i></i><span class="k">تفريغ</span><b>الدرس ' + esc(Prj.ord(no)) + '</b><u></u>' + (small ? '' : '<small>' + PRJ_NAME + '</small><em>الشيخ لم يراجع التفريغ</em>') + '</span>';
};
Prj.openTr = function (l) {
  const v = Prj.video(l.tr); if (!v || v.kind !== 'drive') return window.open(l.tr, '_blank', 'noopener');
  bookCss();
  modal({
    title: 'تفريغ الدرس ' + Prj.ord(l.no), wide: 'x', body: '<div class="pj-warn">ملحوظة: الشيخ لم يراجع التفريغ</div><iframe class="bk-view" title="ملف التفريغ" src="' + esc(v.src) + '" allowfullscreen></iframe>',
    actions: [{ html: ic('link') + ' افتحه في Drive', cls: 'btn-outline', onClick: () => { window.open(l.tr, '_blank', 'noopener'); } }, { label: 'إغلاق', cls: 'btn-primary', close: true }]
  });
};
Prj.gallery = async function (el) {
  const list = (await rpc('prj_journey')).lessons.filter(l => l.tr).sort((a, b) => a.no - b.no);
  el.innerHTML = '<div class="pj-warn">' + ic('file') + ' ملحوظة: الشيخ لم يراجع التفريغ</div>' + (list.length ? '<div class="pj-gal">' + list.map(l => '<article><button type="button" class="pj-cb" data-tr="' + l.id + '" aria-label="تفريغ الدرس ' + l.no + ': ' + esc(l.title) + '">' + Prj.trCover(l.no) + '</button><b class="tt">' + esc(l.title) + '</b><button class="btn btn-outline" data-tr="' + l.id + '">' + ic('eye') + ' افتح التفريغ</button></article>').join('') + '</div>' : '<div class="card">' + emptyHtml('لسه مفيش تفريغات نزلت', '📖') + '</div>');
  el.onclick = e => { const b = e.target.closest('[data-tr]'); if (b) Prj.openTr(list.find(l => l.id === b.dataset.tr)); };
};
/* طالب مش عضو: حالة طلبه (من غير سايدبار) */
Prj.gate = function (j) {
  let msg, act = '';
  if (j.member === 'stopped') msg = 'اشتراكك في الرحلة موقوف. كلّم إدارة المشروع.';
  else if (j.request === 'waiting') msg = 'طلبك وصل' + (j.full ? '، وترتيبك ' + ar(j.position) + ' في قايمة الانتظار.' : '، وفي انتظار التسكين مع مشرف متابعة.');
  else if (j.request === 'rejected') msg = 'طلبك اتراجع قبل كده. كلّم إدارة المشروع.';
  else if (j.can_join) { msg = 'انت لسه مش مشترك في الرحلة.' + (j.full ? ' الأماكن اكتملت، وطلبك هيدخل قايمة الانتظار.' : ''); act = '<button class="btn btn-gold" id="g-join">انضم للرحلة</button>'; }
  else msg = 'الانضمام للرحلة مقفول دلوقتي.';
  document.body.innerHTML = '<main class="pj-pub"><header class="pj-hero" style="padding-top:34px">' + Prj.cover(150) + '<h1>' + PRJ_NAME + '</h1><p>' + esc(msg) + '</p></header><div class="pj-box">' + act +
    (j.academy ? '<a class="btn btn-primary" href="dashboard_student.html">لوحتي في الأكاديمية</a>' : '') + '<button class="btn btn-outline" id="g-out">خروج</button></div></main><div id="toasts"></div>';
  document.getElementById('g-out').onclick = () => secureLogout();
  const b = document.getElementById('g-join');
  if (b) b.onclick = async () => { b.disabled = true; try { Prj._me = await rpc('prj_join'); Prj.gate(Prj._me); } catch (e) { toast(e.message, 'err'); b.disabled = false; } };
};

/* ═══════════ لوحة مدير المشروع ═══════════ */
Prj.ov = () => rpc('prj_overview');
Prj.supBar = function (s, max) {
  const p = Math.min(100, Math.round(s.n * 100 / max));
  return '<div class="pj-sup"><span class="n">' + esc(s.name) + '</span><span class="b"><i class="' + (s.n >= max ? 'full' : '') + '" style="width:' + p + '%"></i></span><span class="c">' + ar(s.n) + ' من ' + ar(max) + '</span></div>';
};
Prj.mgrHome = async function (el) {
  const [o, reqs] = await Promise.all([Prj.ov(), rpc('prj_requests_list', { p_status: 'waiting' })]);
  App.badge('requests', o.waiting);
  const st = o.staff || {}, at = o.att;
  const steps = [[!!st.follow && !o.staff_new, st.follow ? 'الفريق يدخل أول مرة (' + ar(o.staff_new) + ' لسه ما دخلوش)' : 'أضف مشرفي المتابعة', 'staff'], [o.lessons > 0, 'ارفع لينك أول درس', 'lessons'], [o.join_open || o.register_open, 'افتح باب الانضمام والتسجيل', 'settings']];
  const todo = steps.some(s => !s[0]);
  const free = Math.max(0, o.capacity - o.active);
  el.innerHTML = '<section class="pj-card"><div class="pj-row">' + Prj.cover(64) + '<div><h2>' + PRJ_NAME + '</h2><p>' + esc(welcomeText()) + '</p></div></div></section>' +
    (todo ? '<div class="card"><div class="card-head"><h3>خطوات البداية</h3></div><div class="card-body">' + steps.map((s, i) => '<div class="pj-step' + (s[0] ? ' ok' : '') + '"><i>' + (s[0] ? ic('check', 16) : ar(i + 1)) + '</i><span>' + s[1] + '</span>' + (s[0] ? '' : '<a class="btn btn-outline btn-sm" href="#' + s[2] + '">افتح</a>') + '</div>').join('') + '</div></div>' : '') +
    '<div class="stats-row"><div class="stat-card"><div class="l">الطلاب المسكّنين</div><div class="v">' + ar(o.active) + ' من ' + ar(o.capacity) + '</div><div class="s">' + (free ? 'باقي ' + arCount(free, 'مكان واحد', 'مكانين', 'أماكن', 'مكان') : 'الأماكن اكتملت') + '</div></div>' +
    '<div class="stat-card red"><div class="l">طلبات مستنية</div><div class="v">' + ar(o.waiting) + '</div><div class="s">من الأكاديمية: ' + ar(o.waiting_academy) + '</div></div>' +
    '<div class="stat-card blue"><div class="l">حضور آخر درس</div><div class="v">' + (at && at.total - at.excused > 0 ? fmtNum(pct(at.present, at.total - at.excused), 0) + '٪' : '—') + '</div><div class="s">' + (at ? 'الدرس ' + ar(at.no) + ' • اتسجّل ' + ar(at.recorded) + ' من ' + ar(o.active) : 'لسه مفيش دروس') + '</div></div>' +
    '<div class="stat-card gold"><div class="l">التفريغات</div><div class="v">' + ar(o.tr.done) + ' من ' + ar(o.tr.total) + '</div><div class="s">' + (o.tr.working ? ar(o.tr.working) + ' قيد التفريغ' : 'الدروس اللي نزلت: ' + ar(o.lessons)) + '</div></div></div>' +
    (at && at.missing.length && at.date < today() ? '<div class="pj-warn">حضور الدرس ' + ar(at.no) + ' لسه ناقص عند: ' + at.missing.map(m => esc(m.name) + ' (' + ar(m.n) + ')').join('، ') + '. <a href="#attendance">افتح الحضور</a></div>' : '') +
    (o.no_sup ? '<div class="pj-warn">فيه ' + arCount(o.no_sup, 'طالب واحد', 'طالبين', 'طلاب', 'طالب') + ' من غير مشرف متابعة. <a href="#students">وزّعهم</a></div>' : '') +
    '<a class="btn btn-gold mb" style="width:100%;justify-content:center;min-height:50px;font-size:1rem" href="#lessons">' + ic('link') + ' ارفع لينك درس جديد</a>' +
    '<div class="card"><div class="card-head"><h3>' + ic('users') + ' طلبات محتاجة تسكين</h3>' + (reqs.length ? '<a class="btn btn-xs btn-outline" href="#requests">الكل</a>' : '') + '</div><div class="card-body p0">' + (reqs.length ? reqs.slice(0, 5).map(r => Prj.reqRow(r, free > 0)).join('') : emptyHtml('مفيش طلبات مستنية', '📥')) + '</div></div>' +
    '<div class="card"><div class="card-head"><h3>' + ic('checksq') + ' طلاب كل مشرف متابعة</h3></div><div class="card-body">' + (o.follow.length ? o.follow.map(s => Prj.supBar(s, o.per_follow)).join('') : '<p class="muted">لسه ما أضفتش مشرفي متابعة</p>') + '</div></div>' +
    '<div class="card"><div class="card-head"><h3>' + ic('quiz') + ' الاختبارات اللي نزلت</h3><a class="btn btn-xs btn-outline" href="#exams">الكل</a></div><div class="card-body p0">' + (o.exams.length ? o.exams.map(x => '<div class="pj-li"><span class="no">' + ar(x.lesson_no) + '</span><span class="tx"><b>' + esc(x.title) + '</b><small>أدّاه ' + ar(x.done) + ' من ' + ar(o.active) + (x.pending ? ' • ' + ar(x.pending) + ' مستني تصحيح' : '') + '</small></span><button class="btn btn-outline" data-res="' + x.id + '">' + ic('chart') + ' النتايج</button></div>').join('') : emptyHtml('لسه مفيش اختبارات نزلت', '📝')) + '</div></div>';
  el.onclick = e => { const b = e.target.closest('[data-acc]'), x = e.target.closest('[data-res]'); if (x) Prj.examResults(x.dataset.res); if (b) Prj.acceptModal(reqs.find(r => r.id === b.dataset.acc), o, () => App.refresh()); };
};

/* ── الطلبات ── */
Prj.reqRow = function (r, canAccept, mode) {
  const info = r.source === 'academy' ? [r.academy && r.academy.code, r.academy && r.academy.circle].filter(Boolean).map(esc).join(' • ') : 'السن ' + ar(r.age) + ' • ' + Prj.phone(r.phone);
  return '<div class="pj-li wrap"><span class="tx"><b>' + esc(r.full_name) + '</b><small>' + info + ' • ' + esc(ago(r.created_at)) + '</small><span class="pj-tags">' + Prj.srcBadge(r.source) + (r.same_phone ? badge('رقمه عند طالب موجود', 'bg-red') : '') + '</span>' + (r.note ? '<small>السبب: ' + esc(r.note) + '</small>' : '') + '</span><span class="acts">' +
    (mode === 'rejected' ? '<button class="btn btn-outline" data-reopen="' + r.id + '">رجّعه للانتظار</button>' :
      (mode ? '<button class="btn btn-outline" data-rej="' + r.id + '">ارفض</button>' : '') + '<button class="btn btn-primary" data-acc="' + r.id + '"' + (canAccept ? '' : ' disabled') + '>سكّنه</button>') + '</span></div>';
};
Prj.requests = async function (el) {
  const st = pickState('pjreq', { tab: 'waiting' });
  const [o, rows] = await Promise.all([Prj.ov(), rpc('prj_requests_list', { p_status: st.tab })]);
  App.badge('requests', o.waiting);
  const free = Math.max(0, o.capacity - o.active);
  const T = { waiting: 'مستنية', accepted: 'اتقبلت', rejected: 'مرفوضة' };
  const sec = (t, list) => list.length ? '<div class="card"><div class="card-head"><h3>' + t + ' ' + badge(ar(list.length), 'bg-gray') + '</h3></div><div class="card-body p0">' + list.map(r => Prj.reqRow(r, free > 0, st.tab)).join('') + '</div></div>' : '';
  let body;
  if (!rows.length) body = '<div class="card">' + emptyHtml(st.tab === 'waiting' ? 'مفيش طلبات مستنية' : 'مفيش طلبات هنا', '📥') + '</div>';
  else if (st.tab === 'waiting') body = sec('طلاب الأكاديمية (الأولوية ليهم)', rows.filter(r => r.source === 'academy')) + sec('تسجيل جديد', rows.filter(r => r.source === 'new'));
  else if (st.tab === 'accepted') body = '<div class="card"><div class="card-body p0">' + rows.slice().reverse().map(r => '<div class="pj-li"><span class="tx"><b>' + esc(r.full_name) + '</b><small>' + esc(fmtDT(r.decided_at)) + (r.decided_by ? ' • ' + esc(r.decided_by) : '') + '</small></span>' + Prj.srcBadge(r.source) + '</div>').join('') + '</div></div>';
  else body = sec('مرفوضة', rows);
  el.innerHTML = '<div class="tabs">' + Object.keys(T).map(k => '<button class="tab ' + (k === st.tab ? 'active' : '') + '" data-t="' + k + '">' + T[k] + '</button>').join('') + '</div>' +
    (st.tab === 'waiting' ? '<div class="' + (free ? 'pj-info' : 'pj-warn') + ' mb">' + (free ? 'باقي ' + arCount(free, 'مكان واحد', 'مكانين', 'أماكن', 'مكان') + ' من ' + ar(o.capacity) + '.' : 'الأماكن اكتملت (' + ar(o.capacity) + '). الطلبات دي قايمة انتظار، ولو مكان فضي تقدر تسكّن منها.') + '</div>' : '') + body;
  el.onclick = async e => {
    const t = e.target.closest('.tab'); if (t) { st.tab = t.dataset.t; return Prj.requests(el); }
    const a = e.target.closest('[data-acc]'), x = e.target.closest('[data-rej]'), p = e.target.closest('[data-reopen]');
    if (a) return Prj.acceptModal(rows.find(r => r.id === a.dataset.acc), o, () => App.refresh());
    if (x) {
      const r = rows.find(q => q.id === x.dataset.rej);
      formModal({ title: 'رفض طلب ' + r.full_name, submit: 'ارفض الطلب', danger: true, fields: [{ k: 'note', l: 'السبب (للإدارة بس — اختياري)', full: true }], onSubmit: async v => { await rpc('prj_reject', { p_request: r.id, p_note: v.note || null }); toast('اترفض الطلب', 'ok'); App.refresh(); } });
    }
    if (p) { try { await rpc('prj_reopen', { p_request: p.dataset.reopen }); toast('رجع لقايمة الانتظار ✓', 'ok'); App.refresh(); } catch (er) { toast(er.message, 'err'); } }
  };
};
Prj.supPick = function (list, max, cur) {
  if (!list.length) return '<div class="pj-warn">أضف مشرفي المتابعة الأول من صفحة «الموظفين».</div>';
  const best = cur || (list.filter(s => s.n < max).sort((a, b) => a.n - b.n)[0] || {}).id;
  return '<div class="pj-pick">' + list.map(s => {
    const off = s.n >= max;
    return '<label class="' + (off ? 'off' : '') + '"><input type="radio" name="pjsup" value="' + s.id + '"' + (off ? ' disabled' : s.id === best ? ' checked' : '') + '><span class="t">' + esc(s.name) + '</span>' + badge(off ? 'مكتمل' : ar(s.n) + ' من ' + ar(max), off ? 'bg-gray' : 'bg-green') + '</label>';
  }).join('') + '</div>';
};
Prj.acceptModal = function (r, o, done) {
  if (!r) return;
  const kv = r.source === 'academy' ? [['الكود', r.academy && r.academy.code], ['المستوى', r.academy && r.academy.level], ['الحلقة', r.academy && r.academy.circle], ['الهاتف', r.phone && ar(r.phone)]] :
    [['الهاتف', ar(r.phone)], ['السن', ar(r.age)], ['ولي الأمر', r.parent_phone && ar(r.parent_phone)]];
  const same = (r.same_phone || []).filter(x => x.member !== 'active');
  const body = '<div class="pj-tags mb">' + Prj.srcBadge(r.source) + '</div><dl class="kv mb">' + kv.filter(x => x[1]).map(x => '<dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd>').join('') + '</dl>' +
    (r.same_phone ? '<div class="pj-warn">الرقم ده مسجّل قبل كده. هل هو نفس الشخص؟</div><div class="pj-pick mb">' +
      same.map((x, i) => '<label><input type="radio" name="pjlink" value="' + x.id + '"' + (i === 0 ? ' checked' : '') + '><span class="t">أيوه: ' + esc(x.name) + ' (' + esc(x.code) + ')</span>' + (x.academy ? badge('الأكاديمية', 'bg-blue') : '') + '</label>').join('') +
      r.same_phone.filter(x => x.member === 'active').map(x => '<label class="off"><input type="radio" disabled><span class="t">' + esc(x.name) + ' (' + esc(x.code) + ')</span>' + badge('في الرحلة أصلًا', 'bg-gray') + '</label>').join('') +
      '<label><input type="radio" name="pjlink" value="new"' + (same.length ? '' : ' checked') + '><span class="t">لأ، شخص تاني (اعمله حساب جديد)</span></label></div>' : '') +
    '<h3 style="font-size:1rem;color:var(--forest)" class="mb">مشرف المتابعة</h3>' + Prj.supPick(o.follow, o.per_follow);
  modal({
    title: 'تسكين ' + r.full_name, body, sticky: true, actions: [
      {
        html: ic('check') + ' اقبل وسكّن', cls: 'btn-primary', onClick: async m => {
          const s = m.body.querySelector('input[name=pjsup]:checked'), k = m.body.querySelector('input[name=pjlink]:checked');
          if (!s) throw new Error('اختار مشرف متابعة');
          const res = await rpc('prj_accept', { p_request: r.id, p_supervisor: s.value, p_link: k && k.value !== 'new' ? k.value : null, p_new: !!(k && k.value === 'new') });
          m.close(); if (done) done();
          if (res.password) showCreds({ title: 'اتقبل ✓ — ابعتله بياناته', head: PRJ_NAME, page: 'tawheed.html', name: res.full_name, login: res.code, password: res.password, phone: res.phone, note: 'مشرف المتابعة: ' + res.supervisor });
          else toast('اتسكّن مع ' + res.supervisor + ' ✓ — بيدخل بحسابه الحالي', 'ok');
        }
      }, { label: 'إلغاء', cls: 'btn-outline', close: true }]
  });
};

/* ── طلاب الرحلة ── */
Prj.students = async function (el) {
  const st = pickState('pjstu', { sup: '', q: '' });
  const [o, all] = await Promise.all([Prj.ov(), rpc('prj_students')]);
  const sel = new Set();
  if (!all.length) { el.innerHTML = '<div class="card">' + emptyHtml('لسه مفيش طلاب مسكّنين — ابدأ من «الطلبات»', '👥') + '</div>'; return; }
  el.innerHTML = '<div class="card"><div class="card-head"><div class="filters"><select id="ps-s">' + optHtml([{ v: '', t: 'كل المشرفين (' + ar(o.active) + ')' }].concat(o.follow.map(s => ({ v: s.id, t: s.name + ' (' + ar(s.n) + ')' })), o.no_sup ? [{ v: 'none', t: 'من غير مشرف' }] : [], [{ v: 'stopped', t: 'الموقوفين' }]), st.sup) + '</select><div class="search">' + ic('search') + '<input type="text" id="ps-q" placeholder="ابحث بالاسم أو الكود" value="' + esc(st.q) + '"></div></div></div><div class="card-body p0" id="ps-l"></div><div class="save-bar"><div class="sum" id="ps-n"></div><button class="btn btn-primary" id="ps-mv" disabled>' + ic('move') + ' نقل المحددين</button></div></div>';
  const list = el.querySelector('#ps-l');
  const draw = () => {
    const rows = all.filter(s => (st.sup === 'stopped' ? s.status === 'stopped' : s.status === 'active' && (!st.sup || (st.sup === 'none' ? !s.supervisor_id : s.supervisor_id === st.sup))) && matches(s.full_name + ' ' + s.code, st.q));
    list.innerHTML = rows.length ? rows.map(s => '<div class="pj-li wrap">' + (s.status === 'active' ? '<input type="checkbox" data-ck="' + s.id + '" aria-label="تحديد" style="width:20px;height:20px;accent-color:#1e5c36"' + (sel.has(s.id) ? ' checked' : '') + '>' : '') +
      '<span class="tx"><b>' + esc(s.full_name) + '</b><small>' + esc(s.code) + (s.circle ? ' • ' + esc(s.circle) : '') + ' • ' + (s.last_login ? 'آخر دخول ' + esc(ago(s.last_login)) : 'لسه ما دخلش') + '</small><span class="pj-tags">' + Prj.srcBadge(s.source) + (s.status === 'stopped' ? badge('موقوف', 'bg-red') : badge(s.supervisor || 'من غير مشرف', s.supervisor ? 'bg-green' : 'bg-red')) + '</span></span><span class="acts">' +
      (s.phone ? '<a class="btn btn-outline" target="_blank" rel="noopener" href="' + esc(waLink(s.phone, '')) + '" aria-label="واتساب ' + esc(s.full_name) + '">' + ic('whatsapp') + ' واتساب</a>' : '') + '<button class="btn btn-outline" data-more="' + s.id + '">خيارات</button></span></div>').join('') : emptyHtml('مفيش طلاب هنا', '👥');
    foot();
  };
  const foot = () => { el.querySelector('#ps-n').textContent = sel.size ? 'محدد: ' + ar(sel.size) : 'حدد طلاب عشان تنقلهم لمشرف تاني'; el.querySelector('#ps-mv').disabled = !sel.size; };
  const move = ids => {
    modal({
      title: ids.length === 1 ? 'نقل ' + all.find(s => s.id === ids[0]).full_name : 'نقل ' + arCount(ids.length, 'طالب', 'طالبين', 'طلاب', 'طالب'), body: Prj.supPick(o.follow, o.per_follow), sticky: true,
      actions: [{ html: ic('move') + ' انقل', cls: 'btn-primary', onClick: async m => { const s = m.body.querySelector('input[name=pjsup]:checked'); if (!s) throw new Error('اختار مشرف متابعة'); await rpc('prj_move', { p_students: ids, p_supervisor: s.value }); toast('اتنقل ✓', 'ok'); m.close(); App.refresh(); } }, { label: 'إلغاء', cls: 'btn-outline', close: true }]
    });
  };
  el.querySelector('#ps-s').onchange = e => { st.sup = e.target.value; sel.clear(); draw(); };
  el.querySelector('#ps-q').oninput = debounce(e => { st.q = e.target.value; draw(); });
  el.querySelector('#ps-mv').onclick = () => move(Array.from(sel));
  list.onchange = e => { const c = e.target.closest('[data-ck]'); if (c) { if (c.checked) sel.add(c.dataset.ck); else sel.delete(c.dataset.ck); foot(); } };
  list.onclick = e => {
    const b = e.target.closest('[data-more]'); if (!b) return; const s = all.find(x => x.id === b.dataset.more);
    const acts = [];
    if (s.status === 'active') acts.push({ html: ic('move') + ' نقل لمشرف تاني', cls: 'btn-primary', onClick: m => { m.close(); move([s.id]); } });
    if (s.source === 'new') acts.push({ html: ic('key') + ' كلمة مرور جديدة', cls: 'btn-outline', onClick: async m => { if (!await confirmBox('كلمة مرور جديدة لـ<b>' + esc(s.full_name) + '</b>؟ القديمة هتبطل.', 'أيوه')) return; const r = await rpc('prj_student_password', { p_student: s.id }); m.close(); showCreds({ head: PRJ_NAME, page: 'tawheed.html', name: r.full_name, login: r.code, password: r.password, phone: r.phone }); } });
    acts.push(s.status === 'active' ? { label: 'إيقاف من الرحلة', cls: 'btn-danger', onClick: async m => { if (!await confirmBox('توقف <b>' + esc(s.full_name) + '</b> من الرحلة؟ مكانه هيفضى، وبياناته هتفضل محفوظة' + (s.source === 'academy' ? '، وحسابه في الأكاديمية مش هيتأثر' : '') + '.', 'أيوه، وقّفه', true)) return; await rpc('prj_member_set', { p_student: s.id, p_active: false }); toast('اتوقف ✓', 'ok'); m.close(); App.refresh(); } } :
      { label: 'رجّعه للرحلة', cls: 'btn-primary', onClick: async m => { const p = m.body.querySelector('input[name=pjsup]:checked'); if (!p) throw new Error('اختار مشرف متابعة'); await rpc('prj_member_set', { p_student: s.id, p_active: true, p_supervisor: p.value }); toast('رجع ✓', 'ok'); m.close(); App.refresh(); } });
    modal({
      title: s.full_name, body: '<dl class="kv mb">' + [['الكود', s.code], ['الهاتف', s.phone && ar(s.phone)], ['السن', s.age && ar(s.age)], ['ولي الأمر', s.parent_phone && ar(s.parent_phone)], ['الحلقة', s.circle], ['مشرف المتابعة', s.supervisor], ['انضم', fmtDT(s.joined_at)]].filter(x => x[1]).map(x => '<dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd>').join('') + '</dl>' + (s.status === 'stopped' ? Prj.supPick(o.follow, o.per_follow) : ''), actions: acts
    });
  };
  draw();
};

/* ── الموظفين ── */
/* كلمة مرور جديدة لكل اللي لسه ما دخلوش + كارت لكل واحد (نسخ • واتساب • طباعة) — بتظهر مرة واحدة ومابتتحفظش */
Prj.teamCreds = async function (list) {
  if (!await confirmBox('هتطلع كلمة مرور جديدة لـ<b>' + arCount(list.length, 'موظف واحد', 'موظفين', 'موظفين', 'موظف') + '</b> لسه ما دخلوش.<br>بتظهر <b>مرة واحدة</b>. لو كنت بعت لحد منهم كارت أو كلمة مرور قبل كده، <b>هتبطل</b> ولازم تبعتله الجديدة.', 'طلّع البيانات')) return;
  const m = modal({ title: 'بيانات الدخول للفريق', body: loadingHtml('بيجهّز البيانات…'), wide: true, sticky: true, actions: [{ html: ic('print') + ' طباعة الكل', cls: 'btn-outline', onClick: () => { if (out.length) printSlips(out); } }, { label: 'خلصت', cls: 'btn-primary', onClick: async () => await confirmBox('بعتّ لكل الفريق؟ البيانات مش هتظهر تاني بعد القفل.', 'أيوه، اقفل') }] });
  const out = [], bad = [], base = location.origin + location.pathname.replace(/[^/]*$/, '');
  for (const r of list) { try { const c = await rpc('prj_staff_password', { p_user: r.id }); out.push({ head: 'فريق ' + PRJ_NAME, page: 'staff.html', extra: PRJ_JOB[r.job], name: c.full_name, login: c.login, password: c.password, phone: c.phone }); } catch (e) { bad.push(r.full_name + ': ' + e.message); } }
  const msg = c => 'السلام عليكم ورحمة الله\nحسابك في فريق ' + PRJ_NAME + ' (' + c.extra + ')\n\nاسم الدخول: ' + c.login + '\nكلمة المرور: ' + c.password + '\n\nالدخول من هنا:\n' + base + 'staff.html\n\nبعد أول دخول تقدر تغيّر اسم الدخول وكلمة المرور من الإعدادات.';
  m.body.innerHTML = '<div class="pj-warn">ابعت لكل واحد بياناته دلوقتي. كلمات المرور مش هتظهر تاني بعد ما تقفل.</div>' + (bad.length ? '<div class="form-err show">' + bad.map(esc).join('<br>') + '</div>' : '') +
    '<div class="pj-crs">' + out.map((c, i) => '<div class="pj-cr"><div class="hd"><b>' + esc(c.name) + '</b>' + badge(c.extra, PRJ_JOB_CLS[list.find(r => r.login === c.login).job]) + '</div><dl><dt>اسم الدخول</dt><dd dir="ltr">' + esc(c.login) + '</dd><dt>كلمة المرور</dt><dd dir="ltr" class="pw">' + esc(c.password) + '</dd></dl><div class="ac"><button class="btn btn-outline" data-cp="' + i + '">' + ic('copy') + ' نسخ</button><a class="btn btn-primary" target="_blank" rel="noopener" data-wa="' + i + '" href="' + esc(waLink(c.phone || '', msg(c))) + '">' + ic('whatsapp') + ' واتساب</a></div></div>').join('') + '</div>';
  m.body.onclick = e => { const c = e.target.closest('[data-cp]'), w = e.target.closest('[data-wa]'); if (c) copyText(msg(out[c.dataset.cp])); const k = c || w; if (k) k.closest('.pj-cr').classList.add('sent'); };
};
Prj.staff = async function (el) {
  const rows = await rpc('prj_staff_list'); const isAdm = ME.role === 'admin';
  const jobs = Object.keys(PRJ_JOB).filter(k => k !== 'manager' || isAdm).map(k => ({ v: k, t: PRJ_JOB[k] }));
  const news = rows.filter(r => r.is_active && !r.last_login && (r.job !== 'manager' || isAdm));
  const creds = (r, title) => showCreds({ title, head: 'فريق ' + PRJ_NAME, page: 'staff.html', name: r.full_name, login: r.login, password: r.password, phone: r.phone });
  el.innerHTML = '<button class="btn btn-gold mb" id="pf-add" style="width:100%;justify-content:center;min-height:48px">' + ic('plus') + ' إضافة موظف</button>' +
    (news.length ? '<section class="pj-info mb"><b>' + arCount(news.length, 'موظف واحد لسه ما دخلش', 'موظفين لسه ما دخلوش', 'موظفين لسه ما دخلوش', 'موظف لسه ما دخلش') + '</b><br>لو بعتلهم الكروت خلاص، استنى لما يدخلوا. الزرار ده بيعمل كلمات مرور جديدة ويبطّل القديمة.<button class="btn btn-primary mt" id="pf-all" style="width:100%;justify-content:center;min-height:46px">' + ic('key') + ' كلمات مرور جديدة للي ما دخلوش</button></section>' : '') +
    (rows.length ? Object.keys(PRJ_JOB).map(k => {
      const l = rows.filter(r => r.job === k); if (!l.length) return '';
      return '<div class="card"><div class="card-head"><h3>' + PRJ_JOB[k] + ' ' + badge(ar(l.length), 'bg-gray') + '</h3></div><div class="card-body p0">' + l.map(r => '<div class="pj-li wrap"><span class="tx"><b>' + esc(r.full_name) + '</b><small><span dir="ltr">' + esc(r.login) + '</span> • ' + (r.last_login ? 'آخر دخول ' + esc(ago(r.last_login)) : 'لسه ما دخلش') + '</small><span class="pj-tags">' + (r.is_active ? '' : badge('موقوف', 'bg-red')) + (k === 'follow' ? badge(arCount(r.students, 'طالب واحد', 'طالبين', 'طلاب', 'طالب').replace(/^٠ طالب$/, 'مفيش طلاب'), 'bg-green') : '') + '</span></span>' +
        (k === 'manager' && !isAdm ? '' : '<span class="acts"><button class="btn btn-outline" data-ed="' + r.id + '">' + ic('edit') + ' تعديل</button><button class="btn btn-outline" data-pw="' + r.id + '">' + ic('key') + ' كلمة مرور</button></span>') + '</div>').join('') + '</div></div>';
    }).join('') : '<div class="card">' + emptyHtml('لسه ما أضفتش حد من الفريق', '👥') + '</div>');
  const all = el.querySelector('#pf-all'); if (all) all.onclick = () => Prj.teamCreds(news);
  el.querySelector('#pf-add').onclick = () => formModal({
    title: 'إضافة موظف', submit: 'اعمل الحساب', fields: [
      { k: 'job', l: 'الوظيفة', t: 'select', o: jobs, v: isAdm && !rows.some(r => r.job === 'manager') ? 'manager' : 'follow', req: true, full: true },
      { k: 'name', l: 'الاسم', req: true, full: true }, { k: 'phone', l: 'رقم الهاتف (واتساب)', t: 'tel', full: true, hint: 'اسم الدخول وكلمة المرور بيتعملوا لوحدهم، وبيظهروا مرة واحدة' }],
    onSubmit: async v => { const r = await rpc('prj_staff_create', { p_job: v.job, p_name: v.name, p_phone: v.phone || null }); App.refresh(); setTimeout(() => creds(r, 'اتعمل حساب ' + PRJ_JOB[v.job] + ' ✓'), 60); }
  });
  el.onclick = async e => {
    const d = e.target.closest('[data-ed]'), p = e.target.closest('[data-pw]');
    if (d) {
      const r = rows.find(x => x.id === d.dataset.ed);
      formModal({
        title: 'تعديل ' + r.full_name, fields: [{ k: 'full_name', l: 'الاسم', v: r.full_name, req: true, full: true }, { k: 'phone', l: 'رقم الهاتف', t: 'tel', v: r.phone, full: true }, { k: 'job', l: 'الوظيفة', t: 'select', o: jobs, v: r.job, full: true }, { k: 'is_active', l: 'الحساب شغال', t: 'check', v: r.is_active, full: true, hint: 'لو شلت العلامة، الموظف مش هيقدر يدخل خالص' }],
        onSubmit: async v => { await rpc('prj_staff_update', { p_user: r.id, p: v }); toast('اتحفظ ✓', 'ok'); App.refresh(); }
      });
    }
    if (p) {
      const r = rows.find(x => x.id === p.dataset.pw);
      if (!await confirmBox('كلمة مرور جديدة لـ<b>' + esc(r.full_name) + '</b>؟ القديمة هتبطل.', 'أيوه')) return;
      try { creds(await rpc('prj_staff_password', { p_user: r.id }), 'كلمة مرور جديدة'); } catch (er) { toast(er.message, 'err'); }
    }
  };
};

/* ── الدروس ── */
Prj.lastSaturday = function () { const d = new Date(); while (d.getDay() !== 6) d.setDate(d.getDate() - 1); return localISO(d); };
Prj.lessonForm = function (l, rows) {
  const next = rows.reduce((m, x) => Math.max(m, x.no), 0) + 1;
  const m = formModal({
    title: l ? 'تعديل الدرس ' + ar(l.no) : 'درس جديد', submit: l ? 'حفظ' : 'نزّل الدرس', fields: [
      { k: 'no', l: 'رقم الدرس', t: 'number', v: l ? l.no : next, req: true }, { k: 'lesson_date', l: 'تاريخ الدرس (السبت)', t: 'date', v: l ? l.lesson_date : rows.some(x => x.lesson_date === Prj.lastSaturday()) ? addDaysISO(Prj.lastSaturday(), 7) : Prj.lastSaturday(), req: true },
      { k: 'title', l: 'عنوان الدرس', v: l && l.title, req: true, full: true },
      { k: 'video_url', l: 'لينك الفيديو', t: 'url', v: l && l.video_url, full: true, ph: 'https://youtu.be/…', attrs: 'dir="ltr"', hint: 'يوتيوب أو جوجل درايف. لو درايف: المشاركة لازم تكون «أي حد معاه اللينك»' },
      { k: 'pv', t: 'html', html: '<div id="pj-pv"></div>', full: true },
      { k: 'is_published', l: 'ظاهر للطلاب', t: 'check', v: l ? l.is_published || !l.video_url : true }, { k: 'notify', l: 'ابعت إشعار للطلاب', t: 'check', v: !l || !l.published_at }],
    onOpen: b => {
      const u = b.querySelector('#f_video_url'), pv = b.querySelector('#pj-pv');
      const show = () => { const v = u.value.trim(); pv.innerHTML = !v ? '' : Prj.video(v) ? Prj.videoHtml(v, 'معاينة') : '<div class="pj-warn" style="margin:0">اللينك ده مش لينك فيديو يوتيوب أو ملف على درايف.</div>'; };
      u.oninput = debounce(show, 350); show();
    },
    onSubmit: async v => {
      if (v.video_url && !Prj.video(v.video_url)) throw new Error('اللينك مش صحيح — انسخ لينك الفيديو نفسه');
      delete v.pv; const r = await rpc('prj_lesson_save', { p_id: l ? l.id : null, p: v });
      toast(r.notified ? 'نزل الدرس ووصل إشعار لـ ' + ar(r.notified) + ' ✓' : 'اتحفظ ✓', 'ok'); App.refresh();
    }
  });
  return m;
};
Prj.lessonsAdmin = async function (el) {
  const rows = await Prj.lessons(); const mgr = Prj._me && Prj._me.mgr;
  el.innerHTML = (mgr ? '<button class="btn btn-gold mb" id="pl-add" style="width:100%;justify-content:center;min-height:48px">' + ic('plus') + ' درس جديد</button>' : '') +
    '<div class="card"><div class="card-body p0">' + (rows.length ? rows.map(l => '<div class="pj-li wrap"><span class="no">' + ar(l.no) + '</span><span class="tx"><b>' + esc(l.title) + '</b><small>' + esc(fmtDate(l.lesson_date, true)) + '</small><span class="pj-tags">' + (l.is_published ? badge('ظاهر للطلاب', 'bg-green') : badge('مسودة', 'bg-gray')) + '</span></span><span class="acts">' + (l.video_url ? '<button class="btn btn-outline" data-v="' + l.id + '">' + ic('eye') + ' شوف</button>' : '') +
      (mgr ? '<button class="btn btn-outline" data-ed="' + l.id + '">' + ic('edit') + ' تعديل</button><button class="btn btn-danger" data-del="' + l.id + '" aria-label="حذف الدرس">' + ic('trash') + '</button>' : '') + '</span></div>').join('') : emptyHtml('لسه مفيش دروس', '🎬')) + '</div></div>';
  const add = el.querySelector('#pl-add'); if (add) add.onclick = () => { const d = rows.find(l => l.lesson_date === Prj.lastSaturday() && !l.video_url); Prj.lessonForm(d || null, rows); };   // المشرف فتح حضوره كمسودة ← كمّله بدل درس مكرر
  el.onclick = async e => {
    const f = k => { const b = e.target.closest('[data-' + k + ']'); return b && rows.find(l => l.id === b.dataset[k]); };
    const v = f('v'), d = f('ed'), x = f('del');
    if (v) Prj.openLesson(v); if (d) Prj.lessonForm(d, rows);
    if (x && await confirmBox('تحذف الدرس ' + ar(x.no) + ' «' + esc(x.title) + '»؟ الحذف نهائي.', 'احذف', true)) { try { await rpc('prj_lesson_delete', { p_id: x.id }); toast('اتحذف ✓', 'ok'); App.refresh(); } catch (er) { toast(er.message, 'err'); } }
  };
};

/* ── سجل العمليات ── */
Prj.log = async function (el) {
  let rows = [], size = 60;
  el.innerHTML = '<div class="card"><div class="card-body p0" id="lg"></div></div>';
  const box = el.querySelector('#lg');
  const jobs = t => String(t || '').replace(/\b(manager|follow|exams|scribe)\b/g, k => PRJ_JOB[k]);
  const load = async () => {
    const r = await q(db.from('prj_log').select('*').order('id', { ascending: false }).range(rows.length, rows.length + size - 1)); rows = rows.concat(r);
    box.innerHTML = rows.length ? rows.map(l => '<div class="pj-log"><b>' + esc(l.action) + '</b>' + (l.target ? ': ' + esc(l.target) : '') + (l.details ? '<small>' + esc(jobs(l.details)) + '</small>' : '') + '<small>' + esc(fmtDT(l.at)) + (l.actor_name ? ' • ' + esc(l.actor_name) : '') + '</small></div>').join('') + (r.length === size ? '<div style="text-align:center;padding:12px"><button class="btn btn-outline" id="lg-m">المزيد</button></div>' : '') : emptyHtml('لسه مفيش عمليات', '🕘');
    const m = box.querySelector('#lg-m'); if (m) m.onclick = () => load().catch(e => toast(e.message, 'err'));
  };
  await load();
};

/* ── حسابي: الموظف بيغيّر اسم الدخول وكلمة المرور بنفسه (الاسم بالدالة prj_my_login) ── */
Prj.account = function (el) {
  Mod.settings(el);
  if (ME.role !== 'project') return;
  const pw = el.querySelector('#st-pw');
  pw.insertAdjacentHTML('beforebegin', '<p class="muted mt">تقدر تغيّر اسم الدخول وكلمة المرور لحاجة سهلة عليك في أي وقت.</p><button class="btn btn-outline mt" id="st-lg">' + ic('user') + ' تغيير اسم الدخول</button> ');
  el.querySelector('#st-lg').onclick = Prj.changeLogin;
};
Prj.changeLogin = function () {
  formModal({
    title: 'تغيير اسم الدخول', submit: 'غيّر الاسم', fields: [
      { k: 'login', l: 'اسم الدخول الجديد', req: true, full: true, ph: 'ahmed', attrs: 'dir="ltr" style="text-align:right" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="24"', hint: 'حروف إنجليزي وأرقام من غير مسافات (٣ على الأقل)' },
      { k: 'pv', t: 'html', html: '<div class="pj-info" id="lg-pv">اسمك الحالي: <b dir="ltr">' + esc(loginOf(ME)) + '</b></div>', full: true },
      { k: 'pass', l: 'كلمة المرور الحالية', t: 'password', req: true, full: true, attrs: 'autocomplete="current-password"' }],
    onOpen: b => {
      const i = b.querySelector('#f_login'), pv = b.querySelector('#lg-pv');
      i.oninput = () => { const v = Prj.loginName(i.value); pv.innerHTML = v ? 'هتدخل بعد كده بـ: <b dir="ltr">m-' + esc(v) + '</b>' : 'اسمك الحالي: <b dir="ltr">' + esc(loginOf(ME)) + '</b>'; };
    },
    onSubmit: async v => {
      const n = Prj.loginName(v.login), pass = loginPass(v.pass, ME.role);
      if (!/^[a-z][a-z0-9]{2,19}$/.test(n)) throw new Error('اسم الدخول حروف إنجليزي وأرقام بس، يبدأ بحرف، من ٣ لـ ٢٠');
      const r = await rpc('prj_my_login', { p_login: n, p_password: pass });
      ME.username = r.username;
      await db.auth.signInWithPassword({ email: r.username, password: pass }).catch(() => {});   // الجلسة تاخد الاسم الجديد
      App.refresh();
      setTimeout(() => modal({ title: 'اتغيّر اسم الدخول ✓', body: '<p>من دلوقتي ادخل بـ:</p><div class="cred-box"><div class="c-l">اسم الدخول</div><div class="c-v">' + esc(r.login) + '</div></div><p class="muted">كلمة المرور زي ما هي.</p>', actions: [{ html: ic('copy') + ' نسخ', cls: 'btn-outline', onClick: () => { copyText(r.login); } }, { label: 'تمام', cls: 'btn-primary', close: true }] }), 60);
    }
  });
};
Prj.loginName = v => en(String(v || '').replace(_INVIS_RE, '')).toLowerCase().replace(/\s+/g, '').split('@')[0].replace(/^m-/, '');

/* ── الإعدادات ── */
Prj.settings = async function (el) {
  const o = await Prj.ov();
  const link = location.origin + location.pathname.replace(/[^/]*$/, '') + 'tawheed.html';
  el.innerHTML = '<div class="card"><div class="card-head"><h3>' + ic('settings') + ' إعدادات الرحلة</h3></div><div class="card-body">' +
    '<div class="pj-sw"><div><b>انضمام طلاب الأكاديمية ' + badge(o.join_open ? 'مفتوح' : 'مقفول', o.join_open ? 'bg-green' : 'bg-gray') + '</b><small>أيقونة «انضم للرحلة» في رئيسية الطالب</small></div><button class="btn ' + (o.join_open ? 'btn-outline' : 'btn-primary') + '" data-tg="join_open">' + (o.join_open ? 'اقفل' : 'افتح') + '</button></div>' +
    '<div class="pj-sw"><div><b>التسجيل الجديد ' + badge(o.register_open ? 'مفتوح' : 'مقفول', o.register_open ? 'bg-green' : 'bg-gray') + '</b><small>للي مالهمش حساب في الأكاديمية</small></div><button class="btn ' + (o.register_open ? 'btn-outline' : 'btn-primary') + '" data-tg="register_open">' + (o.register_open ? 'اقفل' : 'افتح') + '</button></div>' +
    '<div class="form-grid mt">' + fieldHtml({ k: 'capacity', l: 'عدد الأماكن في الرحلة', t: 'number', v: o.capacity }) + fieldHtml({ k: 'per_follow', l: 'أقصى عدد طلاب لكل مشرف متابعة', t: 'number', v: o.per_follow }) + '</div><button class="btn btn-primary mt" id="pg-save">حفظ الأعداد</button></div></div>' +
    '<div class="card"><div class="card-head"><h3>' + ic('link') + ' لينك الرحلة</h3></div><div class="card-body"><p dir="ltr" style="text-align:right;font-weight:700;word-break:break-all">' + esc(link) + '</p><div class="row mt"><button class="btn btn-outline" id="pg-cp">' + ic('copy') + ' نسخ</button><a class="btn btn-outline" target="_blank" rel="noopener" href="' + esc('https://wa.me/?text=' + encodeURIComponent(PRJ_NAME + '\nالتسجيل والدخول من هنا:\n' + link)) + '">' + ic('whatsapp') + ' واتساب</a></div></div></div><div id="pg-acc"></div>';
  Prj.account(el.querySelector('#pg-acc'));
  const save = async p => { const r = await rpc('prj_settings_save', { p }); toast(r.notified ? 'اتفتح ووصل إشعار لـ ' + ar(r.notified) + ' طالب ✓' : 'اتحفظ ✓', 'ok'); App.refresh(); };
  el.querySelectorAll('[data-tg]').forEach(b => b.onclick = async () => {
    const k = b.dataset.tg, on = !o[k];
    if (k === 'join_open' && on && !o.announced && !await confirmBox('أول ما تفتح، هيوصل <b>إشعار لكل طلاب الأكاديمية</b> إن الرحلة فتحت باب الانضمام (مرة واحدة بس). تفتح دلوقتي؟', 'افتح وابعت الإشعار')) return;
    b.disabled = true; try { await save({ [k]: on }); } catch (e) { toast(e.message, 'err'); b.disabled = false; }
  });
  el.querySelector('#pg-save').onclick = async e => {
    const c = num(el.querySelector('#f_capacity').value), n = num(el.querySelector('#f_per_follow').value);
    if (!Number.isInteger(c) || !Number.isInteger(n) || c < 1 || n < 1) return toast('اكتب أرقام صحيحة', 'err');
    e.target.disabled = true; try { await save({ capacity: c, per_follow: n }); } catch (er) { toast(er.message, 'err'); e.target.disabled = false; }
  };
  el.querySelector('#pg-cp').onclick = () => copyText(link);
};

/* ═══════════ مشرف المتابعة ═══════════ */
Prj.follow = sup => rpc('prj_follow_data', { p_sup: sup || null });
Prj.attPct = function (s) { const v = Object.values(s.att), c = v.filter(a => a.s === 'present' || a.s === 'late').length, n = v.filter(a => a.s !== 'excused').length; return { came: c, n, absent: v.filter(a => a.s === 'absent').length, p: pct(c, n) }; };
Prj.exAvg = function (s, exams) { let g = 0, t = 0, done = 0; exams.forEach(e => { const x = s.ex[e.id]; if (!x) return; done++; if (x.score != null) { g += Number(x.score); t += Number(e.total); } }); return { done, p: pct(g, t) }; };
Prj.hello = s => 'السلام عليكم ورحمة الله وبركاته\n' + s.full_name.split(' ')[0] + '، معاك ' + ME.full_name + ' من ' + PRJ_NAME + '.\n';
/* مين محتاج متابعة وليه */
Prj.needs = function (d) {
  const ls = d.lessons.slice().reverse(), out = [];
  d.students.forEach(s => {
    const why = []; let row = 0; for (const l of ls) { const a = s.att[l.id]; if (!a) continue; if (a.s === 'absent') row++; else break; }
    if (row > 1) why.push(['غايب ' + arCount(row, 'درس', 'درسين', 'دروس', 'درس') + ' ورا بعض', 'bg-red', 'افتقدناك في آخر ' + arCount(row, 'درس', 'درسين', 'دروس', 'درس') + '. طمّنّا عليك، ومستنيينك السبت الجاي إن شاء الله.']);
    else if (row === 1) why.push(['غاب آخر درس', 'bg-gold', 'افتقدناك في درس السبت اللي فات. الفيديو على الموقع لو حابب تشوفه، ومستنيينك السبت الجاي إن شاء الله.']);
    const ex = d.exams.filter(e => !e.closed && !s.ex[e.id]);
    if (ex.length) why.push(['ما حلّش ' + (ex.length > 1 ? arCount(ex.length, '', 'اختبارين', 'اختبارات', 'اختبار') : 'اختبار الدرس ' + ar(ex[0].lesson_no)), 'bg-blue', 'فيه اختبار على الموقع لسه ما حلّيتوش: ' + ex.map(e => e.title).join('، ') + '. حلّه قبل ما يقفل.']);
    if (!s.last_login) why.push(['لسه ما دخلش الموقع', 'bg-gray', 'لسه ما دخلتش على صفحة الرحلة. ادخل بالكود ' + s.code + ' من هنا:\n' + location.origin + location.pathname.replace(/[^/]*$/, '') + 'tawheed.html']);
    if (why.length) out.push({ s, why, w: row * 10 + why.length });
  });
  return out.sort((a, b) => b.w - a.w);
};
Prj.startLesson = async function (sat) {
  if (!await confirmBox('تبدأ حضور درس <b>' + esc(fmtDate(sat, true)) + '</b>؟<br>الدرس هيتضاف كمسودة، والمدير هيكمّل عنوانه والفيديو.', 'أيوه، ابدأ')) return;
  try { const r = await rpc('prj_lesson_start'); App.pageState.pjatt = { lesson: r.id }; if (App.cur === 'attendance') App.refresh(); else location.hash = 'attendance'; } catch (e) { toast(e.message, 'err'); }
};
Prj.followHome = async function (el) {
  const d = await Prj.follow(), n = d.students.length, l = d.lessons[d.lessons.length - 1], need = Prj.needs(d);
  const rec = l ? d.students.filter(s => s.att[l.id]).length : 0, cnt = k => d.students.filter(s => l && s.att[l.id] && s.att[l.id].s === k).length;
  el.innerHTML = '<section class="pj-card"><div class="pj-row">' + Prj.cover(66) + '<div><h2>' + PRJ_NAME + '</h2><p>' + esc(welcomeText()) + '<br>معاك ' + arCount(n, 'طالب واحد', 'طالبين', 'طلاب', 'طالب').replace(/^٠ طالب$/, '٠ طلاب') + '</p></div></div></section>' +
    (!n ? '<div class="card">' + emptyHtml('لسه ما اتسكّنش معاك طلاب — مدير المشروع بيوزّعهم', '👥') + '</div>' :
      (l ? '<div class="card"><div class="card-head"><h3>' + ic('checksq') + ' حضور الدرس ' + esc(Prj.ord(l.no)) + '</h3>' + (rec >= n ? badge('كامل ✓', 'bg-green') : badge('اتسجّل ' + ar(rec) + ' من ' + ar(n), 'bg-gold')) + '</div><div class="card-body"><p class="pj-sub mb">' + esc(fmtDate(l.lesson_date, true)) + ' • ' + esc(l.title) + '</p>' +
        (rec ? '<div class="pj-tags mb">' + ['present', 'late', 'absent', 'excused'].map(k => badge(ATT_AR[k] + ' ' + ar(cnt(k)), ATT_CLS[k])).join('') + '</div>' : '') +
        '<a class="btn ' + (rec >= n ? 'btn-outline' : 'btn-gold') + '" style="width:100%;justify-content:center;min-height:48px" href="#attendance">' + (rec >= n ? 'راجع الحضور' : rec ? 'كمّل الحضور' : 'سجّل الحضور') + '</a></div></div>' : '') +
      (d.can_start ? '<button class="btn ' + (l && rec < n ? 'btn-outline' : 'btn-gold') + ' mb" id="fh-st" style="width:100%;justify-content:center;min-height:48px">' + ic('plus') + ' ابدأ حضور درس ' + esc(fmtDate(d.saturday, true)) + '</button>' : '') +
      '<div class="card"><div class="card-head"><h3>' + ic('users') + ' محتاجين متابعة ' + (need.length ? badge(ar(need.length), 'bg-red') : '') + '</h3></div><div class="card-body p0">' + (need.length ? need.map(x => '<div class="pj-li wrap"><span class="tx"><b>' + esc(x.s.full_name) + '</b><span class="pj-tags">' + x.why.map(w => badge(w[0], w[1])).join('') + '</span></span><span class="acts">' + Prj.wa(x.s.phone, Prj.hello(x.s) + x.why[0][2]) + '<button class="btn btn-outline" data-st="' + x.s.id + '">' + ic('eye') + ' ملفه</button></span></div>').join('') : emptyHtml('كل طلابك ماشيين تمام', '✅')) + '</div></div>');
  const b = el.querySelector('#fh-st'); if (b) b.onclick = () => Prj.startLesson(d.saturday);
  el.onclick = e => { const x = e.target.closest('[data-st]'); if (x) Prj.stuModal(d.students.find(s => s.id === x.dataset.st), d); };
};
/* ── تسجيل حضور الدرس (حاضر • متأخر • غائب • بعذر) ── */
Prj.attendance = async function (el) {
  const st = pickState('pjatt', { lesson: '', sup: '' }), mgr = Prj._me.mgr;
  const [d, o] = await Promise.all([Prj.follow(st.sup), mgr ? Prj.ov() : null]);
  const start = d.can_start ? '<button class="btn btn-outline mb" id="pa-st" style="width:100%;justify-content:center;min-height:46px">' + ic('plus') + ' ابدأ حضور درس ' + esc(fmtDate(d.saturday, true)) + '</button>' : '';
  const bindStart = () => { const b = el.querySelector('#pa-st'); if (b) b.onclick = () => Prj.startLesson(d.saturday); };
  if (!d.lessons.length) { el.innerHTML = '<div class="card">' + emptyHtml('لسه مفيش دروس', '🗓️') + '</div>' + start; return bindStart(); }
  const ls = d.lessons.slice().reverse(); if (!ls.some(l => l.id === st.lesson)) st.lesson = ls[0].id;
  const l = ls.find(x => x.id === st.lesson), studs = d.students, K = ['present', 'late', 'absent', 'excused'];
  const orig = {}, cur = {}, open = {}; studs.forEach(s => { const a = s.att[l.id] || { s: null, n: '' }; orig[s.id] = { s: a.s, n: a.n || '' }; cur[s.id] = { s: a.s, n: a.n || '' }; });
  const dirty = id => cur[id].s !== orig[id].s || cur[id].s && cur[id].n.trim() !== orig[id].n, ch = () => studs.filter(s => dirty(s.id));
  el.innerHTML = start + '<div class="pj-top2"><div class="fld"><label for="pa-l">الدرس</label><select id="pa-l">' + optHtml(ls.map(x => ({ v: x.id, t: 'الدرس ' + Prj.ord(x.no) + ' — ' + fmtDate(x.lesson_date, true) })), st.lesson) + '</select></div>' +
    (mgr ? '<div class="fld"><label for="pa-s">المشرف</label><select id="pa-s">' + optHtml([{ v: '', t: 'كل الطلاب' }].concat(o.follow.map(f => ({ v: f.id, t: f.name + ' (' + ar(f.n) + ')' }))), st.sup) + '</select></div>' : '<div class="pj-cnt"><b>' + ar(studs.length) + '</b>طلابك</div>') + '</div>' +
    (l.locked ? '<div class="pj-warn">فات أسبوع على الدرس ده، فالتعديل بقى من مدير المشروع بس.</div>' : '') +
    (studs.length ? '<div class="card"><div class="card-head"><h3>' + esc(l.title) + '</h3>' + (l.locked ? '' : '<button class="btn btn-xs btn-outline" id="pa-all">' + ic('checksq') + ' الكل حاضر</button>') + '</div><div class="card-body p0"><div id="pa-r"></div><div class="save-bar"><div class="sum" id="pa-n"></div>' + (l.locked ? '' : '<button class="btn btn-primary" id="pa-sv">' + ic('check') + ' حفظ</button>') + '</div></div></div>' : '<div class="card">' + emptyHtml('مفيش طلاب هنا', '👥') + '</div>');
  bindStart();
  const leave = async () => !ch().length || await confirmBox('فيه حضور لسه ما اتحفظش — تسيبه؟', 'أيوه، سيبه', true);
  el.querySelector('#pa-l').onchange = async e => { if (!await leave()) { e.target.value = st.lesson; return; } st.lesson = e.target.value; Prj.attendance(el); };
  const ss = el.querySelector('#pa-s'); if (ss) ss.onchange = async e => { if (!await leave()) { e.target.value = st.sup; return; } st.sup = e.target.value; Prj.attendance(el); };
  if (!studs.length) return;
  const box = el.querySelector('#pa-r');
  const row = s => {
    const c = cur[s.id], note = open[s.id] || !!c.n;
    return '<div class="att-row pj-att' + (dirty(s.id) ? ' dirty' : '') + '" data-id="' + s.id + '"><div class="nm">' + esc(s.full_name) + (mgr && !st.sup ? ' <small class="muted">' + esc(s.supervisor || '') + '</small>' : '') + '</div>' + (l.locked ? '' : '<button class="att-nb' + (note ? ' on' : '') + '" data-nb aria-label="ملاحظة على ' + esc(s.full_name) + '">' + ic('edit', 16) + ' ملاحظة</button>') +
      '<div class="att-opts" role="group" aria-label="حضور ' + esc(s.full_name) + '">' + K.map(k => '<button class="att-opt ' + k + (c.s === k ? ' on' : '') + '" data-s="' + k + '" aria-pressed="' + (c.s === k) + '"' + (l.locked ? ' disabled' : '') + '>' + ATT_AR[k] + '</button>').join('') + '</div>' +
      (note ? '<div class="att-extra"><input type="text" data-n maxlength="300" placeholder="' + (c.s === 'excused' ? 'العذر' : 'ملاحظة') + '" value="' + esc(c.n) + '"' + (l.locked ? ' disabled' : '') + '></div>' : '') + '</div>';
  };
  const sum = () => {
    const c = { present: 0, late: 0, absent: 0, excused: 0, none: 0 }; studs.forEach(s => c[cur[s.id].s || 'none']++);
    el.querySelector('#pa-n').innerHTML = K.map(k => badge(ATT_AR[k] + ' ' + ar(c[k]), ATT_CLS[k])).join('') + (c.none ? badge('فاضل ' + ar(c.none), 'bg-gray') : '');
    const b = el.querySelector('#pa-sv'); if (b) b.disabled = !ch().length;
  };
  const draw = () => { box.innerHTML = studs.map(row).join(''); sum(); };
  const one = (id, foc) => { box.querySelector('[data-id="' + id + '"]').outerHTML = row(studs.find(s => s.id === id)); sum(); if (foc) { const i = box.querySelector('[data-id="' + id + '"] [data-n]'); if (i) i.focus(); } };
  box.onclick = e => {
    const r = e.target.closest('.att-row'); if (!r || l.locked) return; const id = r.dataset.id;
    if (e.target.closest('[data-nb]')) { open[id] = !(open[id] || cur[id].n); return one(id, open[id]); }
    const b = e.target.closest('[data-s]'); if (b) { cur[id].s = cur[id].s === b.dataset.s ? null : b.dataset.s; one(id); }
  };
  box.oninput = e => { if (!e.target.hasAttribute('data-n')) return; const r = e.target.closest('.att-row'); cur[r.dataset.id].n = e.target.value; r.classList.toggle('dirty', dirty(r.dataset.id)); sum(); };
  const all = el.querySelector('#pa-all'); if (all) all.onclick = () => { studs.forEach(s => { if (!cur[s.id].s) cur[s.id].s = 'present'; }); draw(); };
  const sv = el.querySelector('#pa-sv'); if (sv) sv.onclick = async () => {
    sv.disabled = true; sv.textContent = 'جاري الحفظ…';
    try { await rpc('prj_att_save', { p_lesson: l.id, p_rows: ch().map(s => ({ student_id: s.id, status: cur[s.id].s, note: cur[s.id].n })) }); toast('اتحفظ الحضور ✓', 'ok'); Prj.attendance(el); }
    catch (e) { toast(e.message, 'err'); sv.disabled = false; sv.innerHTML = ic('check') + ' حفظ'; }
  };
  draw();
};
/* ── متابعة الطلاب (المشرف: طلابه • المدير: الكل + Excel) ── */
Prj.followUp = async function (el) {
  const st = pickState('pjfu', { sup: '', q: '' }), mgr = Prj._me.mgr;
  const [d, o] = await Promise.all([Prj.follow(st.sup), mgr ? Prj.ov() : null]);
  if (!d.students.length && !st.sup) { el.innerHTML = '<div class="card">' + emptyHtml(mgr ? 'لسه مفيش طلاب مسكّنين' : 'لسه ما اتسكّنش معاك طلاب', '👥') + '</div>'; return; }
  el.innerHTML = '<div class="card"><div class="card-head"><div class="filters">' + (mgr ? '<select id="fu-s" aria-label="المشرف">' + optHtml([{ v: '', t: 'كل المشرفين' }].concat(o.follow.map(f => ({ v: f.id, t: f.name + ' (' + ar(f.n) + ')' }))), st.sup) + '</select>' : '') + '<div class="search">' + ic('search') + '<input type="text" id="fu-q" placeholder="ابحث بالاسم أو الكود" value="' + esc(st.q) + '"></div></div>' + (mgr ? '<button class="btn btn-sm btn-outline" id="fu-x">' + ic('download') + ' Excel</button>' : '') + '</div><div class="card-body p0" id="fu-l"></div></div>';
  const list = el.querySelector('#fu-l');
  const draw = () => {
    const rows = d.students.filter(s => matches(s.full_name + ' ' + s.code, st.q));
    list.innerHTML = rows.length ? rows.map(s => {
      const a = Prj.attPct(s), x = Prj.exAvg(s, d.exams);
      return '<button class="pj-li" type="button" data-st="' + s.id + '"><span class="tx"><b>' + esc(s.full_name) + '</b><small>' + esc(s.code) + (mgr ? ' • ' + esc(s.supervisor || 'من غير مشرف') : ' • ' + (s.last_login ? 'آخر دخول ' + esc(ago(s.last_login)) : 'لسه ما دخلش')) + '</small><span class="pj-tags">' + (a.n ? badge('حضر ' + ar(a.came) + ' من ' + ar(a.n), a.p >= 75 ? 'bg-green' : a.p >= 50 ? 'bg-gold' : 'bg-red') : badge('مفيش حضور لسه', 'bg-gray')) + (d.exams.length ? badge('حلّ ' + ar(x.done) + ' من ' + ar(d.exams.length) + ' اختبار' + (x.p != null ? ' • ' + fmtNum(x.p, 0) + '٪' : ''), 'bg-blue') : '') + '</span></span>' + ic('eye') + '</button>';
    }).join('') : emptyHtml('مفيش نتايج', '🔍');
  };
  draw();
  list.onclick = e => { const b = e.target.closest('[data-st]'); if (b) Prj.stuModal(d.students.find(s => s.id === b.dataset.st), d); };
  el.querySelector('#fu-q').oninput = debounce(e => { st.q = e.target.value; draw(); });
  const f = el.querySelector('#fu-s'); if (f) f.onchange = () => { st.sup = f.value; Prj.followUp(el); };
  const x = el.querySelector('#fu-x'); if (x) x.onclick = () => downloadCSV('متابعة ' + PRJ_NAME + '.csv', [['الطالب', 'الكود', 'المشرف', 'حضر', 'غاب', 'نسبة الحضور', 'اختبارات اتحلّت', 'متوسط الدرجات'].concat(d.lessons.map(l => 'الدرس ' + l.no))].concat(d.students.map(s => { const a = Prj.attPct(s), g = Prj.exAvg(s, d.exams); return [s.full_name, s.code, s.supervisor || '', a.came, a.absent, a.p == null ? '' : a.p + '%', g.done + '/' + d.exams.length, g.p == null ? '' : g.p + '%'].concat(d.lessons.map(l => s.att[l.id] ? ATT_AR[s.att[l.id].s] : '')); })));
};
Prj.stuModal = function (s, d) {
  if (!s) return; const a = Prj.attPct(s), g = Prj.exAvg(s, d.exams), ls = d.lessons.slice().reverse();
  modal({
    title: s.full_name, wide: true, body: '<div class="pj-tags mb">' + Prj.srcBadge(s.source) + badge(s.supervisor || 'من غير مشرف', 'bg-green') + '</div><dl class="kv mb">' + [['الكود', s.code], ['الهاتف', s.phone && ar(s.phone)], ['آخر دخول', s.last_login ? ago(s.last_login) : 'لسه ما دخلش'], ['الحضور', a.n ? 'حضر ' + ar(a.came) + ' من ' + ar(a.n) + ' (' + fmtNum(a.p, 0) + '٪)' : 'لسه'], ['متوسط الاختبارات', g.p == null ? 'لسه' : fmtNum(g.p, 0) + '٪']].filter(x => x[1]).map(x => '<dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd>').join('') + '</dl>' +
      '<h3 class="pj-h3">الدروس</h3>' + (ls.length ? ls.map(l => { const t = s.att[l.id]; return '<div class="pj-kv"><span>الدرس ' + ar(l.no) + ' <small class="muted">' + esc(fmtDate(l.lesson_date, false)) + '</small>' + (t && t.n ? '<small class="nt">' + esc(t.n) + '</small>' : '') + '</span>' + (t ? badge(ATT_AR[t.s], ATT_CLS[t.s]) : badge('ما اتسجّلش', 'bg-gray')) + '</div>'; }).join('') : '<p class="muted">لسه مفيش دروس</p>') +
      (d.exams.length ? '<h3 class="pj-h3 mt">الاختبارات</h3>' + d.exams.slice().reverse().map(e => { const x = s.ex[e.id]; return '<div class="pj-kv"><span>' + esc(e.title) + '</span>' + (x ? badge(x.score == null ? 'مستني تصحيح' : ar(x.score) + ' من ' + ar(e.total), x.score == null ? 'bg-gold' : 'bg-green') : badge(e.closed ? 'ما حلّوش' : 'لسه', e.closed ? 'bg-red' : 'bg-gray')) + '</div>'; }).join('') : ''),
    actions: (s.phone ? [{ html: ic('whatsapp') + ' واتساب', cls: 'btn-primary', onClick: () => { window.open(waLink(s.phone, Prj.hello(s)), '_blank', 'noopener'); } }] : []).concat([{ html: ic('mail') + ' رسالة على الموقع', cls: 'btn-outline', onClick: m => { m.close(); Prj.chat(s.id, s.full_name, 'student'); } }, { label: 'إغلاق', cls: 'btn-ghost', close: true }])
  });
};

/* ═══════════ مشرف الأسئلة ═══════════ */
Prj.exams = async function (el) {
  const d = await rpc('prj_exams_list'), L = d.exams; App.badge('exams', L.reduce((s, e) => s + e.pending, 0));
  const S = e => e.status === 'draft' ? badge('مسودة', 'bg-gray') : e.closed ? badge('قافل', 'bg-red') : new Date(e.open_at) > new Date() ? badge('منشور — لسه ما فتحش', 'bg-blue') : badge('منشور', 'bg-green');
  const noEx = d.lessons.filter(l => l.lesson_date <= today() && !L.some(e => e.lesson_id === l.id));
  el.innerHTML = '<button class="btn btn-gold mb" id="ex-new" style="width:100%;justify-content:center;min-height:50px;font-size:1rem">' + ic('plus') + ' اختبار جديد</button>' +
    (noEx.length && d.lessons.length ? '<div class="pj-info mb">لسه من غير اختبار: ' + noEx.slice(0, 4).map(l => 'الدرس ' + ar(l.no)).join('، ') + '</div>' : '') +
    '<div class="card"><div class="card-body p0">' + (L.length ? L.map(e => '<div class="pj-ex"><div class="hd"><b>' + esc(e.title) + '</b>' + S(e) + '</div><p class="pj-sub">الدرس ' + ar(e.lesson_no) + ' • ' + arCount(e.n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال') + ' • من ' + ar(e.total) + (e.time_limit_min ? ' • ' + minsAr(e.time_limit_min) : '') + '<br>' +
      (e.status === 'draft' ? 'لسه ما نزلش للطلاب' : 'أدّاه ' + ar(e.done) + ' من ' + ar(d.members) + (e.avg != null ? ' • المتوسط ' + fmtNum(e.avg, 0) + '٪' : '') + '<br>' + (e.closed ? 'قفل ' : 'بيقفل ') + esc(Prj.when(e.due_at))) + '</p>' + (e.pending ? '<div class="pj-tags mb">' + badge(ar(e.pending) + ' مستني تصحيح', 'bg-gold') + '</div>' : '') +
      '<div class="ac"><button class="btn btn-outline" data-ed="' + e.id + '">' + ic('edit') + (e.status === 'draft' ? ' كمّل' : ' تعديل الأسئلة') + '</button>' + (e.status === 'draft' ? '<button class="btn btn-primary" data-pub="' + e.id + '">' + ic('send') + ' انشر</button>' : '<button class="btn ' + (e.pending ? 'btn-primary' : 'btn-outline') + '" data-res="' + e.id + '">' + ic('chart') + ' النتايج</button>') +
      '<button class="btn btn-ghost" data-more="' + e.id + '">المزيد</button></div></div>').join('') : emptyHtml('لسه مفيش اختبارات', '📝')) + '</div></div>';
  el.querySelector('#ex-new').onclick = () => d.lessons.length ? Prj.examForm(null, d) : toast('لسه مفيش دروس — المدير بيضيف الدرس الأول', 'err');
  const act = async (id, a, msg) => { const r = await rpc('prj_exam_status', { p_id: id, p_action: a }); toast(r.notified ? 'اتنشر ووصل إشعار لـ ' + ar(r.notified) + ' ✓' : msg, 'ok'); App.refresh(); };
  el.onclick = async ev => {
    const f = k => { const b = ev.target.closest('[data-' + k + ']'); return b && L.find(e => e.id === b.dataset[k]); }, ed = f('ed'), pb = f('pub'), rs = f('res'), mo = f('more');
    try {
      if (ed) await Prj.examForm(ed.id, d); if (rs) Prj.examResults(rs.id);
      if (pb && await confirmBox('تنشر «' + esc(pb.title) + '»؟ هينزل للطلاب فورًا ويوصلهم إشعار.', 'انشر')) await act(pb.id, 'publish', 'اتنشر ✓');
      if (mo) {
        const A = [{ html: ic('eye') + ' معاينة زي الطالب', cls: 'btn-outline', onClick: async m => { const x = await rpc('prj_exam_get', { p_id: mo.id }); m.close(); Prj.examPreview(x.title, x.questions); } }];
        if (mo.status !== 'draft' && !mo.closed) A.push({ html: ic('lock') + ' اقفله دلوقتي', cls: 'btn-outline', onClick: async m => { if (!await confirmBox('تقفل «' + esc(mo.title) + '» دلوقتي؟ الدرجات والإجابات الصح هتظهر للطلاب، واللي لسه بيحل مش هيقدر يسلّم.', 'اقفله', true)) return; m.close(); await act(mo.id, 'close', 'اتقفل ✓'); } });
        if (mo.closed && mo.status !== 'draft') A.push({ html: ic('refresh') + ' افتحه تاني', cls: 'btn-outline', onClick: async m => { m.close(); await Prj.examForm(mo.id, d, true); } });
        A.push({ html: ic('trash') + ' حذف', cls: 'btn-danger', onClick: async m => { if (!await confirmBox('تحذف «' + esc(mo.title) + '» نهائي؟' + (mo.done ? ' درجات ' + arCount(mo.done, 'طالب', 'طالبين', 'طلاب', 'طالب') + ' هتتمسح معاه.' : ''), 'احذف', true)) return; await act(mo.id, 'delete', 'اتحذف ✓'); m.close(); } });
        modal({ title: mo.title, body: '<p class="pj-sub">الدرس ' + ar(mo.lesson_no) + ': ' + esc(mo.lesson_title) + '</p>', actions: A });
      }
    } catch (x) { toast(x.message, 'err'); }
  };
};
Prj.examForm = async function (id, d, reopen) {
  const e = id ? await rpc('prj_exam_get', { p_id: id }) : null, has = !!(e && e.started), live = !!(e && e.status !== 'draft');
  const qs = e ? e.questions.map(x => Object.assign({}, x, { answer: e.keys[x.id] })) : [];
  const less = d.lessons, noEx = less.filter(l => l.lesson_date <= today() && !d.exams.some(x => x.lesson_id === l.id)), L0 = e ? e.lesson_id : (noEx[noEx.length - 1] || less[0]).id;
  const nm = i => { const l = less.find(x => x.id === i); return l ? 'اختبار الدرس ' + Prj.ord(l.no) : ''; };
  const fri = new Date(); fri.setHours(22, 0, 0, 0); do fri.setDate(fri.getDate() + 1); while (fri.getDay() !== 5);
  const F = [{ k: 'lesson_id', l: 'الدرس', t: 'select', o: less.map(l => ({ v: l.id, t: 'الدرس ' + ar(l.no) + ': ' + l.title })), v: L0, req: true, full: true }, { k: 'title', l: 'عنوان الاختبار', v: e ? e.title : nm(L0), req: true, full: true },
    { k: 'open_at', l: 'يفتح', t: 'datetime', v: toLocalInput(e ? e.open_at : new Date().toISOString()), req: true }, { k: 'due_at', l: 'يقفل', t: 'datetime', v: toLocalInput(e && !reopen ? e.due_at : fri.toISOString()), req: true, hint: 'الدرجات بتظهر للطلاب أول ما يقفل' },
    { k: 'time_limit_min', l: 'المدة بالدقايق', t: 'number', v: e ? e.time_limit_min : 15, hint: 'فاضي = من غير وقت' }, { k: 'instructions', l: 'تعليمات (اختياري)', v: e && e.instructions }];
  const body = document.createElement('div'); body.className = 'pj-exf';
  body.innerHTML = (has ? '<div class="pj-warn">فيه طلاب حلّوا الاختبار ده. عدّل الأسئلة والإجابات زي ما تحب، وأول ما تحفظ هيتعاد التصحيح لوحده. السؤال الجديد هيتحسب صفر على اللي سلّموا.</div>' : '') + '<div class="form-grid">' + F.map(fieldHtml).join('') + '</div>' +
    '<div class="row between mt mb"><h3 class="pj-h3" style="margin:0">الأسئلة</h3><span id="q-total" class="badge bg-green"></span></div><div id="q-list"></div><div class="pj-add">' + ['mcq', 'tf', 'short', 'essay'].map(t => '<button type="button" class="btn btn-outline" data-addq="' + t + '">' + ic('plus') + ' ' + ({ mcq: 'اختيار', tf: 'صح وخطأ', short: 'إجابة قصيرة', essay: 'مقالي' })[t] + '</button>').join('') + '</div><div class="form-err"></div>' +
    (live ? '' : '<p class="pj-sub mt" style="text-align:center">بينزل للطلاب فورًا من غير موافقة المدير</p>');
  const err = body.querySelector('.form-err'), sel = body.querySelector('#f_lesson_id'), ti = body.querySelector('#f_title');
  sel.onchange = () => { if (!ti.value.trim() || /^اختبار الدرس /.test(ti.value)) ti.value = nm(sel.value); };
  Mod.qEditor(body, qs, { empty: 'ضيف أول سؤال من الزراير اللي تحت', locked: has });
  const save = async (publish, m) => {
    err.classList.remove('show');
    try {
      const v = {}; F.forEach(f => { v[f.k] = readField(body, f); if (f.req && !v[f.k]) throw new Error('اكمل: ' + f.l); if (Number.isNaN(v[f.k])) throw new Error('رقم غير صحيح: ' + f.l); });
      const r = await rpc('prj_exam_save', { p_id: id || null, p: Object.assign(v, { publish: publish || !!reopen, questions: Mod.qOut(qs) }) });
      toast(r.notified ? 'اتنشر ووصل إشعار لـ ' + ar(r.notified) + ' ✓' : r.regraded ? 'اتحفظ واتعاد تصحيح ' + ar(r.regraded) + ' ✓' : 'اتحفظ ✓', 'ok'); m.close(); App.refresh();
    } catch (x) { err.textContent = ar(x.message); err.classList.add('show'); err.scrollIntoView({ block: 'center' }); }
  };
  modal({
    title: e ? 'تعديل ' + e.title : 'اختبار جديد', body, wide: true, sticky: true,
    actions: (live ? [{ label: reopen ? 'افتحه تاني' : has ? 'حفظ وإعادة التصحيح' : 'حفظ', cls: 'btn-primary', onClick: m => save(false, m) }] : [{ html: ic('send') + ' انشر على طول', cls: 'btn-primary', onClick: m => save(true, m) }, { label: 'حفظ مسودة', cls: 'btn-outline', onClick: m => save(false, m) }])
      .concat([{ html: ic('eye') + ' معاينة', cls: 'btn-outline', onClick: () => { if (qs.length) Prj.examPreview(ti.value, qs); else toast('ضيف سؤال الأول', 'err'); } }, { label: 'إلغاء', cls: 'btn-ghost', onClick: async m => { if (!qs.length || await confirmBox('تقفل من غير حفظ؟', 'أيوه، اقفل', true)) m.close(); } }])
  });
};
Prj.examPreview = function (title, qs) {
  asgCss(); const op = t => '<div class="as-opt"><input type="radio" disabled><span>' + esc(t) + '</span></div>';
  modal({ title: 'معاينة: ' + title, wide: true, body: qs.map((x, i) => '<div class="as-q"><div class="q-t"><span class="q-num">' + ar(i + 1) + '</span><b>' + esc(x.text || '—') + '</b><small class="muted">' + ar(x.points) + ' درجة</small></div>' + (x.type === 'mcq' ? (x.options || []).map(op).join('') : x.type === 'tf' ? '<div class="as-tf">' + op('صح') + op('خطأ') + '</div>' : '<div class="as-ans muted">' + (x.type === 'short' ? 'إجابة قصيرة' : 'إجابة مقالية') + '</div>') + '</div>').join('') });
};
Prj.examResults = async function (id) {
  const m = modal({ title: 'النتايج', body: loadingHtml(), wide: true });
  const draw = async () => {
    const [e, rows] = await Promise.all([rpc('prj_exam_get', { p_id: id }), rpc('prj_exam_results', { p_id: id })]);
    const done = rows.filter(r => r.sub && r.status !== 'started'), g = done.filter(r => r.score != null), rank = r => !r.sub ? 3 : r.status === 'submitted' ? 0 : r.status === 'graded' ? 1 : 2;
    m.el.querySelector('.modal-head h3').textContent = 'نتايج ' + e.title;
    m.body.innerHTML = '<div class="stats-row"><div class="stat-card"><div class="l">أدّاه</div><div class="v">' + ar(done.length) + ' من ' + ar(rows.length) + '</div></div><div class="stat-card blue"><div class="l">المتوسط</div><div class="v">' + (g.length ? fmtNum(pct(g.reduce((s, r) => s + Number(r.score), 0), g.length * e.total), 0) + '٪' : '—') + '</div></div></div>' +
      (e.closed ? '' : '<div class="pj-info mb">الطلاب هيشوفوا درجاتهم والإجابات الصح أول ما الاختبار يقفل: ' + esc(Prj.when(e.due_at)) + '</div>') +
      '<div class="pj-list">' + rows.slice().sort((a, b) => rank(a) - rank(b) || Number(b.score || 0) - Number(a.score || 0) || byName(a, b)).map(r => '<div class="pj-li"><span class="tx"><b>' + esc(r.full_name) + '</b><small>' + (r.submitted_at ? esc(fmtDT(r.submitted_at)) : esc(r.supervisor || '')) + '</small></span>' + (!r.sub ? badge('ما حلّش', 'bg-gray') : r.status === 'started' ? badge('بدأ وما سلّمش', 'bg-gold') + (e.closed ? '' : '<button class="btn btn-outline" data-rs="' + r.sub + '">اسمحله تاني</button>') :
        (r.status === 'graded' ? '<b class="sc">' + ar(r.score) + ' <small>من ' + ar(e.total) + '</small></b>' : '') + '<button class="btn ' + (r.status === 'submitted' ? 'btn-primary' : 'btn-outline') + '" data-gr="' + r.sub + '">' + (r.status === 'submitted' ? 'صحّح' : 'إجاباته') + '</button>') + '</div>').join('') + '</div>' +
      (g.length ? '<button class="btn btn-outline mt" id="er-x">' + ic('download') + ' Excel</button>' : '');
    const x = m.body.querySelector('#er-x'); if (x) x.onclick = () => downloadCSV('نتايج ' + e.title + '.csv', [['الطالب', 'الكود', 'المشرف', 'الدرجة', 'من', 'الحالة']].concat(rows.map(r => [r.full_name, r.code, r.supervisor || '', r.score == null ? '' : r.score, e.total, !r.sub ? 'ما حلّش' : r.status === 'graded' ? 'اتصحّح' : r.status === 'submitted' ? 'مستني تصحيح' : 'ما سلّمش'])));
    m.body.onclick = async ev => {
      const b = ev.target.closest('[data-gr]'), t = ev.target.closest('[data-rs]');
      if (b) Prj.examGrade(e, rows.find(r => r.sub === b.dataset.gr), draw);
      if (t) { const r = rows.find(z => z.sub === t.dataset.rs); if (await confirmBox('تسمح لـ<b>' + esc(r.full_name) + '</b> يحل الاختبار من الأول؟', 'أيوه')) { try { await rpc('prj_exam_grade', { p_sub: r.sub, p_manual: {}, p_reset: true }); toast('اتسمحله ووصله إشعار ✓', 'ok'); draw(); } catch (x2) { toast(x2.message, 'err'); } } }
    };
  };
  draw().catch(x => { m.body.innerHTML = emptyHtml(x.message, '⚠️'); });
};
Prj.examGrade = function (e, r, done) {
  asgCss(); const body = document.createElement('div'), man = r.manual || {}, isMan = x => x.type === 'essay' || x.type === 'short' && !(e.keys[x.id] || []).length;
  body.innerHTML = e.questions.map((x, i) => { const m = asgMark(x, (r.answers || {})[x.id], isMan(x) ? null : e.keys[x.id]); return '<div class="as-q"><div class="q-t"><span class="q-num">' + ar(i + 1) + '</span><b>' + esc(x.text) + '</b><small class="muted">' + ar(x.points) + ' درجة</small></div><div class="as-ans">' + (m.empty ? '<span class="muted">ما جاوبش</span>' : m.shown) + '</div>' + m.mark + (isMan(x) ? '<label class="pj-gr">الدرجة <input class="gr-in" inputmode="decimal" data-m="' + esc(x.id) + '" data-x="' + x.points + '" value="' + esc(man[x.id] == null ? '' : man[x.id]) + '"> من ' + ar(x.points) + '</label>' : '') + '</div>'; }).join('') +
    (e.questions.some(isMan) ? fieldHtml({ k: 'fb', l: 'ملاحظة للطالب (اختياري)', t: 'textarea', v: r.feedback, full: true }) : '');
  const again = { label: 'اسمحله يحل تاني', cls: 'btn-ghost', onClick: async m => { if (!await confirmBox('تمسح تسليم <b>' + esc(r.full_name) + '</b> وتسمحله يحل من الأول؟', 'أيوه', true)) return; await rpc('prj_exam_grade', { p_sub: r.sub, p_manual: {}, p_reset: true }); toast('اتسمحله ✓', 'ok'); m.close(); done(); } };
  modal({
    title: r.full_name, body, wide: true, actions: (e.questions.some(isMan) ? [{
      label: 'حفظ الدرجة', cls: 'btn-primary', onClick: async m => {
        const o = {}; body.querySelectorAll('[data-m]').forEach(i => { const v = num(i.value); if (Number.isNaN(v) || v != null && (v < 0 || v > +i.dataset.x)) throw new Error('فيه درجة سؤال غلط'); if (v != null) o[i.dataset.m] = v; });
        const s = await rpc('prj_exam_grade', { p_sub: r.sub, p_manual: o, p_feedback: body.querySelector('#f_fb').value }); toast('اتصحّح ✓ الدرجة ' + ar(s.score) + ' من ' + ar(e.total), 'ok'); m.close(); done();
      }
    }] : []).concat(e.closed ? [] : [again], [{ label: 'إغلاق', cls: 'btn-outline', close: true }])
  });
};

/* ═══════════ مشرف التفريغ ═══════════ */
Prj.transcripts = async function (el) {
  const L = await rpc('prj_transcripts_list'), T = { published: ['نزل للطلاب', 'bg-green'], working: ['قيد التفريغ', 'bg-gold'] };
  App.badge('transcripts', L.filter(l => !l.status).length);
  el.innerHTML = '<div class="pj-info mb">ارفع ملف الـ PDF على جوجل درايف، وحط لينكه هنا. الغلاف بيتعمل لوحده، وعليه ملحوظة «الشيخ لم يراجع التفريغ».</div><div class="card"><div class="card-head"><h3>' + ic('book') + ' الدروس</h3></div><div class="card-body p0">' + (L.length ? L.map(l => {
    const t = T[l.status] || ['لم يبدأ', 'bg-gray'];
    return '<div class="pj-li wrap"><span class="no pj-cn c' + (l.no % 3) + '">' + ar(l.no) + '</span><span class="tx"><b>الدرس ' + esc(Prj.ord(l.no)) + '</b><small>' + esc(l.title) + '</small><span class="pj-tags">' + badge(t[0], t[1]) + (l.scribe ? badge(l.mine ? 'معاك' : 'مع ' + l.scribe, 'bg-blue') : '') + '</span></span><span class="acts">' +
      (!l.status ? '<button class="btn btn-primary" data-cl="' + l.id + '">استلم</button>' : l.status === 'working' ? '<button class="btn btn-gold" data-up="' + l.id + '">' + ic('link') + ' ارفع</button>' + (l.mine || Prj._me.mgr ? '<button class="btn btn-ghost" data-un="' + l.id + '">سيبه</button>' : '') : '<button class="btn btn-outline" data-up="' + l.id + '">' + ic('edit') + ' تعديل</button>') +
      (l.video_url ? '<button class="btn btn-outline" data-v="' + l.id + '">' + ic('eye') + ' الفيديو</button>' : '') + '</span></div>';
  }).join('') : emptyHtml('لسه مفيش دروس', '📖')) + '</div></div>';
  el.onclick = async e => {
    const f = k => { const b = e.target.closest('[data-' + k + ']'); return b && L.find(l => l.id === b.dataset[k]); }, c = f('cl'), n = f('un'), u = f('up'), v = f('v');
    if (v) Prj.openLesson(v); if (u) Prj.trForm(u);
    try {
      if (c) { await rpc('prj_tr_claim', { p_lesson: c.id }); toast('الدرس ' + ar(c.no) + ' بقى معاك ✓', 'ok'); App.refresh(); }
      if (n && await confirmBox('تسيب تفريغ الدرس ' + ar(n.no) + '؟ هيرجع متاح لأي مشرف تفريغ.', 'أيوه، سيبه')) { await rpc('prj_tr_claim', { p_lesson: n.id, p_on: false }); App.refresh(); }
    } catch (x) { toast(x.message, 'err'); App.refresh(); }
  };
};
Prj.trForm = function (l) {
  const first = !l.published_at;
  formModal({
    title: (l.status === 'published' ? 'تعديل تفريغ الدرس ' : 'رفع تفريغ الدرس ') + Prj.ord(l.no), submit: first ? 'نزّله للطلاب' : 'حفظ', fields: [
      { k: 'url', l: 'لينك ملف الـ PDF على جوجل درايف', t: 'url', v: l.url, req: true, full: true, ph: 'https://drive.google.com/file/d/…', attrs: 'dir="ltr"', hint: 'لازم المشاركة تكون: «أي حد معاه اللينك يقدر يشوف»' },
      { k: 'pv', t: 'html', full: true, html: '<div class="pj-pvw">' + Prj.trCover(l.no) + '<div><b>ده شكله عند الطالب</b><p class="pj-sub">الغلاف بيتعمل لوحده برقم الدرس، والملحوظة بتتكتب عليه تلقائي.</p><button type="button" class="btn btn-outline" id="tr-t" disabled>' + ic('eye') + ' جرّب اللينك</button></div></div>' },
      { k: 'show', l: 'ظاهر للطلاب', t: 'check', v: true }].concat(first ? [{ k: 'notify', l: 'ابعت إشعار للطلاب', t: 'check', v: true }] : []),
    onOpen: b => {
      const u = b.querySelector('#f_url'), t = b.querySelector('#tr-t'), ok = () => { const v = Prj.video(u.value.trim()); return v && v.kind === 'drive' ? v : null; };
      u.oninput = () => { t.disabled = !ok(); }; u.oninput(); t.onclick = () => Prj.openTr({ no: l.no, tr: u.value.trim() });
    },
    onSubmit: async v => { const r = await rpc('prj_tr_save', { p_lesson: l.id, p_url: v.url, p_publish: v.show, p_notify: v.notify !== false }); toast(r.notified ? 'نزل ووصل إشعار لـ ' + ar(r.notified) + ' ✓' : 'اتحفظ ✓', 'ok'); App.refresh(); }
  });
};

/* ── في لوحة مدير الأكاديمية ── */
Prj.adminPage = async function (el) {
  const o = await Prj.ov(), st = o.staff || {};
  el.innerHTML = '<section class="pj-card"><div class="pj-row">' + Prj.cover(92) + '<div><h2>' + PRJ_NAME + '</h2><p>المسكّنين ' + ar(o.active) + ' من ' + ar(o.capacity) + '<br>طلبات مستنية: ' + ar(o.waiting) + '</p></div></div><div class="pj-acts"><a class="btn btn-gold" href="dashboard_project.html">افتح لوحة الرحلة</a></div></section>' +
    (o.staff_new ? '<div class="pj-info mb">فيه ' + arCount(o.staff_new, 'موظف واحد', 'موظفين', 'موظفين', 'موظف') + ' من فريق الرحلة لسه ما دخلوش. <a href="dashboard_project.html#staff">شوف مين فيهم</a></div>' : '') +
    (st.manager ? '' : '<div class="pj-warn">لسه مفيش مدير للمشروع. افتح لوحة الرحلة ← «الموظفين» ← «إضافة موظف»، واختار «مدير المشروع».</div>');
};
