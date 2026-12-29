'use strict';

/* =====================================================================
   6. RING AIR-PUSH FLIGHT AERODYNAMICS ENGINE
   The plane relies on flying through floating air-push rings to keep
   its forward airflow and lift. Missing rings drains air push, slows
   the glider, and causes it to sink naturally to the floor!
===================================================================== */
class FlightPhysics {
    constructor() {
        this.pos = new THREE.Vector3(0, 2.1, 0);
        this.vel = new THREE.Vector3(0, 0, -14);
        this.pitch = 0;
        this.yaw = 0;
        this.roll = 0;
        this.speed = 14;
        this.airPush = 1.0;
        this.boostTimer = 0;
        this.wind = new THREE.Vector3(0, 0, 0);
        this.targetWind = new THREE.Vector3(0, 0, 0);
        this.windTimer = 3.0;
        this.windLabel = 'Calm';
        this.difficulty = 'normal';
    }

    launch(power, aimYaw, aimPitch, difficulty) {
        this.difficulty = difficulty;
        const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;

        this.pos.set(aimYaw * 0.25, 2.12, -0.15);
        this.pitch = clamp(aimPitch * 0.24, -0.22, 0.28);
        this.yaw = clamp(-aimYaw * 0.26, -0.35, 0.35);
        this.roll = -this.yaw * 0.7;

        const sweetSpot = power >= 0.72 && power <= 0.90;
        this.airPush = sweetSpot ? 1.0 : clamp(0.72 + power * 0.24, 0.76, 0.96);
        this.speed = diff.cruiseSpeed + power * 1.2 + (sweetSpot ? 1.0 : 0);
        this.boostTimer = sweetSpot ? 1.0 : 0.35;

        this.vel.set(
            -Math.sin(this.yaw) * this.speed,
            Math.sin(this.pitch) * this.speed,
            -Math.cos(this.yaw) * Math.cos(this.pitch) * this.speed
        );

        this.wind.set(0, 0, 0);
        this.targetWind.set(0, 0, 0);
        this.windTimer = 3.5;
        this.windLabel = 'Calm';

        return sweetSpot;
    }

    applyRingBoost(isGold) {
        const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
        this.airPush = 1.0;
        // Gentle, buoyant air-push surge without rocket-like speed spikes
        this.speed = Math.min(diff.cruiseSpeed + 2.0, Math.max(this.speed, diff.cruiseSpeed) + (isGold ? 1.4 : 0.9));
        this.boostTimer = isGold ? 1.1 : 0.85;
        if (this.pitch < 0.06) {
            this.pitch = lerp(this.pitch, 0.10, 0.55);
        }
    }

    updateWind(dt) {
        const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
        this.windTimer -= dt;
        if (this.windTimer <= 0) {
            this.windTimer = 4.5 + Math.random() * 4.5;
            const mag = Math.random() * diff.windMax;
            const dir = Math.random() > 0.5 ? 1 : -1;
            this.targetWind.set(dir * mag, (Math.random() - 0.5) * 0.45, (Math.random() - 0.5) * 0.8);
        }
        this.wind.lerp(this.targetWind, clamp(dt * 0.85, 0, 1));

        const wx = this.wind.x;
        if (Math.abs(wx) < 0.45) this.windLabel = 'Calm';
        else if (wx > 0) this.windLabel = wx > 1.9 ? 'Strong Right →' : 'Right Drift →';
        else this.windLabel = wx < -1.9 ? '← Strong Left' : '← Left Drift';
    }

    step(dt, inputX, inputY) {
        const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
        this.updateWind(dt);

        // Air push decays continuously until refreshed by flying through a ring
        this.airPush = Math.max(0, this.airPush - diff.airDrain * dt);

        if (this.boostTimer > 0) {
            this.boostTimer -= dt;
        }

        // Airspeed drops smoothly as air push fades out, with a mild ring-push glide boost
        const energySpeed = lerp(diff.cruiseSpeed * 0.48, diff.cruiseSpeed, smoothstep(this.airPush / 0.65));
        const targetSpeed = this.boostTimer > 0 ? (diff.cruiseSpeed + 1.2) : energySpeed;
        this.speed = lerp(this.speed, targetSpeed, clamp(dt * 2.5, 0, 1));

        // Snappy, controllable steering for weaving around desks, fans & chalkboards
        const steerScale = lerp(0.65, 1.0, clamp(this.airPush * 2.5, 0, 1));
        const targetYaw = clamp(this.yaw - inputX * 2.15 * steerScale * dt, -0.62, 0.62);
        this.yaw = Math.abs(inputX) < 0.05 ? lerp(this.yaw, 0, clamp(dt * 2.5, 0, 1)) : targetYaw;

        const targetRoll = clamp(-inputX * 0.62 - this.yaw * 0.35, -0.78, 0.78);
        this.roll = lerp(this.roll, targetRoll, clamp(dt * 7.5, 0, 1));

        // Pitch authority requires air push; when out of air, nose droops naturally
        const pitchInput = inputY;
        const liftAuthority = clamp((this.airPush - 0.08) / 0.42, 0.12, 1.0);
        if (this.airPush <= 0.14) {
            // Stalling downward without air push
            this.pitch = lerp(this.pitch, -0.44, clamp(dt * 2.8, 0, 1));
        } else if (Math.abs(pitchInput) > 0.05) {
            const effectiveInput = pitchInput > 0 ? pitchInput * liftAuthority : pitchInput;
            this.pitch = clamp(this.pitch + effectiveInput * 1.55 * dt, -0.52, 0.48);
        } else {
            const neutralPitch = lerp(-0.18, 0.02, clamp(this.airPush * 1.6, 0, 1));
            this.pitch = lerp(this.pitch, neutralPitch, clamp(dt * 2.8, 0, 1));
        }

        // Gravity sink kicks in strongly once air push drops below 50%
        const sinkVel = this.airPush >= 0.52 ? 0 : Math.pow(1 - this.airPush / 0.52, 1.35) * 4.2;

        const cosP = Math.cos(this.pitch);
        this.vel.x = -Math.sin(this.yaw) * cosP * this.speed + this.wind.x * 0.48;
        this.vel.y = Math.sin(this.pitch) * this.speed + this.wind.y * 0.30 - sinkVel;
        this.vel.z = -Math.cos(this.yaw) * cosP * this.speed;

        if (this.vel.z > -4.2) {
            this.vel.z = -4.2;
        }

        this.pos.addScaledVector(this.vel, dt);

        // If air push is exhausted (or very low) and the plane reaches the floor, it falls & ends the run!
        if (this.pos.y <= 0.28 && this.airPush <= 0.24) {
            this.pos.y = 0.26;
            return { fell: true };
        }

        // Small floor cushion while you still have plenty of air push to pull back up
        const floorCushionY = 0.42;
        if (this.pos.y < floorCushionY) {
            this.pos.y = floorCushionY;
            if (this.pitch < 0) {
                this.pitch = lerp(this.pitch, 0.05, clamp(dt * 9, 0, 1));
            }
        }

        return { fell: false };
    }
}
