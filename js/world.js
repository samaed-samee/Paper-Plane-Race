'use strict';

/* =====================================================================
   5. PROCEDURAL RAINY SCHOOL CORRIDOR WORLD
   Object-pooled endless hallway bays with coffered aqua ceilings,
   louvered lamps, lime-green lockers, rainy windows, 3D rain streaks,
   classroom doors & sign flags, stacked desks, rolling chalkboards,
   ceiling fans, stars & thermal boost rings.
===================================================================== */
class CorridorWorld {
    constructor(scene, texFactory, qualityLevel = 'high') {
        this.scene = scene;
        this.texFactory = texFactory;
        this.quality = qualityLevel;
        this.chunks = [];
        this.roomCounter = 100 + ACTIVE_CHUNKS;
        this.difficulty = 'normal';
        this.floorReflectMeshes = [];
        this.lightShaftMeshes = [];
        this.lampHaloMeshes = [];
        this._tmpCollectPos = new THREE.Vector3();

        this.initSharedAssets();
        this.initExteriorWorld();
        this.initDustParticles();
        this.initRainSystem();
        this.buildInitialChunks();
        this.setTheme(this.difficulty);
    }

    // Merge static same-material meshes & ink outlines inside a local subtree (zero visual change, far fewer draw calls)
    batchStaticGroup(rootGroup, skipSet = null) {
        rootGroup.updateMatrixWorld(true);
        const invRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
        const tmpMat = new THREE.Matrix4();
        const tmpNorm = new THREE.Matrix3();
        const v = new THREE.Vector3();

        const isSkipped = (obj) => {
            if (!skipSet) return false;
            let cur = obj;
            while (cur && cur !== rootGroup) {
                if (skipSet.has(cur)) return true;
                cur = cur.parent;
            }
            return false;
        };

        const meshGroups = new Map();
        const lineGroups = new Map();

        rootGroup.traverse((obj) => {
            if (obj === rootGroup || isSkipped(obj)) return;
            if (obj.isLineSegments && obj.geometry && obj.material && !Array.isArray(obj.material)) {
                const key = obj.material.uuid;
                let list = lineGroups.get(key);
                if (!list) { list = { mat: obj.material, items: [] }; lineGroups.set(key, list); }
                list.items.push(obj);
            } else if (obj.isMesh && obj.geometry && obj.material && !Array.isArray(obj.material)) {
                const posAttr = obj.geometry.attributes.position;
                const normAttr = obj.geometry.attributes.normal;
                const uvAttr = obj.geometry.attributes.uv;
                if (!posAttr || !normAttr || !uvAttr) return;
                const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
                let list = meshGroups.get(key);
                if (!list) {
                    list = { mat: obj.material, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, items: [] };
                    meshGroups.set(key, list);
                }
                list.items.push(obj);
            }
        });

        // Batch identical static LineSegments ink outlines
        lineGroups.forEach((grp) => {
            if (grp.items.length < 2) return;
            let totalVerts = 0;
            for (const line of grp.items) {
                const geo = line.geometry;
                totalVerts += geo.index ? geo.index.count : geo.attributes.position.count;
            }
            const outPos = new Float32Array(totalVerts * 3);
            let offset = 0;
            for (const line of grp.items) {
                const geo = line.geometry;
                const pos = geo.attributes.position;
                const idx = geo.index;
                tmpMat.multiplyMatrices(invRoot, line.matrixWorld);
                const count = idx ? idx.count : pos.count;
                for (let i = 0; i < count; i++) {
                    const vi = idx ? idx.getX(i) : i;
                    v.fromBufferAttribute(pos, vi).applyMatrix4(tmpMat);
                    outPos[offset++] = v.x;
                    outPos[offset++] = v.y;
                    outPos[offset++] = v.z;
                }
                if (line.parent) line.parent.remove(line);
            }
            const mergedGeo = new THREE.BufferGeometry();
            mergedGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
            const mergedLine = new THREE.LineSegments(mergedGeo, grp.mat);
            rootGroup.add(mergedLine);
        });

        // Batch identical static textured/solid Meshes
        meshGroups.forEach((grp) => {
            if (grp.items.length < 2) return;
            let totalVerts = 0;
            for (const m of grp.items) {
                const geo = m.geometry;
                totalVerts += geo.index ? geo.index.count : geo.attributes.position.count;
            }
            const outPos = new Float32Array(totalVerts * 3);
            const outNorm = new Float32Array(totalVerts * 3);
            const outUv = new Float32Array(totalVerts * 2);
            let pOff = 0, uvOff = 0;
            for (const m of grp.items) {
                const geo = m.geometry;
                const pos = geo.attributes.position;
                const norm = geo.attributes.normal;
                const uv = geo.attributes.uv;
                const idx = geo.index;
                tmpMat.multiplyMatrices(invRoot, m.matrixWorld);
                tmpNorm.getNormalMatrix(tmpMat);
                const count = idx ? idx.count : pos.count;
                for (let i = 0; i < count; i++) {
                    const vi = idx ? idx.getX(i) : i;
                    v.fromBufferAttribute(pos, vi).applyMatrix4(tmpMat);
                    outPos[pOff] = v.x; outPos[pOff + 1] = v.y; outPos[pOff + 2] = v.z;
                    v.fromBufferAttribute(norm, vi).applyMatrix3(tmpNorm).normalize();
                    outNorm[pOff] = v.x; outNorm[pOff + 1] = v.y; outNorm[pOff + 2] = v.z;
                    pOff += 3;
                    outUv[uvOff++] = uv.getX(vi);
                    outUv[uvOff++] = uv.getY(vi);
                }
                if (m.parent) m.parent.remove(m);
            }
            const mergedGeo = new THREE.BufferGeometry();
            mergedGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
            mergedGeo.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
            mergedGeo.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
            const mergedMesh = new THREE.Mesh(mergedGeo, grp.mat);
            mergedMesh.castShadow = grp.castShadow;
            mergedMesh.receiveShadow = grp.receiveShadow;
            rootGroup.add(mergedMesh);
        });
    }

    initSharedAssets() {
        this.tex = {
            floor: this.texFactory.createFloorTexture(),
            ceiling: this.texFactory.createCeilingTexture(),
            wall: this.texFactory.createWallTexture(),
            locker: this.texFactory.createLockerTexture(),
            notice: this.texFactory.createNoticeBoardTexture(),
            clock: this.texFactory.createClockTexture(),
            chalkboard: this.texFactory.createChalkboardTexture(),
            windowSkyDay: this.texFactory.createWindowSkyDayTexture(),
            windowSkyGolden: this.texFactory.createWindowSkyGoldenTexture(),
            windowSkyStorm: this.texFactory.createWindowSkyTexture(),
            cleanGlass: this.texFactory.createCleanGlassTexture(),
            rainGlass: this.texFactory.createRainGlassTexture(),
            floorReflect: this.texFactory.createFloorReflectTexture(),
            sunBloom: this.texFactory.createSunBloomTexture(),
            posters: [
                this.texFactory.createPosterTexture(0),
                this.texFactory.createPosterTexture(1),
                this.texFactory.createPosterTexture(2)
            ],
            doors: [
                this.texFactory.createDoorTexture('101'),
                this.texFactory.createDoorTexture('102'),
                this.texFactory.createDoorTexture('103'),
                this.texFactory.createDoorTexture('104'),
                this.texFactory.createDoorTexture('LAB'),
                this.texFactory.createDoorTexture('ART')
            ],
            signs: [
                this.texFactory.createRoomSignTexture('RM 101'),
                this.texFactory.createRoomSignTexture('RM 102'),
                this.texFactory.createRoomSignTexture('RM 103'),
                this.texFactory.createRoomSignTexture('RM 104'),
                this.texFactory.createRoomSignTexture('LAB'),
                this.texFactory.createRoomSignTexture('ART')
            ]
        };

        // Crisp Stylized Cartoon Materials with Balanced Contrast
        this.mats = {
            floor: new THREE.MeshStandardMaterial({
                map: this.tex.floor,
                roughness: 0.36,
                metalness: 0.06
            }),
            wall: new THREE.MeshStandardMaterial({
                map: this.tex.wall,
                roughness: 0.82
            }),
            ceiling: new THREE.MeshStandardMaterial({
                map: this.tex.ceiling,
                roughness: 0.8
            }),
            lockerFront: new THREE.MeshStandardMaterial({
                map: this.tex.locker,
                roughness: 0.55,
                metalness: 0.12
            }),
            lockerBody: new THREE.MeshStandardMaterial({
                color: 0x62ab2d,
                roughness: 0.62,
                metalness: 0.1
            }),
            beam: new THREE.MeshStandardMaterial({
                color: 0x5c94a6,
                roughness: 0.78
            }),
            woodDark: new THREE.MeshStandardMaterial({
                color: 0x6b3f1e,
                roughness: 0.76
            }),
            woodWarm: new THREE.MeshStandardMaterial({
                color: 0xd9923b,
                roughness: 0.68
            }),
            deskOak: new THREE.MeshStandardMaterial({
                color: 0xe39e42,
                roughness: 0.65
            }),
            chairSeat: new THREE.MeshStandardMaterial({
                color: 0x3b7862,
                roughness: 0.65
            }),
            chairMetal: new THREE.MeshStandardMaterial({
                color: 0x677c94,
                roughness: 0.42,
                metalness: 0.48
            }),
            chalkCartBlue: new THREE.MeshStandardMaterial({
                color: 0x2f63a8,
                roughness: 0.55,
                metalness: 0.25
            }),
            frame: new THREE.MeshStandardMaterial({
                color: 0x543118,
                roughness: 0.75
            }),
            signBracket: new THREE.MeshStandardMaterial({
                color: 0x6a3c9e,
                roughness: 0.55
            }),
            lampHousing: new THREE.MeshStandardMaterial({
                color: 0x8e9eb8,
                roughness: 0.45,
                metalness: 0.35
            }),
            tubeGlow: new THREE.MeshStandardMaterial({
                color: 0xeef8ff,
                emissive: 0xbfe2ff,
                emissiveIntensity: 1.05,
                roughness: 0.2
            }),
            metal: new THREE.MeshStandardMaterial({
                color: 0x5d6e82,
                roughness: 0.44,
                metalness: 0.48
            }),
            fanBlade: new THREE.MeshStandardMaterial({
                color: 0xe8e2cc,
                roughness: 0.52,
                metalness: 0.15
            }),
            fanHub: new THREE.MeshStandardMaterial({
                color: 0x347099,
                roughness: 0.4,
                metalness: 0.35
            }),
            windowSky: new THREE.MeshBasicMaterial({
                map: this.tex.windowSkyGolden,
                color: 0xffffff
            }),
            rainGlass: new THREE.MeshStandardMaterial({
                map: this.tex.cleanGlass,
                transparent: true,
                opacity: 0.45,
                roughness: 0.12,
                metalness: 0.08,
                depthWrite: false
            }),
            wetFloorGlow: new THREE.MeshBasicMaterial({
                color: 0x88b4cc,
                transparent: true,
                opacity: 0.12,
                depthWrite: false
            }),
            floorReflect: new THREE.MeshBasicMaterial({
                map: this.tex.floorReflect,
                color: 0xffbe70,
                transparent: true,
                opacity: 0.14,
                blending: THREE.NormalBlending,
                depthWrite: false
            }),
            sunBeam: new THREE.MeshBasicMaterial({
                color: 0xffbd6b,
                transparent: true,
                opacity: 0.045,
                side: THREE.DoubleSide,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            }),
            lampHalo: new THREE.MeshBasicMaterial({
                map: this.tex.sunBloom,
                color: 0xffd292,
                transparent: true,
                opacity: 0.16,
                side: THREE.DoubleSide,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            }),
            extGround: new THREE.MeshStandardMaterial({
                color: 0x6d6642,
                roughness: 0.92
            }),
            extTrunk: new THREE.MeshStandardMaterial({
                color: 0x5d402c,
                roughness: 0.88
            }),
            extCrownA: new THREE.MeshStandardMaterial({
                color: 0x6b703d,
                roughness: 0.82
            }),
            extCrownB: new THREE.MeshStandardMaterial({
                color: 0x8f7438,
                roughness: 0.82
            }),
            extCloud: new THREE.MeshStandardMaterial({
                color: 0xf2bf8c,
                roughness: 0.95,
                emissive: 0x5e3c28,
                emissiveIntensity: 0.18
            }),
            extSunDisc: new THREE.MeshBasicMaterial({
                color: 0xfff0c4,
                fog: false
            }),
            extSunHalo: new THREE.MeshBasicMaterial({
                map: this.tex.sunBloom,
                color: 0xffc670,
                transparent: true,
                opacity: 0.55,
                side: THREE.DoubleSide,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                fog: false
            }),
            contactShadow: new THREE.MeshBasicMaterial({
                color: 0x233c4a,
                transparent: true,
                opacity: 0.28,
                depthWrite: false
            }),
            notice: new THREE.MeshStandardMaterial({ map: this.tex.notice, roughness: 0.85 }),
            clock: new THREE.MeshStandardMaterial({ map: this.tex.clock, roughness: 0.55 }),
            chalkboard: new THREE.MeshStandardMaterial({ map: this.tex.chalkboard, roughness: 0.88 }),
            classroomWall: new THREE.MeshStandardMaterial({ color: 0xc2d8d2, roughness: 0.9 }),
            pot: new THREE.MeshStandardMaterial({ color: 0xc7633e, roughness: 0.8 }),
            leaf: new THREE.MeshStandardMaterial({ color: 0x2f8754, roughness: 0.7 }),
            leafLight: new THREE.MeshStandardMaterial({ color: 0x4aad6d, roughness: 0.7 }),
            bagRed: new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.78 }),
            bagBlue: new THREE.MeshStandardMaterial({ color: 0x3378ad, roughness: 0.78 }),
            bagYellow: new THREE.MeshStandardMaterial({ color: 0xe6ad35, roughness: 0.78 }),
            bookRed: new THREE.MeshStandardMaterial({ color: 0xc7443a, roughness: 0.72 }),
            bookBlue: new THREE.MeshStandardMaterial({ color: 0x3271a8, roughness: 0.72 }),
            bookGreen: new THREE.MeshStandardMaterial({ color: 0x2e8554, roughness: 0.72 }),
            bin: new THREE.MeshStandardMaterial({ color: 0x417da6, roughness: 0.55 }),
            starGold: new THREE.MeshStandardMaterial({
                color: 0xffcf40,
                emissive: 0x8c5600,
                emissiveIntensity: 0.42,
                roughness: 0.3,
                metalness: 0.25
            }),
            ringTeal: new THREE.MeshStandardMaterial({
                color: 0x42c27e,
                emissive: 0x165934,
                emissiveIntensity: 0.42,
                roughness: 0.38
            }),
            ringGold: new THREE.MeshStandardMaterial({
                color: 0xf2b530,
                emissive: 0x7a4e00,
                emissiveIntensity: 0.38,
                roughness: 0.35
            }),
            ringAirSwirl: new THREE.MeshBasicMaterial({
                color: 0xdff8ff,
                transparent: true,
                opacity: 0.55,
                side: THREE.DoubleSide,
                depthWrite: false
            }),
            ringAirGoldSwirl: new THREE.MeshBasicMaterial({
                color: 0xfff0b5,
                transparent: true,
                opacity: 0.6,
                side: THREE.DoubleSide,
                depthWrite: false
            }),
            buntingColors: [
                new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.75 }),
                new THREE.MeshStandardMaterial({ color: 0xebb030, roughness: 0.75 }),
                new THREE.MeshStandardMaterial({ color: 0x3478b0, roughness: 0.75 }),
                new THREE.MeshStandardMaterial({ color: 0x42b06f, roughness: 0.75 })
            ]
        };

        this.mats.doors = this.tex.doors.map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
        this.mats.signs = this.tex.signs.map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
        this.mats.posters = this.tex.posters.map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));

        // Shared Reusable Geometries
        const starShape = new THREE.Shape();
        const outerR = 0.36, innerR = 0.16;
        for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
            const rad = i % 2 === 0 ? outerR : innerR;
            const sx = Math.cos(ang) * rad;
            const sy = Math.sin(ang) * rad;
            if (i === 0) starShape.moveTo(sx, sy);
            else starShape.lineTo(sx, sy);
        }
        starShape.closePath();

        this.geos = {
            floor: new THREE.PlaneGeometry(CORRIDOR_WIDTH, CHUNK_LENGTH),
            ceiling: new THREE.PlaneGeometry(CORRIDOR_WIDTH, CHUNK_LENGTH),
            beam: new THREE.BoxGeometry(CORRIDOR_WIDTH, 0.24, 0.28),
            wallSolid: new THREE.BoxGeometry(0.35, CORRIDOR_HEIGHT, CHUNK_LENGTH),
            door: new THREE.BoxGeometry(0.08, 2.52, 1.32),
            star: new THREE.ExtrudeGeometry(starShape, {
                depth: 0.08,
                bevelEnabled: true,
                bevelThickness: 0.03,
                bevelSize: 0.025,
                bevelSegments: 2
            }),
            ring: new THREE.TorusGeometry(1.12, 0.095, 10, 30),
            ringInner: new THREE.RingGeometry(0.62, 0.96, 26),
            ringChevron: new THREE.ConeGeometry(0.11, 0.24, 4)
        };
        this.geos.star.center();
    }

    // Continuous 3D Schoolyard Exterior (Sky Dome Wall, Single Horizon Sun, Lawn & Drifting 3D Clouds)
    initExteriorWorld() {
        // Continuous horizon sky wall far outside the left corridor windows (zero seams/repeats!)
        this.exteriorSkyMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(240, 48),
            this.mats.windowSky
        );
        this.exteriorSkyMesh.rotation.y = Math.PI / 2;
        this.exteriorSkyMesh.position.set(-56, 16, -24);
        this.scene.add(this.exteriorSkyMesh);

        // Single real distant 3D sun disc + soft halo on the horizon
        this.exteriorSunGroup = new THREE.Group();
        const sunCore = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), this.mats.extSunDisc);
        sunCore.rotation.y = Math.PI / 2;
        this.exteriorSunGroup.add(sunCore);

        const sunGlow = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), this.mats.extSunHalo);
        sunGlow.rotation.y = Math.PI / 2;
        sunGlow.position.x = 0.2;
        this.exteriorSunGroup.add(sunGlow);
        this.exteriorSunGroup.position.set(-52, 8.8, -36);
        this.scene.add(this.exteriorSunGroup);

        // Expansive 3D exterior courtyard ground/lawn extending outward
        this.exteriorGround = new THREE.Mesh(
            new THREE.PlaneGeometry(52, 240),
            this.mats.extGround
        );
        this.exteriorGround.rotation.x = -Math.PI / 2;
        this.exteriorGround.position.set(-CORRIDOR_HALF_W - 26, -0.08, -24);
        this.scene.add(this.exteriorGround);

        // 3D Stylized Low-Poly Drifting Clouds with real parallax
        this.exteriorClouds = [];
        const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
        for (let i = 0; i < 12; i++) {
            const cg = new THREE.Group();
            const puffs = 3 + (i % 2);
            for (let p = 0; p < puffs; p++) {
                const puff = new THREE.Mesh(cloudGeo, this.mats.extCloud);
                const sx = 2.0 + ((p * 37 + i * 13) % 10) * 0.14;
                const sy = 0.85 + ((p * 17 + i * 7) % 10) * 0.06;
                const sz = 1.8 + ((p * 29 + i * 11) % 10) * 0.16;
                puff.scale.set(sx, sy, sz);
                puff.position.set(
                    (p - 1) * 0.6,
                    (p === 1 ? 0.45 : -0.1),
                    (p - 1.2) * 2.1
                );
                cg.add(puff);
            }
            const cx = -24 - (i % 4) * 5.8;
            const cy = 9.2 + (i % 3) * 2.1;
            const cz = 12 - i * 11.5;
            cg.position.set(cx, cy, cz);
            this.scene.add(cg);
            this.exteriorClouds.push({ group: cg, speed: 0.45 + (i % 3) * 0.22 });
        }
    }

    // Build a stylized 3D courtyard tree for real depth parallax outside windows
    createExteriorTreeMesh(seed) {
        const g = new THREE.Group();
        const height = 4.0 + (seed % 4) * 0.65;
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.28, height * 0.68, 7),
            this.mats.extTrunk
        );
        trunk.position.y = height * 0.34;
        g.add(trunk);

        const crownY = height * 0.72;
        const mainCrown = new THREE.Mesh(
            new THREE.IcosahedronGeometry(1.55 + (seed % 3) * 0.28, 1),
            seed % 2 === 0 ? this.mats.extCrownA : this.mats.extCrownB
        );
        mainCrown.position.y = crownY;
        mainCrown.scale.set(1.0, 0.88, 1.05);
        g.add(mainCrown);

        const sideCrown = new THREE.Mesh(
            new THREE.IcosahedronGeometry(1.05 + ((seed + 1) % 2) * 0.22, 1),
            seed % 2 === 0 ? this.mats.extCrownB : this.mats.extCrownA
        );
        sideCrown.position.set(0.35, crownY - 0.35, (seed % 2 === 0 ? 1 : -1) * 0.95);
        g.add(sideCrown);

        return g;
    }

    // Subtle floating cool mist particles drifting through the rainy corridor
    initDustParticles() {
        const count = this.quality === 'low' ? 60 : 140;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            positions[i * 3 + 0] = (Math.random() - 0.5) * (CORRIDOR_WIDTH - 1.2);
            positions[i * 3 + 1] = 0.4 + Math.random() * (CORRIDOR_HEIGHT - 0.8);
            positions[i * 3 + 2] = -Math.random() * 68 + 6;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
            color: 0xd0e2f0,
            size: 0.055,
            transparent: true,
            opacity: 0.42,
            depthWrite: false
        });
        this.dustPoints = new THREE.Points(geo, mat);
        this.dustPoints.frustumCulled = false;
        this.scene.add(this.dustPoints);
    }

    // Animated 3D Falling Rain Streaks outside the Left Corridor Windows
    initRainSystem() {
        const dropCount = this.quality === 'low' ? 220 : 480;
        const positions = new Float32Array(dropCount * 6);
        this.rainDrops = [];

        for (let i = 0; i < dropCount; i++) {
            const x = -CORRIDOR_HALF_W - 0.55 - Math.random() * 1.4;
            const y = Math.random() * 6.5;
            const z = -Math.random() * 88 + 12;
            const speed = 13.0 + Math.random() * 6.5;
            const len = 0.42 + Math.random() * 0.38;
            this.rainDrops.push({ x, y, z, speed, len });

            const idx = i * 6;
            positions[idx] = x;
            positions[idx + 1] = y;
            positions[idx + 2] = z;
            positions[idx + 3] = x;
            positions[idx + 4] = y - len;
            positions[idx + 5] = z + len * 0.16;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.LineBasicMaterial({
            color: 0xcbe0f2,
            transparent: true,
            opacity: 0.65
        });
        this.rainLines = new THREE.LineSegments(geo, mat);
        this.rainLines.frustumCulled = false;
        this.scene.add(this.rainLines);
    }

    buildInitialChunks() {
        for (let i = 0; i < ACTIVE_CHUNKS; i++) {
            const chunk = this.createCorridorChunk(i);
            chunk.zCenter = -i * CHUNK_LENGTH;
            chunk.group.position.z = chunk.zCenter;
            this.populateChunkDynamic(chunk, i);
            this.chunks.push(chunk);
            this.scene.add(chunk.group);
        }
    }

    setTheme(mode) {
        this.difficulty = mode || 'normal';
        const isDay = mode === 'easy';
        const isGolden = mode === 'normal';

        // Continuous 3D Exterior Sky, Sun, Lawn, Trees & Clouds
        this.mats.windowSky.map = isDay
            ? this.tex.windowSkyDay
            : (isGolden ? this.tex.windowSkyGolden : this.tex.windowSkyStorm);
        this.mats.windowSky.color.setHex(isDay ? 0xffffff : (isGolden ? 0xffe4c4 : 0xc0d6e8));
        this.mats.windowSky.needsUpdate = true;

        if (this.exteriorSunGroup) {
            this.exteriorSunGroup.visible = isDay || isGolden;
            if (isDay) {
                this.exteriorSunGroup.position.y = 14.5;
                this.mats.extSunDisc.color.setHex(0xfffbe0);
                this.mats.extSunHalo.color.setHex(0xffeeb5);
                this.mats.extSunHalo.opacity = 0.42;
            } else if (isGolden) {
                this.exteriorSunGroup.position.y = 7.4;
                this.mats.extSunDisc.color.setHex(0xffe4a8);
                this.mats.extSunHalo.color.setHex(0xffb45c);
                this.mats.extSunHalo.opacity = 0.52;
            }
        }

        this.mats.extGround.color.setHex(isDay ? 0x62a357 : (isGolden ? 0x6d613f : 0x364f47));
        this.mats.extCrownA.color.setHex(isDay ? 0x45994c : (isGolden ? 0x626638 : 0x2a4f40));
        this.mats.extCrownB.color.setHex(isDay ? 0x5fb560 : (isGolden ? 0x8f7136 : 0x36614e));
        this.mats.extCloud.color.setHex(isDay ? 0xf2f7fc : (isGolden ? 0xebb988 : 0x5c7080));
        this.mats.extCloud.emissive.setHex(isDay ? 0x9ec6e0 : (isGolden ? 0x6e4226 : 0x283642));
        this.mats.extCloud.emissiveIntensity = isDay ? 0.20 : (isGolden ? 0.24 : 0.08);

        this.mats.rainGlass.map = (isDay || isGolden) ? this.tex.cleanGlass : this.tex.rainGlass;
        this.mats.rainGlass.opacity = isDay ? 0.14 : (isGolden ? 0.16 : 0.80);
        this.mats.rainGlass.needsUpdate = true;

        // Floor matte-satin finish for Day & Golden Hour (no glare blowout); wet gloss only in Storm Rush
        this.mats.floor.roughness = isDay ? 0.50 : (isGolden ? 0.46 : 0.16);
        this.mats.floor.metalness = isDay ? 0.04 : (isGolden ? 0.05 : 0.24);
        this.mats.wetFloorGlow.color.setHex(isDay ? 0xfff2cc : (isGolden ? 0xf5be75 : 0x7fb0cf));
        this.mats.wetFloorGlow.opacity = isDay ? 0.0 : (isGolden ? 0.025 : 0.20);

        // Subtle soft window light floor reflection patches (no whiteout)
        this.mats.floorReflect.blending = (!isDay && !isGolden) ? THREE.AdditiveBlending : THREE.NormalBlending;
        this.mats.floorReflect.color.setHex(isDay ? 0xfff0c4 : (isGolden ? 0xf5ae58 : 0x9cc4e0));
        this.mats.floorReflect.opacity = isDay ? 0.10 : (isGolden ? 0.15 : 0.16);
        this.mats.floorReflect.needsUpdate = true;

        // Delicate sunbeams (subtle depth without milky washout)
        this.mats.sunBeam.color.setHex(isDay ? 0xfff1c4 : 0xf5ad54);
        this.mats.sunBeam.opacity = isDay ? 0.024 : (isGolden ? 0.046 : 0.0);
        for (const s of this.lightShaftMeshes) {
            s.visible = !(!isDay && !isGolden);
        }

        // Hanging lamp bloom halos
        this.mats.lampHalo.color.setHex(isDay ? 0xffffff : (isGolden ? 0xf5c47a : 0xbce0ff));
        this.mats.lampHalo.opacity = isDay ? 0.0 : (isGolden ? 0.18 : 0.42);
        this.mats.tubeGlow.emissive.setHex(isDay ? 0xeef8ff : (isGolden ? 0xf5c178 : 0xc0e4ff));
        this.mats.tubeGlow.emissiveIntensity = isDay ? 0.32 : (isGolden ? 0.68 : 1.35);

        // 3D Falling Rain: only in Storm Rush!
        if (this.rainLines) {
            this.rainLines.visible = (!isDay && !isGolden);
            this.rainLines.material.opacity = 0.78;
        }

        // Floating dust / mist motes
        if (this.dustPoints) {
            this.dustPoints.material.color.setHex(isDay ? 0xfff5d4 : (isGolden ? 0xf7cf8a : 0xc2d8eb));
            this.dustPoints.material.opacity = isDay ? 0.20 : (isGolden ? 0.30 : 0.48);
        }
    }

    reset(difficulty) {
        this.difficulty = difficulty || 'normal';
        this.setTheme(this.difficulty);
        this.roomCounter = 100 + ACTIVE_CHUNKS;
        this.chunks.forEach((c, i) => {
            c.zCenter = -i * CHUNK_LENGTH;
            c.group.position.z = c.zCenter;
            this.populateChunkDynamic(c, i);
        });
    }

    createCorridorChunk(index) {
        const group = new THREE.Group();

        // 1. Stylized Running-Bond Tiled Floor with Teal Border Strips
        const floor = new THREE.Mesh(this.geos.floor, this.mats.floor);
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        group.add(floor);

        // Subtle rainy damp reflection near left wall
        const dampPatch = new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, CHUNK_LENGTH - 0.4),
            this.mats.wetFloorGlow
        );
        dampPatch.rotation.x = -Math.PI / 2;
        dampPatch.position.set(-1.9, 0.01, 0);
        group.add(dampPatch);

        // 2. Iconic Coffered Acoustic Drop Ceiling + Subtle Askew Tile Detail
        const ceiling = new THREE.Mesh(this.geos.ceiling, this.mats.ceiling);
        ceiling.rotation.x = Math.PI / 2;
        ceiling.position.y = CORRIDOR_HEIGHT;
        group.add(ceiling);

        if (index % 2 === 0) {
            const askewTile = new THREE.Mesh(
                new THREE.BoxGeometry(1.45, 0.06, 1.45),
                this.mats.beam
            );
            askewTile.position.set(0.25, CORRIDOR_HEIGHT - 0.04, -2.6);
            askewTile.rotation.set(0.08, 0.16, -0.05);
            addInkOutline(askewTile, 0x244652, 0.55);
            group.add(askewTile);
        }

        // Ceiling Crossbeams
        [-CHUNK_LENGTH / 2 + 0.14, 0].forEach(bz => {
            const beam = new THREE.Mesh(this.geos.beam, this.mats.beam);
            beam.position.set(0, CORRIDOR_HEIGHT - 0.12, bz);
            addInkOutline(beam, 0x244652, 0.35);
            group.add(beam);
        });

        // Hanging Louvered Fluorescent Light Fixtures (2 per chunk) with soft bloom halos
        [-4.2, 3.8].forEach((lz, lIdx) => {
            const lx = lIdx === 0 ? -0.95 : 0.95;
            const lamp = this.createHangingLampMesh();
            lamp.position.set(lx, CORRIDOR_HEIGHT, lz);
            group.add(lamp);

            const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), this.mats.lampHalo);
            halo.rotation.x = Math.PI / 2;
            halo.position.set(lx, CORRIDOR_HEIGHT - 0.92, lz);
            group.add(halo);
            this.lampHaloMeshes.push(halo);
        });

        // 3. LEFT WALL: Continuous Row of Vibrant Lime-Green Lockers + Upper Rainy Windows
        const leftLower = new THREE.Mesh(
            new THREE.BoxGeometry(0.35, 2.55, CHUNK_LENGTH),
            this.mats.wall
        );
        leftLower.position.set(-CORRIDOR_HALF_W - 0.17, 1.275, 0);
        leftLower.receiveShadow = true;
        group.add(leftLower);

        const leftUpper = new THREE.Mesh(
            new THREE.BoxGeometry(0.35, 0.72, CHUNK_LENGTH),
            this.mats.wall
        );
        leftUpper.position.set(-CORRIDOR_HALF_W - 0.17, CORRIDOR_HEIGHT - 0.36, 0);
        group.add(leftUpper);

        // Wall Pillars framing the high rainy windows
        [-7.6, 0, 7.6].forEach(pz => {
            const pillar = new THREE.Mesh(
                new THREE.BoxGeometry(0.45, CORRIDOR_HEIGHT, 1.15),
                this.mats.wall
            );
            pillar.position.set(-CORRIDOR_HALF_W - 0.12, CORRIDOR_HEIGHT / 2, pz);
            addInkOutline(pillar, 0x284a48, 0.35);
            pillar.receiveShadow = true;
            group.add(pillar);
        });

        // 2 High Framed Corridor Windows opening straight to the 3D school courtyard & sky
        [-3.8, 3.8].forEach(wz => {
            const glassPane = new THREE.Mesh(
                new THREE.PlaneGeometry(5.9, 1.72),
                this.mats.rainGlass
            );
            glassPane.rotation.y = Math.PI / 2;
            glassPane.position.set(-CORRIDOR_HALF_W - 0.12, 3.42, wz);
            group.add(glassPane);

            // Window light reflection patch stretched across the tiled corridor floor
            const refPatch = new THREE.Mesh(
                new THREE.PlaneGeometry(5.8, 4.9),
                this.mats.floorReflect
            );
            refPatch.rotation.x = -Math.PI / 2;
            refPatch.rotation.z = -0.14;
            refPatch.position.set(-0.25, 0.018, wz - 0.45);
            group.add(refPatch);
            this.floorReflectMeshes.push(refPatch);

            // Soft angled volumetric sunbeam shaft streaming inside from the window
            const shaft = new THREE.Mesh(
                new THREE.PlaneGeometry(5.2, 6.2),
                this.mats.sunBeam
            );
            shaft.position.set(-1.35, 1.95, wz - 0.25);
            shaft.rotation.set(0, -0.18, 0.62);
            group.add(shaft);
            this.lightShaftMeshes.push(shaft);

            const sill = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 6.1), this.mats.frame);
            sill.position.set(-CORRIDOR_HALF_W - 0.06, 2.54, wz);
            addInkOutline(sill, 0x24160b, 0.55);
            group.add(sill);

            const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 6.1), this.mats.frame);
            topFrame.position.set(-CORRIDOR_HALF_W - 0.06, 4.28, wz);
            addInkOutline(topFrame, 0x24160b, 0.55);
            group.add(topFrame);

            [-2.95, 0, 2.95].forEach(mz => {
                const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.82, 0.12), this.mats.frame);
                vBar.position.set(-CORRIDOR_HALF_W - 0.08, 3.42, wz + mz);
                group.add(vBar);
            });
        });

        // Continuous Row of 3D Lime-Green School Lockers along the Left Wall
        const lockerBank = this.createLockerBankMesh();
        lockerBank.position.set(-CORRIDOR_HALF_W + 0.34, 0, 0);
        group.add(lockerBank);

        // Real 3D Courtyard Trees outside the corridor windows for genuine depth parallax
        for (let t = 0; t < 3; t++) {
            const tree = this.createExteriorTreeMesh(index * 5 + t);
            const tx = -CORRIDOR_HALF_W - (5.2 + ((index + t * 2) % 3) * 3.8);
            const tz = -5.6 + t * 5.6 + ((index % 2) ? 0.8 : -0.8);
            tree.position.set(tx, -0.05, tz);
            tree.rotation.y = (index * 1.7 + t * 2.1);
            group.add(tree);
        }

        // 4. RIGHT WALL: Classroom Doors with Protruding Sign Flags, Posters & Clock
        const rightWall = new THREE.Mesh(this.geos.wallSolid, this.mats.wall);
        rightWall.position.set(CORRIDOR_HALF_W + 0.17, CORRIDOR_HEIGHT / 2, 0);
        rightWall.receiveShadow = true;
        group.add(rightWall);

        const doorSlots = [];
        [-4.2, 3.8].forEach((dz, dIdx) => {
            const doorIdx = (index * 2 + dIdx) % this.tex.doors.length;
            const doorMat = this.mats.doors[doorIdx];

            const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.52), this.mats.woodDark);
            frameTop.position.set(CORRIDOR_HALF_W - 0.04, 2.58, dz);
            group.add(frameTop);
            [-0.72, 0.72].forEach(sideZ => {
                const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.58, 0.12), this.mats.woodDark);
                jamb.position.set(CORRIDOR_HALF_W - 0.04, 1.29, dz + sideZ);
                group.add(jamb);
            });

            const roomSign = this.createRoomSignMesh(this.mats.signs[doorIdx]);
            roomSign.position.set(CORRIDOR_HALF_W - 0.02, 2.56, dz + 0.88);
            group.add(roomSign);

            const classroomBackdrop = new THREE.Group();
            classroomBackdrop.position.set(CORRIDOR_HALF_W + 0.36, 0, dz);
            const backWall = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.5), this.mats.classroomWall);
            backWall.rotation.y = -Math.PI / 2;
            backWall.position.set(1.2, 1.25, 0);
            classroomBackdrop.add(backWall);

            const chalk = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.72), this.mats.chalkboard);
            chalk.rotation.y = -Math.PI / 2;
            chalk.position.set(1.16, 1.55, 0);
            classroomBackdrop.add(chalk);

            const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.88), this.mats.deskOak);
            deskTop.position.set(0.55, 0.72, 0.05);
            addInkOutline(deskTop, 0x26201c, 0.45);
            classroomBackdrop.add(deskTop);
            group.add(classroomBackdrop);

            const doorPivot = new THREE.Group();
            doorPivot.position.set(CORRIDOR_HALF_W - 0.02, 1.26, dz - 0.66);
            const doorMesh = new THREE.Mesh(this.geos.door, doorMat);
            doorMesh.position.set(0, 0, 0.66);
            doorMesh.castShadow = true;
            addInkOutline(doorMesh, 0x26201c, 0.5);
            doorPivot.add(doorMesh);

            const knob = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), this.mats.starGold);
            knob.position.set(-0.07, -0.05, 1.14);
            doorPivot.add(knob);

            group.add(doorPivot);
            doorSlots.push({ pivot: doorPivot, localZ: dz, isOpen: false });
        });

        // Notice Board on Right Wall between doors
        const noticeBoard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.38, 2.25), this.mats.notice);
        noticeBoard.position.set(CORRIDOR_HALF_W - 0.04, 2.28, -0.2);
        addInkOutline(noticeBoard, 0x26201c, 0.52);
        group.add(noticeBoard);

        // Educational School Poster
        const posterMat = this.mats.posters[index % this.mats.posters.length];
        const poster = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.3, 0.96), posterMat);
        poster.position.set(CORRIDOR_HALF_W - 0.03, 2.45, -6.5);
        addInkOutline(poster, 0x26201c, 0.48);
        group.add(poster);

        // Wall Clock above notice board
        const clockFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 20), this.mats.woodDark);
        clockFrame.rotation.z = Math.PI / 2;
        clockFrame.position.set(CORRIDOR_HALF_W - 0.05, 3.65, -0.2);
        group.add(clockFrame);
        const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), this.mats.clock);
        clockFace.rotation.y = -Math.PI / 2;
        clockFace.position.set(CORRIDOR_HALF_W - 0.1, 3.65, -0.2);
        group.add(clockFace);

        // 5. Spinning Ceiling Fan (Dynamic Obstacle)
        const fanGroup = new THREE.Group();
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 8), this.mats.metal);
        rod.position.y = -0.52;
        fanGroup.add(rod);

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 14), this.mats.fanHub);
        hub.position.y = -1.06;
        addInkOutline(hub, 0x26201c, 0.45);
        fanGroup.add(hub);

        const bladesPivot = new THREE.Group();
        bladesPivot.position.y = -1.06;
        for (let b = 0; b < 3; b++) {
            const arm = new THREE.Group();
            arm.rotation.y = (b / 3) * Math.PI * 2;
            const blade = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.035, 0.24), this.mats.fanBlade);
            blade.position.x = 0.82;
            blade.rotation.x = 0.12;
            blade.castShadow = true;
            addInkOutline(blade, 0x26201c, 0.5);
            arm.add(blade);
            bladesPivot.add(arm);
        }
        fanGroup.add(bladesPivot);
        fanGroup.position.set(0, CORRIDOR_HEIGHT, 0);
        group.add(fanGroup);

        // 6. Signature Stylized Corridor Obstacles & School Props (batched locally for minimal draw calls)
        const stackedDesk = this.createStackedDeskMesh();
        this.batchStaticGroup(stackedDesk);
        group.add(stackedDesk);

        const chalkCart = this.createRollingChalkboardMesh();
        this.batchStaticGroup(chalkCart);
        group.add(chalkCart);

        const plant = this.createPlantMesh();
        this.batchStaticGroup(plant);
        group.add(plant);

        const backpack = this.createBackpackMesh(index);
        this.batchStaticGroup(backpack);
        group.add(backpack);

        const dustbin = this.createDustbinMesh();
        this.batchStaticGroup(dustbin);
        group.add(dustbin);

        // 7. Pooled Dynamic Collectibles Container (3 Stars + 1 Air-Push Ring reused on every recycle!)
        const collectiblesGroup = new THREE.Group();
        const starPool = [];
        for (let s = 0; s < 3; s++) {
            const starMesh = new THREE.Mesh(this.geos.star, this.mats.starGold);
            addInkOutline(starMesh, 0x3b2608, 0.48);
            collectiblesGroup.add(starMesh);
            starPool.push({ mesh: starMesh, baseY: 0, phase: 0, collected: false });
        }

        const ringGroup = new THREE.Group();
        const ringTorus = new THREE.Mesh(this.geos.ring, this.mats.ringTeal);
        addInkOutline(ringTorus, 0x26201c, 0.45);
        ringGroup.add(ringTorus);
        const innerMesh = new THREE.Mesh(this.geos.ringInner, this.mats.ringAirSwirl);
        ringGroup.add(innerMesh);
        const chevronGroup = new THREE.Group();
        const chevronMeshes = [];
        for (let k = 0; k < 4; k++) {
            const ang = (k / 4) * Math.PI * 2;
            const chev = new THREE.Mesh(this.geos.ringChevron, this.mats.ringAirSwirl);
            chev.position.set(Math.cos(ang) * 1.12, Math.sin(ang) * 1.12, -0.05);
            chev.rotation.x = -Math.PI / 2;
            chevronGroup.add(chev);
            chevronMeshes.push(chev);
        }
        ringGroup.add(chevronGroup);
        collectiblesGroup.add(ringGroup);
        const ringPool = { mesh: ringGroup, torus: ringTorus, innerMesh, chevronGroup, chevronMeshes, passed: false, isGold: false, rx: 0, ry: 0, rz: 0, phase: 0 };

        group.add(collectiblesGroup);

        // Batch static corridor architecture & ink outlines (skip dynamic/theme-toggled objects)
        const skipSet = new Set([fanGroup, stackedDesk, chalkCart, plant, backpack, dustbin, collectiblesGroup]);
        doorSlots.forEach(ds => skipSet.add(ds.pivot));
        this.lightShaftMeshes.forEach(s => skipSet.add(s));
        this.floorReflectMeshes.forEach(r => skipSet.add(r));
        this.lampHaloMeshes.forEach(h => skipSet.add(h));
        this.batchStaticGroup(group, skipSet);
        this.batchStaticGroup(bladesPivot);

        return {
            group,
            zCenter: 0,
            doorSlots,
            fanGroup,
            bladesPivot,
            fanActive: false,
            fanX: 0,
            fanZ: 0,
            stackedDesk,
            chalkCart,
            plant,
            backpack,
            dustbin,
            collectiblesGroup,
            starPool,
            ringPool,
            obstacles: [],
            stars: [],
            ring: null
        };
    }

    // Hanging Louvered Fluorescent Light Fixture
    createHangingLampMesh() {
        const g = new THREE.Group();
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 8), this.mats.lampHousing);
        stem.position.y = -0.36;
        addInkOutline(stem, 0x2e3b4d, 0.45);
        g.add(stem);

        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 1.95), this.mats.lampHousing);
        hood.position.y = -0.72;
        addInkOutline(hood, 0x263445, 0.55);
        g.add(hood);

        const glow = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 1.78), this.mats.tubeGlow);
        glow.position.y = -0.82;
        g.add(glow);

        for (let s = -0.72; s <= 0.72; s += 0.24) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.035), this.mats.lampHousing);
            slat.position.set(0, -0.89, s);
            g.add(slat);
        }
        return g;
    }

    // Continuous Row of 3D Lime-Green School Lockers along the Left Wall
    createLockerBankMesh() {
        const g = new THREE.Group();
        const lockerMats = [
            this.mats.lockerFront,
            this.mats.lockerBody,
            this.mats.lockerBody,
            this.mats.lockerBody,
            this.mats.lockerBody,
            this.mats.lockerBody
        ];
        for (let b = 0; b < 4; b++) {
            const bz = -6.0 + b * 4.0;
            const bank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.02, 3.96), lockerMats);
            bank.position.set(0, 1.01, bz);
            bank.castShadow = true;
            bank.receiveShadow = true;
            addInkOutline(bank, 0x233b11, 0.5);
            g.add(bank);
        }
        return g;
    }

    // Protruding Cartoon Classroom Sign Flag ("RM 104")
    createRoomSignMesh(signMat) {
        const g = new THREE.Group();
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.09, 0.09), this.mats.signBracket);
        bracket.position.set(-0.46, 0, 0);
        addInkOutline(bracket, 0x2c1642, 0.55);
        g.add(bracket);

        const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.05), signMat);
        plaque.position.set(-0.52, -0.02, 0);
        addInkOutline(plaque, 0x1e2e24, 0.6);
        g.add(plaque);
        return g;
    }

    // Student Desk + Upside-Down Stacked Chair Obstacle
    createStackedDeskMesh() {
        const g = new THREE.Group();

        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.35), this.mats.contactShadow);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(0, 0.015, 0.12);
        g.add(shadow);

        const cubby = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.34, 0.72), this.mats.deskOak);
        cubby.position.set(0, 0.78, 0);
        cubby.castShadow = true;
        addInkOutline(cubby, 0x3b2410, 0.55);
        g.add(cubby);

        const book1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.56), this.mats.bookBlue);
        book1.position.set(-0.18, 0.74, 0.14);
        g.add(book1);
        const book2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.52), this.mats.bookRed);
        book2.position.set(0.22, 0.73, 0.15);
        g.add(book2);

        [[-0.44, -0.28], [0.44, -0.28], [-0.44, 0.28], [0.44, 0.28]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.66, 8), this.mats.chairMetal);
            leg.position.set(lx, 0.32, lz);
            leg.rotation.z = lx > 0 ? 0.12 : -0.12;
            addInkOutline(leg, 0x263240, 0.45);
            g.add(leg);
        });

        const upChair = new THREE.Group();
        upChair.position.set(0.04, 1.0, -0.02);
        upChair.rotation.y = 0.22;
        const upSeat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.56), this.mats.chairSeat);
        addInkOutline(upSeat, 0x1a362b, 0.55);
        upChair.add(upSeat);

        const upBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.06), this.mats.chairSeat);
        upBack.position.set(0, -0.2, -0.28);
        addInkOutline(upBack, 0x1a362b, 0.55);
        upChair.add(upBack);

        [[-0.25, -0.22], [0.25, -0.22], [-0.25, 0.22], [0.25, 0.22]].forEach(([cx, cz]) => {
            const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.62, 8), this.mats.chairMetal);
            cLeg.position.set(cx, 0.31, cz);
            cLeg.rotation.z = cx > 0 ? -0.1 : 0.1;
            cLeg.rotation.x = cz > 0 ? 0.08 : -0.08;
            addInkOutline(cLeg, 0x263240, 0.45);
            upChair.add(cLeg);
        });
        g.add(upChair);

        const frontChair = new THREE.Group();
        frontChair.position.set(0.18, 0, 0.62);
        frontChair.rotation.y = -0.18;
        const fSeat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.52), this.mats.chairSeat);
        fSeat.position.y = 0.44;
        addInkOutline(fSeat, 0x1a362b, 0.5);
        frontChair.add(fSeat);
        const fBack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.32, 0.055), this.mats.chairSeat);
        fBack.position.set(0, 0.72, 0.24);
        addInkOutline(fBack, 0x1a362b, 0.5);
        frontChair.add(fBack);
        [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]].forEach(([fx, fz]) => {
            const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.44, 6), this.mats.chairMetal);
            fl.position.set(fx, 0.22, fz);
            frontChair.add(fl);
        });
        g.add(frontChair);

        return g;
    }

    // Rolling Blue-Framed School Chalkboard Cart Obstacle
    createRollingChalkboardMesh() {
        const g = new THREE.Group();

        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.9), this.mats.contactShadow);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.015;
        g.add(shadow);

        [-1.02, 1.02].forEach(lx => {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.05, 0.1), this.mats.chalkCartBlue);
            post.position.set(lx, 1.06, 0);
            addInkOutline(post, 0x162e52, 0.5);
            g.add(post);

            const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.78), this.mats.chalkCartBlue);
            foot.position.set(lx, 0.09, 0);
            addInkOutline(foot, 0x162e52, 0.5);
            g.add(foot);
        });

        const tray = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.09, 0.24), this.mats.chalkCartBlue);
        tray.position.set(0, 0.92, 0);
        addInkOutline(tray, 0x162e52, 0.5);
        g.add(tray);

        const board = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.12, 0.09), this.mats.chalkboard);
        board.position.set(0, 1.54, 0);
        board.castShadow = true;
        addInkOutline(board, 0x162e52, 0.55);
        g.add(board);

        return g;
    }

    createPlantMesh() {
        const g = new THREE.Group();
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.46, 10), this.mats.pot);
        pot.position.y = 0.23;
        pot.castShadow = true;
        addInkOutline(pot, 0x26201c, 0.45);
        g.add(pot);

        for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const leaf = new THREE.Mesh(
                new THREE.ConeGeometry(0.18, 0.65, 5),
                i % 2 === 0 ? this.mats.leaf : this.mats.leafLight
            );
            leaf.position.set(Math.cos(ang) * 0.16, 0.68 + (i % 2) * 0.14, Math.sin(ang) * 0.16);
            leaf.rotation.z = -Math.cos(ang) * 0.45;
            leaf.rotation.x = Math.sin(ang) * 0.45;
            addInkOutline(leaf, 0x1c3d2a, 0.4);
            g.add(leaf);
        }
        return g;
    }

    createBackpackMesh(seed) {
        const g = new THREE.Group();
        const bagMats = [this.mats.bagRed, this.mats.bagBlue, this.mats.bagYellow];
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.34), bagMats[seed % 3]);
        body.position.y = 0.28;
        body.castShadow = true;
        addInkOutline(body, 0x26201c, 0.48);
        g.add(body);

        const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.12), this.mats.woodWarm);
        pocket.position.set(0, 0.18, 0.19);
        g.add(pocket);

        const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.26), this.mats.bookRed);
        b1.position.set(0.38, 0.04, 0.02);
        g.add(b1);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.07, 0.24), this.mats.bookBlue);
        b2.position.set(0.39, 0.115, 0.01);
        g.add(b2);
        const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.22), this.mats.bookGreen);
        b3.position.set(0.39, 0.185, 0.01);
        g.add(b3);

        return g;
    }

    createDustbinMesh() {
        const g = new THREE.Group();

        const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), this.mats.contactShadow);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.015;
        g.add(shadow);

        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.62, 12), this.mats.bin);
        body.position.y = 0.31;
        body.castShadow = true;
        addInkOutline(body, 0x1c3145, 0.5);
        g.add(body);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.03, 8, 16), this.mats.metal);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.62;
        g.add(rim);

        return g;
    }

    // Populate hazards, open doors, stacked desks, rolling chalkboards, fans, stars & rings
    populateChunkDynamic(chunk, bayNumber) {
        chunk.obstacles = [];
        chunk.stars = chunk.starPool;
        chunk.ring = chunk.ringPool;

        const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
        const safeStart = bayNumber === 0;

        // 1. Ceiling Fan Placement
        chunk.fanActive = !safeStart && (Math.random() < 0.66 * diff.obstacleRate);
        chunk.fanGroup.visible = chunk.fanActive;
        if (chunk.fanActive) {
            chunk.fanX = (Math.random() - 0.5) * 2.6;
            chunk.fanZ = (Math.random() - 0.5) * 4.5;
            chunk.fanGroup.position.set(chunk.fanX, CORRIDOR_HEIGHT, chunk.fanZ);
            chunk.obstacles.push({
                type: 'fan',
                label: 'a spinning ceiling fan',
                x: chunk.fanX,
                y: CORRIDOR_HEIGHT - 1.04,
                z: chunk.fanZ,
                hx: 1.5,
                hy: 0.26,
                hz: 1.5
            });
        }

        // 2. Classroom Doors (some swing open into corridor)
        chunk.doorSlots.forEach((slot) => {
            const openChance = safeStart ? 0 : (0.24 * diff.obstacleRate);
            slot.isOpen = Math.random() < openChance;
            if (slot.isOpen) {
                slot.pivot.rotation.y = Math.PI * 0.44;
                chunk.obstacles.push({
                    type: 'door',
                    label: 'an open classroom door',
                    x: CORRIDOR_HALF_W - 0.72,
                    y: 1.28,
                    z: slot.localZ - 0.58,
                    hx: 0.76,
                    hy: 1.3,
                    hz: 0.24
                });
            } else {
                slot.pivot.rotation.y = 0;
            }
        });

        // 3. Stacked School Desk + Upside-Down Chair Obstacle
        const showDesk = !safeStart || bayNumber === 0;
        chunk.stackedDesk.visible = showDesk;
        if (showDesk) {
            const onRight = bayNumber % 2 === 0;
            const dx = onRight ? (CORRIDOR_HALF_W - 1.08) : (-CORRIDOR_HALF_W + 1.48);
            const dz = onRight ? -1.4 : 2.2;
            chunk.stackedDesk.position.set(dx, 0, dz);
            chunk.stackedDesk.rotation.y = onRight ? -0.14 : 0.16;
            if (!safeStart) {
                chunk.obstacles.push({
                    type: 'desk',
                    label: 'a stacked school desk & chair',
                    x: dx,
                    y: 0.8,
                    z: dz + 0.1,
                    hx: 0.58,
                    hy: 0.82,
                    hz: 0.62
                });
            }
        }

        // 4. Rolling Chalkboard Cart Obstacle
        const showCart = !safeStart && (bayNumber % 2 === 1) && (Math.random() < 0.78 * diff.obstacleRate);
        const cartX = (bayNumber % 4 === 1) ? -0.55 : 0.85;
        chunk.chalkCart.visible = showCart;
        if (showCart) {
            const cx = cartX;
            const cz = -4.6;
            chunk.chalkCart.position.set(cx, 0, cz);
            chunk.chalkCart.rotation.y = (bayNumber % 4 === 1) ? 0.12 : -0.12;
            chunk.obstacles.push({
                type: 'chalkboard',
                label: 'a rolling chalkboard stand',
                x: cx,
                y: 1.08,
                z: cz,
                hx: 1.05,
                hy: 1.06,
                hz: 0.28
            });
        }

        // 5. Corridor Side Props
        const plantX = CORRIDOR_HALF_W - 0.56;
        const plantZ = 5.6;
        chunk.plant.position.set(plantX, 0, plantZ);
        chunk.obstacles.push({
            type: 'plant',
            label: 'a potted hallway plant',
            x: plantX,
            y: 0.55,
            z: plantZ,
            hx: 0.42,
            hy: 0.62,
            hz: 0.42
        });

        const bagZ = -5.6;
        const bagX = -CORRIDOR_HALF_W + 1.05;
        chunk.backpack.visible = !safeStart;
        if (!safeStart) {
            chunk.backpack.position.set(bagX, 0, bagZ);
            chunk.obstacles.push({
                type: 'bag',
                label: 'a student backpack',
                x: bagX + 0.14,
                y: 0.34,
                z: bagZ,
                hx: 0.44,
                hy: 0.36,
                hz: 0.3
            });
        }

        const binZ = -6.6;
        const binX = CORRIDOR_HALF_W - 0.55;
        chunk.dustbin.position.set(binX, 0, binZ);
        chunk.obstacles.push({
            type: 'bin',
            label: 'a classroom dustbin',
            x: binX,
            y: 0.32,
            z: binZ,
            hx: 0.32,
            hy: 0.36,
            hz: 0.32
        });

        // 6. Floating Origami Stars leading along the flight line (pooled — zero allocations)
        const starLineX = safeStart ? 0 : clamp(Math.sin(bayNumber * 1.45) * 1.6, -1.9, 1.9);
        const starBaseY = safeStart ? 2.12 : clamp(1.95 + Math.cos(bayNumber * 1.1) * 0.45, 1.55, 2.75);
        for (let s = 0; s < 3; s++) {
            const entry = chunk.starPool[s];
            const sx = starLineX + (s - 1) * 0.35;
            const sy = starBaseY + Math.sin(s * 1.2) * 0.2;
            const sz = 4.6 - s * 2.1;
            entry.mesh.position.set(sx, sy, sz);
            entry.mesh.rotation.y = 0;
            entry.mesh.visible = true;
            entry.baseY = sy;
            entry.phase = bayNumber * 1.3 + s * 0.9;
            entry.collected = false;
        }

        // 7. Floating Air-Push Ring (pooled — zero allocations)
        const isGold = bayNumber >= 2 && bayNumber % 3 === 0;
        const r = chunk.ringPool;
        const ringMat = isGold ? this.mats.ringGold : this.mats.ringTeal;
        const swirlMat = isGold ? this.mats.ringAirGoldSwirl : this.mats.ringAirSwirl;
        r.torus.material = ringMat;
        r.innerMesh.material = swirlMat;
        for (let k = 0; k < r.chevronMeshes.length; k++) {
            r.chevronMeshes[k].material = swirlMat;
        }

        let rx = safeStart ? 0 : clamp((Math.sin(bayNumber * 1.45) * 1.75) + (Math.random() - 0.5) * 0.6, -2.0, 2.2);
        let ry = safeStart ? 2.08 : clamp(1.92 + Math.cos(bayNumber * 1.1) * 0.5 + (Math.random() - 0.5) * 0.2, 1.6, 2.75);
        // Keep ring flight path clear of any rolling chalkboard directly behind it
        if (showCart && Math.abs(rx - cartX) < 1.45) {
            rx = cartX > 0 ? -1.45 : 1.75;
            ry = Math.max(ry, 2.15);
        }
        const rz = safeStart ? -3.8 : -0.9;
        r.mesh.position.set(rx, ry, rz);
        r.mesh.visible = true;
        r.chevronGroup.rotation.z = 0;
        r.innerMesh.scale.set(1, 1, 1);
        r.passed = false;
        r.isGold = isGold;
        r.rx = rx;
        r.ry = ry;
        r.rz = rz;
        r.phase = bayNumber * 0.9;
    }

    update(dt, elapsed, planeZ) {
        const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;

        // Recycle corridor bays behind the player smoothly ahead
        for (const c of this.chunks) {
            if (c.zCenter > planeZ + CHUNK_LENGTH * 1.25) {
                let minZ = Infinity;
                for (const other of this.chunks) {
                    if (other.zCenter < minZ) minZ = other.zCenter;
                }
                c.zCenter = minZ - CHUNK_LENGTH;
                c.group.position.z = c.zCenter;
                this.roomCounter++;
                this.populateChunkDynamic(c, this.roomCounter - 100);
            }

            if (c.fanActive) {
                c.bladesPivot.rotation.y += diff.fanSpeed * dt;
            }

            for (const s of c.stars) {
                if (!s.collected) {
                    s.mesh.rotation.y += 2.2 * dt;
                    s.mesh.position.y = s.baseY + Math.sin(elapsed * 3.0 + s.phase) * 0.12;
                }
            }
            if (c.ring && !c.ring.passed) {
                c.ring.chevronGroup.rotation.z += 2.4 * dt;
                const pulse = 0.88 + Math.sin(elapsed * 5.2 + c.ring.phase) * 0.12;
                c.ring.innerMesh.scale.set(pulse, pulse, 1);
            }
        }

        // Move continuous 3D exterior backdrop, sun & ground smoothly with player Z
        if (this.exteriorSkyMesh) this.exteriorSkyMesh.position.z = planeZ - 26;
        if (this.exteriorSunGroup) this.exteriorSunGroup.position.z = planeZ - 46;
        if (this.exteriorGround) this.exteriorGround.position.z = planeZ - 26;

        // Gently drift & recycle 3D exterior clouds for natural parallax
        if (this.exteriorClouds) {
            for (const cl of this.exteriorClouds) {
                cl.group.position.z += cl.speed * dt;
                if (cl.group.position.z > planeZ + 28) {
                    cl.group.position.z = planeZ - 110 - Math.random() * 20;
                } else if (cl.group.position.z < planeZ - 135) {
                    cl.group.position.z = planeZ + 22;
                }
            }
        }

        // Update misty air particles (direct Float32Array writes)
        if (this.dustPoints) {
            const posAttr = this.dustPoints.geometry.attributes.position;
            const arr = posAttr.array;
            const count = posAttr.count;
            const dy = 0.14 * dt;
            for (let i = 0; i < count; i++) {
                const i3 = i * 3;
                let y = arr[i3 + 1] - dy;
                let z = arr[i3 + 2];
                if (y < 0.3) y = CORRIDOR_HEIGHT - 0.5;
                if (z > planeZ + 6) z = planeZ - 58 - Math.random() * 14;
                if (z < planeZ - 76) z = planeZ + 4 - Math.random() * 12;
                arr[i3 + 1] = y;
                arr[i3 + 2] = z;
            }
            posAttr.needsUpdate = true;
        }

        // Update 3D falling rain streaks outside the corridor windows (only visible in Storm Rush)
        if (this.rainLines && this.rainLines.visible) {
            const rAttr = this.rainLines.geometry.attributes.position;
            const rArr = rAttr.array;
            const stormMult = 1.32;
            for (let i = 0; i < this.rainDrops.length; i++) {
                const d = this.rainDrops[i];
                d.y -= d.speed * stormMult * dt;
                d.z += d.speed * stormMult * 0.24 * dt;

                if (d.y < 0.1) {
                    d.y = 5.4 + Math.random() * 1.8;
                    d.z = planeZ - Math.random() * 82 + 12;
                }
                if (d.z > planeZ + 14) {
                    d.z = planeZ - 72 - Math.random() * 14;
                } else if (d.z < planeZ - 82) {
                    d.z = planeZ - Math.random() * 82 + 12;
                }

                const i6 = i * 6;
                rArr[i6] = d.x;
                rArr[i6 + 1] = d.y;
                rArr[i6 + 2] = d.z;
                rArr[i6 + 3] = d.x;
                rArr[i6 + 4] = d.y - d.len * 1.28;
                rArr[i6 + 5] = d.z + d.len * 0.28;
            }
            rAttr.needsUpdate = true;
        }
    }

    // Collision Check: Corridor Walls/Lockers, Ceiling & Obstacles ONLY (floor is cushioned!)
    checkCollisions(pos, radius = 0.28) {
        if (pos.x < -CORRIDOR_HALF_W + radius + 0.14) {
            return { hit: true, type: 'wall', label: 'the rainy window wall' };
        }
        if (pos.y < 2.04 && pos.x < -CORRIDOR_HALF_W + 0.68 + radius) {
            return { hit: true, type: 'locker', label: 'the green school lockers' };
        }
        if (pos.x > CORRIDOR_HALF_W - radius - 0.14) {
            return { hit: true, type: 'wall', label: 'the classroom wall' };
        }
        if (pos.y > CORRIDOR_HEIGHT - radius - 0.14) {
            return { hit: true, type: 'ceiling', label: 'the acoustic ceiling tiles' };
        }

        for (const c of this.chunks) {
            if (Math.abs(pos.z - c.zCenter) > CHUNK_LENGTH * 0.7) continue;
            const localZ = pos.z - c.zCenter;
            for (const ob of c.obstacles) {
                if (
                    Math.abs(pos.x - ob.x) < ob.hx + radius &&
                    Math.abs(pos.y - ob.y) < ob.hy + radius &&
                    Math.abs(localZ - ob.z) < ob.hz + radius
                ) {
                    return { hit: true, type: ob.type, label: ob.label };
                }
            }
        }
        return { hit: false };
    }

    checkCollectibles(pos, onStar, onRing) {
        for (const c of this.chunks) {
            if (Math.abs(pos.z - c.zCenter) > CHUNK_LENGTH * 0.7) continue;
            const localZ = pos.z - c.zCenter;

            for (const s of c.stars) {
                if (s.collected) continue;
                const dx = pos.x - s.mesh.position.x;
                const dy = pos.y - s.mesh.position.y;
                const dz = localZ - s.mesh.position.z;
                if (dx * dx + dy * dy + dz * dz < 0.78 * 0.78) {
                    s.collected = true;
                    s.mesh.visible = false;
                    this._tmpCollectPos.set(s.mesh.position.x, s.mesh.position.y, c.zCenter + s.mesh.position.z);
                    onStar(this._tmpCollectPos);
                }
            }

            if (c.ring && !c.ring.passed) {
                const r = c.ring;
                if (Math.abs(localZ - r.rz) < 1.05) {
                    const dx = pos.x - r.rx;
                    const dy = pos.y - r.ry;
                    if (dx * dx + dy * dy < 1.38 * 1.38) {
                        r.passed = true;
                        r.mesh.visible = false;
                        this._tmpCollectPos.set(r.rx, r.ry, c.zCenter + r.rz);
                        onRing(r.isGold, this._tmpCollectPos);
                    }
                }
            }
        }
    }
}
