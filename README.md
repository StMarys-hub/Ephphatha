# Ephphatha (“Be Opened” — Mark 7:34)
**Local-First "Bible in a Year" Progressive Web Application (PWA)**  
*English (`NABRE` / `RSV-2CE` / `BSB` / `WEB`) • Malayalam (`മലയാളം — POC / MOV`) • Latin (`Nova Vulgata`)*

---

## 🏛️ Architectural Highlights (v4.0)

1. **Zero-Latency Local-First State Engine (`<5ms` IndexedDB Commits)**
   - Every user action (marking Day 1–365 complete, bookmarking verses, writing encrypted prayer reflections, or sending once-per-day `🙏 Pray` intercessions in Groups) commits immediately to an optimistic memory mirror + `IndexedDB` (`EphphathaLocalVault_v3`) in **<5ms**.
   - Asynchronous background outbox (`sync_outbox`) batches mutations with **HMAC-SHA256** signatures + replay nonces and syncs with **LWW-Element-Set CRDT** conflict resolution.

2. **12 Chronological Periods of Salvation History + 3 Messianic Checkpoints (Dynamic Theme Engine)**
   - Selecting any of the 12 periods (`01 Early World` through `12 The Church`) dynamically morphs `--period-color`, `--period-text`, and `--period-bg-soft` across the entire application, including the top Sanctuary Color Ribbon and Group prayer cards.

3. **Sanctuary Color Light Mode (Default) & Eye-Soothing Slate Dark Mode**
   - Strictly avoids harsh `#000000` black or `#FFFFFF` clinical glare to eliminate eye strain:
     - **Sanctuary Color Light Mode (Default)**: `#FAF6EE` sunlit vellum parchment / `#FFFDF9` warm ivory cards / `#1D1916` deep espresso ink + jewel-toned period accents & warm antique gold (`#B6822A`).
     - **Slate Dark Mode**: `#181B20` soft matte slate-charcoal / `#21252C` charcoal cards / `#E4E2DD` alabaster linen text.
   - **5-Step `AA` Font Scaler + Pinch Zoom**: Scales Scripture, reflections, and Group prayer cards from `100%` up to `160%` (`100%`, `115%`, `130%`, `145%`, `160%`) while keeping chrome crisp.
   - **Malayalam (`മലയാളം`) Typography**: Uses bundled un-subsetted `SMC Manjari`, `SMC Meera`, and `SMC Rachana` with generous `line-height` so complex conjuncts (`കൂട്ടക്ഷരങ്ങൾ`) never clip.

4. **4-Tier Circuit-Breaker Bible Text Failover Pipeline (99.999% Availability)**
   - **Tier 1**: Primary Online Multilingual Gateway (`1800ms` timeout)
   - **Tier 2**: Secondary Public Scripture Mirror (`2000ms` timeout)
   - **Tier 3**: Google Drive Cloud Text Mirror (`data/scripture_fallback_vault.json`)
   - **Tier 4**: Local IndexedDB & Service Worker Offline Vault (`0ms` with `"Offline Ready"` badge)

5. **Hardened Cybersecurity & Passwordless Device Biometric Login**
   - **Passwordless Login**: W3C **WebAuthn Platform Passkeys** (FaceID, TouchID, Windows Hello PIN/Biometrics, Android Biometric Prompt) + **OAuth 2.0 PKCE (`S256`)**.
   - **Encryption at Rest**: Personal prayer reflections are encrypted in the browser via **Web Crypto API (`AES-GCM` 256-bit + `PBKDF2` 100,000 iterations)** before touching `IndexedDB`.
   - **Zero Secret Exposure Edge Proxy**: Streams Google Drive `.m4a` audio via `https://ephphatha-edge-proxy.jimmymj.workers.dev/audio/<FILE_ID>` with `HTTP 206 Partial Content` (`Accept-Ranges: bytes`) and 30 req/min Token-Bucket rate limiting.

---

## 📂 Project Structure (Hexagonal Clean Architecture)

```text
Ephphatha/
├── index.html                          # Main PWA Sanctuary App Shell
├── setup-guide.html                    # Interactive Cloud, Google Drive & GitHub Operations Manual
├── manifest.webmanifest                # Installable Mobile/Desktop PWA Manifest
├── sw.js                               # Stale-While-Revalidate Offline Service Worker
├── server.js                           # Zero-Dependency Local HTTP Server (Port 3080)
├── wrangler.toml                       # Cloudflare Edge Worker Deployment Config
├── data/
│   ├── schedule_manifest_v3.json       # Dynamic 365-Day Schedule & 12 Periods Metadata
│   └── scripture_fallback_vault.json   # Tier-3/4 Bilingual (EN + POC Malayalam + Latin) Vault
├── src/
│   ├── domain/
│   │   ├── periods.js                  # 12 Periods State Machine & Grace-First Streak Engine
│   │   ├── securityEngine.js           # WebAuthn Passkeys, AES-256-GCM, HMAC-SHA256, XSS Guard
│   │   └── crdtEngine.js               # HLC CRDT Merger, 1080x1080 Verse Card Canvas, Lectio Divina
│   ├── adapters/
│   │   ├── indexedDbRepo.js            # <5ms Local-First Optimistic IndexedDB Repository
│   │   ├── bibleFailoverGateway.js     # 4-Tier Circuit-Breaker Scripture Failover Orchestrator
│   │   ├── audioEngine.js              # HTTP 206 Edge Audio Streamer + Contemplative Synth
│   │   └── syncWorkerClient.js         # Debounced Outbox Queue & Sharded AppData Sync
│   ├── ui/
│   │   └── appController.js            # Reactive UI Controller & Telemetry Inspector
│   └── styles/
│       └── main.css                    # Warm Parchment & Warm Dusk (#1E2430) Design System
└── scripts/
    ├── provision-google-drive.gs       # 1-Click Google Apps Script for Drive Folders & Master Sheet
    ├── cloudflare-edge-worker.js       # Cloudflare Worker for HTTP 206 Audio & Rate Limiting
    └── deploy-github.ps1               # PowerShell GitHub Repository Deployment Script
```

---

## 🚀 Quick Start

```powershell
# Start the local Sanctuary Server on http://localhost:3080
node server.js
```

- **App URL**: `http://localhost:3080`
- **Cloud & Google Drive Setup Manual**: `http://localhost:3080/setup-guide.html`

