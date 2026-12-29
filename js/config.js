'use strict';

/* =====================================================================
   1. CONSTANTS, UTILITIES & PERSISTENT STORAGE
===================================================================== */
const CORRIDOR_WIDTH = 8.4;      // X from -4.2 to +4.2
const CORRIDOR_HALF_W = 4.2;
const CORRIDOR_HEIGHT = 5.0;     // Y from 0 to 5.0
const CHUNK_LENGTH = 16.0;       // Length of each modular hallway bay
const ACTIVE_CHUNKS = 8;         // 128m of detailed corridor visible ahead

const DIFFICULTIES = {
    easy: {
        name: 'Day',
        cruiseSpeed: 9.0,
        windMax: 1.1,
        obstacleRate: 0.6,
        fanSpeed: 2.1,
        airDrain: 0.11,
        scoreMult: 1.0
    },
    normal: {
        name: 'Golden Hour',
        cruiseSpeed: 10.4,
        windMax: 2.0,
        obstacleRate: 0.9,
        fanSpeed: 3.1,
        airDrain: 0.14,
        scoreMult: 1.25
    },
    hard: {
        name: 'Storm Rush',
        cruiseSpeed: 12.2,
        windMax: 3.2,
        obstacleRate: 1.25,
        fanSpeed: 4.2,
        airDrain: 0.18,
        scoreMult: 1.6
    }
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
};

const MAX_CHAT_LEN = 80;
const MIN_USERNAME_LEN = 2;
const MAX_USERNAME_LEN = 16;
const ROOM_CODE_LEN = 10;
const ROOM_CODE_RE = /^[A-HJ-NP-Z2-9]{10}$/;
const CLIENT_ID_RE = /^[a-f0-9]{16}$/;
const CTRL_BIDI_RE = /[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

function sanitizeText(raw, maxLen = MAX_CHAT_LEN) {
    return String(raw || '')
        .replace(CTRL_BIDI_RE, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function sanitizeUsername(raw, maxLen = MAX_USERNAME_LEN) {
    return String(raw || '')
        .replace(CTRL_BIDI_RE, '')
        .replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function sanitizeRoomCode(raw) {
    return String(raw || '')
        .toUpperCase()
        .replace(/[^A-HJ-NP-Z2-9]/g, '')
        .slice(0, ROOM_CODE_LEN);
}

function safeFinite(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
}

class RateLimiter {
    constructor(minIntervalMs, maxEvents, windowMs) {
        this.minIntervalMs = minIntervalMs;
        this.maxEvents = maxEvents;
        this.windowMs = windowMs;
        this.events = [];
        this.lastAt = 0;
    }
    check(now = Date.now()) {
        while (this.events.length > 0 && now - this.events[0] >= this.windowMs) {
            this.events.shift();
        }
        if (this.minIntervalMs > 0 && now - this.lastAt < this.minIntervalMs) {
            return { ok: false, retryMs: this.minIntervalMs - (now - this.lastAt) };
        }
        if (this.maxEvents > 0 && this.events.length >= this.maxEvents) {
            return { ok: false, retryMs: Math.max(0, this.windowMs - (now - this.events[0])) };
        }
        this.lastAt = now;
        this.events.push(now);
        return { ok: true, retryMs: 0 };
    }
    reset() {
        this.events.length = 0;
        this.lastAt = 0;
    }
}

const Storage = {
    load() {
        try {
            const raw = localStorage.getItem('paper_plane_corridor_save_v2');
            if (raw && raw.length < 4096) {
                const p = JSON.parse(raw);
                if (p && typeof p === 'object') {
                    return {
                        bestDist: clamp(Math.floor(safeFinite(p.bestDist, 0)), 0, 10000000),
                        bestScore: clamp(Math.floor(safeFinite(p.bestScore, 0)), 0, 100000000),
                        muted: Boolean(p.muted)
                    };
                }
            }
        } catch (_) {}
        return { bestDist: 0, bestScore: 0, muted: false };
    },
    save(data) {
        try {
            const safe = {
                bestDist: clamp(Math.floor(safeFinite(data && data.bestDist, 0)), 0, 10000000),
                bestScore: clamp(Math.floor(safeFinite(data && data.bestScore, 0)), 0, 100000000),
                muted: Boolean(data && data.muted)
            };
            localStorage.setItem('paper_plane_corridor_save_v2', JSON.stringify(safe));
        } catch (_) {}
    }
};

function showError(msg) {
    const el = document.getElementById('error-banner');
    if (el) {
        el.textContent = String(msg || '').slice(0, 240);
        el.style.display = 'block';
    }
}

// Cached shared edge geometries & line materials so outlines cost zero duplicate GPU buffers/materials
const _outlineGeoCache = new Map();
const _outlineMatCache = new Map();
function addInkOutline(mesh, color = 0x26201c, opacity = 0.55) {
    try {
        const geoKey = `${mesh.geometry.uuid}_28`;
        let edges = _outlineGeoCache.get(geoKey);
        if (!edges) {
            edges = new THREE.EdgesGeometry(mesh.geometry, 28);
            _outlineGeoCache.set(geoKey, edges);
        }
        const matKey = `${color}_${opacity}`;
        let lineMat = _outlineMatCache.get(matKey);
        if (!lineMat) {
            lineMat = new THREE.LineBasicMaterial({
                color,
                transparent: opacity < 1,
                opacity
            });
            _outlineMatCache.set(matKey, lineMat);
        }
        const line = new THREE.LineSegments(edges, lineMat);
        mesh.add(line);
        return line;
    } catch (_) {
        return null;
    }
}
