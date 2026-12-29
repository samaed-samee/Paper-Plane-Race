'use strict';

/* =====================================================================
   4. PAPER AIRPLANE 3D MODEL & FOLDING / HAND-LAUNCH SEQUENCE
===================================================================== */
function buildPaperPlaneMesh(paperTex) {
    const group = new THREE.Group();

    // Wide stylized swept-wing cartoon glider with gentle arched dihedral
    const geo = new THREE.BufferGeometry();
    const vertices = new Float32Array([
        // Left inner wing
        0.0,   0.04, -0.58,   -0.46,  0.075,  0.14,   -0.06,  0.03,  0.34,
        // Left outer wing tip sweep
        0.0,   0.04, -0.58,   -0.88, -0.02,   0.32,   -0.46,  0.075, 0.14,
        // Left wing trailing fill
       -0.46,  0.075, 0.14,   -0.88, -0.02,   0.32,   -0.38,  0.055, 0.28,
       -0.06,  0.03,  0.34,   -0.46,  0.075,  0.14,   -0.38,  0.055, 0.28,

        // Right inner wing
        0.0,   0.04, -0.58,    0.06,  0.03,   0.34,    0.46,  0.075, 0.14,
        // Right outer wing tip sweep
        0.0,   0.04, -0.58,    0.46,  0.075,  0.14,    0.88, -0.02,  0.32,
        // Right wing trailing fill
        0.46,  0.075, 0.14,    0.38,  0.055,  0.28,    0.88, -0.02,  0.32,
        0.06,  0.03,  0.34,    0.38,  0.055,  0.28,    0.46,  0.075, 0.14,

        // Left deep keel fold
        0.0,   0.04, -0.58,   -0.06,  0.03,   0.34,    0.0,  -0.16,  0.30,
        // Right deep keel fold
        0.0,   0.04, -0.58,    0.0,  -0.16,   0.30,    0.06,  0.03,  0.34
    ]);

    const uvs = new Float32Array([
        0.50, 0.98,   0.25, 0.32,   0.46, 0.12,
        0.50, 0.98,   0.03, 0.16,   0.25, 0.32,
        0.25, 0.32,   0.03, 0.16,   0.28, 0.18,
        0.46, 0.12,   0.25, 0.32,   0.28, 0.18,

        0.50, 0.98,   0.54, 0.12,   0.75, 0.32,
        0.50, 0.98,   0.75, 0.32,   0.97, 0.16,
        0.75, 0.32,   0.72, 0.18,   0.97, 0.16,
        0.54, 0.12,   0.72, 0.18,   0.75, 0.32,

        0.50, 0.98,   0.46, 0.12,   0.50, 0.15,
        0.50, 0.98,   0.50, 0.15,   0.54, 0.12
    ]);

    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
        map: paperTex,
        color: 0xffffff,
        roughness: 0.65,
        metalness: 0.02,
        side: THREE.DoubleSide
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Bold hand-drawn cartoon ink edges & center crease lines
    const creasePts = [
        new THREE.Vector3(0, 0.042, -0.58), new THREE.Vector3(0, -0.162, 0.30),
        new THREE.Vector3(0, 0.044, -0.58), new THREE.Vector3(-0.06, 0.032, 0.34),
        new THREE.Vector3(0, 0.044, -0.58), new THREE.Vector3(0.06, 0.032, 0.34),
        new THREE.Vector3(0, 0.042, -0.58), new THREE.Vector3(-0.46, 0.077, 0.14),
        new THREE.Vector3(-0.46, 0.077, 0.14), new THREE.Vector3(-0.88, -0.018, 0.32),
        new THREE.Vector3(-0.88, -0.018, 0.32), new THREE.Vector3(-0.38, 0.057, 0.28),
        new THREE.Vector3(-0.38, 0.057, 0.28), new THREE.Vector3(-0.06, 0.032, 0.34),
        new THREE.Vector3(0, 0.042, -0.58), new THREE.Vector3(0.46, 0.077, 0.14),
        new THREE.Vector3(0.46, 0.077, 0.14), new THREE.Vector3(0.88, -0.018, 0.32),
        new THREE.Vector3(0.88, -0.018, 0.32), new THREE.Vector3(0.38, 0.057, 0.28),
        new THREE.Vector3(0.38, 0.057, 0.28), new THREE.Vector3(0.06, 0.032, 0.34)
    ];
    const creaseGeo = new THREE.BufferGeometry().setFromPoints(creasePts);
    const creaseMat = new THREE.LineBasicMaterial({ color: 0x3b2a1e, transparent: true, opacity: 0.85 });
    group.add(new THREE.LineSegments(creaseGeo, creaseMat));

    return group;
}

// Animated 5-step paper folding & stylized 3D launching hand
class FoldingSequence {
    constructor(scene, paperTex, audio) {
        this.scene = scene;
        this.paperTex = paperTex;
        this.audio = audio;

        this.root = new THREE.Group();
        this.root.position.set(0, 2.05, 0.35);
        this.root.visible = false;
        this.scene.add(this.root);

        this.step = 0;
        this.stepTime = 0;
        this.stepDurations = [0.75, 0.85, 0.85, 0.8, 0.85];
        this.stepLabels = [
            '1. Holding crisp notebook paper...',
            '2. Creasing the center fold...',
            '3. Folding sharp nose corners...',
            '4. Pressing the sleek dart body...',
            '5. Spreading the glider wings!'
        ];
        this.active = false;
        this.readyToLaunch = false;
        this.pullAmount = 0;
        this.aimYaw = 0;
        this.aimPitch = 0;

        this.buildRig();
    }

    buildRig() {
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfb28b, roughness: 0.75 });
        const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.8 });
        const cuffMat = new THREE.MeshStandardMaterial({ color: 0xede5d2, roughness: 0.7 });

        // Stylized Right Throwing Hand (holds plane during launch)
        this.rightHand = new THREE.Group();
        const palm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.24), skinMat);
        addInkOutline(palm, 0x3b2c20, 0.45);
        this.rightHand.add(palm);

        // Thumb & Index fingers pinching keel
        const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.16), skinMat);
        thumb.position.set(-0.08, 0.05, -0.08);
        thumb.rotation.y = 0.25;
        addInkOutline(thumb, 0x3b2c20, 0.4);
        this.rightHand.add(thumb);

        for (let f = 0; f < 3; f++) {
            const finger = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.17 - f * 0.015), skinMat);
            finger.position.set(0.065, 0.045 - f * 0.036, -0.1);
            addInkOutline(finger, 0x3b2c20, 0.4);
            this.rightHand.add(finger);
        }

        // School uniform wrist & sleeve
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.08, 12), cuffMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.set(0, -0.02, 0.16);
        this.rightHand.add(cuff);

        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.55, 12), sleeveMat);
        forearm.rotation.x = Math.PI / 2;
        forearm.position.set(0.03, -0.06, 0.46);
        this.rightHand.add(forearm);

        this.rightHand.position.set(0.24, -0.22, 0.22);
        this.root.add(this.rightHand);

        // Stylized Left Helper Hand (assists during folding, lowers before throw)
        this.leftHand = new THREE.Group();
        const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.22), skinMat);
        addInkOutline(lPalm, 0x3b2c20, 0.45);
        this.leftHand.add(lPalm);
        const lCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.08, 12), cuffMat);
        lCuff.rotation.x = Math.PI / 2;
        lCuff.position.set(0, -0.02, 0.15);
        this.leftHand.add(lCuff);
        const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.55, 12), sleeveMat);
        lArm.rotation.x = Math.PI / 2;
        lArm.position.set(-0.03, -0.06, 0.44);
        this.leftHand.add(lArm);
        this.leftHand.position.set(-0.28, -0.18, 0.16);
        this.root.add(this.leftHand);

        // Animated Folding Paper Sheet (4 hinged panels)
        this.sheetGroup = new THREE.Group();
        this.root.add(this.sheetGroup);

        const paperMat = new THREE.MeshStandardMaterial({
            map: this.paperTex,
            color: 0xf4eee0,
            roughness: 0.72,
            side: THREE.DoubleSide
        });

        // Left Half Pivot
        this.leftHalfPivot = new THREE.Group();
        this.sheetGroup.add(this.leftHalfPivot);
        const leftPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.88), paperMat);
        leftPanel.rotation.x = -Math.PI / 2;
        leftPanel.position.set(-0.19, 0, 0);
        addInkOutline(leftPanel, 0x2c241e, 0.55);
        this.leftHalfPivot.add(leftPanel);

        // Left Nose Triangle Flap
        const triLeftGeo = new THREE.BufferGeometry();
        triLeftGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
            0, 0, -0.44,   -0.38, 0, -0.44,   -0.38, 0, -0.06
        ]), 3));
        triLeftGeo.computeVertexNormals();
        this.leftNosePivot = new THREE.Group();
        this.leftNosePivot.position.set(0, 0.004, -0.06);
        const leftNoseMesh = new THREE.Mesh(triLeftGeo, paperMat);
        leftNoseMesh.position.set(0, 0, 0.06);
        addInkOutline(leftNoseMesh, 0x2c241e, 0.6);
        this.leftNosePivot.add(leftNoseMesh);
        this.leftHalfPivot.add(this.leftNosePivot);

        // Right Half Pivot
        this.rightHalfPivot = new THREE.Group();
        this.sheetGroup.add(this.rightHalfPivot);
        const rightPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.88), paperMat);
        rightPanel.rotation.x = -Math.PI / 2;
        rightPanel.position.set(0.19, 0, 0);
        addInkOutline(rightPanel, 0x2c241e, 0.55);
        this.rightHalfPivot.add(rightPanel);

        const triRightGeo = new THREE.BufferGeometry();
        triRightGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
            0, 0, -0.44,    0.38, 0, -0.06,    0.38, 0, -0.44
        ]), 3));
        triRightGeo.computeVertexNormals();
        this.rightNosePivot = new THREE.Group();
        this.rightNosePivot.position.set(0, 0.004, -0.06);
        const rightNoseMesh = new THREE.Mesh(triRightGeo, paperMat);
        rightNoseMesh.position.set(0, 0, 0.06);
        addInkOutline(rightNoseMesh, 0x2c241e, 0.6);
        this.rightNosePivot.add(rightNoseMesh);
        this.rightHalfPivot.add(this.rightNosePivot);

        // Final Folded Plane held by hand during Launch Ready
        this.heldPlane = buildPaperPlaneMesh(this.paperTex);
        this.heldPlane.visible = false;
        this.root.add(this.heldPlane);
    }

    start(onStepChange) {
        this.onStepChange = onStepChange;
        this.active = true;
        this.readyToLaunch = false;
        this.step = 0;
        this.stepTime = 0;
        this.pullAmount = 0;
        this.aimYaw = 0;
        this.aimPitch = 0;

        this.root.visible = true;
        this.sheetGroup.visible = true;
        this.heldPlane.visible = false;
        this.leftHand.visible = true;

        this.leftHalfPivot.rotation.set(0, 0, 0);
        this.rightHalfPivot.rotation.set(0, 0, 0);
        this.leftNosePivot.rotation.set(0, 0, 0);
        this.rightNosePivot.rotation.set(0, 0, 0);
        this.sheetGroup.rotation.set(0.28, 0, 0);
        this.sheetGroup.scale.set(1, 1, 1);

        this.audio.playPaperFold(0);
        if (this.onStepChange) this.onStepChange(0, this.stepLabels[0]);
    }

    skipToLaunch() {
        this.root.visible = true;
        this.active = false;
        this.readyToLaunch = true;
        this.pullAmount = 0;
        this.aimYaw = 0;
        this.aimPitch = 0;
        this.sheetGroup.visible = false;
        this.heldPlane.visible = true;
        this.leftHand.visible = false;
        this.heldPlane.position.set(0, 0.08, -0.15);
        this.heldPlane.rotation.set(0.06, 0, 0);
        this.rightHand.position.set(0.04, -0.10, 0.04);
        this.rightHand.rotation.set(0.06, 0, 0);
    }

    hide() {
        this.root.visible = false;
        this.active = false;
        this.readyToLaunch = false;
    }

    update(dt, elapsed) {
        if (!this.root.visible) return false;

        if (this.active) {
            this.stepTime += dt;
            const dur = this.stepDurations[this.step];
            const t = smoothstep(this.stepTime / dur);

            // Subtle living breathing motion
            this.sheetGroup.position.y = Math.sin(elapsed * 3.2) * 0.018;

            if (this.step === 0) {
                this.sheetGroup.rotation.x = lerp(0.55, 0.25, t);
                this.leftHand.position.set(-0.34, -0.06, 0.08);
                this.rightHand.position.set(0.34, -0.06, 0.08);
            } else if (this.step === 1) {
                const foldAng = Math.sin(t * Math.PI) * 1.15 + 0.16 * t;
                this.leftHalfPivot.rotation.z = -foldAng;
                this.rightHalfPivot.rotation.z = foldAng;
                this.leftHand.position.set(lerp(-0.34, -0.16, Math.sin(t * Math.PI)), -0.02, 0.02);
                this.rightHand.position.set(lerp(0.34, 0.16, Math.sin(t * Math.PI)), -0.02, 0.02);
            } else if (this.step === 2) {
                this.leftHalfPivot.rotation.z = -0.16;
                this.rightHalfPivot.rotation.z = 0.16;
                this.leftNosePivot.rotation.z = -t * Math.PI * 0.92;
                this.rightNosePivot.rotation.z = t * Math.PI * 0.92;
                this.leftHand.position.set(-0.18, 0.03, lerp(0.05, -0.22, t));
                this.rightHand.position.set(0.18, 0.03, lerp(0.05, -0.22, t));
            } else if (this.step === 3) {
                this.leftHalfPivot.rotation.z = lerp(-0.16, -1.35, t);
                this.rightHalfPivot.rotation.z = lerp(0.16, 1.35, t);
                this.sheetGroup.rotation.x = lerp(0.25, 0.08, t);
                this.leftHand.position.set(lerp(-0.18, -0.08, t), -0.04, 0.0);
                this.rightHand.position.set(lerp(0.18, 0.08, t), -0.04, 0.0);
            } else if (this.step === 4) {
                if (t < 0.45) {
                    this.sheetGroup.scale.setScalar(lerp(1.0, 0.85, t / 0.45));
                    this.leftHalfPivot.rotation.z = lerp(-1.35, -0.22, t / 0.45);
                    this.rightHalfPivot.rotation.z = lerp(1.35, 0.22, t / 0.45);
                } else {
                    this.sheetGroup.visible = false;
                    this.heldPlane.visible = true;
                    const u = (t - 0.45) / 0.55;
                    this.heldPlane.position.set(0, lerp(0.02, 0.08, u), lerp(0.0, -0.15, u));
                    this.heldPlane.rotation.set(lerp(0.2, 0.06, u), 0, Math.sin(u * Math.PI) * 0.12);
                    this.leftHand.position.set(-0.28, lerp(-0.04, -0.75, u), 0.18);
                    this.rightHand.position.set(lerp(0.08, 0.04, u), lerp(-0.04, -0.10, u), lerp(0.0, 0.04, u));
                }
            }

            if (this.stepTime >= dur) {
                this.step++;
                this.stepTime = 0;
                if (this.step >= this.stepDurations.length) {
                    this.skipToLaunch();
                    return true;
                } else {
                    this.audio.playPaperFold(this.step);
                    if (this.onStepChange) this.onStepChange(this.step, this.stepLabels[this.step]);
                }
            }
        } else if (this.readyToLaunch) {
            const idleBob = Math.sin(elapsed * 2.8) * 0.015;
            const pullZ = this.pullAmount * 0.55;
            const pullY = -this.pullAmount * 0.08 + idleBob;

            this.heldPlane.position.set(
                this.aimYaw * 0.22,
                0.08 + pullY,
                -0.15 + pullZ
            );
            this.heldPlane.rotation.set(
                0.06 + this.aimPitch * 0.25 + this.pullAmount * 0.08,
                -this.aimYaw * 0.28,
                -this.aimYaw * 0.22
            );

            this.rightHand.position.set(
                0.04 + this.aimYaw * 0.22,
                -0.10 + pullY,
                0.04 + pullZ
            );
            this.rightHand.rotation.set(
                0.06 + this.aimPitch * 0.2,
                -this.aimYaw * 0.25,
                -this.aimYaw * 0.18
            );
        }
        return false;
    }
}
