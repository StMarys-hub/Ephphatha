/**
 * EPHPHATHA SERVICE WORKER (NETWORK-FIRST WITH OFFLINE VAULT FALLBACK)
 * Ensures live code & manifest updates take effect immediately on refresh while
 * preserving 100% offline readiness in Tier 4.
 */

const CACHE_NAME = 'ephphatha-sanctuary-v3.6.5';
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
  './src/ui/appController.js',
  './src/ui/christmasSpecialController.js',
  './src/ui/christmasInstallModal.js',
  './src/ui/christmasReminder.js',
  './src/ui/specialEditionsModal.js',
  './src/ui/canonicalBibleController.js',
  './src/ui/verseVersionSwitcher.js',
  './src/ui/qrShareModal.js',
  './src/ui/helpGuideModal.js',
  './src/utils/qrCode.js',
  './src/domain/christmasSpecial.js',
  './src/domain/specialEditionsRegistry.js',
  './src/domain/canonicalBible.js',
  './src/domain/periods.js',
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

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        CORE_ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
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

  // Never intercept cross-origin audio streams (e.g. Cloudflare Edge Worker HTTP 206 byte ranges)
  if (!event.request.url.startsWith(self.location.origin)) return;

  // Bypass stale HTTP max-age caching on app code/HTML so modules stay version-locked
  const reqUrl = new URL(event.request.url);
  const isAppShellOrCode = event.request.mode === 'navigate' || /\.(?:html|js|css|json)$/i.test(reqUrl.pathname);
  const networkReq = isAppShellOrCode
    ? new Request(event.request, { cache: 'no-cache' })
    : event.request;

  // Network-First with Offline Cache Fallback (ignoreSearch lets ?v= match pre-cached CORE_ASSETS offline)
  event.respondWith(
    fetch(networkReq)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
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
