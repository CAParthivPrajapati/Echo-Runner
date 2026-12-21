/**
 * Player entity — Upgraded multi-layered cyberpunk craft with:
 * - Additive neon ribbon trail with hot white inner core
 * - Dual counter-rotating orbital gyro rings
 * - Swept armored dart hull with specular metallic shading
 * - Dual plasma thruster plumes & rotating star energy core
 * - Hexagonal energy shield barrier & spectral phase shift
 */

import { ARENA, GAMEPLAY, PALETTE } from './config.js';
import { clampToArena } from './collision.js';

export class Player {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = ARENA.width * 0.5;
        this.y = ARENA.height * 0.5;
        this.prevX = this.x;
        this.prevY = this.y;
        this.vx = 0;
        this.vy = 0;
        this.speed = 0;
        this.angle = -Math.PI / 2;
        this.radius = GAMEPLAY.playerRadius;
        this.hitboxRadius = GAMEPLAY.playerHitboxRadius;
        this.animState = 'idle';
        this.ringAngle = 0;
        this.pulsePhase = 0;
        this.trail = [];
        this.alive = true;
        this.invulnTimer = 0;
        this.shieldActive = false;
        this.phaseActive = false;
        this.slowActive = false;
        this.hitFlash = 0;
        this.grazeFlash = 0;
    }

    update(dt, inputVec, maxTrailLength = 20, reducedMotion = false) {
        this.prevX = this.x;
        this.prevY = this.y;

        if (!this.alive) {
            this.animState = 'collision';
            this.hitFlash = Math.max(0, this.hitFlash - dt * 2.5);
            return;
        }

        let ix = inputVec.x || 0;
        let iy = inputVec.y || 0;
        const mag = Math.hypot(ix, iy);
        if (mag > 1) {
            ix /= mag;
            iy /= mag;
        }

        const speed = GAMEPLAY.playerSpeed;
        this.vx = ix * speed;
        this.vy = iy * speed;
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        clampToArena(this, ARENA);

        const actualVx = dt > 1e-6 ? (this.x - this.prevX) / dt : 0;
        const actualVy = dt > 1e-6 ? (this.y - this.prevY) / dt : 0;
        this.speed = Math.hypot(actualVx, actualVy);

        if (mag > 0.05) {
            const targetAngle = Math.atan2(iy, ix);
            let diff = ((targetAngle - this.angle + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            this.angle += diff * Math.min(1, dt * 19);
        }

        if (this.speed > speed * 0.78) this.animState = 'fast';
        else if (this.speed > 18) this.animState = 'moving';
        else this.animState = 'idle';

        this.pulsePhase += dt * (this.animState === 'idle' ? 3.5 : 6.6);
        this.ringAngle += dt * (reducedMotion ? 0.6 : this.animState === 'idle' ? 1.3 : 2.8);
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
        this.hitFlash = Math.max(0, this.hitFlash - dt * 3.5);
        this.grazeFlash = Math.max(0, this.grazeFlash - dt * 3.2);

        if (this.speed > 10 || this.trail.length === 0) {
            this.trail.push({ x: this.x, y: this.y, angle: this.angle, alpha: 0.9 });
        } else if (this.trail.length > 0) {
            this.trail[this.trail.length - 1].alpha *= Math.pow(0.06, dt);
        }
        while (this.trail.length > maxTrailLength) this.trail.shift();
    }

    getRecordState() {
        return {
            x: this.x,
            y: this.y,
            vx: this.vx,
            vy: this.vy,
            angle: this.angle,
            speed: this.speed,
            animState: this.animState,
        };
    }

    render(ctx, options = {}) {
        const glowScale = options.glowScale ?? 1;
        const reducedMotion = Boolean(options.reducedMotion);
        const time = options.time ?? 0;

        if (!this.alive) return;

        const invulnAlpha = this.invulnTimer > 0 && !reducedMotion
            ? 0.55 + 0.45 * Math.sin(time * 36)
            : 1;
        const primary = this.phaseActive ? PALETTE.phase : PALETTE.player;

        ctx.save();

        // 1. Dual-layer additive plasma ribbon trail
        if (this.trail.length > 1) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 1; i < this.trail.length; i++) {
                const p0 = this.trail[i - 1];
                const p1 = this.trail[i];
                const frac = i / this.trail.length;
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.strokeStyle = primary;
                ctx.globalAlpha = frac * frac * 0.48 * invulnAlpha;
                ctx.lineWidth = Math.max(1.8, frac * 14);
                ctx.lineCap = 'round';
                ctx.stroke();

                // Hot white filament core inside trail
                ctx.strokeStyle = '#FFFFFF';
                ctx.globalAlpha = frac * frac * 0.3 * invulnAlpha;
                ctx.lineWidth = Math.max(0.8, frac * 4.2);
                ctx.stroke();
            }
            ctx.restore();
        }

        ctx.globalAlpha = (this.phaseActive ? 0.72 : 1.0) * invulnAlpha;
        ctx.translate(this.x, this.y);

        // 2. Contact ground shadow for 3D elevation feel
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 6, 15, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3. Additive ambient glow pool
        if (glowScale > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const pulse = 1 + 0.14 * Math.sin(this.pulsePhase);
            const haloR = (this.animState === 'fast' ? 48 : 38) * pulse;
            const rgb = this.phaseActive ? '232, 121, 249' : this.grazeFlash > 0.1 ? '255, 209, 102' : '0, 245, 212';
            const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, haloR);
            grad.addColorStop(0, `rgba(${rgb}, ${0.42 * glowScale})`);
            grad.addColorStop(0.45, `rgba(${rgb}, ${0.14 * glowScale})`);
            grad.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, haloR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 4. Dual counter-rotating orbital gyro rings
        ctx.save();
        ctx.rotate(this.ringAngle);
        ctx.strokeStyle = primary;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha *= 0.8;
        for (let i = 0; i < 3; i++) {
            const s = i * ((Math.PI * 2) / 3);
            ctx.beginPath();
            ctx.arc(0, 0, this.radius + 7.5, s, s + 1.0);
            ctx.stroke();
        }
        ctx.fillStyle = '#FFFFFF';
        for (let i = 0; i < 3; i++) {
            const a = i * ((Math.PI * 2) / 3) + 0.5;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * (this.radius + 7.5), Math.sin(a) * (this.radius + 7.5), 1.9, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        ctx.save();
        ctx.rotate(-this.ringAngle * 0.72);
        ctx.strokeStyle = this.phaseActive ? '#F5D0FE' : '#7DD3FC';
        ctx.globalAlpha *= 0.38;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 5. Graze flash ring
        if (this.grazeFlash > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = PALETTE.collectible;
            ctx.globalAlpha = this.grazeFlash * 0.9;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(0, 0, this.radius + 14 + (1 - this.grazeFlash) * 18, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 6. Hexagonal Shield barrier
        if (this.shieldActive) {
            ctx.save();
            ctx.rotate(-this.ringAngle * 0.5);
            const shieldR = this.radius + 16 + (reducedMotion ? 0 : Math.sin(time * 8) * 1.4);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = (i * Math.PI) / 3;
                const hx = Math.cos(a) * shieldR;
                const hy = Math.sin(a) * shieldR;
                if (i === 0) ctx.moveTo(hx, hy);
                else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fillStyle = 'rgba(0, 245, 212, 0.13)';
            ctx.fill();
            ctx.strokeStyle = PALETTE.shield;
            ctx.lineWidth = 2.2;
            if (glowScale > 0) {
                ctx.shadowColor = PALETTE.shield;
                ctx.shadowBlur = 14 * glowScale;
            }
            ctx.stroke();
            ctx.restore();
        }

        // 7. Armored Cyberpunk Swept-Wing Dart Hull
        ctx.save();
        ctx.rotate(this.angle);
        const stretch = this.animState === 'fast' ? 1.1 : this.animState === 'moving' ? 1.04 : 1.0;
        ctx.scale(stretch, 1 / Math.sqrt(stretch));

        // Dual rear plasma thruster plumes
        if (this.speed > 18) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const fLen = 9 + (this.animState === 'fast' ? 10 : 5) + (reducedMotion ? 0 : Math.sin(time * 48) * 3.5);
            for (const wy of [-4.5, 4.5]) {
                const fg = ctx.createLinearGradient(-8, wy, -8 - fLen, wy);
                fg.addColorStop(0, '#FFFFFF');
                fg.addColorStop(0.4, primary);
                fg.addColorStop(1, 'rgba(0, 245, 212, 0)');
                ctx.fillStyle = fg;
                ctx.beginPath();
                ctx.moveTo(-8, wy - 2.6);
                ctx.lineTo(-8 - fLen, wy);
                ctx.lineTo(-8, wy + 2.6);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }

        if (glowScale > 0) {
            ctx.shadowColor = primary;
            ctx.shadowBlur = (this.animState === 'fast' ? 22 : 16) * glowScale;
        }

        // Outer wing chassis
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(2, 9);
        ctx.lineTo(-4, 15.5);
        ctx.lineTo(-14, 11);
        ctx.lineTo(-9.5, 4.5);
        ctx.lineTo(-11.5, 0);
        ctx.lineTo(-9.5, -4.5);
        ctx.lineTo(-14, -11);
        ctx.lineTo(-4, -15.5);
        ctx.lineTo(2, -9);
        ctx.closePath();

        const hullGrad = ctx.createLinearGradient(-13, -12, 16, 10);
        if (this.phaseActive) {
            hullGrad.addColorStop(0, '#3B0764');
            hullGrad.addColorStop(0.45, '#A21CAF');
            hullGrad.addColorStop(0.85, '#E879F9');
            hullGrad.addColorStop(1, '#FFFFFF');
        } else {
            hullGrad.addColorStop(0, '#072A30');
            hullGrad.addColorStop(0.42, '#0A7A75');
            hullGrad.addColorStop(0.82, '#00F5D4');
            hullGrad.addColorStop(1, '#E6FFF9');
        }
        ctx.fillStyle = hullGrad;
        ctx.fill();
        ctx.strokeStyle = this.hitFlash > 0 ? PALETTE.danger : '#D9FFF9';
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Dark recessed cockpit & specular ridge
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(0, 5.2);
        ctx.lineTo(-6.5, 0);
        ctx.lineTo(0, -5.2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(4, 10, 20, 0.85)';
        ctx.fill();
        ctx.strokeStyle = primary;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Inner spinning star energy core
        ctx.save();
        ctx.rotate(this.ringAngle * 1.4);
        const cr = 3.6 + (reducedMotion ? 0 : Math.sin(this.pulsePhase) * 0.9);
        ctx.fillStyle = this.hitFlash > 0 ? PALETTE.danger : '#FFFFFF';
        if (glowScale > 0) {
            ctx.shadowColor = '#FFFFFF';
            ctx.shadowBlur = 10 * glowScale;
        }
        ctx.beginPath();
        ctx.moveTo(cr, 0);
        ctx.lineTo(0, cr * 0.65);
        ctx.lineTo(-cr, 0);
        ctx.lineTo(0, -cr * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Wingtip navigation beacons
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-4, 14, 1.4, 0, Math.PI * 2);
        ctx.arc(-4, -14, 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
        ctx.restore();
    }
}
