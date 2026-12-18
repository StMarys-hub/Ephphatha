/**
 * EPHPHATHA SERVICE WORKER (v3.7.8)
 * - HTML navigations: Network-First with Offline Cache Fallback (fresh deploys load immediately)
 * - Static JS / CSS / Fonts / JSON: Stale-While-Revalidate with normalized cache keys
 *   (preserves `?v=` version query strings so deploys never serve mismatched stale modules)
 */

const CACHE_NAME = 'ephphatha-sanctuary-v3.7.8';
const CORE_ASSETS = [
  './',
  './index.html',
  './setup-guide.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './assets/fonts/Manjari-Regular.woff2',
  './assets/fonts/Manjari-Bold.woff2',
  './assets/fonts/Meera-Regular.woff2',
  './assets/fonts/Rachana-Regular.woff2',
  './assets/fonts/Rachana-Bold.woff2',
  './src/styles/main.css',
  './src/styles/christmasSpecial.css',
  './src/ui/appBoot.js',
  './src/ui/appController.js',
  './src/ui/christmasSpecialController.js',
  './src/ui/christmasFocusQuizUi.js',
  './src/ui/christmasInstallModal.js',
  './src/ui/christmasReminder.js',
  './src/ui/specialEditionsModal.js',
  './src/ui/canonicalBibleController.js',
  './src/ui/verseVersionSwitcher.js',
  './src/ui/qrShareModal.js',
  './src/ui/helpGuideModal.js',
  './src/utils/qrCode.js',
  './src/domain/christmasSpecial.js',
  './src/domain/christmasFocusQuiz.js',
  './src/domain/specialEditionsRegistry.js',
  './src/domain/canonicalBible.js',
  './src/domain/periods.js',
  './src/domain/readingPlanSchedule.js',
  './src/domain/biyReadingPlan365.js',
  './src/domain/periodRecapCard.js',
  './src/domain/dailyTitles.js',
  './src/domain/youtubeBibleMap.js',
  './src/domain/securityEngine.js',
  './src/domain/crdtEngine.js',
  './src/adapters/indexedDbRepo.js',
  './src/adapters/christmasBeaconAdapter.js',
  './src/adapters/christmasSpeechEngine.js',
  './src/adapters/bibleFailoverGateway.js',
  './src/adapters/fellowshipGateway.js',
  './src/adapters/googleSheetsAdapter.js',
  './src/adapters/audioEngine.js',
  './src/adapters/youtubeAudioAdapter.js',
  './src/adapters/syncWorkerClient.js',
  './data/schedule_manifest_v3.json',
  './data/scripture_fallback_vault.json',
  './data/youtube_bible_in_a_year_365.json'
];

function getNormalizedCacheKey(requestUrl) {
  const u = new URL(requestUrl);
  const ver = u.searchParams.get('v');
  u.search = ver ? `?v=${encodeURIComponent(ver)}` : '';
  return u.toString();
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        CORE_ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((res) => (res && res.ok ? cache.put(getNormalizedCacheKey(new URL(url, self.location.href).href), res) : null))
            .catch(() => null)
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // Never intercept cross-origin audio/TTS/API streams
  if (!event.request.url.startsWith(self.location.origin)) return;

  const normalizedKey = getNormalizedCacheKey(event.request.url);
  const reqUrl = new URL(event.request.url);
  const isNavigation = event.request.mode === 'navigate' || reqUrl.pathname.endsWith('/') || /\.html$/i.test(reqUrl.pathname);

  if (isNavigation) {
    // Network-First for HTML so fresh versions take effect immediately
    event.respondWith(
      fetch(new Request(event.request, { cache: 'no-cache' }))
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(normalizedKey, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(normalizedKey))
    );
    return;
  }

  // Stale-While-Revalidate for static JS/CSS/Fonts/JSON (instant repeat mobile boot)
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(normalizedKey).then((cachedResponse) => {
        const networkFetch = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(normalizedKey, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => {
            if (cachedResponse) return cachedResponse;
            const unversioned = new URL(event.request.url);
            unversioned.search = '';
            return cache.match(unversioned.toString());
          });

        if (cachedResponse) {
          event.waitUntil(networkFetch.catch(() => {}));
          return cachedResponse;
        }
        return networkFetch;
      })
    )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl) {
            client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
