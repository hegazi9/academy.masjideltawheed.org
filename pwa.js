/* أكاديمية التوحيد العلمية — pwa.js: تطبيق الموبايل (التثبيت على الشاشة الرئيسية + إشعارات الموبايل Push)
   • بيتحمّل في كل اللوحات بعد modules.js • sw.js = عامل الخدمة (الإشعارات + فتح الصفحات من غير نت) */
'use strict';
const PWA = (function () {
  const swOk = 'serviceWorker' in navigator && window.isSecureContext !== false;
  const pushOk = swOk && 'PushManager' in window && 'Notification' in window;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  let deferred = null;
  const regP = swOk ? navigator.serviceWorker.register('sw.js').catch(e => { console.warn('sw', e); return null; }) : Promise.resolve(null);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; renderBar(); });
  window.addEventListener('appinstalled', () => { deferred = null; renderBar(); if (typeof toast === 'function') toast('اتثبّت التطبيق ✓', 'ok'); });

  function keyBytes(b64) {
    const s = String(b64).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(s + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function vapidKey() {
    const k = window.REF && REF.settings ? REF.settings.vapid_public : null;
    if (typeof k === 'string' && k.length > 60) return k;
    try {
      const r = await fetch(CFG.url + '/functions/v1/send-push?key=1', { headers: { apikey: CFG.key } });
      const j = await r.json();
      if (j && j.public_key) { if (window.REF && REF.settings) REF.settings.vapid_public = j.public_key; return j.public_key; }
    } catch (e) { console.warn('vapid', e); }
    return null;
  }
  async function currentSub() {
    const r = await regP; if (!r || !r.pushManager) return null;
    try { return await r.pushManager.getSubscription(); } catch (e) { return null; }
  }
  function state() {
    if (!pushOk) return isIOS && !standalone() ? 'ios-install' : 'unsupported';
    return Notification.permission;   // default | granted | denied
  }
  /* تفعيل الإشعارات على الجهاز ده (silent = من غير أسئلة — لو كانت متفعّلة قبل كده) */
  async function enable(silent) {
    const s = state();
    if (s === 'ios-install') { if (!silent) toast('على الآيفون: ثبّت التطبيق الأول (زر المشاركة ← «إضافة إلى الشاشة الرئيسية») وافتحه من الأيقونة', 'err'); return false; }
    if (s === 'unsupported') { if (!silent) toast('المتصفح ده مابيدعمش الإشعارات — جرّب Chrome', 'err'); return false; }
    let perm = Notification.permission;
    if (perm === 'default') { if (silent) return false; perm = await Notification.requestPermission(); }
    if (perm !== 'granted') { if (!silent) toast('الإشعارات مقفولة — افتحها من إعدادات الموقع في المتصفح (🔒 جنب العنوان)', 'err'); renderBar(); return false; }
    const r = await regP;
    if (!r) { if (!silent) toast('تعذّر تشغيل التطبيق على الجهاز ده', 'err'); return false; }
    await navigator.serviceWorker.ready;
    const key = await vapidKey();
    if (!key) { if (!silent) toast('خدمة الإشعارات لسه مش جاهزة — جرّب بعد شوية', 'err'); return false; }
    let sub = await currentSub();
    if (sub && sub.options && sub.options.applicationServerKey) {
      const a = new Uint8Array(sub.options.applicationServerKey), b = keyBytes(key);
      if (a.length !== b.length || a.some((x, i) => x !== b[i])) { await sub.unsubscribe().catch(() => { }); sub = null; }
    }
    if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    const j = sub.toJSON();
    await rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_ua: navigator.userAgent.slice(0, 300) });
    try { sessionStorage.setItem('aca_push', ME.id); } catch (e) { }
    renderBar();
    if (!silent) toast('اتفعّلت الإشعارات على الجهاز ده ✓', 'ok');
    return true;
  }
  async function disable() {
    const sub = await currentSub();
    if (sub) { try { await rpc('push_unsubscribe', { p_endpoint: sub.endpoint }); } catch (e) { console.warn(e); } await sub.unsubscribe().catch(() => { }); }
    try { sessionStorage.removeItem('aca_push'); } catch (e) { }
    toast('اتقفلت الإشعارات على الجهاز ده', 'ok');
  }
  async function beforeLogout() {
    const sub = await currentSub();
    if (sub) { try { await rpc('push_unsubscribe', { p_endpoint: sub.endpoint }); } catch (e) { } }
  }
  async function install() {
    if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch (e) { } deferred = null; renderBar(); return; }
    iosHelp();
  }
  function iosHelp() {
    modal({
      title: 'تثبيت التطبيق',
      body: isIOS ? '<p style="line-height:2">على الآيفون (من Safari):<br>١. اضغط زر <b>المشاركة</b> (المربع والسهم لفوق)<br>٢. اختار <b>«إضافة إلى الشاشة الرئيسية»</b><br>٣. افتح التطبيق من الأيقونة الجديدة وفعّل الإشعارات من «الإعدادات»</p>'
        : '<p style="line-height:2">من Chrome: افتح القايمة (⋮) فوق ← اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.</p>'
    });
  }
  /* شريط صغير فوق الصفحة: ثبّت التطبيق • فعّل الإشعارات */
  const DISMISS = 'aca_pwa_hide';
  function hidden(k) { try { const t = +localStorage.getItem(DISMISS + k) || 0; return Date.now() - t < 5 * 86400000; } catch (e) { return false; } }
  function hide(k) { try { localStorage.setItem(DISMISS + k, Date.now()); } catch (e) { } renderBar(); }
  function renderBar() {
    const bar = document.getElementById('pwa-bar'); if (!bar || !window.ME) return;
    if (App.o && App.cur !== App.o.home) { bar.innerHTML = ''; return; }   // الرئيسية بس
    const tips = [];
    const s = state();
    if (s === 'default' && !hidden('push')) tips.push(['push', '🔔 <b>فعّل الإشعارات</b> عشان يوصلك كل جديد على موبايلك (الغياب • الواجبات • الإعلانات • الرسائل)', 'تفعيل']);
    if (!standalone() && deferred && !hidden('inst')) tips.push(['inst', '📲 <b>ثبّت تطبيق الأكاديمية</b> على موبايلك — يفتح بضغطة زي أي تطبيق', 'تثبيت']);
    if (s === 'ios-install' && !hidden('ios')) tips.push(['ios', '📲 على الآيفون: <b>ثبّت التطبيق</b> (مشاركة ← «إضافة إلى الشاشة الرئيسية») عشان توصلك الإشعارات', 'إزاي؟']);
    bar.innerHTML = tips.map(t => '<div class="pwa-tip" data-k="' + t[0] + '"><span class="grow">' + t[1] + '</span><button class="btn btn-xs btn-primary" data-go="' + t[0] + '">' + t[2] + '</button><button class="icon-btn" data-x="' + t[0] + '" title="إخفاء">' + ic('x') + '</button></div>').join('');
    bar.onclick = async e => {
      const x = e.target.closest('[data-x]'); if (x) return hide(x.dataset.x);
      const g = e.target.closest('[data-go]'); if (!g) return;
      if (g.dataset.go === 'push') { g.disabled = true; try { await enable(false); } catch (er) { toast(er.message || String(er), 'err'); } g.disabled = false; renderBar(); }
      else install();
    };
  }
  /* كارت في «الإعدادات» */
  async function settingsCard(box) {
    if (!box) return;
    const s = state(), sub = await currentSub();
    const on = s === 'granted' && !!sub;
    const stTxt = { granted: on ? '✅ مفعّلة على الجهاز ده' : '⚠️ مسموحة بس الجهاز مش متسجّل', denied: '⛔ مقفولة من إعدادات المتصفح', default: '⏸️ مش مفعّلة', 'ios-install': '📲 ثبّت التطبيق الأول (آيفون)', unsupported: '❌ المتصفح ده مابيدعمهاش' }[s];
    box.innerHTML = '<div class="card"><div class="card-head"><h3>' + ic('bell') + ' التطبيق والإشعارات</h3></div><div class="card-body">' +
      '<dl class="kv"><dt>التطبيق</dt><dd>' + (standalone() ? '✅ شغال كتطبيق' : 'من المتصفح') + '</dd><dt>الإشعارات</dt><dd>' + stTxt + '</dd></dl>' +
      '<div class="row mt">' + (on ? '' : '<button class="btn btn-primary btn-sm" data-a="on">' + ic('bell') + ' تفعيل الإشعارات</button>') +
      (on ? '<button class="btn btn-outline btn-sm" data-a="test">' + ic('send') + ' إشعار تجريبي</button><button class="btn btn-ghost btn-sm" data-a="off">إيقاف على الجهاز ده</button>' : '') +
      (!standalone() ? '<button class="btn btn-outline btn-sm" data-a="inst">📲 تثبيت التطبيق</button>' : '') + '</div>' +
      (s === 'denied' ? '<p class="muted small mt">افتح إعدادات الموقع من المتصفح (🔒 جنب العنوان) ← الإشعارات ← سماح، وبعدين ارجع هنا.</p>' : '') +
      '<p class="muted small mt">الإشعارات بتوصل للحساب اللي داخل على الجهاز ده • لو خرجت من الحساب بتقف لوحدها.</p></div></div>';
    box.onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      b.disabled = true;
      try {
        if (b.dataset.a === 'on') await enable(false);
        if (b.dataset.a === 'off') await disable();
        if (b.dataset.a === 'inst') await install();
        if (b.dataset.a === 'test') { await rpc('push_test'); toast('اتبعت — المفروض يوصلك إشعار خلال ثواني', 'ok'); setTimeout(() => Notif.count(), 1500); }
      } catch (er) { toast(er.message || String(er), 'err'); }
      b.disabled = false;
      settingsCard(box);
    };
  }
  /* بعد فتح اللوحة: الشريط + مزامنة الاشتراك لو الإشعارات متفعّلة */
  function afterInit() {
    renderBar();
    window.addEventListener('hashchange', renderBar);
    let done = null; try { done = sessionStorage.getItem('aca_push'); } catch (e) { }
    if (pushOk && Notification.permission === 'granted' && done !== (window.ME && ME.id)) enable(true).catch(e => console.warn('push sync', e));
  }
  if (typeof App !== 'undefined') {
    const init = App.init;
    App.init = function (o) { const r = init.call(this, o); try { afterInit(); } catch (e) { console.warn('pwa', e); } return r; };
  }
  return { enable, disable, install, beforeLogout, settingsCard, renderBar, state };
})();
window.PWA = PWA;
