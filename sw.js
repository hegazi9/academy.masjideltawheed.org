/* أكاديمية التوحيد العلمية — sw.js: عامل الخدمة (إشعارات الموبايل + فتح الصفحات من غير نت)
   • الملفات بتتجاب من النت الأول دايماً (أحدث نسخة) — المحفوظ للطوارئ بس */
const VERSION = 'aca-2026-12-27c';
const CORE = ['app.html', 'app.css', 'core.js', 'modules.js', 'pwa.js', 'config.js', 'logo.png', 'icon-192.png', 'badge-96.png', 'manifest.json', 'journey.js', 'journey.css', 'kitab-altawheed.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).catch(() => null).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
function offline() {
  return new Response('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مفيش إنترنت</title></head>' +
    '<body style="font-family:Tahoma,Arial;text-align:center;padding:70px 20px;color:#0f2318;background:#f5f7f5"><img src="icon-192.png" width="90" alt=""><h2>مفيش اتصال بالإنترنت</h2><p>اتأكد من النت وجرّب تاني.</p>' +
    '<button onclick="location.reload()" style="padding:12px 26px;border-radius:12px;border:0;background:#1e5c36;color:#fff;font-size:16px">إعادة المحاولة</button></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // Supabase والخطوط: من النت مباشرة
  e.respondWith(fetch(req).then(res => {
    if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => null); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? offline() : Response.error()))));
});

/* إشعار جاي من send-push */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  const title = d.title || 'أكاديمية التوحيد العلمية';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '', icon: 'icon-192.png', badge: 'badge-96.png', dir: 'rtl', lang: 'ar',
    tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || 'app.html' }
  }));
});
/* الضغط على الإشعار ← يفتح الصفحة المطلوبة (أو يرجع للتطبيق المفتوح) */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || 'app.html', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const page = target.split('#')[0];
    for (const c of list) {
      if (c.url.split('#')[0] === page && 'focus' in c) {
        if ('navigate' in c) c.navigate(target).catch(() => null);
        return c.focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});
