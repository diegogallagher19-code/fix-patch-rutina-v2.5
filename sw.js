/* ================== sw.js ==================
   Service worker con gestión de versiones y actualización automática.

   1) Notificaciones en 2do plano vía registration.showNotification()
      (mejor que `new Notification()` en iOS/Safari).
   2) App shell cacheado para que abra offline.
   3) Versionado explícito (SW_VERSION): cada release nueva cambia este
      número, lo que crea un cache nuevo y dispara el flujo de
      "actualización disponible" que maneja js/services/pwaService.js.
   4) Estrategias de caché distintas según el tipo de archivo:
        - HTML (navegación): network-first → si hay internet, siempre
          la versión más nueva; si no, cae al cache.
        - JS / CSS / manifest: stale-while-revalidate → responde al
          toque desde caché y en paralelo pide la versión fresca para
          la próxima vez (así la app abre rápido pero no queda pegada
          en una versión vieja para siempre).
        - Iconos/imagenes: cache-first (casi nunca cambian).
   5) "Limpieza inteligente": en cada activate se borran todos los
      caches que no correspondan a la versión actual, y pwaService
      expone clearCache() para que el usuario la dispare a mano desde
      Ajustes avanzados. */

const SW_VERSION = 'v14'; // subido junto con el fix del watchdog de arranque (index.html/app.js)
const CACHE_NAME = `mi-rutina-${SW_VERSION}`;

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './js/app.js',
  './js/config.js',
  './js/state.js',
  './js/ui/dashboard.js',
  './js/ui/calendar.js',
  './js/ui/scheduleEditor.js',
  './js/ui/budget.js',
  './js/ui/stats.js',
  './js/ui/settings.js',
  './js/ui/advancedSettings.js',
  './js/ui/advancedStats.js',
  './js/ui/onboarding.js',
  './js/ui/modal.js',
  './js/services/storageService.js',
  './js/services/notificationService.js',
  './js/services/alarmService.js',
  './js/services/weatherService.js',
  './js/services/mealService.js',
  './js/services/cloudService.js',
  './js/services/progressService.js',
  './js/services/achievementsService.js',
  './js/services/pwaService.js',
  './js/services/motivationService.js',
  './js/widgets/progressWidget.js',
  './js/widgets/streakWidget.js',
  './js/widgets/weeklyWidget.js',
  './js/widgets/budgetWidget.js',
  './js/widgets/contributionCalendar.js',
  './js/widgets/motivationWidget.js',
  './js/utils/charts.js',
  './js/utils/feedback.js',
  './js/utils/theme.js',
];

const IMAGE_EXT = /\.(png|jpg|jpeg|svg|webp|ico)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // A propósito NO usamos cache.addAll(): si un solo archivo fallara
      // (404, red lenta, etc.) addAll descarta TODO el precaché sin
      // avisar. Cacheando uno por uno, un fallo puntual no le quita
      // el modo offline al resto de la app.
      Promise.allSettled(
        CORE_ASSETS.map((url) =>
          fetch(url, { cache: 'no-cache' })
            .then((res) => { if (res.ok) return cache.put(url, res); })
            .catch(() => {})
        )
      )
    )
  );
  // No hacemos skipWaiting() automático: esperamos a que el usuario
  // confirme la actualización desde el indicador de la app (o a que
  // no haya ninguna pestaña abierta todavía).
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if(!event.data) return;
  if(event.data.type === 'SKIP_WAITING'){
    self.skipWaiting();
  }
  if(event.data.type === 'GET_VERSION'){
    const port = event.ports && event.ports[0];
    if(port) port.postMessage({ version: SW_VERSION });
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin !== self.location.origin) return;

  // Navegación / HTML: siempre intenta traer lo último primero.
  if(req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')){
    event.respondWith(networkFirst(req));
    return;
  }

  // Imágenes: casi nunca cambian, cache-first.
  if(IMAGE_EXT.test(url.pathname)){
    event.respondWith(cacheFirst(req));
    return;
  }

  // JS / manifest / resto: stale-while-revalidate.
  event.respondWith(staleWhileRevalidate(req));
});

async function networkFirst(req){
  try{
    const fresh = await fetch(req);
    const cache = await caches.open(CACHE_NAME);
    cache.put(req, fresh.clone());
    return fresh;
  }catch(e){
    const cached = await caches.match(req);
    return cached || caches.match('./index.html');
  }
}

async function cacheFirst(req){
  const cached = await caches.match(req);
  if(cached) return cached;
  try{
    const fresh = await fetch(req);
    const cache = await caches.open(CACHE_NAME);
    cache.put(req, fresh.clone());
    return fresh;
  }catch(e){
    return cached;
  }
}

async function staleWhileRevalidate(req){
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req);
  const networkPromise = fetch(req).then((fresh) => {
    cache.put(req, fresh.clone());
    return fresh;
  }).catch(() => cached);
  return cached || networkPromise;
}

/* Push real (solo se activa si se configura VAPID_PUBLIC_KEY en js/config.js) */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload;
  try { payload = event.data.json(); } catch (e) { payload = { title: 'Mi Rutina', body: event.data.text() }; }
  event.waitUntil(
    self.registration.showNotification(payload.title || 'Mi Rutina', {
      body: payload.body || '',
      icon: 'icons/icon-192.png',
      tag: payload.tag,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      const existing = clientsArr.find((c) => 'focus' in c);
      if (existing) return existing.focus();
      return self.clients.openWindow('./index.html');
    })
  );
});
