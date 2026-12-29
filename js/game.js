'use strict';

/* =====================================================================
   7. MAIN GAME CONTROLLER
===================================================================== */
class PaperPlaneGame {
    constructor() {
        this.save = Storage.load();
        this.state = 'LOADING';
        this.difficulty = 'normal';
        this.quality = 'high';

        this.audio = new AudioEngine();
        this.audio.muted = !!this.save.muted;
        this.texFactory = new TextureFactory();
        this.physics = new FlightPhysics();

        this.distance = 0;
        this.score = 0;
        this.starsCollected = 0;
        this.ringsPassed = 0;
        this.starCombo = 0;
        this.comboTimer = 0;
        this.crashReason = '';
        this.crashTimer = 0;
        this.crashVel = new THREE.Vector3();
        this.crashSpin = new THREE.Vector3();
        this.shakeIntensity = 0;
        this.baseFov = 60;
        this.fovBoost = 0;
        this.lowAirWarned = false;

        this.lightningTimer = 7.0;
        this.lightningFlash = 0;

        this.keys = {};
        this.touchJoy = { active: false, id: null, startX: 0, startY: 0, dx: 0, dy: 0 };
        this.launchDrag = { active: false, startX: 0, startY: 0, power: 0, aimYaw: 0, aimPitch: 0 };

        this.clock = new THREE.Clock();
        this.elapsed = 0;

        this.confettiParticles = [];
        this._tmpCamTarget = new THREE.Vector3();
        this._hudCache = {};
        this.countdown = {
            active: false,
            takeoffAt: 0,
            durationMs: 3000,
            lastStep: null,
            opponent: '',
            goHideTimer: null
        };
    }

    cacheDOM() {
        this.dom = {
            canvas: document.getElementById('game-canvas'),
            loadingScreen: document.getElementById('loading-screen'),
            loadProgress: document.getElementById('load-progress'),
            loadStatus: document.getElementById('load-status'),
            menuScreen: document.getElementById('menu-screen'),
            pauseScreen: document.getElementById('pause-screen'),
            resultsScreen: document.getElementById('results-screen'),
            flightHud: document.getElementById('flight-hud'),
            launchHud: document.getElementById('launch-hud'),
            launchBarFill: document.getElementById('launch-bar-fill'),
            launchPowerPct: document.getElementById('launch-power-pct'),
            countdownOverlay: document.getElementById('mp-countdown-overlay'),
            countdownLabel: document.getElementById('mp-countdown-label'),
            countdownNum: document.getElementById('mp-countdown-num'),
            popupContainer: document.getElementById('popup-container'),
            touchJoystick: document.getElementById('touch-joystick'),
            touchJoystickKnob: document.getElementById('touch-joystick-knob'),

            hudDistance: document.getElementById('hud-distance'),
            hudScore: document.getElementById('hud-score'),
            hudStars: document.getElementById('hud-stars'),
            hudWind: document.getElementById('hud-wind'),
            hudWindLabel: document.getElementById('hud-wind-label'),
            menuBadge: document.getElementById('menu-badge'),
            menuSubtitle: document.getElementById('menu-subtitle'),
            atmosphereOverlay: document.getElementById('atmosphere-overlay'),
            windArrowSvg: document.getElementById('wind-arrow-svg'),
            hudAirBox: document.getElementById('hud-air-box'),
            hudAirFill: document.getElementById('hud-air-fill'),
            hudAirPct: document.getElementById('hud-air-pct'),
            hudSpeed: document.getElementById('hud-speed'),
            hudAltitude: document.getElementById('hud-altitude'),

            menuBestDist: document.getElementById('menu-best-dist'),
            menuBestScore: document.getElementById('menu-best-score'),
            btnMenuMute: document.getElementById('btn-menu-mute'),
            iconSoundOn: document.getElementById('icon-sound-on'),
            iconSoundOff: document.getElementById('icon-sound-off'),

            resGrade: document.getElementById('res-grade'),
            resRecordRibbon: document.getElementById('res-record-ribbon'),
            resTitle: document.getElementById('res-title'),
            resNote: document.getElementById('res-note'),
            resDistance: document.getElementById('res-distance'),
            resScore: document.getElementById('res-score'),
            resStars: document.getElementById('res-stars'),
            resBest: document.getElementById('res-best')
        };
    }

    async init() {
        try {
            this.cacheDOM();
            this.setLoadProgress(22, 'Preparing rainy hallway textures...');

            const effectiveQuality = 'high';

            this.renderer = new THREE.WebGLRenderer({
                canvas: this.dom.canvas,
                antialias: effectiveQuality !== 'low',
                powerPreference: 'high-performance'
            });
            this.applyQualitySettings(effectiveQuality);
            this.renderer.shadowMap.enabled = effectiveQuality !== 'low';
            this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
            this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
            this.renderer.toneMappingExposure = 0.96;

            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(0x63899e);
            this.scene.fog = new THREE.FogExp2(0x7ca2b5, 0.0095);

            this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 150);
            this.camera.position.set(0, 2.5, 4.5);

            this.setLoadProgress(48, 'Setting up cozy monsoon lighting...');
            this.setupLights(effectiveQuality);

            this.setLoadProgress(70, 'Building the school corridor...');
            this.paperTex = this.texFactory.createNotebookPaperTexture();
            this.world = new CorridorWorld(this.scene, this.texFactory, effectiveQuality);
            this.applyTheme(this.difficulty);

            this.planeMesh = buildPaperPlaneMesh(this.paperTex);
            this.planeMesh.visible = false;
            this.scene.add(this.planeMesh);

            // Remote Player 2 Plane (distinct teal lightning stripe)
            this.remotePaperTex = this.texFactory.createNotebookPaperTexture('#1596a8', '#0a4d57');
            this.remotePlaneMesh = buildPaperPlaneMesh(this.remotePaperTex);
            this.remotePlaneMesh.visible = false;
            this.scene.add(this.remotePlaneMesh);

            this.mp = new MultiplayerManager(this);

            this.initFlightTrail();
            this.initTrajectoryDots();
            this.initConfettiPool();

            this.folding = new FoldingSequence(this.scene, this.paperTex, this.audio);

            this.setLoadProgress(92, 'Tuning flight controls...');
            this.bindUI();
            this.bindInputs();
            this.updateMenuUI();
            this.onResize();

            this.setLoadProgress(100, 'Ready to fly!');
            setTimeout(() => {
                this.dom.loadingScreen.classList.remove('active');
                this.enterMenu();
                if (this.mp) this.mp.tryAutoRejoin();
            }, 320);

            this.animate();
        } catch (err) {
            console.error(err);
            showError('Could not start 3D engine: ' + (err.message || err));
        }
    }

    setLoadProgress(pct, text) {
        if (this.dom.loadProgress) this.dom.loadProgress.style.width = `${pct}%`;
        if (this.dom.loadStatus) this.dom.loadStatus.textContent = text;
    }

    applyQualitySettings(level) {
        const maxDpr = level === 'low' ? 1.0 : (level === 'medium' ? 1.5 : 2.0);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    }

    setupLights(quality) {
        this.hemiLight = new THREE.HemisphereLight(0xffdfb3, 0x7d6558, 0.92);
        this.scene.add(this.hemiLight);

        this.ambientLight = new THREE.AmbientLight(0xffd8b0, 0.38);
        this.scene.add(this.ambientLight);

        this.windowLight = new THREE.DirectionalLight(0xffb56b, 1.15);
        this.windowLight.position.set(-16, 9, 8);
        this.windowLight.castShadow = quality !== 'low';
        if (this.windowLight.castShadow) {
            const mapSize = 1024;
            this.windowLight.shadow.mapSize.set(mapSize, mapSize);
            this.windowLight.shadow.camera.near = 2;
            this.windowLight.shadow.camera.far = 52;
            const d = 16;
            this.windowLight.shadow.camera.left = -d;
            this.windowLight.shadow.camera.right = d;
            this.windowLight.shadow.camera.top = d;
            this.windowLight.shadow.camera.bottom = -d;
            this.windowLight.shadow.bias = -0.0008;
            this.windowLight.shadow.radius = 4;
        }
        this.scene.add(this.windowLight);
        this.scene.add(this.windowLight.target);

        this.corridorLight = new THREE.PointLight(0xffd89e, 0.85, 26, 1.35);
        this.corridorLight.position.set(0, 4.0, -2);
        this.scene.add(this.corridorLight);
    }

    applyTheme(mode) {
        this.difficulty = mode || 'normal';
        if (this.world) this.world.setTheme(this.difficulty);
        if (this.audio) this.audio.setAmbienceMode(this.difficulty);

        const overlay = this.dom && this.dom.atmosphereOverlay;
        if (overlay) {
            overlay.classList.remove('theme-day', 'theme-golden', 'theme-storm');
            overlay.classList.add(
                mode === 'easy' ? 'theme-day' : (mode === 'normal' ? 'theme-golden' : 'theme-storm')
            );
        }

        if (mode === 'easy') {
            // Sunny Day: natural crisp daylight without over-brightness
            this.scene.background.setHex(0x76b3db);
            this.scene.fog.color.setHex(0xa8cde3);
            this.scene.fog.density = 0.0074;
            this.renderer.toneMappingExposure = 0.88;
            this.hemiLight.color.setHex(0xcbe6f7);
            this.hemiLight.groundColor.setHex(0x6e8575);
            this.hemiLight.intensity = 0.72;
            this.ambientLight.color.setHex(0xf7ebd2);
            this.ambientLight.intensity = 0.24;
            this.windowLight.color.setHex(0xffecc2);
            this.windowLight.shadow.radius = 2.5;
            this.corridorLight.color.setHex(0xf5ebd6);
            this.corridorLight.intensity = 0.24;
            this.baseWindowIntensity = 0.72;
            this.lightningFlash = 0;

            if (this.dom.menuBadge) this.dom.menuBadge.textContent = 'Sunny Day Corridor Edition';
            if (this.dom.menuSubtitle) this.dom.menuSubtitle.textContent = 'Soar through sunlit air-push rings with birdsong & fresh breeze!';
            if (this.dom.hudWindLabel) this.dom.hudWindLabel.textContent = 'Day Breeze';
        } else if (mode === 'normal') {
            // Golden Hour: cozy warm sunset contrast with soft shadows & gentle bloom
            this.scene.background.setHex(0xa36446);
            this.scene.fog.color.setHex(0xb87f5a);
            this.scene.fog.density = 0.0092;
            this.renderer.toneMappingExposure = 0.89;
            this.hemiLight.color.setHex(0xeab582);
            this.hemiLight.groundColor.setHex(0x523c40);
            this.hemiLight.intensity = 0.64;
            this.ambientLight.color.setHex(0xebb585);
            this.ambientLight.intensity = 0.22;
            this.windowLight.color.setHex(0xeb9b46);
            this.windowLight.shadow.radius = 4.5;
            this.corridorLight.color.setHex(0xf0b872);
            this.corridorLight.intensity = 0.42;
            this.baseWindowIntensity = 0.82;
            this.lightningFlash = 0;

            if (this.dom.menuBadge) this.dom.menuBadge.textContent = 'Golden Hour Corridor Edition';
            if (this.dom.menuSubtitle) this.dom.menuSubtitle.textContent = 'Fly through air-push rings in the warm sunset glow—miss them and you fall!';
            if (this.dom.hudWindLabel) this.dom.hudWindLabel.textContent = 'Evening Breeze';
        } else {
            // Storm Rush: enhanced dramatic monsoon storm with double-flicker lightning
            this.scene.background.setHex(0x4a6475);
            this.scene.fog.color.setHex(0x5b7a8c);
            this.scene.fog.density = 0.0112;
            this.renderer.toneMappingExposure = 0.94;
            this.hemiLight.color.setHex(0xaed0e8);
            this.hemiLight.groundColor.setHex(0x4a5e6b);
            this.hemiLight.intensity = 0.80;
            this.ambientLight.color.setHex(0xb8d4e8);
            this.ambientLight.intensity = 0.32;
            this.windowLight.color.setHex(0xd4ecff);
            this.windowLight.shadow.radius = 3.0;
            this.corridorLight.color.setHex(0xd8efff);
            this.corridorLight.intensity = 0.82;
            this.baseWindowIntensity = 0.76;
            this.lightningTimer = 4.5;

            if (this.dom.menuBadge) this.dom.menuBadge.textContent = 'Storm Rush Corridor Edition';
            if (this.dom.menuSubtitle) this.dom.menuSubtitle.textContent = 'Brave the lightning, gusty rain & fast obstacles—hit rings to stay aloft!';
            if (this.dom.hudWindLabel) this.dom.hudWindLabel.textContent = 'Storm Gust';
        }
        this.windowLight.intensity = this.baseWindowIntensity;
    }

    initFlightTrail() {
        // Silky feathered 3D wingtip airflow ribbon strips on both sides of the paper rocket
        this.trailLen = 24;
        this._trailT = new Float32Array(this.trailLen);
        this._trailProfile = new Float32Array(this.trailLen);
        for (let i = 0; i < this.trailLen; i++) {
            const t = i / (this.trailLen - 1);
            this._trailT[i] = t;
            this._trailProfile[i] = Math.sin(Math.pow(t, 0.5) * Math.PI) * 0.85 + (1 - t) * 0.30;
        }
        this.trailTex = this.texFactory.createAirflowRibbonTexture();
        this._sideVec = new THREE.Vector3();
        this._upVec = new THREE.Vector3();
        this._tmpPt = new THREE.Vector3();

        const makeRibbon = (localOffset, baseWidth, colorHex, baseOpacity, tiltUp) => {
            const samples = [];
            for (let i = 0; i < this.trailLen; i++) {
                samples.push({ px: 0, py: 2, pz: 0, sx: 1, sy: 0, sz: 0 });
            }

            const positions = new Float32Array(this.trailLen * 2 * 3);
            const uvs = new Float32Array(this.trailLen * 2 * 2);
            const indices = [];

            for (let i = 0; i < this.trailLen; i++) {
                const u = i / (this.trailLen - 1);
                uvs[i * 4 + 0] = u;
                uvs[i * 4 + 1] = 0;
                uvs[i * 4 + 2] = u;
                uvs[i * 4 + 3] = 1;
                if (i < this.trailLen - 1) {
                    const a = i * 2;
                    const b = a + 1;
                    const c = a + 2;
                    const d = a + 3;
                    indices.push(a, c, b, b, c, d);
                }
            }

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
            geo.setIndex(indices);

            const mat = new THREE.MeshBasicMaterial({
                map: this.trailTex,
                color: colorHex,
                transparent: true,
                opacity: baseOpacity,
                side: THREE.DoubleSide,
                depthWrite: false
            });

            const mesh = new THREE.Mesh(geo, mat);
            mesh.frustumCulled = false;
            mesh.visible = false;
            this.scene.add(mesh);

            return { mesh, geo, mat, samples, localOffset, baseWidth, baseOpacity, tiltUp };
        };

        // Outer wingtip feather vortex ribbons + inner mid-wing slipstream ribbons
        this.trailRibbons = [
            makeRibbon(new THREE.Vector3(-0.86, -0.015, 0.31), 0.145, 0xe8faff, 0.88, 0.32),
            makeRibbon(new THREE.Vector3( 0.86, -0.015, 0.31), 0.145, 0xe8faff, 0.88, 0.32),
            makeRibbon(new THREE.Vector3(-0.46,  0.070, 0.24), 0.088, 0xc9f0ff, 0.62, 0.18),
            makeRibbon(new THREE.Vector3( 0.46,  0.070, 0.24), 0.088, 0xc9f0ff, 0.62, 0.18)
        ];

        // Expanding shockwave ring burst when flying through an air-push ring
        const waveGeo = new THREE.RingGeometry(0.95, 1.38, 32);
        const waveMat = new THREE.MeshBasicMaterial({
            color: 0xe6fbff,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        this.ringWave = new THREE.Mesh(waveGeo, waveMat);
        this.ringWave.visible = false;
        this.ringWaveLife = 0;
        this.scene.add(this.ringWave);

        // Soft ground contact shadow directly beneath the flying glider
        const shGeo = new THREE.CircleGeometry(0.62, 18);
        const shMat = new THREE.MeshBasicMaterial({
            color: 0x224152,
            transparent: true,
            opacity: 0.28,
            depthWrite: false
        });
        this.planeShadow = new THREE.Mesh(shGeo, shMat);
        this.planeShadow.rotation.x = -Math.PI / 2;
        this.planeShadow.position.y = 0.02;
        this.planeShadow.visible = false;
        this.scene.add(this.planeShadow);
    }

    setTrailVisible(visible) {
        if (!this.trailRibbons) return;
        for (const r of this.trailRibbons) {
            r.mesh.visible = visible;
        }
    }

    spawnAirPushWave(pos, isGold) {
        this.ringWave.position.copy(pos);
        this.ringWave.scale.set(0.85, 0.85, 1);
        this.ringWave.material.color.setHex(isGold ? 0xffeaa1 : 0xdff8ff);
        this.ringWave.material.opacity = 0.88;
        this.ringWave.visible = true;
        this.ringWaveLife = 0.45;
    }

    resetTrail() {
        this.planeMesh.updateMatrixWorld(true);
        this._sideVec.set(1, 0, 0).applyQuaternion(this.planeMesh.quaternion);
        for (const r of this.trailRibbons) {
            this._tmpPt.copy(r.localOffset);
            this.planeMesh.localToWorld(this._tmpPt);
            const posAttr = r.geo.attributes.position;
            for (let i = 0; i < this.trailLen; i++) {
                const s = r.samples[i];
                s.px = this._tmpPt.x;
                s.py = this._tmpPt.y;
                s.pz = this._tmpPt.z;
                s.sx = this._sideVec.x;
                s.sy = this._sideVec.y;
                s.sz = this._sideVec.z;
                posAttr.setXYZ(i * 2, s.px, s.py, s.pz);
                posAttr.setXYZ(i * 2 + 1, s.px, s.py, s.pz);
            }
            posAttr.needsUpdate = true;
        }
    }

    updateTrail(energyNorm = 1.0, boostFactor = 0.0, timeSec = 0) {
        this.planeMesh.updateMatrixWorld(true);
        this._sideVec.set(1, 0, 0).applyQuaternion(this.planeMesh.quaternion);
        this._upVec.set(0, 1, 0).applyQuaternion(this.planeMesh.quaternion);

        const widthScale = clamp(0.45 + energyNorm * 0.62 + boostFactor * 0.42, 0.35, 1.55);
        const alphaScale = clamp(0.22 + energyNorm * 0.72 + boostFactor * 0.25, 0.16, 1.0);

        for (let rIdx = 0; rIdx < this.trailRibbons.length; rIdx++) {
            const r = this.trailRibbons[rIdx];
            const samples = r.samples;

            // Shift wake history backwards
            for (let i = this.trailLen - 1; i > 0; i--) {
                const cur = samples[i];
                const prev = samples[i - 1];
                cur.px = prev.px;
                cur.py = prev.py;
                cur.pz = prev.pz;
                cur.sx = prev.sx;
                cur.sy = prev.sy;
                cur.sz = prev.sz;
            }

            // Sample new feathered anchor at exact wingtip / mid-wing point
            this._tmpPt.copy(r.localOffset);
            this.planeMesh.localToWorld(this._tmpPt);
            samples[0].px = this._tmpPt.x;
            samples[0].py = this._tmpPt.y;
            samples[0].pz = this._tmpPt.z;

            // Combine lateral + slight vertical axis so side airflow reads cleanly from rear & side angles
            const dirX = this._sideVec.x * 0.92 + this._upVec.x * r.tiltUp;
            const dirY = this._sideVec.y * 0.92 + this._upVec.y * r.tiltUp;
            const dirZ = this._sideVec.z * 0.92 + this._upVec.z * r.tiltUp;
            const dLen = Math.hypot(dirX, dirY, dirZ) || 1;
            samples[0].sx = dirX / dLen;
            samples[0].sy = dirY / dLen;
            samples[0].sz = dirZ / dLen;

            const posAttr = r.geo.attributes.position;
            for (let i = 0; i < this.trailLen; i++) {
                const s = samples[i];
                const t = this._trailT[i];
                // Precomputed feather profile: sleek at wingtip, billows outward gracefully, tapers softly at end
                const profile = this._trailProfile[i];
                const sway = Math.sin(timeSec * 12 + i * 0.65 + rIdx * 1.4) * 0.018 * t;
                const halfW = r.baseWidth * profile * widthScale;

                posAttr.setXYZ(
                    i * 2,
                    s.px - s.sx * halfW,
                    s.py - s.sy * halfW + sway,
                    s.pz - s.sz * halfW
                );
                posAttr.setXYZ(
                    i * 2 + 1,
                    s.px + s.sx * halfW,
                    s.py + s.sy * halfW - sway,
                    s.pz + s.sz * halfW
                );
            }
            posAttr.needsUpdate = true;
            r.mat.opacity = r.baseOpacity * alphaScale;
        }
    }

    initTrajectoryDots() {
        this.trajDots = [];
        const geo = new THREE.SphereGeometry(0.065, 10, 10);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xf8f1df,
            transparent: true,
            opacity: 0.85
        });
        for (let i = 0; i < 10; i++) {
            const dot = new THREE.Mesh(geo, mat);
            dot.visible = false;
            addInkOutline(dot, 0x26201c, 0.55);
            this.scene.add(dot);
            this.trajDots.push(dot);
        }
    }

    updateTrajectoryDots(show, power, aimYaw, aimPitch) {
        for (let i = 0; i < this.trajDots.length; i++) {
            const dot = this.trajDots[i];
            if (!show || power < 0.05) {
                dot.visible = false;
                continue;
            }
            dot.visible = true;
            const t = (i + 1) * 0.14;
            const spd = 12 + power * 7;
            const yaw = -aimYaw * 0.26;
            const pitch = aimPitch * 0.24;
            dot.position.set(
                aimYaw * 0.25 - Math.sin(yaw) * spd * t,
                2.12 + Math.sin(pitch) * spd * t - 0.5 * 1.1 * t * t,
                -0.3 - Math.cos(yaw) * spd * t
            );
            dot.scale.setScalar(1.0 - i * 0.07);
        }
    }

    initConfettiPool() {
        const colors = [0xe6ad35, 0x4db87e, 0xd44d41, 0x3b7ea1, 0xf8f1df];
        const geo = new THREE.PlaneGeometry(0.14, 0.14);
        for (let i = 0; i < 36; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: colors[i % colors.length],
                side: THREE.DoubleSide
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.visible = false;
            this.scene.add(mesh);
            this.confettiParticles.push({
                mesh,
                vel: new THREE.Vector3(),
                rot: new THREE.Vector3(),
                life: 0
            });
        }
    }

    spawnConfetti(origin, count = 14) {
        let spawned = 0;
        for (const p of this.confettiParticles) {
            if (p.life <= 0) {
                p.life = 0.75 + Math.random() * 0.5;
                p.mesh.visible = true;
                p.mesh.position.copy(origin);
                p.vel.set(
                    (Math.random() - 0.5) * 4.5,
                    1.5 + Math.random() * 3.5,
                    (Math.random() - 0.5) * 4.5
                );
                p.rot.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
                spawned++;
                if (spawned >= count) break;
            }
        }
    }

    updateConfetti(dt) {
        for (const p of this.confettiParticles) {
            if (p.life > 0) {
                p.life -= dt;
                p.vel.y -= 6.5 * dt;
                p.mesh.position.addScaledVector(p.vel, dt);
                p.mesh.rotation.x += p.rot.x * dt;
                p.mesh.rotation.y += p.rot.y * dt;
                p.mesh.rotation.z += p.rot.z * dt;
                p.mesh.scale.setScalar(clamp(p.life * 1.4, 0.01, 1));
                if (p.life <= 0) p.mesh.visible = false;
            }
        }
    }

    /* =================================================================
       UI & INPUT BINDINGS
    ================================================================= */
    bindUI() {
        document.querySelectorAll('.diff-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.audio.init();
                document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.applyTheme(btn.dataset.diff);
            });
        });

        document.getElementById('btn-play').addEventListener('click', () => {
            this.audio.init();
            this.startRun();
        });

        const toggleMute = () => {
            this.audio.init();
            this.audio.setMuted(!this.audio.muted);
            this.save.muted = this.audio.muted;
            Storage.save(this.save);
            this.updateMenuUI();
        };
        this.dom.btnMenuMute.addEventListener('click', toggleMute);
        document.getElementById('btn-hud-mute').addEventListener('click', toggleMute);

        document.getElementById('btn-fullscreen-menu').addEventListener('click', () => {
            try {
                if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(() => {});
                } else {
                    document.exitFullscreen().catch(() => {});
                }
            } catch (_) {}
        });

        document.getElementById('btn-pause').addEventListener('click', () => this.pauseGame());
        document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
        document.getElementById('btn-restart-pause').addEventListener('click', () => {
            this.dom.pauseScreen.classList.remove('active');
            this.startRun();
        });
        document.getElementById('btn-menu-pause').addEventListener('click', () => {
            this.dom.pauseScreen.classList.remove('active');
            this.enterMenu();
        });

        document.getElementById('btn-play-again').addEventListener('click', () => {
            this.dom.resultsScreen.classList.remove('active');
            this.startRun();
        });
        document.getElementById('btn-results-menu').addEventListener('click', () => {
            this.dom.resultsScreen.classList.remove('active');
            this.enterMenu();
        });
    }

    updateMenuUI() {
        this.dom.menuBestDist.textContent = `${Math.round(this.save.bestDist || 0)}m`;
        this.dom.menuBestScore.textContent = Math.round(this.save.bestScore || 0).toLocaleString();
        this.dom.btnMenuMute.textContent = `Sound: ${this.audio.muted ? 'Off' : 'On'}`;
        this.dom.iconSoundOn.style.display = this.audio.muted ? 'none' : 'block';
        this.dom.iconSoundOff.style.display = this.audio.muted ? 'block' : 'none';
    }

    bindInputs() {
        window.addEventListener('resize', () => this.onResize());

        window.addEventListener('keydown', (e) => {
            if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
            this.keys[e.code] = true;
            if (e.repeat) return;
            if (e.code === 'Escape' || e.code === 'KeyP') {
                if (this.state === 'FLYING') this.pauseGame();
                else if (this.state === 'PAUSED') this.resumeGame();
            }
            if (e.code === 'Space') {
                if (this.state === 'LAUNCH_READY') {
                    this.launchPlane(0.82, 0, 0.08);
                }
            }
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });

        const canvas = this.dom.canvas;

        const onPointerDown = (clientX, clientY, id) => {
            this.audio.init();
            if (this.state === 'LAUNCH_READY') {
                this.launchDrag.active = true;
                this.launchDrag.startX = clientX;
                this.launchDrag.startY = clientY;
                this.launchDrag.power = 0.15;
                this.launchDrag.aimYaw = 0;
                this.launchDrag.aimPitch = 0;
            } else if (this.state === 'FLYING') {
                this.touchJoy.active = true;
                this.touchJoy.id = id;
                this.touchJoy.startX = clientX;
                this.touchJoy.startY = clientY;
                this.touchJoy.dx = 0;
                this.touchJoy.dy = 0;

                this.dom.touchJoystick.style.display = 'block';
                this.dom.touchJoystick.style.left = `${clientX}px`;
                this.dom.touchJoystick.style.top = `${clientY}px`;
                this.dom.touchJoystickKnob.style.transform = 'translate(-50%, -50%)';
            }
        };

        const onPointerMove = (clientX, clientY) => {
            if (this.state === 'LAUNCH_READY' && this.launchDrag.active) {
                const dy = clientY - this.launchDrag.startY;
                const dx = clientX - this.launchDrag.startX;
                const maxPull = Math.min(220, window.innerHeight * 0.34);
                this.launchDrag.power = clamp(dy / maxPull, 0.1, 1.0);
                this.launchDrag.aimYaw = clamp(-dx / 150, -1, 1);
                this.launchDrag.aimPitch = clamp((this.launchDrag.power - 0.5) * 0.7, -0.35, 0.5);

                this.folding.pullAmount = this.launchDrag.power;
                this.folding.aimYaw = this.launchDrag.aimYaw;
                this.folding.aimPitch = this.launchDrag.aimPitch;

                const pct = Math.round(this.launchDrag.power * 100);
                this.dom.launchBarFill.style.width = `${pct}%`;
                this.dom.launchPowerPct.textContent = `${pct}%`;
            } else if (this.state === 'FLYING' && this.touchJoy.active) {
                const maxR = 46;
                const rawX = clientX - this.touchJoy.startX;
                const rawY = clientY - this.touchJoy.startY;
                const dist = Math.hypot(rawX, rawY) || 1;
                const clampedDist = Math.min(dist, maxR);
                const nx = (rawX / dist) * clampedDist;
                const ny = (rawY / dist) * clampedDist;

                this.touchJoy.dx = nx / maxR;
                this.touchJoy.dy = -ny / maxR;

                this.dom.touchJoystickKnob.style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`;
            }
        };

        const onPointerUp = () => {
            if (this.state === 'LAUNCH_READY' && this.launchDrag.active) {
                this.launchDrag.active = false;
                const pwr = Math.max(0.32, this.launchDrag.power);
                this.launchPlane(pwr, this.launchDrag.aimYaw, this.launchDrag.aimPitch);
            }
            if (this.touchJoy.active) {
                this.touchJoy.active = false;
                this.touchJoy.dx = 0;
                this.touchJoy.dy = 0;
                this.dom.touchJoystick.style.display = 'none';
            }
        };

        canvas.addEventListener('mousedown', (e) => onPointerDown(e.clientX, e.clientY, 'mouse'));
        window.addEventListener('mousemove', (e) => onPointerMove(e.clientX, e.clientY));
        window.addEventListener('mouseup', () => onPointerUp());

        canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            if (e.touches.length > 0) {
                const t = e.touches[0];
                onPointerDown(t.clientX, t.clientY, t.identifier);
            }
        }, { passive: false });

        window.addEventListener('touchmove', (e) => {
            if (this.launchDrag.active || this.touchJoy.active) {
                e.preventDefault();
                const t = e.touches[0];
                if (t) onPointerMove(t.clientX, t.clientY);
            }
        }, { passive: false });

        window.addEventListener('touchend', () => onPointerUp());
        window.addEventListener('touchcancel', () => onPointerUp());
    }

    onResize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.camera.aspect = w / h;
        this.baseFov = w < h ? 72 : 60;
        this.camera.fov = this.baseFov + this.fovBoost;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
    }

    /* =================================================================
       GAME STATE TRANSITIONS
    ================================================================= */
    enterMenu() {
        this.cancelOnlineCountdown();
        this.state = 'MENU';
        this.world.reset(this.difficulty);
        this.folding.hide();
        this.planeMesh.visible = true;
        this.setTrailVisible(false);
        this.ringWave.visible = false;
        this.planeShadow.visible = true;
        this.fovBoost = 0;
        this.camera.fov = this.baseFov;
        this.camera.updateProjectionMatrix();
        this.updateTrajectoryDots(false, 0, 0, 0);
        this.audio.updateWind(0, 0, false);

        this.dom.flightHud.classList.remove('visible');
        this.dom.launchHud.classList.remove('visible');
        this.dom.pauseScreen.classList.remove('active');
        this.dom.resultsScreen.classList.remove('active');
        this.dom.menuScreen.classList.add('active');
        this.updateMenuUI();
    }

    startRun() {
        this.cancelOnlineCountdown();
        this.distance = 0;
        this.score = 0;
        this.starsCollected = 0;
        this.ringsPassed = 0;
        this.starCombo = 0;
        this.comboTimer = 0;
        this.shakeIntensity = 0;

        this.world.reset(this.difficulty);
        this.planeMesh.visible = false;
        this.setTrailVisible(false);
        this.ringWave.visible = false;
        this.planeShadow.visible = false;
        this.fovBoost = 0;
        this.lowAirWarned = false;
        this.updateTrajectoryDots(false, 0, 0, 0);

        this.dom.menuScreen.classList.remove('active');
        this.dom.resultsScreen.classList.remove('active');
        this.dom.flightHud.classList.remove('visible');

        this.camera.position.set(0.06, 2.52, 2.35);
        this.folding.skipToLaunch();
        this.enterLaunchReady();
    }

    startOnlineCountdown(takeoffAt, durationMs = 3000, diff = null, opponent = '') {
        if (diff && Object.prototype.hasOwnProperty.call(DIFFICULTIES, diff)) {
            this.applyTheme(diff);
        }
        clearTimeout(this.countdown.goHideTimer);

        this.distance = 0;
        this.score = 0;
        this.starsCollected = 0;
        this.ringsPassed = 0;
        this.starCombo = 0;
        this.comboTimer = 0;
        this.shakeIntensity = 0;

        this.world.reset(this.difficulty);
        this.planeMesh.visible = false;
        this.setTrailVisible(false);
        this.ringWave.visible = false;
        this.planeShadow.visible = false;
        this.fovBoost = 0;
        this.lowAirWarned = false;
        this.updateTrajectoryDots(false, 0, 0, 0);

        this.dom.menuScreen.classList.remove('active');
        this.dom.pauseScreen.classList.remove('active');
        this.dom.resultsScreen.classList.remove('active');
        this.dom.flightHud.classList.remove('visible');
        this.dom.launchHud.classList.remove('visible');
        if (this.mp && this.mp.dom && this.mp.dom.chatDrawer) {
            this.mp.dom.chatDrawer.classList.remove('open');
        }

        this.camera.position.set(0.06, 2.52, 2.35);
        this.folding.skipToLaunch();
        this.launchDrag.active = false;
        this.launchDrag.power = 0;
        this.touchJoy.active = false;

        this.state = 'COUNTDOWN';
        this.countdown.active = true;
        this.countdown.takeoffAt = takeoffAt;
        this.countdown.durationMs = clamp(durationMs, 1000, 5000);
        this.countdown.lastStep = null;
        this.countdown.opponent = sanitizeUsername(opponent, MAX_USERNAME_LEN) || 'Friend';

        if (this.dom.countdownLabel) {
            this.dom.countdownLabel.textContent = `Racing vs ${this.countdown.opponent}`;
        }
        if (this.dom.countdownOverlay) {
            this.dom.countdownOverlay.classList.add('visible');
        }
        this.updateCountdown(0);
    }

    cancelOnlineCountdown() {
        clearTimeout(this.countdown.goHideTimer);
        this.countdown.active = false;
        this.countdown.lastStep = null;
        if (this.dom.countdownOverlay) {
            this.dom.countdownOverlay.classList.remove('visible');
        }
    }

    setCountdownVisual(stepKey, label, cls) {
        const el = this.dom.countdownNum;
        if (!el) return;
        el.textContent = label;
        el.className = `mp-countdown-num ${cls}`;
        // Force reflow so pop animation triggers sharply on every tick (3 -> 2 -> 1 -> GO!)
        void el.offsetWidth;
        el.classList.add('pop');
    }

    updateCountdown(dt) {
        if (!this.countdown.active) return;

        const remainingMs = this.countdown.takeoffAt - Date.now();
        this.folding.update(dt, this.elapsed);
        this._tmpCamTarget.set(0.06, 2.36, 1.65);
        this.camera.position.lerp(this._tmpCamTarget, clamp(dt * 5.0, 0, 1));
        this.camera.lookAt(0, 2.06, -4.5);
        this.world.update(dt, this.elapsed, 0);
        this.updateDynamicLights(dt, 0);

        // Smooth pull-back anticipation during the final second before simultaneous takeoff
        if (remainingMs > 0 && remainingMs <= 1000) {
            const pullProgress = 1 - (remainingMs / 1000);
            this.folding.pullAmount = smoothstep(pullProgress) * 0.82;
        } else {
            this.folding.pullAmount = 0;
        }

        if (remainingMs > this.countdown.durationMs + 80) {
            if (this.countdown.lastStep !== 'sync') {
                this.countdown.lastStep = 'sync';
                this.setCountdownVisual('sync', 'SYNC...', 'step-sync');
            }
            return;
        }

        if (remainingMs > 0) {
            const digit = clamp(Math.ceil(remainingMs / 1000), 1, 3);
            if (this.countdown.lastStep !== digit) {
                this.countdown.lastStep = digit;
                this.setCountdownVisual(digit, String(digit), `step-${digit}`);
                this.audio.playCountdownBeep(digit);
            }
            return;
        }

        // Exact synchronized takeoff!
        this.countdown.active = false;
        this.countdown.lastStep = 0;
        this.setCountdownVisual(0, 'GO!', 'step-go');
        this.audio.playCountdownBeep(0);
        this.launchPlane(0.82, 0, 0.08, true);

        // Broadcast initial flight state right off the line
        if (this.mp && this.mp.connected) {
            this.mp.lastStateSentAt = 0;
            this.mp.sendFlightState(
                this.physics.pos,
                this.physics.pitch,
                this.physics.yaw,
                this.physics.roll,
                this.distance,
                this.score
            );
        }

        clearTimeout(this.countdown.goHideTimer);
        this.countdown.goHideTimer = setTimeout(() => {
            if (this.dom.countdownOverlay && !this.countdown.active) {
                this.dom.countdownOverlay.classList.remove('visible');
            }
        }, 650);
    }

    enterLaunchReady() {
        this.state = 'LAUNCH_READY';
        this.dom.launchHud.classList.add('visible');
        this.dom.launchBarFill.style.width = '0%';
        this.dom.launchPowerPct.textContent = '0%';
        this.launchDrag.active = false;
        this.launchDrag.power = 0;
        this.folding.pullAmount = 0;
        this.folding.aimYaw = 0;
        this.folding.aimPitch = 0;
    }

    launchPlane(power, aimYaw, aimPitch, isAutoTakeoff = false) {
        this.state = 'FLYING';
        this.folding.hide();
        this.dom.launchHud.classList.remove('visible');
        this.dom.flightHud.classList.add('visible');
        this.updateTrajectoryDots(false, 0, 0, 0);

        const sweetSpot = this.physics.launch(power, aimYaw, aimPitch, this.difficulty);
        this.planeMesh.visible = true;
        this.planeMesh.position.copy(this.physics.pos);
        this.planeMesh.rotation.order = 'YXZ';
        this.planeMesh.rotation.set(this.physics.pitch, this.physics.yaw, this.physics.roll);
        this.setTrailVisible(true);
        this.planeShadow.visible = true;
        this.resetTrail();
        this.lowAirWarned = false;
        this.fovBoost = sweetSpot ? 2.4 : 0.8;

        this.audio.playLaunch(power);
        if (isAutoTakeoff) {
            this.spawnConfetti(this.physics.pos, 18);
        } else if (sweetSpot) {
            this.score += 150;
            this.showPopup('PERFECT PUSH! +150', '#f6c744');
            this.spawnConfetti(this.physics.pos, 16);
        } else {
            this.showPopup('HIT RINGS FOR AIR PUSH!', '#4db87e');
        }
    }

    pauseGame() {
        if (this.state !== 'FLYING') return;
        this.state = 'PAUSED';
        this.audio.updateWind(0, 0, false);
        this.dom.pauseScreen.classList.add('active');
    }

    resumeGame() {
        if (this.state !== 'PAUSED') return;
        this.state = 'FLYING';
        this.clock.getDelta();
        this.dom.pauseScreen.classList.remove('active');
    }

    triggerCrash(collision) {
        this.state = 'CRASHING';
        this.crashType = collision.type;
        this.crashReason = collision.label || 'an obstacle';
        this.crashTimer = 1.15;
        this.shakeIntensity = collision.type === 'floor' ? 0.22 : 0.42;
        this.audio.updateWind(0, 0, false);
        this.audio.playCrash(collision.type === 'fan' || collision.type === 'bin' || collision.type === 'locker');

        const isFloorFall = collision.type === 'floor';
        this.crashVel.set(
            isFloorFall ? this.physics.vel.x * 0.45 : (-this.physics.vel.x * 0.35 + (Math.random() - 0.5) * 3.0),
            isFloorFall ? 0.85 : (2.2 + Math.random() * 1.5),
            isFloorFall ? -2.4 : 2.8
        );
        this.crashSpin.set(
            isFloorFall ? 2.5 : (Math.random() - 0.5) * 10,
            isFloorFall ? (Math.random() - 0.5) * 3 : (Math.random() - 0.5) * 10,
            isFloorFall ? (Math.random() - 0.5) * 4 : (Math.random() - 0.5) * 12
        );
        this.spawnConfetti(this.physics.pos, 14);
        this.showPopup(isFloorFall ? 'NO AIR PUSH!' : 'BONK!', '#d44d41');
    }

    showResults() {
        this.state = 'RESULTS';
        this.dom.flightHud.classList.remove('visible');
        this.dom.touchJoystick.style.display = 'none';

        const diffMult = (DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal).scoreMult;
        const finalDist = Math.round(this.distance);
        const finalScore = Math.round(this.score + finalDist * 5 * diffMult);

        const isNewRecord = finalDist > (this.save.bestDist || 0);
        if (isNewRecord) this.save.bestDist = finalDist;
        if (finalScore > (this.save.bestScore || 0)) this.save.bestScore = finalScore;
        Storage.save(this.save);

        let grade = 'C+';
        if (finalDist >= 260) grade = 'A+';
        else if (finalDist >= 170) grade = 'A';
        else if (finalDist >= 110) grade = 'B+';
        else if (finalDist >= 60) grade = 'B';

        this.dom.resGrade.textContent = grade;
        this.dom.resRecordRibbon.classList.toggle('show', isNewRecord && finalDist > 5);
        this.dom.resTitle.textContent = isNewRecord ? 'Hallway Legend!' : 'Flight Report Card';
        this.dom.resNote.textContent = this.crashType === 'floor'
            ? `Lost air push and fell at ${finalDist}m! Fly through rings to stay aloft.`
            : `Crashed into ${this.crashReason} after ${finalDist}m!`;
        this.dom.resDistance.textContent = `${finalDist} m`;
        this.dom.resScore.textContent = finalScore.toLocaleString();
        this.dom.resStars.textContent = `${this.starsCollected} ★  •  ${this.ringsPassed} ◎`;
        this.dom.resBest.textContent = `${Math.round(this.save.bestDist)} m`;

        this.dom.resultsScreen.classList.add('active');
    }

    showPopup(text, color = '#fffef9') {
        while (this.dom.popupContainer.children.length >= 6) {
            this.dom.popupContainer.removeChild(this.dom.popupContainer.firstChild);
        }
        const el = document.createElement('div');
        el.className = 'score-popup';
        el.style.color = color;
        el.textContent = text;
        this.dom.popupContainer.appendChild(el);
        setTimeout(() => el.remove(), 1100);
    }

    /* =================================================================
       MAIN ANIMATION LOOP
    ================================================================= */
    animate() {
        requestAnimationFrame(() => this.animate());

        const dt = Math.min(this.clock.getDelta(), 0.05);
        if (this.state === 'PAUSED') return;

        this.elapsed += dt;

        if (this.state === 'MENU') {
            const z = -((this.elapsed * 2.8) % CHUNK_LENGTH);
            const swayX = Math.sin(this.elapsed * 0.75) * 0.7;
            const bobY = 2.15 + Math.cos(this.elapsed * 1.1) * 0.14;
            this.planeMesh.position.set(swayX, bobY, z - 1.2);
            this.planeMesh.rotation.order = 'YXZ';
            this.planeMesh.rotation.set(
                Math.sin(this.elapsed * 1.1) * 0.06,
                -Math.cos(this.elapsed * 0.75) * 0.12,
                -Math.cos(this.elapsed * 0.75) * 0.24
            );
            this.planeShadow.position.set(swayX, 0.02, z - 1.2);
            this.planeShadow.scale.set(1.25, 0.9, 1);

            this.camera.position.set(
                swayX * 0.65,
                2.55 + Math.cos(this.elapsed * 0.6) * 0.1,
                z + 2.3
            );
            this.camera.lookAt(swayX * 0.85, bobY + 0.05, z - 10);
            this.world.update(dt, this.elapsed, z);
            this.updateDynamicLights(dt, z);
        } else if (this.state === 'COUNTDOWN') {
            this.updateCountdown(dt);
        } else if (this.state === 'LAUNCH_READY') {
            this.folding.update(dt, this.elapsed);
            this._tmpCamTarget.set(0.06, 2.36, 1.65);
            this.camera.position.lerp(this._tmpCamTarget, clamp(dt * 5.0, 0, 1));
            this.camera.lookAt(this.launchDrag.aimYaw * 0.6, 2.06 + this.launchDrag.aimPitch * 0.4, -4.5);
            this.updateTrajectoryDots(
                this.launchDrag.active,
                this.launchDrag.power,
                this.launchDrag.aimYaw,
                this.launchDrag.aimPitch
            );
            this.world.update(dt, this.elapsed, 0);
            this.updateDynamicLights(dt, 0);
        } else if (this.state === 'FLYING') {
            this.updateFlying(dt);
        } else if (this.state === 'CRASHING') {
            this.updateCrashing(dt);
        } else if (this.state === 'RESULTS') {
            const target = this.planeMesh.position;
            this._tmpCamTarget.set(
                clamp(target.x + Math.sin(this.elapsed * 0.5) * 2.2, -3.1, 3.1),
                Math.max(1.4, target.y + 1.3),
                target.z + 3.2
            );
            this.camera.position.lerp(this._tmpCamTarget, clamp(dt * 2.5, 0, 1));
            this.camera.lookAt(target);
            this.world.update(dt, this.elapsed, target.z);
            this.updateDynamicLights(dt, target.z);
        }

        if (this.mp) {
            this.mp.updateRemoteVisuals(dt, this.camera, this.planeMesh, this.remotePlaneMesh);
        }
        this.updateConfetti(dt);
        this.renderer.render(this.scene, this.camera);
    }

    updateFlying(dt) {
        let inX = 0;
        let inY = 0;
        if (this.keys['ArrowLeft'] || this.keys['KeyA']) inX -= 1;
        if (this.keys['ArrowRight'] || this.keys['KeyD']) inX += 1;
        if (this.keys['ArrowUp'] || this.keys['KeyW']) inY += 1;
        if (this.keys['ArrowDown'] || this.keys['KeyS']) inY -= 1;

        if (this.touchJoy.active) {
            inX = clamp(inX + this.touchJoy.dx * 1.15, -1, 1);
            inY = clamp(inY + this.touchJoy.dy * 1.15, -1, 1);
        }

        // Physics Step (requires flying through rings for air push, otherwise falls!)
        const stepResult = this.physics.step(dt, inX, inY);

        // Update Plane Mesh Transform + Ground Contact Shadow
        this.planeMesh.position.copy(this.physics.pos);
        this.planeMesh.rotation.order = 'YXZ';
        this.planeMesh.rotation.set(this.physics.pitch, this.physics.yaw, this.physics.roll);

        const shadowScale = clamp(1.35 - this.physics.pos.y * 0.16, 0.45, 1.3);
        this.planeShadow.position.set(this.physics.pos.x, 0.02, this.physics.pos.z);
        this.planeShadow.scale.set(shadowScale * 1.4, shadowScale, 1);
        this.planeShadow.material.opacity = clamp(0.32 - this.physics.pos.y * 0.045, 0.08, 0.3);

        this.distance = Math.max(this.distance, -this.physics.pos.z);

        const boostNorm = clamp(this.physics.boostTimer / 1.4, 0, 1);
        this.updateTrail(this.physics.airPush, boostNorm, this.elapsed);
        this.audio.updateWind(this.physics.speed, Math.abs(this.physics.roll), true);

        // Animate expanding air-push shockwave ring
        if (this.ringWaveLife > 0) {
            this.ringWaveLife -= dt;
            const progress = 1 - clamp(this.ringWaveLife / 0.45, 0, 1);
            this.ringWave.scale.setScalar(0.85 + progress * 2.2);
            this.ringWave.material.opacity = (1 - progress) * 0.85;
            if (this.ringWaveLife <= 0) this.ringWave.visible = false;
        }

        // Smoothly relax camera FOV air-push punch
        if (Math.abs(this.fovBoost) > 0.02) {
            this.fovBoost = lerp(this.fovBoost, 0, clamp(dt * 3.8, 0, 1));
            this.camera.fov = this.baseFov + this.fovBoost;
            this.camera.updateProjectionMatrix();
        }

        // One-time gentle warning when air push runs low
        if (this.physics.airPush < 0.30 && !this.lowAirWarned) {
            this.lowAirWarned = true;
            this.showPopup('FIND A RING!', '#d44d41');
        }

        if (this.comboTimer > 0) {
            this.comboTimer -= dt;
            if (this.comboTimer <= 0) this.starCombo = 0;
        }

        this.world.update(dt, this.elapsed, this.physics.pos.z);

        this.world.checkCollectibles(
            this.physics.pos,
            (starPos) => {
                this.starsCollected++;
                this.starCombo = Math.min(7, this.starCombo + 1);
                this.comboTimer = 2.6;
                const pts = 50 * this.starCombo;
                this.score += pts;
                this.audio.playStar(this.starCombo);
                this.spawnConfetti(starPos, 10);
                this.showPopup(this.starCombo > 1 ? `★ x${this.starCombo} +${pts}` : `★ +${pts}`, '#f6c744');
            },
            (isGold, ringPos) => {
                this.ringsPassed++;
                const pts = isGold ? 250 : 150;
                this.score += pts;
                this.physics.applyRingBoost(isGold);
                this.lowAirWarned = false;
                this.fovBoost = isGold ? 3.2 : 2.0;
                this.spawnAirPushWave(ringPos, isGold);
                this.audio.playRingBoost();
                this.spawnConfetti(ringPos, 18);
                this.showPopup(isGold ? `SUPER AIR PUSH! +${pts}` : `AIR PUSH! +${pts}`, '#4db87e');
            }
        );

        // Floor fall check when out of ring air push
        if (stepResult && stepResult.fell) {
            this.triggerCrash({ type: 'floor', label: 'the tiled floor (missed air-push rings)' });
            return;
        }

        // Obstacle & Wall Collision Check (fair hitbox for smooth dodging)
        const col = this.world.checkCollisions(this.physics.pos, 0.21);
        if (col.hit) {
            this.triggerCrash(col);
            return;
        }

        // Smooth Heroic Wide-Angle Follow Camera
        const targetCamX = clamp(this.physics.pos.x * 0.8, -2.6, 2.6);
        const targetCamY = clamp(this.physics.pos.y + 0.62, 1.05, CORRIDOR_HEIGHT - 0.55);
        const targetCamZ = this.physics.pos.z + 2.85;

        this.camera.position.x = lerp(this.camera.position.x, targetCamX, clamp(dt * 7.0, 0, 1));
        this.camera.position.y = lerp(this.camera.position.y, targetCamY, clamp(dt * 6.5, 0, 1));
        this.camera.position.z = lerp(this.camera.position.z, targetCamZ, clamp(dt * 13.0, 0, 1));

        this.camera.lookAt(
            this.physics.pos.x * 0.92,
            this.physics.pos.y + 0.08,
            this.physics.pos.z - 7.5
        );
        this.camera.rotation.z += -this.physics.roll * 0.14;

        if (this.mp && this.mp.connected) {
            this.mp.sendFlightState(
                this.physics.pos,
                this.physics.pitch,
                this.physics.yaw,
                this.physics.roll,
                this.distance,
                this.score
            );
        }

        this.updateDynamicLights(dt, this.physics.pos.z);
        this.updateFlightHUD();
    }

    updateCrashing(dt) {
        this.crashTimer -= dt;
        this.crashVel.y -= 11.5 * dt;
        this.planeMesh.position.addScaledVector(this.crashVel, dt);
        if (this.planeMesh.position.y < 0.12) {
            this.planeMesh.position.y = 0.12;
            this.crashVel.y = Math.abs(this.crashVel.y) * 0.25;
            this.crashVel.x *= 0.6;
            this.crashVel.z *= 0.6;
        }
        this.planeMesh.rotation.x += this.crashSpin.x * dt;
        this.planeMesh.rotation.y += this.crashSpin.y * dt;
        this.planeMesh.rotation.z += this.crashSpin.z * dt;

        this.planeShadow.position.set(this.planeMesh.position.x, 0.02, this.planeMesh.position.z);
        this.updateTrail(0.18, 0, this.elapsed);

        if (this.ringWaveLife > 0) {
            this.ringWaveLife -= dt;
            const progress = 1 - clamp(this.ringWaveLife / 0.45, 0, 1);
            this.ringWave.scale.setScalar(0.85 + progress * 2.2);
            this.ringWave.material.opacity = (1 - progress) * 0.85;
            if (this.ringWaveLife <= 0) this.ringWave.visible = false;
        }

        if (this.shakeIntensity > 0.01) {
            this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
            this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
            this.shakeIntensity *= Math.pow(0.04, dt);
        }
        this.camera.lookAt(this.planeMesh.position);

        this.world.update(dt, this.elapsed, this.planeMesh.position.z);
        this.updateDynamicLights(dt, this.planeMesh.position.z);

        if (this.crashTimer <= 0) {
            this.showResults();
        }
    }

    updateDynamicLights(dt, focusZ) {
        const isDay = this.difficulty === 'easy';
        const isGolden = this.difficulty === 'normal';

        if (isDay) {
            // Bright crisp sunlight angled through upper windows
            this.windowLight.position.set(-14, 14, focusZ + 7);
            this.windowLight.intensity = (this.baseWindowIntensity || 0.72) + Math.sin(this.elapsed * 0.6) * 0.025;
        } else if (isGolden) {
            // Low golden sunset angle casting long soft shadows & subtle warm bloom
            this.windowLight.position.set(-17, 7.8, focusZ + 9);
            this.windowLight.intensity = (this.baseWindowIntensity || 0.82) + Math.sin(this.elapsed * 0.85) * 0.04;
            if (this.world && this.world.mats && this.world.mats.sunBeam) {
                this.world.mats.sunBeam.opacity = 0.044 + Math.sin(this.elapsed * 1.1) * 0.008;
            }
        } else {
            // Storm Rush: enhanced dramatic double-flicker lightning synced with rolling thunder
            this.windowLight.position.set(-14, 13, focusZ + 6);
            this.lightningTimer -= dt;
            if (this.lightningTimer <= 0) {
                this.lightningFlash = 0.95;
                this.lightningTimer = 6.5 + Math.random() * 7.5;
                this.audio.playDistantThunder();
                setTimeout(() => {
                    if (this.difficulty === 'hard') this.lightningFlash = Math.max(this.lightningFlash, 0.72);
                }, 130);
            }
            if (this.lightningFlash > 0.005) {
                this.lightningFlash *= Math.pow(0.025, dt);
            } else {
                this.lightningFlash = 0;
            }
            this.windowLight.intensity = (this.baseWindowIntensity || 0.76) + this.lightningFlash * 1.45;
            if (this.world && this.world.mats && this.world.mats.floorReflect) {
                this.world.mats.floorReflect.opacity = 0.16 + this.lightningFlash * 0.34;
            }
        }

        this.windowLight.target.position.set(0, 0, focusZ - 6);
        this.windowLight.target.updateMatrixWorld();
        this.corridorLight.position.set(0, 4.0, focusZ - 3);
    }

    updateFlightHUD() {
        const c = this._hudCache;
        const distVal = Math.round(this.distance);
        if (c.dist !== distVal) {
            c.dist = distVal;
            this.dom.hudDistance.textContent = `${distVal} m`;
        }
        const liveTotal = Math.round(this.score + this.distance * 5 * (DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal).scoreMult);
        if (c.score !== liveTotal) {
            c.score = liveTotal;
            this.dom.hudScore.textContent = liveTotal.toLocaleString();
        }
        if (c.stars !== this.starsCollected) {
            c.stars = this.starsCollected;
            this.dom.hudStars.textContent = String(this.starsCollected);
        }

        const kmh = Math.round(this.physics.speed * 2.8);
        if (c.kmh !== kmh) {
            c.kmh = kmh;
            this.dom.hudSpeed.textContent = `${kmh} km/h`;
        }
        const altStr = `${this.physics.pos.y.toFixed(1)} m`;
        if (c.alt !== altStr) {
            c.alt = altStr;
            this.dom.hudAltitude.textContent = altStr;
        }
        if (c.windLabel !== this.physics.windLabel) {
            c.windLabel = this.physics.windLabel;
            this.dom.hudWind.textContent = this.physics.windLabel;
        }

        const airPct = Math.round(clamp(this.physics.airPush, 0, 1) * 100);
        if (c.airPct !== airPct) {
            c.airPct = airPct;
            this.dom.hudAirFill.style.width = `${airPct}%`;
            this.dom.hudAirPct.textContent = `${airPct}%`;
        }
        const airBand = airPct < 30 ? 'low' : (airPct < 60 ? 'mid' : 'high');
        if (c.airBand !== airBand) {
            c.airBand = airBand;
            if (airBand === 'low') {
                this.dom.hudAirFill.style.background = 'linear-gradient(90deg, #d44d41 0%, #f07b5c 100%)';
                this.dom.hudAirBox.classList.add('low-air');
            } else if (airBand === 'mid') {
                this.dom.hudAirFill.style.background = 'linear-gradient(90deg, #e6ad35 0%, #f4d06f 100%)';
                this.dom.hudAirBox.classList.remove('low-air');
            } else {
                this.dom.hudAirFill.style.background = 'linear-gradient(90deg, #42b883 0%, #66c7e0 100%)';
                this.dom.hudAirBox.classList.remove('low-air');
            }
        }

        const windAngle = Math.round(Math.atan2(this.physics.wind.x, -this.physics.wind.z) * (180 / Math.PI));
        if (c.windAngle !== windAngle) {
            c.windAngle = windAngle;
            this.dom.windArrowSvg.style.transform = `rotate(${windAngle}deg)`;
        }
    }

    dispose() {
        if (this.mp) this.mp.cleanupPeer(false);
        if (this.audio && typeof this.audio.dispose === 'function') this.audio.dispose();
        this.texFactory.disposeAll();
        if (this.renderer) this.renderer.dispose();
    }
}
