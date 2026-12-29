'use strict';

/* =====================================================================
   3. PROCEDURAL CANVAS TEXTURE FACTORY
   Generates stylized cartoon textures for paper, floor tiles,
   coffered ceiling, green lockers, room signs, walls, doors,
   notice boards, posters, clocks, chalkboards, rainy sky & glass.
===================================================================== */
class TextureFactory {
    constructor() {
        this.textures = [];
    }

    register(tex) {
        this.textures.push(tex);
        return tex;
    }

    createCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    createNotebookPaperTexture(boltColor = '#e32b73', boltStroke = '#6e1036') {
        const c = this.createCanvas(512, 512);
        const ctx = c.getContext('2d');

        // Warm stylized cream-yellow glider paper
        ctx.fillStyle = '#faf0bd';
        ctx.fillRect(0, 0, 512, 512);

        // Subtle craft-paper fiber & soft crease shading
        for (let i = 0; i < 1600; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 512;
            ctx.fillStyle = Math.random() > 0.5 ? 'rgba(180,152,92,0.08)' : 'rgba(255,254,235,0.22)';
            ctx.fillRect(x, y, 2 + Math.random() * 4, 1);
        }

        // Faint notebook ruling lines for nostalgic school feel
        ctx.strokeStyle = 'rgba(72, 146, 185, 0.22)';
        ctx.lineWidth = 1.5;
        for (let y = 36; y < 512; y += 30) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(512, y);
            ctx.stroke();
        }

        // Bold Magenta-Pink Lightning Bolt Wing Stripes (left & right symmetrical)
        const drawBolt = (cx, flip) => {
            ctx.save();
            ctx.translate(cx, 250);
            ctx.scale(flip, 1);
            ctx.fillStyle = boltColor;
            ctx.strokeStyle = boltStroke;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(-25, -150);
            ctx.lineTo(52, -32);
            ctx.lineTo(14, -22);
            ctx.lineTo(74, 138);
            ctx.lineTo(-42, 18);
            ctx.lineTo(-4, 8);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        };
        drawBolt(130, 1);
        drawBolt(382, -1);

        // Center spine fold shadow & crisp crease
        const grad = ctx.createLinearGradient(242, 0, 270, 0);
        grad.addColorStop(0, 'rgba(95, 76, 38, 0)');
        grad.addColorStop(0.5, 'rgba(95, 76, 38, 0.24)');
        grad.addColorStop(1, 'rgba(95, 76, 38, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(242, 0, 28, 512);

        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = 4;
        return this.register(tex);
    }

    createFloorTexture() {
        const c = this.createCanvas(512, 512);
        const ctx = c.getContext('2d');

        // Clean off-white center runner
        ctx.fillStyle = '#e7eff2';
        ctx.fillRect(0, 0, 512, 512);

        // Teal/aqua school hallway side border strips (left & right edges)
        const borderW = 78;
        ctx.fillStyle = '#6db8bd';
        ctx.fillRect(0, 0, borderW, 512);
        ctx.fillRect(512 - borderW, 0, borderW, 512);

        // Inner darker teal border trim lines
        ctx.fillStyle = '#539fa6';
        ctx.fillRect(borderW - 8, 0, 8, 512);
        ctx.fillRect(512 - borderW, 0, 8, 512);

        // Running-bond rectangular cartoon floor tiles with scattered blue/teal accent tiles
        const rowH = 32;
        const tileW = 64;
        const accents = ['#66a7db', '#7ec7c3', '#9fd5e0', '#5a94c9'];
        for (let row = 0; row < 512 / rowH; row++) {
            const y = row * rowH;
            const offset = (row % 2) * (tileW / 2);
            for (let col = -1; col <= 512 / tileW; col++) {
                const x = col * tileW + offset;
                const cx = x + tileW * 0.5;
                const inCenter = cx > borderW + 14 && cx < 512 - borderW - 14;
                if (inCenter) {
                    const hash = Math.abs(Math.sin(row * 17.3 + col * 31.7));
                    if (hash > 0.86) {
                        ctx.fillStyle = accents[Math.floor(hash * 23) % accents.length];
                        ctx.fillRect(x + 2, y + 2, tileW - 4, rowH - 4);
                    } else {
                        ctx.fillStyle = (row + col) % 2 === 0 ? '#eef5f7' : '#e3ecef';
                        ctx.fillRect(x + 2, y + 2, tileW - 4, rowH - 4);
                    }
                }
                // Clean subtle grout lines
                ctx.strokeStyle = 'rgba(72, 114, 128, 0.34)';
                ctx.lineWidth = 2;
                ctx.strokeRect(x, y, tileW, rowH);
            }
        }

        // Baked Ambient Occlusion shadows along both wall/locker bases
        const aoLeft = ctx.createLinearGradient(0, 0, 74, 0);
        aoLeft.addColorStop(0, 'rgba(32, 60, 70, 0.42)');
        aoLeft.addColorStop(1, 'rgba(32, 60, 70, 0)');
        ctx.fillStyle = aoLeft;
        ctx.fillRect(0, 0, 74, 512);

        const aoRight = ctx.createLinearGradient(512, 0, 438, 0);
        aoRight.addColorStop(0, 'rgba(32, 60, 70, 0.42)');
        aoRight.addColorStop(1, 'rgba(32, 60, 70, 0)');
        ctx.fillStyle = aoRight;
        ctx.fillRect(438, 0, 74, 512);

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, 2);
        tex.anisotropy = 4;
        return this.register(tex);
    }

    createCeilingTexture() {
        const c = this.createCanvas(512, 512);
        const ctx = c.getContext('2d');

        // Cool stylized aqua-blue acoustic coffered ceiling tiles
        ctx.fillStyle = '#7bb3c4';
        ctx.fillRect(0, 0, 512, 512);

        const cells = 4;
        const step = 512 / cells;
        for (let gx = 0; gx < cells; gx++) {
            for (let gy = 0; gy < cells; gy++) {
                const x = gx * step;
                const y = gy * step;

                // Outer metallic grid frame
                ctx.fillStyle = '#538a9c';
                ctx.fillRect(x, y, step, step);

                // Recessed beveled tile border
                ctx.fillStyle = '#6da7b8';
                ctx.fillRect(x + 5, y + 5, step - 10, step - 10);

                // Inner acoustic panel face with soft sky-blue highlight
                const pGrad = ctx.createRadialGradient(
                    x + step * 0.5, y + step * 0.5, 8,
                    x + step * 0.5, y + step * 0.5, step * 0.65
                );
                pGrad.addColorStop(0, '#c6e5ee');
                pGrad.addColorStop(0.7, '#9ecbd8');
                pGrad.addColorStop(1, '#7bb1c2');
                ctx.fillStyle = pGrad;
                ctx.fillRect(x + 12, y + 12, step - 24, step - 24);

                // Stylized acoustic stipple speckles
                for (let s = 0; s < 38; s++) {
                    ctx.fillStyle = s % 2 === 0 ? 'rgba(65, 118, 138, 0.22)' : 'rgba(235, 250, 255, 0.28)';
                    ctx.fillRect(
                        x + 15 + Math.random() * (step - 30),
                        y + 15 + Math.random() * (step - 30),
                        2.5,
                        2.5
                    );
                }

                // Hand-drawn crisp ink grid line
                ctx.strokeStyle = 'rgba(34, 66, 78, 0.65)';
                ctx.lineWidth = 3;
                ctx.strokeRect(x + 1.5, y + 1.5, step - 3, step - 3);
            }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1.5, 3);
        tex.anisotropy = 4;
        return this.register(tex);
    }

    createLockerTexture() {
        const c = this.createCanvas(512, 512);
        const ctx = c.getContext('2d');

        // Vibrant cartoon lime-green school lockers (4 locker doors per texture)
        const doors = 4;
        const w = 512 / doors;

        for (let i = 0; i < doors; i++) {
            const x = i * w;
            const grad = ctx.createLinearGradient(x, 0, x + w, 0);
            grad.addColorStop(0, '#6bb833');
            grad.addColorStop(0.25, '#86cf42');
            grad.addColorStop(0.85, '#78c437');
            grad.addColorStop(1, '#589e25');
            ctx.fillStyle = grad;
            ctx.fillRect(x, 0, w, 512);

            // Recessed door inner panel border
            ctx.strokeStyle = '#3d6e19';
            ctx.lineWidth = 4;
            ctx.strokeRect(x + 7, 10, w - 14, 492);

            // Top highlight line
            ctx.strokeStyle = 'rgba(215, 252, 158, 0.45)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(x + 11, 16);
            ctx.lineTo(x + w - 11, 16);
            ctx.stroke();

            // Upper & lower horizontal air vent louvers
            const drawVents = (startY, count) => {
                for (let v = 0; v < count; v++) {
                    const vy = startY + v * 15;
                    ctx.fillStyle = '#315914';
                    ctx.fillRect(x + 22, vy, w - 44, 7);
                    ctx.fillStyle = '#9fe05c';
                    ctx.fillRect(x + 22, vy + 7, w - 44, 2.5);
                }
            };
            drawVents(44, 5);
            drawVents(410, 4);

            // Silver number tag plate
            ctx.fillStyle = '#dce7eb';
            ctx.fillRect(x + w * 0.5 - 16, 134, 32, 16);
            ctx.strokeStyle = '#2c4218';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + w * 0.5 - 16, 134, 32, 16);

            // Recessed metallic handle & lock dial on right side of door
            ctx.fillStyle = '#477a1f';
            ctx.fillRect(x + w - 34, 212, 20, 62);
            ctx.fillStyle = '#cedbe0';
            ctx.fillRect(x + w - 29, 224, 10, 38);
            ctx.strokeStyle = '#253813';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(x + w - 29, 224, 10, 38);

            // Crisp dark ink divider between locker doors
            ctx.strokeStyle = '#243a12';
            ctx.lineWidth = 5;
            ctx.strokeRect(x + 1, 1, w - 2, 510);
        }

        // Soft bottom AO shadow
        const aoBot = ctx.createLinearGradient(0, 455, 0, 512);
        aoBot.addColorStop(0, 'rgba(22, 42, 10, 0)');
        aoBot.addColorStop(1, 'rgba(22, 42, 10, 0.42)');
        ctx.fillStyle = aoBot;
        ctx.fillRect(0, 455, 512, 57);

        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = 4;
        return this.register(tex);
    }

    createRoomSignTexture(roomLabel = 'RM 104') {
        const c = this.createCanvas(256, 80);
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#2f8a57';
        ctx.fillRect(0, 0, 256, 80);
        ctx.strokeStyle = '#1d3629';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, 248, 72);

        ctx.fillStyle = '#f8f5d6';
        ctx.font = 'bold 42px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(roomLabel, 128, 42);

        return this.register(new THREE.CanvasTexture(c));
    }

    createWallTexture() {
        const c = this.createCanvas(512, 512);
        const ctx = c.getContext('2d');

        // Crisp stylized mint-cream school corridor plaster
        const wallGrad = ctx.createLinearGradient(0, 0, 0, 512);
        wallGrad.addColorStop(0, '#c6e5dd');
        wallGrad.addColorStop(0.14, '#dcf2eb');
        wallGrad.addColorStop(0.75, '#d2ebe3');
        wallGrad.addColorStop(1, '#98c7be');
        ctx.fillStyle = wallGrad;
        ctx.fillRect(0, 0, 512, 512);

        // Clean vertical aqua pilaster stripes for stylized cartoon depth
        ctx.fillStyle = '#7fc7b8';
        ctx.fillRect(0, 0, 26, 512);
        ctx.fillRect(244, 0, 24, 512);

        // Soft painted ceiling crown & lower wainscot trim band
        ctx.fillStyle = '#6db0a5';
        ctx.fillRect(0, 0, 512, 18);

        // Soft cool shadow band along lower wall behind lockers/furniture
        ctx.fillStyle = 'rgba(72, 118, 120, 0.22)';
        ctx.fillRect(0, 322, 512, 22);

        // Baseboard molding
        ctx.fillStyle = '#578f8c';
        ctx.fillRect(0, 482, 512, 30);
        ctx.strokeStyle = '#2b4d4c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 482);
        ctx.lineTo(512, 482);
        ctx.stroke();

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.repeat.set(2, 1);
        tex.anisotropy = 4;
        return this.register(tex);
    }

    createDoorTexture(roomLabel = '101') {
        const c = this.createCanvas(256, 512);
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#9c6235';
        ctx.fillRect(0, 0, 256, 512);

        ctx.strokeStyle = 'rgba(65, 36, 15, 0.25)';
        ctx.lineWidth = 2;
        for (let x = 8; x < 256; x += 10) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.bezierCurveTo(x + 4, 170, x - 4, 340, x + 2, 512);
            ctx.stroke();
        }

        ctx.strokeStyle = '#26201c';
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, 248, 504);

        // Upper frosted classroom window
        ctx.fillStyle = '#a8c2cf';
        ctx.fillRect(36, 40, 184, 175);
        ctx.strokeStyle = '#4a2912';
        ctx.lineWidth = 8;
        ctx.strokeRect(36, 40, 184, 175);

        ctx.strokeStyle = 'rgba(230,242,250,0.45)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(56, 175); ctx.lineTo(135, 62); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(100, 190); ctx.lineTo(175, 86); ctx.stroke();

        // Lower wood panel
        ctx.fillStyle = '#8b552b';
        ctx.fillRect(38, 285, 180, 185);
        ctx.strokeStyle = '#4a2912';
        ctx.lineWidth = 4;
        ctx.strokeRect(38, 285, 180, 185);

        // Room number plaque
        ctx.fillStyle = '#efe7d2';
        ctx.fillRect(76, 228, 104, 40);
        ctx.strokeStyle = '#26201c';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(76, 228, 104, 40);

        ctx.fillStyle = '#26201c';
        ctx.font = 'bold 26px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(roomLabel, 128, 249);

        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = 4;
        return this.register(tex);
    }

    createNoticeBoardTexture() {
        const c = this.createCanvas(512, 320);
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#8a552c';
        ctx.fillRect(0, 0, 512, 320);
        ctx.fillStyle = '#b98552';
        ctx.fillRect(18, 18, 476, 284);

        for (let i = 0; i < 600; i++) {
            ctx.fillStyle = Math.random() > 0.5 ? 'rgba(95,58,24,0.22)' : 'rgba(225,195,152,0.22)';
            ctx.fillRect(20 + Math.random() * 470, 20 + Math.random() * 280, 3, 3);
        }

        ctx.fillStyle = '#c8483c';
        ctx.fillRect(130, 28, 252, 36);
        ctx.strokeStyle = '#26201c';
        ctx.lineWidth = 3;
        ctx.strokeRect(130, 28, 252, 36);
        ctx.fillStyle = '#f8f2e4';
        ctx.font = 'bold 21px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SCHOOL NOTICES', 256, 53);

        const notes = [
            { x: 38, y: 80, w: 120, h: 145, color: '#efe2a4', rot: -0.05, title: 'RAINY DAY' },
            { x: 185, y: 85, w: 138, h: 155, color: '#c4e2d2', rot: 0.03, title: 'SCIENCE FAIR' },
            { x: 348, y: 82, w: 125, h: 135, color: '#ecc8c5', rot: -0.04, title: 'ART CLUB' },
            { x: 96, y: 215, w: 110, h: 72, color: '#c8dce8', rot: 0.04, title: 'QUIZ!' },
            { x: 270, y: 222, w: 130, h: 66, color: '#efe7d2', rot: -0.02, title: 'PAPER DERBY' }
        ];

        notes.forEach((n, idx) => {
            ctx.save();
            ctx.translate(n.x + n.w / 2, n.y + n.h / 2);
            ctx.rotate(n.rot);
            ctx.fillStyle = n.color;
            ctx.fillRect(-n.w / 2, -n.h / 2, n.w, n.h);
            ctx.strokeStyle = '#26201c';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(-n.w / 2, -n.h / 2, n.w, n.h);

            ctx.fillStyle = '#26201c';
            ctx.font = 'bold 14px Fredoka, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(n.title, 0, -n.h / 2 + 24);

            ctx.strokeStyle = 'rgba(40,34,30,0.4)';
            ctx.lineWidth = 2;
            for (let ly = -n.h / 2 + 40; ly < n.h / 2 - 14; ly += 14) {
                ctx.beginPath();
                ctx.moveTo(-n.w / 2 + 14, ly);
                ctx.lineTo(n.w / 2 - 16, ly);
                ctx.stroke();
            }

            const pins = ['#d44d41', '#3b7ea1', '#2f7d57', '#e6ad35'];
            ctx.fillStyle = pins[idx % pins.length];
            ctx.beginPath();
            ctx.arc(0, -n.h / 2 + 8, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#26201c';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
        });

        ctx.strokeStyle = '#26201c';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, 504, 312);

        return this.register(new THREE.CanvasTexture(c));
    }

    createPosterTexture(variant = 0) {
        const c = this.createCanvas(256, 340);
        const ctx = c.getContext('2d');

        ctx.fillStyle = variant === 0 ? '#1f3654' : (variant === 1 ? '#ebe1c8' : '#d2e4d8');
        ctx.fillRect(0, 0, 256, 340);

        ctx.strokeStyle = '#26201c';
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, 244, 328);

        if (variant === 0) {
            ctx.fillStyle = '#e8c45e';
            ctx.font = 'bold 22px Fredoka, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('WATER CYCLE', 128, 42);

            // Rain clouds & ocean waves
            ctx.fillStyle = '#8ba6bd';
            ctx.beginPath();
            ctx.arc(98, 108, 28, 0, Math.PI * 2);
            ctx.arc(132, 98, 34, 0, Math.PI * 2);
            ctx.arc(166, 110, 26, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#99c9e8';
            ctx.lineWidth = 4;
            for (let rx = 86; rx <= 170; rx += 20) {
                ctx.beginPath();
                ctx.moveTo(rx, 148);
                ctx.lineTo(rx - 8, 198);
                ctx.stroke();
            }

            ctx.fillStyle = '#3b7ea1';
            ctx.fillRect(22, 235, 212, 78);
            ctx.fillStyle = '#f8f2e4';
            ctx.font = 'bold 16px Fredoka, sans-serif';
            ctx.fillText('MONSOON SCIENCE', 128, 282);
        } else if (variant === 1) {
            ctx.fillStyle = '#3b7ea1';
            ctx.font = 'bold 22px Fredoka, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('AERODYNAMICS', 128, 44);

            ctx.strokeStyle = '#26201c';
            ctx.lineWidth = 3;
            ctx.fillStyle = '#f8f2e4';
            ctx.beginPath();
            ctx.moveTo(42, 185); ctx.lineTo(212, 130); ctx.lineTo(158, 222); ctx.closePath();
            ctx.fill(); ctx.stroke();

            ctx.strokeStyle = '#d44d41';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(128, 155); ctx.lineTo(128, 86); ctx.stroke();
            ctx.fillStyle = '#d44d41';
            ctx.font = 'bold 16px Fredoka, sans-serif';
            ctx.fillText('LIFT ↑', 128, 78);

            ctx.fillStyle = '#2f7d57';
            ctx.fillText('GLIDE SMART!', 128, 285);
        } else {
            ctx.fillStyle = '#2f7d57';
            ctx.font = 'bold 22px Fredoka, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('DREAM & SOAR', 128, 44);

            ctx.fillStyle = '#7d4d2c';
            ctx.fillRect(114, 190, 28, 95);
            ctx.fillStyle = '#409e6c';
            ctx.beginPath(); ctx.arc(128, 165, 58, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#26201c';
            ctx.lineWidth = 3;
            ctx.stroke();

            // Rain Cloud & Drops (no sun)
            ctx.fillStyle = '#7490a6';
            ctx.beginPath();
            ctx.arc(178, 86, 16, 0, Math.PI * 2);
            ctx.arc(196, 80, 20, 0, Math.PI * 2);
            ctx.arc(214, 88, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#3b7ea1';
            ctx.lineWidth = 3;
            for (let rx = 176; rx <= 212; rx += 12) {
                ctx.beginPath();
                ctx.moveTo(rx, 104);
                ctx.lineTo(rx - 4, 118);
                ctx.stroke();
            }
        }

        return this.register(new THREE.CanvasTexture(c));
    }

    createClockTexture() {
        const c = this.createCanvas(256, 256);
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#efe7d2';
        ctx.beginPath(); ctx.arc(128, 128, 120, 0, Math.PI * 2); ctx.fill();

        ctx.strokeStyle = '#26201c';
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(128, 128, 118, 0, Math.PI * 2); ctx.stroke();

        ctx.fillStyle = '#26201c';
        ctx.font = 'bold 22px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let h = 1; h <= 12; h++) {
            const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
            const rx = 128 + Math.cos(ang) * 88;
            const ry = 128 + Math.sin(ang) * 88;
            ctx.fillText(String(h), rx, ry);
        }

        ctx.strokeStyle = '#26201c';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(182, 134); ctx.stroke();
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128, 58); ctx.stroke();

        ctx.fillStyle = '#d44d41';
        ctx.beginPath(); ctx.arc(128, 128, 8, 0, Math.PI * 2); ctx.fill();

        return this.register(new THREE.CanvasTexture(c));
    }

    createChalkboardTexture() {
        const c = this.createCanvas(512, 256);
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#224a37';
        ctx.fillRect(0, 0, 512, 256);

        for (let i = 0; i < 24; i++) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
            ctx.beginPath();
            ctx.arc(Math.random() * 512, Math.random() * 256, 20 + Math.random() * 40, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.strokeStyle = '#7d4d2c';
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, 498, 242);

        ctx.fillStyle = 'rgba(246, 242, 230, 0.84)';
        ctx.font = 'bold 28px Patrick Hand, cursive';
        ctx.fillText('Monsoon Science: Wind & Lift', 36, 72);
        ctx.font = '24px Patrick Hand, cursive';
        ctx.fillText('1. Fold sharp wings', 44, 122);
        ctx.fillText('2. Dodge ceiling fans!', 44, 162);

        return this.register(new THREE.CanvasTexture(c));
    }

    // Overcast rainy monsoon sky & wet treetops outside corridor windows (no sun)
    createWindowSkyTexture() {
        const c = this.createCanvas(512, 256);
        const ctx = c.getContext('2d');

        // Layered slate-blue overcast monsoon sky gradient
        const sky = ctx.createLinearGradient(0, 0, 0, 256);
        sky.addColorStop(0.0, '#445d73');
        sky.addColorStop(0.45, '#648096');
        sky.addColorStop(0.78, '#89a3b5');
        sky.addColorStop(1.0, '#546e66');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 512, 256);

        // Soft moody rain clouds
        const clouds = [
            { x: 75, y: 60, r: 52, col: '#526a7e' },
            { x: 140, y: 48, r: 62, col: '#4a6277' },
            { x: 220, y: 68, r: 48, col: '#5e788d' },
            { x: 330, y: 52, r: 66, col: '#455c70' },
            { x: 425, y: 66, r: 56, col: '#546d82' }
        ];
        clouds.forEach(cl => {
            ctx.fillStyle = cl.col;
            ctx.beginPath();
            ctx.arc(cl.x, cl.y, cl.r, 0, Math.PI * 2);
            ctx.fill();
        });

        // Faint distant monsoon rain curtains
        ctx.strokeStyle = 'rgba(205, 226, 242, 0.24)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 65; i++) {
            const rx = Math.random() * 512;
            const ry = Math.random() * 190;
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx - 10, ry + 36);
            ctx.stroke();
        }

        // Lush rain-drenched school courtyard treetops along the bottom
        for (let t = 0; t < 16; t++) {
            const tx = t * 38 - 10;
            const ty = 198 + Math.sin(t * 1.7) * 14;
            ctx.fillStyle = t % 2 === 0 ? '#2f5c4a' : '#3a6f59';
            ctx.beginPath();
            ctx.arc(tx, ty, 34 + (t % 3) * 8, 0, Math.PI * 2);
            ctx.fill();
        }

        return this.register(new THREE.CanvasTexture(c));
    }

    // Pure smooth gradient sky textures for the continuous 3D exterior backdrop
    // (trees, clouds, and sun are real 3D objects outside the corridor windows)
    createWindowSkyDayTexture() {
        const c = this.createCanvas(64, 256);
        const ctx = c.getContext('2d');
        const sky = ctx.createLinearGradient(0, 0, 0, 256);
        sky.addColorStop(0.0, '#3c8cd4');
        sky.addColorStop(0.45, '#7cbde8');
        sky.addColorStop(0.78, '#c2e1f5');
        sky.addColorStop(1.0, '#e0eff7');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 64, 256);
        return this.register(new THREE.CanvasTexture(c));
    }

    createWindowSkyGoldenTexture() {
        const c = this.createCanvas(64, 256);
        const ctx = c.getContext('2d');
        const sky = ctx.createLinearGradient(0, 0, 0, 256);
        sky.addColorStop(0.0, '#5a4970');
        sky.addColorStop(0.32, '#a86762');
        sky.addColorStop(0.64, '#de9354');
        sky.addColorStop(0.88, '#f0be7a');
        sky.addColorStop(1.0, '#e0a268');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 64, 256);
        return this.register(new THREE.CanvasTexture(c));
    }

    // Clean sunlit glass pane with soft diagonal sheen (Day & Golden Hour)
    createCleanGlassTexture() {
        const c = this.createCanvas(512, 256);
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 512, 256);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(0, 0, 512, 256);

        ctx.fillStyle = 'rgba(255, 252, 232, 0.22)';
        ctx.beginPath();
        ctx.moveTo(60, 0); ctx.lineTo(135, 0); ctx.lineTo(45, 256); ctx.lineTo(-10, 256);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = 'rgba(255, 252, 232, 0.14)';
        ctx.beginPath();
        ctx.moveTo(310, 0); ctx.lineTo(360, 0); ctx.lineTo(270, 256); ctx.lineTo(220, 256);
        ctx.closePath(); ctx.fill();

        return this.register(new THREE.CanvasTexture(c));
    }

    // Soft feathered diagonal window reflection patch for the tiled corridor floor
    createFloorReflectTexture() {
        const c = this.createCanvas(256, 256);
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 256, 256);

        const g = ctx.createLinearGradient(0, 0, 256, 0);
        g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
        g.addColorStop(0.14, 'rgba(255,255,255,0.88)');
        g.addColorStop(0.68, 'rgba(255,255,255,0.62)');
        g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(10, 14, 236, 228);

        // Mullion bar shadow gap inside the window reflection
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,0.85)';
        ctx.fillRect(10, 120, 236, 16);

        return this.register(new THREE.CanvasTexture(c));
    }

    // Soft radial bloom halo sprite for Golden Hour glow & lamps
    createSunBloomTexture() {
        const c = this.createCanvas(256, 256);
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
        g.addColorStop(0.0, 'rgba(255, 250, 230, 0.85)');
        g.addColorStop(0.35, 'rgba(255, 225, 160, 0.36)');
        g.addColorStop(0.7, 'rgba(255, 195, 115, 0.10)');
        g.addColorStop(1.0, 'rgba(255, 195, 115, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
        return this.register(new THREE.CanvasTexture(c));
    }

    // Raindrop-streaked translucent corridor window glass
    createRainGlassTexture() {
        const c = this.createCanvas(512, 256);
        const ctx = c.getContext('2d');

        ctx.fillStyle = 'rgba(130, 165, 188, 0.22)';
        ctx.fillRect(0, 0, 512, 256);

        // Diagonal wind-blown rain streaks
        for (let i = 0; i < 55; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 256;
            const len = 18 + Math.random() * 44;
            ctx.strokeStyle = 'rgba(222, 242, 255, 0.42)';
            ctx.lineWidth = 1 + Math.random() * 1.5;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - len * 0.22, y + len);
            ctx.stroke();
        }

        // Clinging water droplets on glass
        for (let d = 0; d < 95; d++) {
            const dx = Math.random() * 512;
            const dy = Math.random() * 256;
            const dr = 1.5 + Math.random() * 3.0;
            ctx.fillStyle = 'rgba(235, 248, 255, 0.55)';
            ctx.beginPath();
            ctx.ellipse(dx, dy, dr * 0.72, dr * 1.15, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        return this.register(new THREE.CanvasTexture(c));
    }

    // Soft feathered wingtip airflow texture for both sides of the paper rocket
    createAirflowRibbonTexture() {
        const c = this.createCanvas(256, 64);
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 256, 64);

        // Horizontal fade: quick crisp start near wingtip, smooth long feather fade behind
        const horiz = ctx.createLinearGradient(0, 0, 256, 0);
        horiz.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
        horiz.addColorStop(0.06, 'rgba(240, 252, 255, 0.95)');
        horiz.addColorStop(0.32, 'rgba(210, 244, 255, 0.72)');
        horiz.addColorStop(0.68, 'rgba(195, 238, 255, 0.30)');
        horiz.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

        // Soft feathered cloud ribbon body
        const vert = ctx.createLinearGradient(0, 0, 0, 64);
        vert.addColorStop(0.0, 'rgba(255,255,255,0)');
        vert.addColorStop(0.28, 'rgba(255,255,255,0.45)');
        vert.addColorStop(0.5, 'rgba(255,255,255,0.95)');
        vert.addColorStop(0.72, 'rgba(255,255,255,0.45)');
        vert.addColorStop(1.0, 'rgba(255,255,255,0)');

        ctx.fillStyle = vert;
        ctx.fillRect(0, 0, 256, 64);

        // Apply horizontal alpha mask using destination-in
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = horiz;
        ctx.fillRect(0, 0, 256, 64);

        // Crisp silky feather air-streak fibers along the ribbon
        ctx.globalCompositeOperation = 'source-atop';
        const streaks = [
            { y: 18, w: 2.2, alpha: 0.65 },
            { y: 26, w: 3.0, alpha: 0.92 },
            { y: 34, w: 3.4, alpha: 1.0 },
            { y: 42, w: 2.4, alpha: 0.85 },
            { y: 48, w: 1.6, alpha: 0.55 }
        ];
        streaks.forEach((s, idx) => {
            ctx.strokeStyle = `rgba(255, 255, 255, ${s.alpha})`;
            ctx.lineWidth = s.w;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(4, s.y);
            ctx.quadraticCurveTo(100, s.y + (idx % 2 === 0 ? -4 : 4), 248, s.y + (idx - 2) * 2.5);
            ctx.stroke();
        });

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        return this.register(tex);
    }

    disposeAll() {
        this.textures.forEach(t => t.dispose());
        this.textures = [];
    }
}
