<div align="center">

# ✈️ Paper Plane Race
### *School Corridor Edition*

<p>
  <strong>Fold, launch, and glide through a hand-drawn 3D school corridor in this cozy, sketchbook-styled browser game — complete with procedural Web Audio and E2EE 2-player multiplayer!</strong>
</p>

<p>
  <a href="https://samaed-samee.github.io/Paper-Plane-Race/">
    <img src="https://img.shields.io/badge/▶_PLAY_LIVE_NOW-GitHub_Pages-2f7d57?style=for-the-badge&logo=githubpages&logoColor=f8f1df" alt="Play Live Now on GitHub Pages" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/3D_Engine-Three.js_r128-28221e?style=for-the-badge&logo=threedotjs&logoColor=f8f1df" alt="Three.js r128" />
  <img src="https://img.shields.io/badge/Multiplayer-PeerJS_WebRTC-2f7d57?style=for-the-badge&logo=webrtc&logoColor=ffffff" alt="PeerJS WebRTC" />
  <img src="https://img.shields.io/badge/Security-ECDH_+_AES--256--GCM-3b7ea1?style=for-the-badge" alt="E2EE Security" />
  <img src="https://img.shields.io/badge/Build-Zero_Build_•_Modular_JS-e6ad35?style=for-the-badge&logo=html5&logoColor=28221e" alt="Zero Build Modular JS" />
</p>

<p>
  <a href="#-screenshots">Screenshots</a> •
  <a href="#-features">Features</a> •
  <a href="#-atmosphere--difficulty-modes">Modes</a> •
  <a href="#-controls">Controls</a> •
  <a href="#-multiplayer--e2ee-security">Multiplayer</a> •
  <a href="#-project-architecture">Architecture</a> •
  <a href="#-getting-started">Run Locally</a> •
  <a href="#-developer">Developer</a>
</p>

</div>

---

## ✨ About the Game

**Paper Plane Race – School Corridor Edition** captures the nostalgia of throwing a freshly folded notebook plane down a sunlit school hallway. Styled with warm paper tones, ruled notebook cards, hand-drawn ink outlines, and masking-tape accents (*zero neon, zero glassmorphism*), the game is cleanly split into modular HTML, CSS, and JavaScript files with **no build step required** and full standalone **PWA** offline support.

Fly through **air-push rings** to keep your momentum alive, collect stars, dodge classroom clutter, beat your personal best, or race a friend head-to-head in an **end-to-end encrypted private room** with auto-start and a synchronized **3–2–1 countdown**.

---

## 📸 Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./screenshots/01-day-mode.png" alt="Day Mode — Sunny Breeze" width="100%" />
      <br />
      <sub><strong>☀️ Day Mode — Sunny Breeze</strong></sub>
    </td>
    <td align="center" width="50%">
      <img src="./screenshots/02-golden-hour.png" alt="Golden Hour Mode — Warm Sunset" width="100%" />
      <br />
      <sub><strong>🌇 Golden Hour — Warm Sunset</strong></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./screenshots/03-rainy-season.png" alt="Rainy Season — Storm Rush Mode" width="100%" />
      <br />
      <sub><strong>🌧️ Rainy Season — Storm Rush</strong></sub>
    </td>
    <td align="center" width="50%">
      <img src="./screenshots/04-multiplayer.png" alt="2-Player E2EE Multiplayer Race" width="100%" />
      <br />
      <sub><strong>👥 Multiplayer Race (2P • E2EE • Voice)</strong></sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="./screenshots/05-multiplayer-chat.png" alt="Multiplayer Live E2EE Chat & Speech Bubbles" width="90%" />
      <br />
      <sub><strong>💬 Multiplayer Live E2EE Chat &amp; Floating Speech Bubbles</strong></sub>
    </td>
  </tr>
</table>

---

## 🎮 Features

- **📐 3D Origami Folding & Slingshot Launch** — Watch a notebook sheet fold into a paper plane in 3D hands before pulling back and releasing to launch.
- **🏫 Procedural School Corridor World** — Endlessly generated 3D hallway crafted with procedural canvas textures and ink-edge outlines: lockers, stacked desks & chairs, rolling chalkboards, notice boards, hanging lamps, ceiling fans, potted plants, backpacks, dustbins, clocks, rain-streaked windows, and exterior trees.
- **🌬️ Ring Air-Push Aerodynamics** — Steer through glowing air-push rings to stay aloft and boost your flight; miss them and your paper plane drops.
- **⭐ Stars, Combos & Flight Logbook** — Collect stars, rack up distance and score combos, track your personal best locally, and earn a Flight Logbook grade (**C+** → **B** → **B+** → **A** → **A+**).
- **🎵 Procedural Web Audio Engine** — Synthesized sound effects and ambient loops created live via the Web Audio API: paper folds, throws, ring boosts, star chimes, crashes, school bells, bird chirps, distant thunder, and background music.
- **📱 Desktop & Mobile Friendly** — Fullscreen support, responsive safe-area HUD, keyboard steering, and a floating touch joystick.
- **📲 Standalone PWA & Offline Support** — Installable app with `manifest.webmanifest`, app icons, and a versioned Service Worker (`sw.js`) for offline play.
- **⚡ Modular & Zero Build** — Cleanly split across `index.html`, `css/`, and `js/` with no bundler or build step needed (Three.js r128, PeerJS 1.5.4 with SRI, and Google Fonts via CDN).

---

## 🌤️ Atmosphere & Difficulty Modes

| Mode | Vibe | Gameplay |
| :--- | :--- | :--- |
| **Day** | *Sunny Breeze* | Bright morning light streaming through hallway windows with gentle steering conditions. |
| **Golden Hour** | *Warm Sunset* | Warm amber glow, dramatic sunset beams, and balanced corridor flight. |
| **Storm Rush** | *Gusty & Fast* | Rainy storm ambience, continuous falling rain outside windows, lightning flashes, distant thunder, and high-speed gusts. |

---

## 🕹️ Controls

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| **Launch Plane** | Pull back & release with mouse, or press `Space` *(auto-launched on 3–2–1 GO in online mode)* | Drag back & release *(auto-launched in online mode)* |
| **Steer Plane** | `W` `A` `S` `D` or Arrow Keys (`↑` `↓` `←` `→`) | Floating touch joystick / drag |
| **Pause / Resume** | `P` or `Esc` | Tap Pause button |
| **Audio / Fullscreen** | HUD & Menu buttons | HUD & Menu buttons |

---

## 🔐 Multiplayer & E2EE Security

Race a friend **1v1 (2 players max)** inside a private PeerJS WebRTC room — with **zero server-side game data storage**:

- **Auto-Start & Synchronized 3–2–1 Countdown** — As soon as both players join, the race starts automatically with NTP-style clock-offset sync so both planes show `3 → 2 → 1 → GO!` and take off at the exact same moment.
- **End-to-End Encryption (Web Crypto API)**
  - **ECDH (P-256)** ephemeral key exchange (strict 65-byte raw key validation & mid-session re-key protection)
  - **HKDF (SHA-256)** session key derivation bound to the room code
  - **AES-GCM-256** encryption for usernames, chat messages, and live flight state with a **128-packet sliding anti-replay window**
- **6-Digit SAS Verification Code** — Both players see an identical SHA-256 Short Authentication String to verify the connection.
- **Hardened Input & Rate Limits** — Strict length limits & live counters (Name: `2–16`, Room Code: `10`, Chat: `1–80`), Unicode/Tamil-safe sanitization, anti-spam rate limiters on chat/rooms/actions, host-only race triggers, authenticated voice call peering, strict CSP (no `'unsafe-inline'` scripts), and SHA-384 SRI hashes on CDN scripts.
- **In-Game Social Features** — Live opponent name & distance world labels, encrypted chat drawer with floating speech bubbles above planes, and toggleable WebRTC **P2P voice chat** with microphone mute.

---

## 🏗️ Project Architecture

```text
Paper-Plane-Race/
├── index.html              # Clean HTML shell, CSP headers & module links
├── manifest.webmanifest    # Standalone PWA manifest
├── sw.js                   # Versioned Service Worker (offline app-shell cache)
├── css/
│   ├── main.css            # Theme, cards, buttons, overlays, fold/launch/flight HUD
│   ├── multiplayer.css     # Lobby, chat, speech bubbles, 3-2-1 countdown & responsive UI
│   └── pwa.css             # Top PWA install banner & sheen animation
├── js/
│   ├── config.js           # Constants, difficulties, sanitizers, RateLimiter, Storage & outline cache
│   ├── audio.js            # AudioEngine — procedural Web Audio synth, ambience & countdown beeps
│   ├── textures.js         # TextureFactory — procedural canvas textures (walls, lockers, sky, glass)
│   ├── plane.js            # buildPaperPlaneMesh & FoldingSequence 3D hand-folding rig
│   ├── world.js            # CorridorWorld — batched static meshes, pooled collectibles, rain & dust
│   ├── physics.js          # FlightPhysics — ring air-push aerodynamics & steering
│   ├── crypto.js           # E2EECrypto — ECDH P-256 + HKDF + AES-GCM-256 & anti-replay window
│   ├── multiplayer.js      # MultiplayerManager — PeerJS rooms, clock sync, auto-start, chat & voice
│   ├── game.js             # PaperPlaneGame — main loop, 3-2-1 countdown, HUD & input bindings
│   ├── pwa.js              # initStandalonePWA — SW registration & install prompt handling
│   └── main.js             # App bootstrap entrypoint
├── icons/                  # App icons (192, 512, maskable-512, apple-touch-icon, favicon-32)
├── screenshots/            # Gameplay & multiplayer showcase screenshots
└── README.md               # Project documentation
```

---

## 🚀 Getting Started

No installation or build tools needed!

### Option 1: Play Live on GitHub Pages
[![Play Live Now](https://img.shields.io/badge/▶_Play_Live-samaed--samee.github.io%2FPaper--Plane--Race-2f7d57?style=flat-square&logo=githubpages&logoColor=ffffff)](https://samaed-samee.github.io/Paper-Plane-Race/)

Open directly in your browser (desktop or mobile):  
**[https://samaed-samee.github.io/Paper-Plane-Race/](https://samaed-samee.github.io/Paper-Plane-Race/)**

### Option 2: Run Locally *(recommended for Service Worker, Voice Chat & Multiplayer)*
```bash
git clone https://github.com/samaed-samee/Paper-Plane-Race.git
cd Paper-Plane-Race
npx serve .
# or with Python:
python3 -m http.server 8000
```
Then visit `http://localhost:8000` in your browser.

---

## 🛠️ Tech Stack

- **HTML5 / CSS3 / Vanilla JavaScript**
- **[Three.js](https://threejs.org/) (r128)** — 3D rendering, lighting & geometry
- **[PeerJS](https://peerjs.com/) (v1.5.4)** — WebRTC P2P signaling, data channels & voice
- **Web Audio API** — Procedural sound effects & music
- **Web Crypto API** — ECDH P-256, HKDF-SHA256 & AES-GCM-256 encryption
- **Google Fonts** — *Fredoka*, *Nunito*, and *Patrick Hand*

---

## 👨‍💻 Developer

<div align="center">

Created with ❤️ by **SAM**

[![GitHub Profile](https://img.shields.io/badge/GitHub-@samaed--samee-28221e?style=for-the-badge&logo=github&logoColor=f8f1df)](https://github.com/samaed-samee)

| Field | Details |
| :--- | :--- |
| **Developer Name** | **SAM** |
| **GitHub Username** | **[@samaed-samee](https://github.com/samaed-samee)** |
| **Repository** | [samaed-samee/Paper-Plane-Race](https://github.com/samaed-samee/Paper-Plane-Race) |

</div>

---

<div align="center">
  <sub>If you enjoyed flying down the corridor, give this repository a ⭐!</sub>
</div>
