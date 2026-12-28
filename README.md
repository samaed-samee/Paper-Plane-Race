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
  <img src="https://img.shields.io/badge/Build-Single_HTML_File-e6ad35?style=for-the-badge&logo=html5&logoColor=28221e" alt="Single HTML File" />
</p>

<p>
  <a href="#-screenshots">Screenshots</a> •
  <a href="#-features">Features</a> •
  <a href="#-atmosphere--difficulty-modes">Modes</a> •
  <a href="#-controls">Controls</a> •
  <a href="#-multiplayer--e2ee-security">Multiplayer</a> •
  <a href="#-getting-started">Run Locally</a> •
  <a href="#-developer">Developer</a>
</p>

</div>

---

## ✨ About the Game

**Paper Plane Race – School Corridor Edition** captures the nostalgia of throwing a freshly folded notebook plane down a sunlit school hallway. Styled with warm paper tones, ruled notebook cards, hand-drawn ink outlines, and masking-tape accents (*zero neon, zero glassmorphism*), the game runs smoothly in a single self-contained `index.html` file with no build step required.

Fly through **air-push rings** to keep your momentum alive, collect stars, dodge classroom clutter, beat your personal best, or race a friend head-to-head in an **end-to-end encrypted private room**.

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
- **⚡ Zero Dependencies / Zero Build** — Everything lives in a single `index.html` file (using Three.js r128, PeerJS 1.5.4, and Google Fonts via CDN).

---

## 🌤️ Atmosphere & Difficulty Modes

| Mode | Vibe | Gameplay |
| :--- | :--- | :--- |
| **Day** | *Sunny Breeze* | Bright morning light streaming through hallway windows with gentle steering conditions. |
| **Golden Hour** | *Warm Sunset* | Warm amber glow, dramatic sunset beams, and balanced corridor flight. |
| **Storm Rush** | *Gusty & Fast* | Rainy storm ambience, lightning flashes, distant thunder, and high-speed gusts. |

---

## 🕹️ Controls

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| **Launch Plane** | Pull back & release with mouse, or press `Space` | Drag back & release |
| **Steer Plane** | `W` `A` `S` `D` or Arrow Keys (`↑` `↓` `←` `→`) | Floating touch joystick / drag |
| **Pause / Resume** | `P` or `Esc` | Tap Pause button |
| **Audio / Fullscreen** | HUD & Menu buttons | HUD & Menu buttons |

---

## 🔐 Multiplayer & E2EE Security

Race a friend **1v1 (2 players max)** inside a private PeerJS WebRTC room — with **zero server-side game data storage**:

- **End-to-End Encryption (Web Crypto API)**
  - **ECDH (P-256)** ephemeral key exchange
  - **HKDF (SHA-256)** session key derivation bound to the room code
  - **AES-GCM-256** encryption for usernames, chat messages, and live flight state
- **6-Digit SAS Verification Code** — Both players see an identical SHA-256 Short Authentication String to verify the connection.
- **In-Game Social Features** — Live opponent name & distance world labels, encrypted chat drawer with floating speech bubbles above planes, and toggleable WebRTC **P2P voice chat** with microphone mute.

---

## 🏗️ Project Architecture

All modules are cleanly organized inside [`index.html`](./index.html):

```text
Paper-Plane-Race/
├── index.html          # Complete single-file 3D game
│   ├── AudioEngine     # Procedural Web Audio synthesizer & ambience
│   ├── TextureFactory  # Procedural canvas textures (walls, lockers, sky, glass, etc.)
│   ├── FoldingSequence # 3D paper plane geometry, hand rig & folding animation
│   ├── CorridorWorld   # Infinite chunk-based rainy school corridor generator
│   ├── FlightPhysics   # Ring air-push aerodynamics & steering engine
│   ├── E2EECrypto      # ECDH P-256 + HKDF + AES-GCM-256 & SAS verification
│   ├── MultiplayerManager # PeerJS P2P rooms, encrypted chat & voice call
│   └── PaperPlaneGame  # Main loop, HUD, menus, logbook & storage
├── screenshots/        # Gameplay & multiplayer showcase screenshots
└── README.md           # Project documentation
```

---

## 🚀 Getting Started

No installation or build tools needed!

### Option 1: Play Live on GitHub Pages
[![Play Live Now](https://img.shields.io/badge/▶_Play_Live-samaed--samee.github.io%2FPaper--Plane--Race-2f7d57?style=flat-square&logo=githubpages&logoColor=ffffff)](https://samaed-samee.github.io/Paper-Plane-Race/)

Open directly in your browser (desktop or mobile):  
**[https://samaed-samee.github.io/Paper-Plane-Race/](https://samaed-samee.github.io/Paper-Plane-Race/)**

### Option 2: Open Locally
1. Clone this repository:
   ```bash
   git clone https://github.com/samaed-samee/Paper-Plane-Race.git
   ```
2. Open `Paper-Plane-Race/index.html` in any modern web browser.

### Option 3: Run with a Local Server *(recommended for Voice Chat / Multiplayer)*
```bash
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
