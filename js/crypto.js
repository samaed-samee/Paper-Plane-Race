'use strict';

/* =====================================================================
   6B. WEB CRYPTO END-TO-END ENCRYPTION (ECDH P-256 + AES-GCM-256 + 6-DIGIT SAS)
   All usernames, chat messages, and game state are encrypted before leaving
   the browser. PeerJS signaling only sees opaque random room IDs.
===================================================================== */
class E2EECrypto {
    constructor() {
        this.keyPair = null;
        this.myPubB64 = '';
        this.aesKey = null;
        this.sasCode = '';
        this.ready = false;
        this.txSeq = 0;
        this.maxRxSeq = 0;
        this.rxSeen = new Set();
        this.encoder = new TextEncoder();
        this.decoder = new TextDecoder();
    }

    bytesToB64(bytes) {
        let bin = '';
        const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
        return btoa(bin);
    }

    b64ToBytes(b64) {
        if (typeof b64 !== 'string' || b64.length === 0 || b64.length > 6000) {
            throw new Error('Invalid base64 payload');
        }
        const bin = atob(b64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }

    async generateKeys() {
        this.ready = false;
        this.aesKey = null;
        this.sasCode = '';
        this.txSeq = 0;
        this.maxRxSeq = 0;
        this.rxSeen.clear();
        this.keyPair = await crypto.subtle.generateKey(
            { name: 'ECDH', namedCurve: 'P-256' },
            false,
            ['deriveBits']
        );
        const spki = await crypto.subtle.exportKey('raw', this.keyPair.publicKey);
        this.myPubB64 = this.bytesToB64(spki);
        return this.myPubB64;
    }

    async deriveSharedSession(peerPubB64, roomCode) {
        if (typeof peerPubB64 !== 'string' || peerPubB64.length < 80 || peerPubB64.length > 120) {
            throw new Error('Invalid peer public key length');
        }
        if (!ROOM_CODE_RE.test(String(roomCode || ''))) {
            throw new Error('Invalid room code');
        }
        const peerRaw = this.b64ToBytes(peerPubB64);
        if (peerRaw.length !== 65 || peerRaw[0] !== 0x04) {
            throw new Error('Invalid P-256 raw public key');
        }
        const peerPubKey = await crypto.subtle.importKey(
            'raw',
            peerRaw,
            { name: 'ECDH', namedCurve: 'P-256' },
            false,
            []
        );
        const sharedBits = await crypto.subtle.deriveBits(
            { name: 'ECDH', public: peerPubKey },
            this.keyPair.privateKey,
            256
        );

        // Derive AES-GCM-256 session key via HKDF bound to roomCode
        const hkdfKey = await crypto.subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
        this.aesKey = await crypto.subtle.deriveKey(
            {
                name: 'HKDF',
                hash: 'SHA-256',
                salt: this.encoder.encode('PPR-SALT-' + roomCode),
                info: this.encoder.encode('PPR-E2EE-AES256GCM-v1')
            },
            hkdfKey,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );

        // Compute identical 6-digit SAS verification code on both sides
        const sorted = [this.myPubB64, peerPubB64].sort();
        const sasMaterial = new Uint8Array([
            ...new Uint8Array(sharedBits),
            ...this.encoder.encode('|' + roomCode + '|' + sorted[0] + '|' + sorted[1])
        ]);
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', sasMaterial));
        const num = (((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0) % 1000000;
        this.sasCode = String(num).padStart(6, '0');
        this.txSeq = 0;
        this.maxRxSeq = 0;
        this.rxSeen = new Set();
        this.ready = true;
        return this.sasCode;
    }

    async encryptJson(obj) {
        if (!this.aesKey) throw new Error('E2EE key not ready');
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const seq = ++this.txSeq;
        const payload = Object.assign({}, obj, { _seq: seq });
        const plaintext = this.encoder.encode(JSON.stringify(payload));
        const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.aesKey, plaintext);
        return { e: 1, iv: this.bytesToB64(iv), ct: this.bytesToB64(ct) };
    }

    async decryptJson(pkt) {
        if (!this.aesKey || !pkt || pkt.e !== 1) return null;
        if (typeof pkt.iv !== 'string' || pkt.iv.length !== 16) return null;
        if (typeof pkt.ct !== 'string' || pkt.ct.length === 0 || pkt.ct.length > 4096) return null;
        try {
            const iv = this.b64ToBytes(pkt.iv);
            if (iv.length !== 12) return null;
            const ct = this.b64ToBytes(pkt.ct);
            if (ct.length < 16 || ct.length > 3072) return null;
            const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, this.aesKey, ct);
            const msg = JSON.parse(this.decoder.decode(plainBuf));
            if (!msg || typeof msg !== 'object') return null;
            if (typeof msg._seq !== 'number' || !Number.isSafeInteger(msg._seq) || msg._seq <= 0) {
                return null;
            }
            // Anti-replay sliding window of 128 packets
            if (msg._seq <= this.maxRxSeq - 128 || this.rxSeen.has(msg._seq)) {
                return null;
            }
            this.rxSeen.add(msg._seq);
            if (msg._seq > this.maxRxSeq) {
                this.maxRxSeq = msg._seq;
                if (this.rxSeen.size > 160) {
                    const cutoff = this.maxRxSeq - 128;
                    for (const s of this.rxSeen) {
                        if (s <= cutoff) this.rxSeen.delete(s);
                    }
                }
            }
            return msg;
        } catch (_) {
            return null;
        }
    }

    reset() {
        this.keyPair = null;
        this.myPubB64 = '';
        this.aesKey = null;
        this.sasCode = '';
        this.ready = false;
        this.txSeq = 0;
        this.maxRxSeq = 0;
        if (this.rxSeen) this.rxSeen.clear();
    }
}
