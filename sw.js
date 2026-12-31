/**
 * EPHPHATHA SERVICE WORKER (v4.0.12)
 * - HTML / JS / CSS: Network-First with Offline Cache Fallback (prevents HTML/JS/CSS version mismatch on deploys)
 * - Fonts / Images / JSON vaults: Stale-While-Revalidate with normalized cache keys
 *   (strips `?v=` query parameter so precached and versioned asset requests map identically)
 */

const CACHE_NAME = 'ephphatha-sanctuary-v4.0.12';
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
  './src/ui/appBoot.js',
  './src/ui/appController.js',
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
  './src/domain/catholicMemberPrayers.js',
  './src/domain/readingPlanSchedule.js',
  './src/domain/biyReadingPlan365.js',
  './src/domain/periodRecapCard.js',
  './src/domain/dailyTitles.js',
  './src/domain/youtubeBibleMap.js',
  './src/domain/securityEngine.js',
  './src/domain/crdtEngine.js',
  './src/adapters/indexedDbRepo.js',
  './src/adapters/christmasSpeechEngine.js',
  './src/adapters/bibleFailoverGateway.js',
  './src/adapters/fellowshipGateway.js',
  './src/adapters/googleSheetsAdapter.js',
  './src/adapters/audioEngine.js',
  './src/adapters/youtubeAudioAdapter.js',
  './src/adapters/syncWorkerClient.js',
  './data/schedule_manifest_v3.json',
  './data/scripture_fallback_vault.json'
];

function getNormalizedCacheKey(requestUrl) {
  const u = new URL(requestUrl);
  u.searchParams.delete('v');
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
  const isCodeAsset = /\.(js|css)$/i.test(reqUrl.pathname);

  if (isNavigation || isCodeAsset) {
    // Network-First for HTML, JS, and CSS so fresh deploys never mix new HTML with stale JS/CSS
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
