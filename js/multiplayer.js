'use strict';

/* =====================================================================
   6C. STABLE P2P MULTIPLAYER MANAGER (PeerJS + Google STUN + Reconnect)
   Strict 2 players max • Encrypted DataChannel • DTLS-SRTP Voice Call
===================================================================== */
class MultiplayerManager {
    constructor(game) {
        this.game = game;
        this.crypto = new E2EECrypto();
        this.peer = null;
        this.conn = null;
        this.mediaCall = null;
        this.localStream = null;
        this.micMuted = false;
        this.callActive = false;

        this.role = null; // 'host' | 'guest'
        this.roomCode = '';
        this.username = '';
        this.remoteName = '';
        this.clientId = this.getOrCreateClientId();
        this.remoteClientId = '';
        this.sasVerified = false;
        this.connected = false;
        this.status = 'idle'; // idle | waiting | handshaking | connected | reconnecting | closed
        this.pingMs = 0;
        this.clockOffsetMs = 0;
        this.bestRttMs = Infinity;
        this.hasClockSync = false;
        this.autoStartedConn = null;
        this.autoStartTimer = null;
        this.hasReceivedHello = false;

        this.heartbeatTimer = null;
        this.lastPongAt = 0;
        this.reconnectTimer = null;
        this.reconnectAttempt = 0;
        this.lastStateSentAt = 0;
        this.intentionalClose = false;

        this.remoteState = {
            active: false,
            x: 0.9, y: 2.1, z: 0,
            pitch: 0, yaw: 0, roll: 0,
            dist: 0, score: 0,
            targetX: 0.9, targetY: 2.1, targetZ: 0,
            targetPitch: 0, targetYaw: 0, targetRoll: 0
        };

        this.speakingTimer = null;
        this.isRemoteSpeaking = false;
        this.localBubbleTimer = null;
        this.remoteBubbleTimer = null;
        this.audioCtx = null;
        this._speakingSrc = null;
        this._speakingAnalyser = null;

        // Reusable projection vectors (zero per-frame allocations)
        this._tmpRemoteVec = new THREE.Vector3();
        this._tmpLocalVec = new THREE.Vector3();

        // Security & anti-spam rate limiters
        this.chatTxLimit = new RateLimiter(800, 5, 10000);       // min 800ms spacing, max 5 msgs / 10s
        this.chatRxLimit = new RateLimiter(400, 5, 10000);       // drop remote spam bursts
        this.roomActionLimit = new RateLimiter(2000, 5, 30000);  // create/join: max 5 / 30s, 2s cooldown
        this.startRaceLimit = new RateLimiter(1000, 3, 10000);
        this.sasLimit = new RateLimiter(2000, 2, 10000);
        this.copyLimit = new RateLimiter(1000, 6, 10000);
        this.pingRxLimit = new RateLimiter(700, 20, 20000);
        this.helloRxLimit = new RateLimiter(1000, 2, 10000);
        this.stateRxLimit = new RateLimiter(20, 45, 1000);
        this.maxChatMessages = 100;
        this.maxReconnectAttempts = 12;
        this.createRetries = 0;
        this.handshakeDone = false;
        this._chatHintTimer = null;

        this.bindDOM();
        this.setupNetworkListeners();
    }

    getOrCreateClientId() {
        try {
            let cid = sessionStorage.getItem('ppr_mp_client_id');
            if (!cid || !CLIENT_ID_RE.test(cid)) {
                const buf = crypto.getRandomValues(new Uint8Array(8));
                cid = Array.from(buf, b => b.toString(16).padStart(2, '0')).join('');
                sessionStorage.setItem('ppr_mp_client_id', cid);
            }
            return cid;
        } catch (_) {
            const buf = new Uint8Array(8);
            if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
                crypto.getRandomValues(buf);
            }
            return Array.from(buf, b => b.toString(16).padStart(2, '0')).join('');
        }
    }

    generateRoomCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const bytes = crypto.getRandomValues(new Uint8Array(10));
        let code = '';
        for (let i = 0; i < 10; i++) code += chars[bytes[i] % chars.length];
        return code;
    }

    getPeerConfig() {
        return {
            config: {
                iceServers: [
                    { urls: 'stun:stun.l.google.com:19302' },
                    { urls: 'stun:stun1.l.google.com:19302' },
                    { urls: 'stun:stun2.l.google.com:19302' },
                    { urls: 'stun:stun3.l.google.com:19302' }
                ]
            },
            debug: 0
        };
    }

    bindDOM() {
        this.dom = {
            lobby: document.getElementById('mp-lobby-screen'),
            setupPanel: document.getElementById('mp-setup-panel'),
            roomPanel: document.getElementById('mp-room-panel'),
            usernameInput: document.getElementById('mp-username-input'),
            usernameCount: document.getElementById('mp-username-count'),
            joinCodeInput: document.getElementById('mp-join-code-input'),
            joinCodeCount: document.getElementById('mp-join-code-count'),
            setupErr: document.getElementById('mp-setup-error'),
            roomErr: document.getElementById('mp-room-error'),
            roomCodeDisplay: document.getElementById('mp-room-code-display'),
            lobbyDot: document.getElementById('mp-lobby-dot'),
            lobbyStatus: document.getElementById('mp-lobby-status'),
            sasBox: document.getElementById('mp-sas-box'),
            sasCodeDisplay: document.getElementById('mp-sas-code-display'),
            btnVerifySas: document.getElementById('btn-mp-verify-sas'),
            p1Label: document.getElementById('mp-p1-label'),
            p2Label: document.getElementById('mp-p2-label'),
            p2Badge: document.getElementById('mp-p2-badge'),
            btnStartRace: document.getElementById('btn-mp-start-race'),
            autoStartNote: document.getElementById('mp-auto-start-note'),
            btnLobbyCall: document.getElementById('btn-mp-lobby-call'),
            btnLobbyChat: document.getElementById('btn-mp-lobby-chat'),

            hudBar: document.getElementById('mp-hud-bar'),
            hudDot: document.getElementById('mp-hud-dot'),
            hudStatus: document.getElementById('mp-hud-status'),
            hudSasPill: document.getElementById('mp-hud-sas-pill'),
            hudSas: document.getElementById('mp-hud-sas'),
            btnHudLeave: document.getElementById('mp-hud-leave-btn'),

            btnChatToggle: document.getElementById('btn-mp-chat-toggle'),
            btnCallToggle: document.getElementById('btn-mp-call-toggle'),
            btnMicToggle: document.getElementById('btn-mp-mic-toggle'),
            chatDrawer: document.getElementById('mp-chat-drawer'),
            chatLog: document.getElementById('mp-chat-log'),
            chatForm: document.getElementById('mp-chat-form'),
            chatInput: document.getElementById('mp-chat-input'),
            btnChatSend: document.getElementById('btn-mp-chat-send'),
            chatRateHint: document.getElementById('mp-chat-rate-hint'),
            chatCount: document.getElementById('mp-chat-count'),
            quickChips: Array.from(document.querySelectorAll('.mp-quick-chip')),
            remoteAudio: document.getElementById('mp-remote-audio'),

            localLabel: document.getElementById('mp-local-label'),
            localBubble: document.getElementById('mp-local-bubble'),
            remoteLabel: document.getElementById('mp-remote-label'),
            remoteBubble: document.getElementById('mp-remote-bubble'),
            remoteNameTag: document.getElementById('mp-remote-name-tag'),
            remoteDistTag: document.getElementById('mp-remote-dist-tag'),
            remoteSpeakDot: document.getElementById('mp-remote-speak-dot')
        };

        const updateCounter = (el, len, max) => {
            if (!el) return;
            el.textContent = `${len}/${max}`;
            el.classList.toggle('at-limit', len >= max);
        };

        try {
            const savedName = sanitizeUsername(localStorage.getItem('ppr_mp_username') || '');
            if (savedName) this.dom.usernameInput.value = savedName;
        } catch (_) {}
        updateCounter(this.dom.usernameCount, this.dom.usernameInput.value.length, MAX_USERNAME_LEN);
        updateCounter(this.dom.joinCodeCount, this.dom.joinCodeInput.value.length, ROOM_CODE_LEN);
        updateCounter(this.dom.chatCount, this.dom.chatInput.value.length, MAX_CHAT_LEN);

        // Live sanitization + strict length caps on every input field
        this.dom.usernameInput.addEventListener('input', () => {
            const raw = this.dom.usernameInput.value;
            const cleaned = raw.replace(CTRL_BIDI_RE, '').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').slice(0, MAX_USERNAME_LEN);
            if (raw !== cleaned) this.dom.usernameInput.value = cleaned;
            updateCounter(this.dom.usernameCount, cleaned.length, MAX_USERNAME_LEN);
        });

        this.dom.joinCodeInput.addEventListener('input', () => {
            const raw = this.dom.joinCodeInput.value;
            const cleaned = sanitizeRoomCode(raw);
            if (raw !== cleaned) this.dom.joinCodeInput.value = cleaned;
            updateCounter(this.dom.joinCodeCount, cleaned.length, ROOM_CODE_LEN);
        });

        this.dom.chatInput.addEventListener('input', () => {
            const raw = this.dom.chatInput.value;
            const cleaned = raw.replace(CTRL_BIDI_RE, '').slice(0, MAX_CHAT_LEN);
            if (raw !== cleaned) this.dom.chatInput.value = cleaned;
            updateCounter(this.dom.chatCount, cleaned.length, MAX_CHAT_LEN);
        });

        document.getElementById('btn-mp-open').addEventListener('click', () => {
            this.game.audio.init();
            this.openLobby();
        });
        document.getElementById('btn-mp-back').addEventListener('click', () => this.closeLobby());
        document.getElementById('btn-mp-create').addEventListener('click', () => this.createRoom());
        document.getElementById('btn-mp-join').addEventListener('click', () => this.joinRoomFromInput());
        document.getElementById('btn-mp-copy-code').addEventListener('click', () => this.copyRoomCode());
        document.getElementById('btn-mp-leave-room').addEventListener('click', () => this.leaveRoom(true));
        this.dom.btnHudLeave.addEventListener('click', () => this.leaveRoom(true));

        this.dom.btnVerifySas.addEventListener('click', () => {
            if (!this.connected || !this.crypto.ready || this.sasVerified) return;
            if (!this.sasLimit.check().ok) return;
            this.sasVerified = true;
            this.dom.btnVerifySas.textContent = 'Verified 🔒';
            this.sendEncrypted({ type: 'sas_ok' });
            this.addSystemChat('Match code confirmed! You’re ready to fly ✈️');
        });

        this.dom.btnStartRace.addEventListener('click', () => {
            if (this.role === 'host' && this.connected && this.crypto.ready) {
                if (!this.startRaceLimit.check().ok) return;
                this.initiateSyncedRace();
            }
        });

        const toggleChat = () => {
            const isOpen = this.dom.chatDrawer.classList.toggle('open');
            if (isOpen) {
                this.dom.chatLog.scrollTop = this.dom.chatLog.scrollHeight;
            } else if (document.activeElement === this.dom.chatInput) {
                this.dom.chatInput.blur();
            }
            if (this.updateViewportVars) this.updateViewportVars();
        };
        this.dom.btnChatToggle.addEventListener('click', toggleChat);
        this.dom.btnLobbyChat.addEventListener('click', toggleChat);
        document.getElementById('btn-mp-chat-close').addEventListener('click', () => {
            this.dom.chatDrawer.classList.remove('open');
            if (document.activeElement === this.dom.chatInput) {
                this.dom.chatInput.blur();
            }
            if (this.updateViewportVars) this.updateViewportVars();
        });

        this.dom.quickChips.forEach(ch => {
            ch.addEventListener('click', () => this.sendChat(ch.dataset.msg));
        });

        this.dom.chatForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const txt = sanitizeText(this.dom.chatInput.value, MAX_CHAT_LEN);
            if (txt && this.sendChat(txt)) {
                this.dom.chatInput.value = '';
                updateCounter(this.dom.chatCount, 0, MAX_CHAT_LEN);
            }
            if (this.updateViewportVars) this.updateViewportVars();
        });

        const toggleCall = () => {
            if (this.callActive) this.endVoiceCall();
            else this.startVoiceCall();
        };
        this.dom.btnCallToggle.addEventListener('click', toggleCall);
        this.dom.btnLobbyCall.addEventListener('click', toggleCall);

        this.dom.btnMicToggle.addEventListener('click', () => this.toggleMicMute());

        this.initMobileViewportGuard();
    }

    initMobileViewportGuard() {
        if (this._vvGuardBound) return;
        this._vvGuardBound = true;

        const root = document.documentElement;
        let baseWidth = window.innerWidth;
        let baseHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        let focusedInput = null;
        let rafId = null;

        const resetScroll = () => {
            if (window.scrollY !== 0 || window.scrollX !== 0) {
                window.scrollTo(0, 0);
            }
            if (document.documentElement.scrollTop !== 0) document.documentElement.scrollTop = 0;
            if (document.body.scrollTop !== 0) document.body.scrollTop = 0;
        };

        const update = () => {
            rafId = null;
            resetScroll();

            const vv = window.visualViewport;
            const vvTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
            const vvH = vv ? Math.round(vv.height) : window.innerHeight;
            const vvW = vv ? Math.round(vv.width) : window.innerWidth;

            // Refresh baseline height on orientation change / width resize or when no input is focused & viewport grew
            if (Math.abs(vvW - baseWidth) > 40) {
                baseWidth = vvW;
                baseHeight = Math.max(vvH, window.innerHeight);
            } else if (!focusedInput && vvH > baseHeight) {
                baseHeight = vvH;
            } else if (!focusedInput && Math.abs(window.innerHeight - vvH) <= 2) {
                baseHeight = Math.max(baseHeight, window.innerHeight);
            }

            // Offset from layout bottom to visible bottom (non-zero on iOS / resizes-visual)
            const vvKbOffset = Math.max(0, Math.round(window.innerHeight - (vvH + vvTop)));
            const shrunkPx = Math.max(0, Math.round(baseHeight - vvH));
            const chatOpen = this.dom.chatDrawer.classList.contains('open');
            const isKbOpen = Boolean(
                (vvKbOffset > 80) ||
                (focusedInput && shrunkPx > 80) ||
                (focusedInput && vvH < 520) ||
                (chatOpen && vvW <= 680 && shrunkPx > 80)
            );

            root.style.setProperty('--vv-top', `${vvTop}px`);
            root.style.setProperty('--vv-height', `${vvH}px`);
            root.style.setProperty('--vv-width', `${vvW}px`);
            root.style.setProperty('--vv-kb', `${vvKbOffset}px`);
            document.body.classList.toggle('mp-kb-open', isKbOpen);

            // Place #mp-hud-bar cleanly below .hud-top-row on narrow screens (zero overlap)
            const flightHud = document.getElementById('flight-hud');
            const topRow = flightHud ? flightHud.querySelector('.hud-top-row') : null;
            let headerBottomFromVvTop = 0;

            if (flightHud && flightHud.classList.contains('visible') && topRow) {
                const trRect = topRow.getBoundingClientRect();
                if (trRect.height > 0) {
                    const barTop = Math.max(52, Math.round(trRect.bottom - vvTop + 6));
                    root.style.setProperty('--mp-bar-top', `${barTop}px`);
                    headerBottomFromVvTop = Math.round(trRect.bottom - vvTop);
                }
            }

            if (this.dom.hudBar && this.dom.hudBar.classList.contains('visible')) {
                const hbRect = this.dom.hudBar.getBoundingClientRect();
                if (hbRect.height > 0) {
                    headerBottomFromVvTop = Math.max(headerBottomFromVvTop, Math.round(hbRect.bottom - vvTop));
                }
            }

            // Keep chat drawer strictly below the header and above the keyboard
            const bottomPad = isKbOpen ? 16 : 84;
            const safeClearance = Math.max(headerBottomFromVvTop > 0 ? headerBottomFromVvTop + 10 : 16, 16);
            const maxChatH = Math.max(120, Math.min(isKbOpen ? 320 : 290, vvH - safeClearance - bottomPad));
            root.style.setProperty('--mp-chat-max-h', `${maxChatH}px`);

            if (this.dom.chatDrawer.classList.contains('open')) {
                this.dom.chatLog.scrollTop = this.dom.chatLog.scrollHeight;
            }
        };

        const scheduleUpdate = () => {
            if (rafId !== null) return;
            rafId = requestAnimationFrame(update);
        };

        this.updateViewportVars = scheduleUpdate;

        const isTextInput = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && !['checkbox', 'radio', 'button', 'submit', 'range'].includes(el.type);

        document.addEventListener('focusin', (e) => {
            if (isTextInput(e.target)) {
                focusedInput = e.target;
                resetScroll();
                scheduleUpdate();
                setTimeout(update, 60);
                setTimeout(update, 180);
                setTimeout(update, 350);
            }
        });

        document.addEventListener('focusout', (e) => {
            if (e.target === focusedInput) {
                focusedInput = null;
                setTimeout(() => {
                    if (!isTextInput(document.activeElement)) {
                        resetScroll();
                        update();
                    }
                }, 120);
                setTimeout(update, 320);
            }
        });

        window.addEventListener('scroll', resetScroll, { passive: true });
        window.addEventListener('resize', scheduleUpdate);
        window.addEventListener('orientationchange', () => {
            setTimeout(() => {
                baseWidth = window.innerWidth;
                baseHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
                update();
            }, 180);
        });

        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', scheduleUpdate);
            window.visualViewport.addEventListener('scroll', scheduleUpdate);
        }

        // Recompute clearance whenever #mp-hud-bar or #flight-hud toggles visibility
        const mo = new MutationObserver(scheduleUpdate);
        if (this.dom.hudBar) mo.observe(this.dom.hudBar, { attributes: true, attributeFilter: ['class'] });
        const fh = document.getElementById('flight-hud');
        if (fh) mo.observe(fh, { attributes: true, attributeFilter: ['class'] });

        update();
    }

    setupNetworkListeners() {
        window.addEventListener('online', () => {
            if (this.roomCode && !this.connected && !this.intentionalClose && this.role === 'guest') {
                this.scheduleReconnect(250);
            }
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && this.roomCode && !this.connected && !this.intentionalClose && this.role === 'guest') {
                this.scheduleReconnect(300);
            }
        });
    }

    tryAutoRejoin() {
        try {
            const raw = sessionStorage.getItem('ppr_mp_active_session');
            if (!raw || raw.length > 512) return;
            const s = JSON.parse(raw);
            const safeCode = s ? sanitizeRoomCode(s.roomCode) : '';
            const safeName = s ? sanitizeUsername(s.username) : '';
            if (s && s.role === 'guest' && ROOM_CODE_RE.test(safeCode) && safeName.length >= MIN_USERNAME_LEN && typeof Peer !== 'undefined') {
                this.username = safeName;
                this.dom.usernameInput.value = safeName;
                if (this.dom.usernameCount) {
                    this.dom.usernameCount.textContent = `${safeName.length}/${MAX_USERNAME_LEN}`;
                }
                this.roomCode = safeCode;
                this.role = 'guest';
                this.intentionalClose = false;
                this.showRoomPanel();
                this.updateStatus('reconnecting', 'Rejoining room...');
                this.connectAsGuest(safeCode);
            }
        } catch (_) {}
    }

    persistSession() {
        try {
            sessionStorage.setItem('ppr_mp_active_session', JSON.stringify({
                roomCode: this.roomCode,
                role: this.role,
                username: this.username
            }));
        } catch (_) {}
    }

    clearSession() {
        try { sessionStorage.removeItem('ppr_mp_active_session'); } catch (_) {}
    }

    openLobby() {
        this.dom.setupErr.textContent = '';
        this.dom.roomErr.textContent = '';
        if (!this.roomCode) {
            this.dom.setupPanel.style.display = 'block';
            this.dom.roomPanel.style.display = 'none';
        } else {
            this.showRoomPanel();
        }
        this.dom.lobby.classList.add('active');
    }

    closeLobby() {
        this.dom.lobby.classList.remove('active');
    }

    validateUsername() {
        const name = sanitizeUsername(this.dom.usernameInput.value, MAX_USERNAME_LEN);
        this.dom.usernameInput.value = name;
        if (this.dom.usernameCount) {
            this.dom.usernameCount.textContent = `${name.length}/${MAX_USERNAME_LEN}`;
            this.dom.usernameCount.classList.toggle('at-limit', name.length >= MAX_USERNAME_LEN);
        }
        if (name.length < MIN_USERNAME_LEN) {
            this.dom.setupErr.textContent = `Username required (${MIN_USERNAME_LEN}–${MAX_USERNAME_LEN} letters/numbers).`;
            this.dom.usernameInput.focus();
            return null;
        }
        try { localStorage.setItem('ppr_mp_username', name); } catch (_) {}
        return name;
    }

    showRoomPanel() {
        this.dom.setupPanel.style.display = 'none';
        this.dom.roomPanel.style.display = 'block';
        this.dom.roomCodeDisplay.textContent = this.roomCode;
        this.dom.p1Label.textContent = `${this.username} (${this.role === 'host' ? 'Host' : 'You'})`;
        this.dom.hudBar.classList.add('visible');
        this.dom.btnChatToggle.style.display = 'inline-flex';
        this.dom.btnCallToggle.style.display = 'inline-flex';
        this.dom.btnMicToggle.style.display = this.callActive ? 'inline-flex' : 'none';
    }

    async createRoom(isRetry = false) {
        if (typeof Peer === 'undefined') {
            this.dom.setupErr.textContent = 'Couldn’t connect right now. Check your internet.';
            return;
        }
        const name = this.validateUsername();
        if (!name) return;

        if (!isRetry) {
            const rl = this.roomActionLimit.check();
            if (!rl.ok) {
                this.dom.setupErr.textContent = `Please wait ${Math.ceil(rl.retryMs / 1000)}s before creating another room.`;
                return;
            }
            this.createRetries = 0;
        }
        this.dom.setupErr.textContent = '';

        this.cleanupPeer();
        this.intentionalClose = false;
        this.handshakeDone = false;
        this.username = name;
        this.role = 'host';
        this.roomCode = this.generateRoomCode();
        this.persistSession();
        this.showRoomPanel();
        this.updateStatus('waiting', 'Creating room...');

        await this.crypto.generateKeys();

        // Opaque room-based ID — username NEVER sent to signaling server
        this.peer = new Peer('ppr10-' + this.roomCode, this.getPeerConfig());
        this.peer.on('open', () => {
            this.createRetries = 0;
            this.updateStatus('waiting', 'Waiting for Player 2...');
            this.addSystemChat('Room created. Share the 10-char code!');
        });
        this.peer.on('connection', (incoming) => {
            // Strict 2-player cap: missing or mismatched clientId is rejected when occupied
            const incomingCid = (incoming.metadata && typeof incoming.metadata.clientId === 'string' && CLIENT_ID_RE.test(incoming.metadata.clientId))
                ? incoming.metadata.clientId
                : '';
            if (this.conn && this.conn.open && (!incomingCid || incomingCid !== this.remoteClientId)) {
                incoming.on('open', () => {
                    try { incoming.send({ type: 'full' }); } catch (_) {}
                    setTimeout(() => { try { incoming.close(); } catch (_) {} }, 150);
                });
                return;
            }
            if (this.conn && this.conn !== incoming) {
                try { this.conn.close(); } catch (_) {}
            }
            this.setupDataConnection(incoming);
        });
        this.peer.on('call', (call) => this.handleIncomingCall(call));
        this.peer.on('disconnected', () => {
            if (!this.intentionalClose && this.peer && !this.peer.destroyed) {
                this.peer.reconnect();
            }
        });
        this.peer.on('error', (err) => {
            if (err && err.type === 'unavailable-id' && this.createRetries < 3) {
                this.createRetries++;
                this.createRoom(true);
            } else {
                const errType = String((err && err.type) || 'network').slice(0, 40);
                this.dom.roomErr.textContent = 'Connection error: ' + errType;
            }
        });
    }

    async joinRoomFromInput() {
        if (typeof Peer === 'undefined') {
            this.dom.setupErr.textContent = 'Couldn’t connect right now. Check your internet.';
            return;
        }
        const name = this.validateUsername();
        if (!name) return;
        const code = sanitizeRoomCode(this.dom.joinCodeInput.value);
        this.dom.joinCodeInput.value = code;
        if (this.dom.joinCodeCount) {
            this.dom.joinCodeCount.textContent = `${code.length}/${ROOM_CODE_LEN}`;
            this.dom.joinCodeCount.classList.toggle('at-limit', code.length >= ROOM_CODE_LEN);
        }
        if (!ROOM_CODE_RE.test(code)) {
            this.dom.setupErr.textContent = 'Enter a valid 10-character room code (A–Z, 2–9).';
            this.dom.joinCodeInput.focus();
            return;
        }
        const rl = this.roomActionLimit.check();
        if (!rl.ok) {
            this.dom.setupErr.textContent = `Too many attempts. Wait ${Math.ceil(rl.retryMs / 1000)}s.`;
            return;
        }
        this.dom.setupErr.textContent = '';

        this.cleanupPeer();
        this.intentionalClose = false;
        this.handshakeDone = false;
        this.reconnectAttempt = 0;
        this.username = name;
        this.role = 'guest';
        this.roomCode = code;
        this.persistSession();
        this.showRoomPanel();
        this.connectAsGuest(code);
    }

    async connectAsGuest(code) {
        this.updateStatus('handshaking', 'Connecting to room...');
        await this.crypto.generateKeys();

        // Completely random opaque peer ID — zero username leak
        const randBuf = crypto.getRandomValues(new Uint16Array(1));
        const opaqueId = 'ppr-g-' + this.clientId + '-' + String(randBuf[0]);
        this.peer = new Peer(opaqueId, this.getPeerConfig());

        this.peer.on('open', () => {
            const conn = this.peer.connect('ppr10-' + code, {
                reliable: true,
                metadata: { clientId: this.clientId }
            });
            this.setupDataConnection(conn);
        });
        this.peer.on('call', (call) => this.handleIncomingCall(call));
        this.peer.on('disconnected', () => {
            if (!this.intentionalClose && this.peer && !this.peer.destroyed) {
                this.peer.reconnect();
            }
        });
        this.peer.on('error', (err) => {
            if (err && err.type === 'peer-unavailable') {
                this.dom.roomErr.textContent = 'Room not found or closed by Host.';
                this.updateStatus('reconnecting', 'Room unreachable...');
                this.scheduleReconnect();
            } else {
                const errType = String((err && err.type) || 'network').slice(0, 40);
                this.dom.roomErr.textContent = 'Error: ' + errType;
                this.scheduleReconnect();
            }
        });
    }

    setupDataConnection(conn) {
        this.conn = conn;
        this.sasVerified = false;
        this.handshakeDone = false;
        this.clockOffsetMs = 0;
        this.bestRttMs = Infinity;
        this.hasClockSync = false;
        this.hasReceivedHello = false;
        clearTimeout(this.autoStartTimer);
        this.dom.btnVerifySas.textContent = 'Codes Match ✓';

        conn.on('open', async () => {
            this.reconnectAttempt = 0;
            clearTimeout(this.reconnectTimer);
            this.dom.roomErr.textContent = '';
            this.updateStatus('handshaking', 'Connecting to your friend...');
            if (!this.crypto.myPubB64) await this.crypto.generateKeys();
            // Exchange ONLY ECDH public key (plaintext username is NOT sent yet!)
            conn.send({
                type: 'ecdh_pub',
                pub: this.crypto.myPubB64,
                clientId: this.clientId
            });
        });

        conn.on('data', async (raw) => {
            if (!raw || typeof raw !== 'object') return;
            if (raw.type === 'full') {
                this.dom.roomErr.textContent = 'Room is Full (2/2 players max).';
                this.updateStatus('closed', 'Room Full');
                this.intentionalClose = true;
                this.cleanupPeer();
                return;
            }
            if (raw.type === 'ecdh_pub' && raw.pub) {
                // Prevent mid-session ECDH re-keying attacks
                if (this.handshakeDone || this.crypto.ready) return;
                try {
                    const cid = (typeof raw.clientId === 'string' && CLIENT_ID_RE.test(raw.clientId)) ? raw.clientId : '';
                    if (this.role === 'host' && !cid) {
                        conn.close();
                        return;
                    }
                    this.remoteClientId = cid;
                    const sas = await this.crypto.deriveSharedSession(raw.pub, this.roomCode);
                    this.handshakeDone = true;
                    const formatted = sas.slice(0, 3) + ' ' + sas.slice(3);
                    this.dom.sasCodeDisplay.textContent = formatted;
                    this.dom.sasBox.style.display = 'block';
                    this.dom.hudSas.textContent = formatted;
                    this.dom.hudSasPill.style.display = 'inline-flex';
                    this.connected = true;
                    this.lastPongAt = Date.now();
                    this.updateStatus('connected', 'Connected');
                    this.dom.btnLobbyCall.disabled = false;
                    this.dom.btnLobbyChat.disabled = false;
                    this.dom.btnStartRace.disabled = true;
                    this.dom.btnStartRace.textContent = 'Starting Race...';
                    if (this.dom.autoStartNote) {
                        this.dom.autoStartNote.textContent = 'Both players joined! Starting 3-2-1 countdown...';
                    }

                    // Send encrypted username + immediate clock-sync ping so takeoff is synchronized!
                    await this.sendEncrypted({ type: 'hello', name: this.username });
                    await this.sendEncrypted({ type: 'ping', t: Date.now() });
                    this.startHeartbeat();
                    this.addSystemChat('Connected! Match code: ' + formatted);
                    this.addSystemChat('Both players joined! Race starting automatically...');

                    if (this.role === 'host') {
                        this.scheduleAutoStart(conn);
                    }
                } catch (_) {
                    this.dom.roomErr.textContent = 'Secure handshake failed.';
                    try { conn.close(); } catch (_) {}
                }
                return;
            }
            if (raw.e === 1 && this.handshakeDone) {
                const msg = await this.crypto.decryptJson(raw);
                if (msg) this.handleEncryptedMessage(msg);
            }
        });

        conn.on('close', () => {
            this.connected = false;
            this.handshakeDone = false;
            this.hasClockSync = false;
            this.bestRttMs = Infinity;
            this.hasReceivedHello = false;
            clearTimeout(this.autoStartTimer);
            this.stopHeartbeat();
            this.remoteState.active = false;
            if (this.game && this.game.state === 'COUNTDOWN') {
                this.game.cancelOnlineCountdown();
            }
            if (this.intentionalClose) return;
            this.dom.p2Label.textContent = 'Player disconnected';
            this.dom.p2Badge.textContent = 'Reconnecting...';
            this.dom.btnStartRace.disabled = true;
            this.dom.btnStartRace.textContent = 'Waiting to Auto-Start...';
            if (this.dom.autoStartNote) {
                this.dom.autoStartNote.textContent = 'Race auto-starts with 3-2-1 countdown when both players join!';
            }
            this.updateStatus('reconnecting', 'Reconnecting...');
            this.addSystemChat('Connection dropped. Waiting to reconnect...');
            if (this.role === 'guest') this.scheduleReconnect();
        });

        conn.on('error', () => {
            if (!this.intentionalClose && this.role === 'guest') {
                this.scheduleReconnect();
            }
        });
    }

    scheduleAutoStart(targetConn) {
        clearTimeout(this.autoStartTimer);
        if (this.role !== 'host' || this.autoStartedConn === targetConn) return;
        const deadline = Date.now() + 700;
        const checkReady = () => {
            if (!this.connected || !this.crypto.ready || this.role !== 'host' || this.conn !== targetConn) return;
            if (this.autoStartedConn === targetConn) return;
            const ready = (this.hasClockSync && this.hasReceivedHello) || Date.now() >= deadline;
            if (ready) {
                this.autoStartedConn = targetConn;
                this.initiateSyncedRace();
            } else {
                this.autoStartTimer = setTimeout(checkReady, 50);
            }
        };
        // Brief beat so both clients finish processing hello + first clock-sync pong
        this.autoStartTimer = setTimeout(checkReady, 180);
    }

    initiateSyncedRace() {
        if (this.role !== 'host' || !this.connected || !this.crypto.ready) return;
        const countdownMs = 3000;
        const syncLeadMs = clamp(Math.round((this.pingMs || 120) * 1.5) + 450, 500, 1200);
        const startAt = Date.now() + syncLeadMs + countdownMs;
        const diff = this.game.difficulty;

        this.sendEncrypted({
            type: 'race_countdown',
            diff,
            startAt,
            countdownMs,
            leadMs: syncLeadMs
        });

        this.dom.lobby.classList.remove('active');
        this.dom.btnStartRace.disabled = false;
        this.dom.btnStartRace.textContent = 'Rematch';
        this.game.startOnlineCountdown(startAt, countdownMs, diff, this.remoteName);
    }

    async sendEncrypted(obj) {
        if (!this.conn || !this.conn.open || !this.crypto.ready) return;
        try {
            const pkt = await this.crypto.encryptJson(obj);
            this.conn.send(pkt);
        } catch (_) {}
    }

    handleEncryptedMessage(msg) {
        if (!msg || typeof msg.type !== 'string') return;
        switch (msg.type) {
            case 'hello': {
                if (!this.helloRxLimit.check().ok) return;
                const safeName = sanitizeUsername(msg.name, MAX_USERNAME_LEN) || 'Friend';
                this.remoteName = safeName;
                this.hasReceivedHello = true;
                this.dom.p2Label.textContent = this.remoteName;
                this.dom.p2Badge.textContent = '✓ Joined';
                this.dom.p2Badge.style.color = 'var(--chalk-green)';
                this.dom.remoteNameTag.textContent = this.remoteName;
                this.addSystemChat(`${this.remoteName} joined the room.`);
                break;
            }
            case 'sas_ok':
                if (!this.sasLimit.check().ok) return;
                this.addSystemChat(`${this.remoteName || 'Your friend'} confirmed the match code ✓`);
                break;
            case 'ping':
                if (!this.pingRxLimit.check().ok) return;
                if (typeof msg.t === 'number' && Number.isFinite(msg.t)) {
                    this.sendEncrypted({ type: 'pong', t: msg.t, rt: Date.now() });
                }
                break;
            case 'pong': {
                const now = Date.now();
                this.lastPongAt = now;
                if (typeof msg.t === 'number' && Number.isFinite(msg.t)) {
                    const rtt = now - msg.t;
                    if (rtt >= 0 && rtt < 5000) {
                        this.pingMs = clamp(Math.round(rtt), 1, 9999);
                        if (typeof msg.rt === 'number' && Number.isFinite(msg.rt)) {
                            // NTP-style offset: remoteClock - localClock
                            const sampleOffset = msg.rt - (msg.t + rtt * 0.5);
                            if (!this.hasClockSync || rtt <= this.bestRttMs + 15) {
                                this.bestRttMs = Math.min(this.bestRttMs, rtt);
                                this.clockOffsetMs = this.hasClockSync
                                    ? lerp(this.clockOffsetMs, sampleOffset, 0.35)
                                    : sampleOffset;
                                this.hasClockSync = true;
                            }
                        }
                    }
                }
                if (this.connected) {
                    this.updateStatus('connected', `${this.pingMs} ms`);
                }
                break;
            }
            case 'chat': {
                if (!this.chatRxLimit.check().ok) return;
                const clean = sanitizeText(msg.text, MAX_CHAT_LEN);
                if (clean) {
                    this.appendChat(this.remoteName || 'Friend', clean, false);
                    this.showSpeechBubble(false, clean);
                }
                break;
            }
            case 'race_countdown': {
                // Only the Host is authorized to initiate a synchronized race countdown
                if (this.role !== 'guest') return;
                if (!this.startRaceLimit.check().ok) return;
                const countdownMs = clamp(Math.round(safeFinite(msg.countdownMs, 3000)), 1000, 5000);
                const leadMs = clamp(Math.round(safeFinite(msg.leadMs, 0)), 0, 2500);
                const diff = (msg.diff && Object.prototype.hasOwnProperty.call(DIFFICULTIES, msg.diff)) ? msg.diff : null;
                const now = Date.now();
                let localTakeoffAt;
                if (this.hasClockSync && typeof msg.startAt === 'number' && Number.isFinite(msg.startAt)) {
                    localTakeoffAt = msg.startAt - this.clockOffsetMs;
                } else {
                    localTakeoffAt = now + countdownMs + Math.max(0, leadMs - Math.round((this.pingMs || 100) * 0.5));
                }
                // Safety guard against extreme clock skew
                if (localTakeoffAt - now > countdownMs + 3000 || localTakeoffAt < now - 500) {
                    localTakeoffAt = now + countdownMs + 300;
                }
                this.dom.lobby.classList.remove('active');
                this.game.startOnlineCountdown(localTakeoffAt, countdownMs, diff, this.remoteName);
                break;
            }
            case 'start': {
                // Legacy start packet fallback -> also run synchronized 3-2-1 countdown
                if (this.role !== 'guest') return;
                if (!this.startRaceLimit.check().ok) return;
                const diff = (msg.diff && Object.prototype.hasOwnProperty.call(DIFFICULTIES, msg.diff)) ? msg.diff : null;
                this.dom.lobby.classList.remove('active');
                this.game.startOnlineCountdown(Date.now() + 3000, 3000, diff, this.remoteName);
                break;
            }
            case 'state':
                if (!this.stateRxLimit.check().ok) return;
                this.remoteState.active = true;
                this.remoteState.targetX = clamp(safeFinite(msg.x, 0), -10, 10);
                this.remoteState.targetY = clamp(safeFinite(msg.y, 2), -2, 10);
                this.remoteState.targetZ = clamp(safeFinite(msg.z, 0), -1000000, 100);
                this.remoteState.targetPitch = clamp(safeFinite(msg.p, 0), -Math.PI, Math.PI);
                this.remoteState.targetYaw = clamp(safeFinite(msg.yw, 0), -Math.PI, Math.PI);
                this.remoteState.targetRoll = clamp(safeFinite(msg.r, 0), -Math.PI, Math.PI);
                this.remoteState.dist = clamp(Math.round(safeFinite(msg.d, 0)), 0, 10000000);
                this.remoteState.score = clamp(Math.round(safeFinite(msg.s, 0)), 0, 100000000);
                break;
            case 'leave':
                this.addSystemChat(`${this.remoteName || 'Peer'} left the room.`);
                this.connected = false;
                this.handshakeDone = false;
                this.hasClockSync = false;
                this.bestRttMs = Infinity;
                this.hasReceivedHello = false;
                this.autoStartedConn = null;
                clearTimeout(this.autoStartTimer);
                this.remoteState.active = false;
                if (this.game && this.game.state === 'COUNTDOWN') {
                    this.game.cancelOnlineCountdown();
                }
                this.dom.p2Label.textContent = 'Waiting for Player 2...';
                this.dom.p2Badge.textContent = 'Left';
                this.dom.btnStartRace.disabled = true;
                this.dom.btnStartRace.textContent = 'Waiting to Auto-Start...';
                if (this.dom.autoStartNote) {
                    this.dom.autoStartNote.textContent = 'Race auto-starts with 3-2-1 countdown when both players join!';
                }
                this.endVoiceCall();
                if (this.role === 'guest') {
                    this.dom.roomErr.textContent = 'Host closed the room.';
                    this.updateStatus('closed', 'Room Closed');
                } else {
                    this.updateStatus('waiting', 'Waiting for Player 2...');
                }
                break;
        }
    }

    startHeartbeat() {
        this.stopHeartbeat();
        this.lastPongAt = Date.now();
        this.heartbeatTimer = setInterval(() => {
            if (!this.conn || !this.conn.open || !this.crypto.ready) return;
            this.sendEncrypted({ type: 'ping', t: Date.now() });
            if (Date.now() - this.lastPongAt > 6000) {
                this.updateStatus('reconnecting', 'Weak signal...');
                if (this.role === 'guest') this.scheduleReconnect(600);
            }
        }, 1500);
    }

    stopHeartbeat() {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
    }

    scheduleReconnect(forcedDelay) {
        if (this.intentionalClose || this.role !== 'guest' || !this.roomCode) return;
        clearTimeout(this.reconnectTimer);
        if (this.reconnectAttempt >= this.maxReconnectAttempts) {
            this.dom.roomErr.textContent = 'Could not reach room after multiple attempts. Tap Leave to try again.';
            this.updateStatus('closed', 'Connection Lost');
            return;
        }
        const delay = forcedDelay || Math.min(6000, 1000 * Math.pow(1.6, this.reconnectAttempt));
        this.reconnectAttempt++;
        this.reconnectTimer = setTimeout(() => {
            if (!this.intentionalClose && !this.connected && this.role === 'guest') {
                this.cleanupPeer(true);
                this.connectAsGuest(this.roomCode);
            }
        }, delay);
    }

    sendFlightState(pos, pitch, yaw, roll, dist, score) {
        if (!this.connected || !this.crypto.ready || !this.conn || !this.conn.open) return;
        const now = performance.now();
        if (now - this.lastStateSentAt < 50) return; // ~20 Hz smooth sync
        if (this.conn.dataChannel && this.conn.dataChannel.bufferedAmount > 65536) return;
        this.lastStateSentAt = now;
        this.sendEncrypted({
            type: 'state',
            x: Math.round(pos.x * 100) / 100,
            y: Math.round(pos.y * 100) / 100,
            z: Math.round(pos.z * 100) / 100,
            p: Math.round(pitch * 100) / 100,
            yw: Math.round(yaw * 100) / 100,
            r: Math.round(roll * 100) / 100,
            d: Math.round(dist),
            s: Math.round(score)
        });
    }

    showChatCooldown(retryMs) {
        const secs = Math.max(1, Math.ceil(retryMs / 1000));
        if (this.dom.chatRateHint) {
            this.dom.chatRateHint.textContent = `Slow down! Wait ${secs}s`;
            this.dom.chatRateHint.classList.add('warn');
        }
        if (this.dom.btnChatSend) this.dom.btnChatSend.disabled = true;
        if (this.dom.quickChips) this.dom.quickChips.forEach(c => { c.disabled = true; });
        clearTimeout(this._chatHintTimer);
        this._chatHintTimer = setTimeout(() => {
            if (this.dom.chatRateHint) {
                this.dom.chatRateHint.textContent = '';
                this.dom.chatRateHint.classList.remove('warn');
            }
            if (this.dom.btnChatSend) this.dom.btnChatSend.disabled = false;
            if (this.dom.quickChips) this.dom.quickChips.forEach(c => { c.disabled = false; });
        }, Math.min(Math.max(retryMs, 250), 10000));
    }

    sendChat(text) {
        const clean = sanitizeText(text, MAX_CHAT_LEN);
        if (!clean) return false;
        const rl = this.chatTxLimit.check();
        if (!rl.ok) {
            this.showChatCooldown(rl.retryMs);
            return false;
        }
        this.appendChat(this.username || 'You', clean, true);
        this.showSpeechBubble(true, clean);
        this.sendEncrypted({ type: 'chat', text: clean });
        return true;
    }

    trimChatLog() {
        while (this.dom.chatLog.children.length > this.maxChatMessages) {
            this.dom.chatLog.removeChild(this.dom.chatLog.firstChild);
        }
    }

    appendChat(sender, text, isMine) {
        const el = document.createElement('div');
        el.className = 'mp-msg' + (isMine ? ' mine' : '');
        const b = document.createElement('strong');
        b.textContent = sanitizeUsername(sender, MAX_USERNAME_LEN) + ': ';
        el.appendChild(b);
        el.appendChild(document.createTextNode(sanitizeText(text, MAX_CHAT_LEN)));
        this.dom.chatLog.appendChild(el);
        this.trimChatLog();
        this.dom.chatLog.scrollTop = this.dom.chatLog.scrollHeight;
    }

    addSystemChat(text) {
        const el = document.createElement('div');
        el.className = 'mp-msg sys';
        el.textContent = sanitizeText(text, 140);
        this.dom.chatLog.appendChild(el);
        this.trimChatLog();
        this.dom.chatLog.scrollTop = this.dom.chatLog.scrollHeight;
    }

    showSpeechBubble(isLocal, text) {
        const bubble = isLocal ? this.dom.localBubble : this.dom.remoteBubble;
        const container = isLocal ? this.dom.localLabel : this.dom.remoteLabel;
        bubble.textContent = sanitizeText(text, MAX_CHAT_LEN);
        bubble.style.display = 'block';
        container.style.display = 'flex';
        if (isLocal) {
            clearTimeout(this.localBubbleTimer);
            this.localBubbleTimer = setTimeout(() => {
                bubble.style.display = 'none';
            }, 4500);
        } else {
            clearTimeout(this.remoteBubbleTimer);
            this.remoteBubbleTimer = setTimeout(() => {
                bubble.style.display = 'none';
            }, 4500);
        }
    }

    async startVoiceCall() {
        if (!this.connected || !this.peer || !this.conn || !this.conn.peer) return;
        try {
            this.localStream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                video: false
            });
            const call = this.peer.call(this.conn.peer, this.localStream);
            this.attachMediaCall(call);
            this.addSystemChat('Voice chat started 🎙️');
        } catch (err) {
            this.addSystemChat('Mic permission denied or unavailable.');
        }
    }

    async handleIncomingCall(call) {
        // Only answer calls from the authenticated room peer (prevents unsolicited mic activation)
        if (!this.connected || !this.crypto.ready || !this.conn || !call || call.peer !== this.conn.peer) {
            try { if (call) call.close(); } catch (_) {}
            return;
        }
        try {
            if (!this.localStream) {
                this.localStream = await navigator.mediaDevices.getUserMedia({
                    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                    video: false
                });
            }
            call.answer(this.localStream);
            this.attachMediaCall(call);
            this.addSystemChat('Voice chat connected 🎧');
        } catch (_) {
            try { call.close(); } catch (_) {}
            this.addSystemChat('Incoming call declined (no mic).');
        }
    }

    attachMediaCall(call) {
        this.mediaCall = call;
        this.callActive = true;
        this.micMuted = false;
        this.dom.btnCallToggle.classList.add('active-green');
        this.dom.btnLobbyCall.textContent = 'End Call';
        this.dom.btnMicToggle.style.display = 'inline-flex';
        this.dom.btnMicToggle.classList.remove('active-red');

        call.on('stream', (remoteStream) => {
            this.dom.remoteAudio.srcObject = remoteStream;
            this.dom.remoteAudio.play().catch(() => {});
            this.setupSpeakingMeter(remoteStream);
        });
        call.on('close', () => this.endVoiceCall(true));
        call.on('error', () => this.endVoiceCall(true));
    }

    setupSpeakingMeter(stream) {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            if (!this.audioCtx) this.audioCtx = new AC();
            if (this._speakingSrc) { try { this._speakingSrc.disconnect(); } catch (_) {} }
            if (this._speakingAnalyser) { try { this._speakingAnalyser.disconnect(); } catch (_) {} }
            this._speakingSrc = this.audioCtx.createMediaStreamSource(stream);
            this._speakingAnalyser = this.audioCtx.createAnalyser();
            this._speakingAnalyser.fftSize = 256;
            this._speakingSrc.connect(this._speakingAnalyser);
            const analyser = this._speakingAnalyser;
            const data = new Uint8Array(analyser.frequencyBinCount);
            clearInterval(this.speakingTimer);
            this.speakingTimer = setInterval(() => {
                analyser.getByteFrequencyData(data);
                let sum = 0;
                for (let i = 0; i < data.length; i++) sum += data[i];
                this.isRemoteSpeaking = (sum / data.length) > 18;
                this.dom.remoteSpeakDot.classList.toggle('speak', this.isRemoteSpeaking);
            }, 120);
        } catch (_) {}
    }

    toggleMicMute() {
        if (!this.localStream) return;
        this.micMuted = !this.micMuted;
        this.localStream.getAudioTracks().forEach(t => { t.enabled = !this.micMuted; });
        this.dom.btnMicToggle.classList.toggle('active-red', this.micMuted);
    }

    endVoiceCall(silent = false) {
        if (this.mediaCall) {
            try { this.mediaCall.close(); } catch (_) {}
            this.mediaCall = null;
        }
        if (this.localStream) {
            this.localStream.getTracks().forEach(t => t.stop());
            this.localStream = null;
        }
        if (this._speakingSrc) { try { this._speakingSrc.disconnect(); } catch (_) {} this._speakingSrc = null; }
        if (this._speakingAnalyser) { try { this._speakingAnalyser.disconnect(); } catch (_) {} this._speakingAnalyser = null; }
        clearInterval(this.speakingTimer);
        this.speakingTimer = null;
        this.isRemoteSpeaking = false;
        this.callActive = false;
        this.dom.remoteAudio.srcObject = null;
        this.dom.btnCallToggle.classList.remove('active-green');
        this.dom.btnLobbyCall.textContent = '📞 Call';
        this.dom.btnMicToggle.style.display = 'none';
        if (!silent) this.addSystemChat('Voice call ended.');
    }

    copyRoomCode() {
        if (!this.roomCode) return;
        if (!this.copyLimit.check().ok) return;
        try {
            navigator.clipboard.writeText(this.roomCode).then(() => {
                const btn = document.getElementById('btn-mp-copy-code');
                if (btn) {
                    btn.textContent = 'Copied!';
                    setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
                }
            }).catch(() => {});
        } catch (_) {}
    }

    updateStatus(kind, text) {
        this.status = kind;
        const dotCls = kind === 'connected' ? 'mp-dot ok' : ((kind === 'waiting' || kind === 'handshaking' || kind === 'reconnecting') ? 'mp-dot warn' : 'mp-dot');
        this.dom.lobbyDot.className = dotCls;
        this.dom.lobbyStatus.textContent = text;
        this.dom.hudDot.className = dotCls;
        this.dom.hudStatus.textContent = text;
    }

    updateRemoteVisuals(dt, camera, localPlaneMesh, remotePlaneMesh) {
        if (!remotePlaneMesh) return;
        if (this.connected && this.remoteState.active && (this.game.state === 'FLYING' || this.game.state === 'CRASHING' || this.game.state === 'RESULTS')) {
            const k = clamp(dt * 12, 0, 1);
            this.remoteState.x = lerp(this.remoteState.x, this.remoteState.targetX, k);
            this.remoteState.y = lerp(this.remoteState.y, this.remoteState.targetY, k);
            this.remoteState.z = lerp(this.remoteState.z, this.remoteState.targetZ, k);
            this.remoteState.pitch = lerp(this.remoteState.pitch, this.remoteState.targetPitch, k);
            this.remoteState.yaw = lerp(this.remoteState.yaw, this.remoteState.targetYaw, k);
            this.remoteState.roll = lerp(this.remoteState.roll, this.remoteState.targetRoll, k);

            remotePlaneMesh.visible = true;
            remotePlaneMesh.position.set(this.remoteState.x, this.remoteState.y, this.remoteState.z);
            remotePlaneMesh.rotation.order = 'YXZ';
            remotePlaneMesh.rotation.set(this.remoteState.pitch, this.remoteState.yaw, this.remoteState.roll);

            // Project remote plane 3D position -> screen space (reuse _tmpRemoteVec)
            const v = this._tmpRemoteVec.set(this.remoteState.x, this.remoteState.y + 0.52, this.remoteState.z);
            v.project(camera);
            if (v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1) {
                const sx = Math.round((v.x * 0.5 + 0.5) * window.innerWidth);
                const sy = Math.round((-v.y * 0.5 + 0.5) * window.innerHeight);
                this.dom.remoteLabel.style.left = `${sx}px`;
                this.dom.remoteLabel.style.top = `${sy}px`;
                this.dom.remoteLabel.style.display = 'flex';
                this.dom.remoteDistTag.textContent = `${this.remoteState.dist}m`;
            } else if (this.dom.remoteBubble.style.display === 'block') {
                this.dom.remoteLabel.style.left = '50%';
                this.dom.remoteLabel.style.top = '18%';
                this.dom.remoteLabel.style.display = 'flex';
            } else {
                this.dom.remoteLabel.style.display = 'none';
            }
        } else {
            if (remotePlaneMesh.visible) remotePlaneMesh.visible = false;
            if (this.dom.remoteBubble.style.display !== 'block' && this.dom.remoteLabel.style.display !== 'none') {
                this.dom.remoteLabel.style.display = 'none';
            }
        }

        // Local player speech bubble above their own plane (reuse _tmpLocalVec)
        if (this.dom.localBubble.style.display === 'block' && localPlaneMesh && localPlaneMesh.visible) {
            const lv = this._tmpLocalVec.set(localPlaneMesh.position.x, localPlaneMesh.position.y + 0.55, localPlaneMesh.position.z);
            lv.project(camera);
            this.dom.localLabel.style.left = `${Math.round(clamp((lv.x * 0.5 + 0.5) * window.innerWidth, 90, window.innerWidth - 90))}px`;
            this.dom.localLabel.style.top = `${Math.round(clamp((-lv.y * 0.5 + 0.5) * window.innerHeight, 60, window.innerHeight - 90))}px`;
            this.dom.localLabel.style.display = 'flex';
        } else if (this.dom.localBubble.style.display === 'block') {
            this.dom.localLabel.style.left = '50%';
            this.dom.localLabel.style.top = '30%';
            this.dom.localLabel.style.display = 'flex';
        } else if (this.dom.localLabel.style.display !== 'none') {
            this.dom.localLabel.style.display = 'none';
        }
    }

    cleanupPeer(keepRoomCode = false) {
        this.stopHeartbeat();
        this.endVoiceCall(true);
        clearTimeout(this._chatHintTimer);
        clearTimeout(this.autoStartTimer);
        if (this.conn) {
            try { this.conn.close(); } catch (_) {}
            this.conn = null;
        }
        if (this.peer) {
            try { this.peer.destroy(); } catch (_) {}
            this.peer = null;
        }
        this.connected = false;
        this.handshakeDone = false;
        this.hasClockSync = false;
        this.bestRttMs = Infinity;
        this.hasReceivedHello = false;
        if (!keepRoomCode) {
            this.autoStartedConn = null;
            this.clockOffsetMs = 0;
            this.crypto.reset();
            this.chatRxLimit.reset();
            this.helloRxLimit.reset();
            this.pingRxLimit.reset();
            this.stateRxLimit.reset();
        }
    }

    leaveRoom(notifyPeer = false) {
        this.intentionalClose = true;
        clearTimeout(this.reconnectTimer);
        clearTimeout(this.autoStartTimer);
        if (this.game && this.game.state === 'COUNTDOWN') {
            this.game.cancelOnlineCountdown();
        }
        if (notifyPeer && this.conn && this.conn.open && this.crypto.ready) {
            this.sendEncrypted({ type: 'leave' });
        }
        setTimeout(() => {
            this.cleanupPeer(false);
            this.roomCode = '';
            this.role = null;
            this.remoteName = '';
            this.remoteState.active = false;
            this.clearSession();
            this.dom.hudBar.classList.remove('visible');
            this.dom.hudSasPill.style.display = 'none';
            this.dom.sasBox.style.display = 'none';
            this.dom.chatDrawer.classList.remove('open');
            this.dom.btnChatToggle.style.display = 'none';
            this.dom.btnCallToggle.style.display = 'none';
            this.dom.btnMicToggle.style.display = 'none';
            this.dom.remoteLabel.style.display = 'none';
            this.dom.localLabel.style.display = 'none';
            this.dom.btnStartRace.disabled = true;
            this.dom.btnStartRace.textContent = 'Waiting to Auto-Start...';
            if (this.dom.autoStartNote) {
                this.dom.autoStartNote.textContent = 'Race auto-starts with 3-2-1 countdown when both players join!';
            }
            this.dom.lobby.classList.remove('active');
            if (this.game.remotePlaneMesh) this.game.remotePlaneMesh.visible = false;
        }, notifyPeer ? 80 : 0);
    }
}
