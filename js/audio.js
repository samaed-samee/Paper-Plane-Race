'use strict';

/* =====================================================================
   2. PROCEDURAL WEB AUDIO ENGINE
   Synthesizes rainfall, window patter, distant thunder, paper folds,
   flight wind, chimes, collisions, and cozy marimba music.
===================================================================== */
class AudioEngine {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.windGain = null;
        this.windFilter = null;
        this.ambienceGain = null;
        this.rainPatterGain = null;
        this.airGain = null;
        this.airFilter = null;
        this.musicGain = null;
        this.muted = false;
        this.initialized = false;
        this.ambienceMode = 'normal';
        this.musicTimer = null;
        this.birdTimer = null;
        this.musicStep = 0;
        this.noiseBuffer = null;
    }

    init() {
        if (this.initialized) {
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            return;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();

            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.muted ? 0 : 0.72;
            this.masterGain.connect(this.ctx.destination);

            // 2-second pink-ish noise buffer
            const sr = this.ctx.sampleRate;
            this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
            const data = this.noiseBuffer.getChannelData(0);
            let b0 = 0, b1 = 0, b2 = 0;
            for (let i = 0; i < data.length; i++) {
                const white = Math.random() * 2 - 1;
                b0 = 0.997 * b0 + white * 0.029;
                b1 = 0.985 * b1 + white * 0.032;
                b2 = 0.950 * b2 + white * 0.048;
                data[i] = (b0 + b1 + b2 + white * 0.14) * 0.6;
            }

            // Continuous Flight Wind Synth
            const windSrc = this.ctx.createBufferSource();
            windSrc.buffer = this.noiseBuffer;
            windSrc.loop = true;

            this.windFilter = this.ctx.createBiquadFilter();
            this.windFilter.type = 'bandpass';
            this.windFilter.frequency.value = 320;
            this.windFilter.Q.value = 1.6;

            this.windGain = this.ctx.createGain();
            this.windGain.gain.value = 0.0001;

            windSrc.connect(this.windFilter);
            this.windFilter.connect(this.windGain);
            this.windGain.connect(this.masterGain);
            windSrc.start();

            // Steady Storm Rainfall Ambience
            const rainLowSrc = this.ctx.createBufferSource();
            rainLowSrc.buffer = this.noiseBuffer;
            rainLowSrc.loop = true;
            const rainLowFilter = this.ctx.createBiquadFilter();
            rainLowFilter.type = 'lowpass';
            rainLowFilter.frequency.value = 540;
            this.ambienceGain = this.ctx.createGain();
            this.ambienceGain.gain.value = 0.0001;
            rainLowSrc.connect(rainLowFilter);
            rainLowFilter.connect(this.ambienceGain);
            this.ambienceGain.connect(this.masterGain);
            rainLowSrc.start();

            // Crisp Raindrop Patter on Corridor Glass
            const rainPatterSrc = this.ctx.createBufferSource();
            rainPatterSrc.buffer = this.noiseBuffer;
            rainPatterSrc.loop = true;
            const rainPatterFilter = this.ctx.createBiquadFilter();
            rainPatterFilter.type = 'bandpass';
            rainPatterFilter.frequency.value = 2250;
            rainPatterFilter.Q.value = 0.75;
            this.rainPatterGain = this.ctx.createGain();
            this.rainPatterGain.gain.value = 0.0001;
            rainPatterSrc.connect(rainPatterFilter);
            rainPatterFilter.connect(this.rainPatterGain);
            this.rainPatterGain.connect(this.masterGain);
            rainPatterSrc.start(0, 0.7);

            // Gentle Outdoor Air / Breeze Ambience (for Day & Golden Hour)
            const airSrc = this.ctx.createBufferSource();
            airSrc.buffer = this.noiseBuffer;
            airSrc.loop = true;
            this.airFilter = this.ctx.createBiquadFilter();
            this.airFilter.type = 'bandpass';
            this.airFilter.frequency.value = 680;
            this.airFilter.Q.value = 0.9;
            this.airGain = this.ctx.createGain();
            this.airGain.gain.value = 0.06;
            airSrc.connect(this.airFilter);
            this.airFilter.connect(this.airGain);
            this.airGain.connect(this.masterGain);
            airSrc.start(0, 1.1);

            // Music Bus
            this.musicGain = this.ctx.createGain();
            this.musicGain.gain.value = 0.14;
            this.musicGain.connect(this.masterGain);

            this.initialized = true;
            this.setAmbienceMode(this.ambienceMode);
            this.startMusicLoop();
            this.startBirdLoop();
        } catch (err) {
            console.warn('Audio init skipped:', err);
        }
    }

    setMuted(mute) {
        this.muted = mute;
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.72, this.ctx.currentTime, 0.05);
        }
    }

    setAmbienceMode(mode) {
        this.ambienceMode = mode;
        if (!this.initialized || !this.ctx) return;
        const now = this.ctx.currentTime;
        if (mode === 'easy') {
            // Sunny Day: fresh air breeze + birds, no rain
            if (this.ambienceGain) this.ambienceGain.gain.setTargetAtTime(0.0001, now, 0.35);
            if (this.rainPatterGain) this.rainPatterGain.gain.setTargetAtTime(0.0001, now, 0.35);
            if (this.airGain) this.airGain.gain.setTargetAtTime(0.075, now, 0.35);
            if (this.airFilter) this.airFilter.frequency.setTargetAtTime(760, now, 0.4);
        } else if (mode === 'normal') {
            // Golden Hour: soft warm evening breeze, occasional calm birds
            if (this.ambienceGain) this.ambienceGain.gain.setTargetAtTime(0.0001, now, 0.35);
            if (this.rainPatterGain) this.rainPatterGain.gain.setTargetAtTime(0.0001, now, 0.35);
            if (this.airGain) this.airGain.gain.setTargetAtTime(0.055, now, 0.35);
            if (this.airFilter) this.airFilter.frequency.setTargetAtTime(580, now, 0.4);
        } else {
            // Storm Rush: enhanced heavy rain rumble + crisp glass patter + gusty air
            if (this.ambienceGain) this.ambienceGain.gain.setTargetAtTime(0.145, now, 0.3);
            if (this.rainPatterGain) this.rainPatterGain.gain.setTargetAtTime(0.095, now, 0.3);
            if (this.airGain) this.airGain.gain.setTargetAtTime(0.045, now, 0.3);
            if (this.airFilter) this.airFilter.frequency.setTargetAtTime(420, now, 0.4);
        }
    }

    playBirdChirp(distant = false) {
        if (!this.initialized || this.muted || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        const base = distant ? (1900 + Math.random() * 600) : (2300 + Math.random() * 900);
        const vol = distant ? 0.032 : 0.068;
        const notes = Math.random() > 0.45 ? 2 : 3;

        for (let n = 0; n < notes; n++) {
            const start = now + n * (0.11 + Math.random() * 0.05);
            const dur = 0.08 + Math.random() * 0.05;
            const osc = this.ctx.createOscillator();
            osc.type = 'sine';
            const fStart = base + n * 180;
            const fPeak = fStart * (1.28 + Math.random() * 0.14);
            osc.frequency.setValueAtTime(fStart, start);
            osc.frequency.exponentialRampToValueAtTime(fPeak, start + dur * 0.45);
            osc.frequency.exponentialRampToValueAtTime(fStart * 0.92, start + dur);

            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.0001, start);
            g.gain.linearRampToValueAtTime(vol, start + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

            osc.connect(g);
            g.connect(this.masterGain);
            osc.start(start);
            osc.stop(start + dur + 0.02);
        }
    }

    startBirdLoop() {
        if (this.birdTimer) return;
        const scheduleNext = () => {
            const isDay = this.ambienceMode === 'easy';
            const isGolden = this.ambienceMode === 'normal';
            const delay = isDay ? (1400 + Math.random() * 2000) : (3200 + Math.random() * 3800);
            this.birdTimer = setTimeout(() => {
                if (isDay) {
                    this.playBirdChirp(false);
                    if (Math.random() > 0.55) {
                        setTimeout(() => this.playBirdChirp(true), 280 + Math.random() * 220);
                    }
                } else if (isGolden && Math.random() > 0.35) {
                    this.playBirdChirp(true);
                }
                scheduleNext();
            }, delay);
        };
        scheduleNext();
    }

    updateWind(speed, turnIntensity, active) {
        if (!this.initialized || !this.windGain) return;
        const now = this.ctx.currentTime;
        if (!active) {
            this.windGain.gain.setTargetAtTime(0.0001, now, 0.18);
            return;
        }
        const normSpeed = clamp((speed - 3) / 18, 0, 1.3);
        const targetGain = clamp(0.02 + normSpeed * 0.16 + turnIntensity * 0.05, 0.01, 0.25);
        const targetFreq = 240 + normSpeed * 780 + turnIntensity * 240;
        this.windGain.gain.setTargetAtTime(targetGain, now, 0.08);
        this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
    }

    playPaperFold(stepIndex = 0) {
        if (!this.initialized || this.muted) return;
        const now = this.ctx.currentTime;

        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400 + stepIndex * 180, now);
        filter.frequency.exponentialRampToValueAtTime(2800 + stepIndex * 150, now + 0.16);
        filter.Q.value = 1.8;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.32, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        src.start(now, Math.random() * 0.8, 0.28);

        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220 + stepIndex * 28, now + 0.07);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime(0.08, now + 0.07);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(og);
        og.connect(this.masterGain);
        osc.start(now + 0.07);
        osc.stop(now + 0.16);
    }

    playLaunch(power = 0.8) {
        if (!this.initialized || this.muted) return;
        const now = this.ctx.currentTime;

        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(360, now);
        filter.frequency.exponentialRampToValueAtTime(1800 + power * 900, now + 0.18);
        filter.frequency.exponentialRampToValueAtTime(520, now + 0.5);
        filter.Q.value = 1.4;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.34 + power * 0.18, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        src.start(now, 0.1, 0.6);

        this.playBellNote(880, now + 0.04, 0.35, 0.09);
        this.playBellNote(1318.5, now + 0.11, 0.4, 0.07);
    }

    playStar(combo = 1) {
        if (!this.initialized || this.muted) return;
        const now = this.ctx.currentTime;
        const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
        const baseFreq = scale[Math.min(combo - 1, scale.length - 1)];
        this.playBellNote(baseFreq, now, 0.25, 0.22);
        this.playBellNote(baseFreq * 1.5, now + 0.06, 0.28, 0.14);
    }

    playRingBoost() {
        if (!this.initialized || this.muted) return;
        const now = this.ctx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => this.playBellNote(f, now + i * 0.045, 0.38, 0.16));

        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(500, now);
        filter.frequency.exponentialRampToValueAtTime(2200, now + 0.28);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.24, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        src.start(now, 0.2, 0.45);
    }

    playCountdownBeep(step) {
        if (!this.initialized || this.muted) return;
        const now = this.ctx.currentTime;
        if (step === 0) {
            // GO! bright double chime
            this.playBellNote(783.99, now, 0.42, 0.26);
            this.playBellNote(1046.5, now + 0.04, 0.52, 0.28);
        } else {
            const freqs = { 3: 440.0, 2: 523.25, 1: 659.25 };
            this.playBellNote(freqs[step] || 523.25, now, 0.28, 0.24);
        }
    }

    playCrash(isMetal = false) {
        if (!this.initialized || this.muted) return;
        const now = this.ctx.currentTime;

        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(isMetal ? 2600 : 1200, now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.38, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        src.start(now, 0.3, 0.3);

        const osc = this.ctx.createOscillator();
        osc.type = isMetal ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(isMetal ? 520 : 155, now);
        osc.frequency.exponentialRampToValueAtTime(isMetal ? 310 : 52, now + 0.22);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime(0.28, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(og);
        og.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.25);
    }

    playDistantThunder() {
        if (!this.initialized || this.muted) return;
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(145, now);
        filter.frequency.exponentialRampToValueAtTime(52, now + 1.85);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.95);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        src.start(now, Math.random() * 0.5, 2.0);
    }

    playBellNote(freq, startTime, duration, volume) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);

        const overtone = this.ctx.createOscillator();
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, startTime);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, startTime);
        g.gain.linearRampToValueAtTime(volume, startTime + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

        const og = this.ctx.createGain();
        og.gain.setValueAtTime(volume * 0.22, startTime);
        og.gain.exponentialRampToValueAtTime(0.0005, startTime + duration * 0.55);

        osc.connect(g);
        overtone.connect(og);
        og.connect(g);
        g.connect(this.masterGain);

        osc.start(startTime);
        overtone.start(startTime);
        osc.stop(startTime + duration + 0.02);
        overtone.stop(startTime + duration + 0.02);
    }

    startMusicLoop() {
        if (this.musicTimer) return;
        const melody = [
            523.25, 659.25, 783.99, 659.25, 880.00, 783.99, 659.25, 587.33,
            440.00, 523.25, 659.25, 523.25, 698.46, 659.25, 587.33, 523.25,
            349.23, 440.00, 523.25, 659.25, 587.33, 523.25, 493.88, 392.00,
            523.25, 659.25, 783.99, 1046.5, 880.00, 783.99, 659.25, 587.33
        ];
        const bass = [261.63, 220.00, 174.61, 196.00];

        this.musicTimer = setInterval(() => {
            if (!this.initialized || this.muted || this.ctx.state !== 'running') return;
            const now = this.ctx.createOscillator ? this.ctx.currentTime : 0;
            const idx = this.musicStep % melody.length;
            const freq = melody[idx];

            const osc = this.ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.22, now + 0.01);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
            osc.connect(g);
            g.connect(this.musicGain);
            osc.start(now);
            osc.stop(now + 0.36);

            if (idx % 8 === 0) {
                const bFreq = bass[Math.floor(idx / 8) % bass.length];
                const bOsc = this.ctx.createOscillator();
                bOsc.type = 'triangle';
                bOsc.frequency.setValueAtTime(bFreq, now);
                const bg = this.ctx.createGain();
                bg.gain.setValueAtTime(0.001, now);
                bg.gain.linearRampToValueAtTime(0.2, now + 0.02);
                bg.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
                bOsc.connect(bg);
                bg.connect(this.musicGain);
                bOsc.start(now);
                bOsc.stop(now + 0.95);
            }
            this.musicStep++;
        }, 340);
    }

    dispose() {
        if (this.musicTimer) {
            clearInterval(this.musicTimer);
            this.musicTimer = null;
        }
        if (this.birdTimer) {
            clearTimeout(this.birdTimer);
            this.birdTimer = null;
        }
        if (this.ctx && typeof this.ctx.close === 'function') {
            this.ctx.close().catch(() => {});
            this.ctx = null;
        }
        this.initialized = false;
    }
}
