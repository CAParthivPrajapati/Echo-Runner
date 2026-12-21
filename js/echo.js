/**
 * Upgraded Echo phantom entities with corrupted VHS hologram aesthetic:
 * - Additive neon plasma trail
 * - RGB chromatic split silhouette ghosting
 * - Horizontal glitch slice distortion
 * - Escalating violet -> magenta -> crimson-violet glow as Echo speed rises
 * - Subtle trajectory prediction & dramatic spawn warning reticle
 */

import { GAMEPLAY, PALETTE, PREDICTION } from './config.js';
import { MovementRecorder } from './recording.js';

export class Echo {
    constructor(id, clip, duration = GAMEPLAY.echoDuration, loopMode = GAMEPLAY.echoLoopMode) {
        this.id = id;
        this.label = `E-${String(id).padStart(2, '0')}`;
        this.clip = clip;
        this.duration = Math.max(0.1, duration);
        this.loopMode = loopMode;
        this.playbackTime = 0;
        this.direction = 1;
        this.age = 0;
        this.graceTimer = GAMEPLAY.echoSpawnGrace;
        this.radius = GAMEPLAY.echoRadius;
        this.hitboxRadius = GAMEPLAY.echoHitboxRadius;
        this.trail = [];
        this.glitchSeed = id * 17.3;
        this.glitchOffsetX = 0;
        this.glitchOffsetY = 0;
        this.glitchTimer = 0;
        this.sliceActive = false;
        this.active = true;
        this.tintShift = (id % 3) * 0.06;

        const start = MovementRecorder.sampleClip(this.clip, 0) || { x: 0, y: 0, angle: 0, speed: 0 };
        this.x = start.x;
        this.y = start.y;
        this.prevX = start.x;
        this.prevY = start.y;
        this.angle = start.angle;
        this.speed = start.speed;
        this.animState = start.animState || 'idle';
    }

    get isLethal() {
        return this.active && this.graceTimer <= 0;
    }

    update(dt, speedFactor = 1.0, maxTrailLength = 22, reducedMotion = false) {
        if (!this.active) return;

        this.prevX = this.x;
        this.prevY = this.y;
        this.age += dt;
        this.graceTimer = Math.max(0, this.graceTimer - dt);

        const step = dt * speedFactor;

        if (this.loopMode === 'pingpong') {
            this.playbackTime += step * this.direction;
            while (this.playbackTime > this.duration || this.playbackTime < 0) {
                if (this.playbackTime > this.duration) {
                    this.playbackTime = this.duration - (this.playbackTime - this.duration);
                    this.direction = -1;
                } else if (this.playbackTime < 0) {
                    this.playbackTime = -this.playbackTime;
                    this.direction = 1;
                }
            }
        } else {
            this.playbackTime = (this.playbackTime + step) % this.duration;
            this.direction = 1;
        }

        const sample = MovementRecorder.sampleClip(this.clip, this.playbackTime);
        if (sample) {
            this.x = sample.x;
            this.y = sample.y;
            this.angle = this.direction === 1 ? sample.angle : sample.angle + Math.PI;
            this.speed = sample.speed * speedFactor;
            this.animState = sample.animState;
        }

        if (!reducedMotion) {
            this.glitchTimer -= dt;
            if (this.glitchTimer <= 0) {
                const trigger = Math.random() < 0.34;
                this.sliceActive = trigger;
                this.glitchOffsetX = trigger ? (Math.random() - 0.5) * 7.5 : 0;
                this.glitchOffsetY = trigger ? (Math.random() - 0.5) * 4.5 : 0;
                this.glitchTimer = trigger ? 0.055 + Math.random() * 0.05 : 0.12 + Math.random() * 0.22;
            }
        } else {
            this.sliceActive = false;
            this.glitchOffsetX = 0;
            this.glitchOffsetY = 0;
        }

        const last = this.trail[this.trail.length - 1];
        if (!last || Math.hypot(this.x - last.x, this.y - last.y) > 2) {
            this.trail.push({ x: this.x, y: this.y });
        }
        while (this.trail.length > maxTrailLength) {
            this.trail.shift();
        }
    }

    sampleFuture(offsetSeconds) {
        let t = this.playbackTime;
        let dir = this.direction;
        if (this.loopMode === 'pingpong') {
            t += offsetSeconds * dir;
            while (t > this.duration || t < 0) {
                if (t > this.duration) {
                    t = this.duration - (t - this.duration);
                    dir = -dir;
                } else if (t < 0) {
                    t = -t;
                    dir = -dir;
                }
            }
        } else {
            t = (t + offsetSeconds) % this.duration;
        }
        return MovementRecorder.sampleClip(this.clip, t);
    }

    renderPrediction(ctx, time = 0, lookahead = PREDICTION.lookaheadSeconds) {
        if (!this.active || !this.clip || this.clip.length < 2) return;
        const steps = PREDICTION.sampleSteps;
        const endPt = this.sampleFuture(lookahead);
        if (!endPt) return;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        for (let i = 1; i <= steps; i++) {
            const pt = this.sampleFuture((lookahead * i) / steps);
            if (pt) ctx.lineTo(pt.x, pt.y);
        }
        const grad = ctx.createLinearGradient(this.x, this.y, endPt.x, endPt.y);
        const baseAlpha = this.graceTimer > 0 ? 0.16 : 0.36 + 0.08 * Math.sin(time * 6 + this.id);
        grad.addColorStop(0, `rgba(216, 180, 254, ${baseAlpha})`);
        grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -time * 28;
        ctx.stroke();

        // Faint target marker at end of preview
        ctx.setLineDash([]);
        ctx.fillStyle = `rgba(216, 180, 254, ${baseAlpha * 0.6})`;
        ctx.beginPath();
        ctx.arc(endPt.x, endPt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    render(ctx, options = {}) {
        if (!this.active) return;
        const glowScale = options.glowScale ?? 1;
        const reducedMotion = Boolean(options.reducedMotion);
        const slowActive = Boolean(options.slowActive);
        const speedMult = options.speedMult ?? 1.0;
        const time = options.time ?? 0;

        const isSpawning = this.graceTimer > 0;
        const isOverdrive = !slowActive && speedMult >= 1.25;
        const spawnProgress = isSpawning ? 1 - this.graceTimer / GAMEPLAY.echoSpawnGrace : 1;
        const baseAlpha = isSpawning
            ? 0.32 + spawnProgress * 0.56
            : Math.min(0.95, 0.78 + this.tintShift + (reducedMotion ? 0 : Math.sin(time * 7 + this.id) * 0.08));

        const primary = slowActive ? PALETTE.slow : isOverdrive ? PALETTE.echoHot : PALETTE.echo;
        const edgeColor = slowActive ? '#BAE6FD' : isOverdrive ? '#FBCFE8' : PALETTE.echoAlt;

        ctx.save();

        // 1. Additive violet/magenta plasma trail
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
                ctx.globalAlpha = frac * frac * 0.38 * baseAlpha;
                ctx.lineWidth = Math.max(1.5, frac * 12);
                ctx.lineCap = 'round';
                ctx.stroke();
            }
            ctx.restore();
        }

        // 2. Materialization countdown ring
        if (isSpawning) {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius + 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * spawnProgress);
            ctx.strokeStyle = PALETTE.danger;
            ctx.globalAlpha = 0.85;
            ctx.lineWidth = 2.4;
            ctx.stroke();
        }

        const rx = this.x + this.glitchOffsetX;
        const ry = this.y + this.glitchOffsetY;

        ctx.globalAlpha = baseAlpha;
        ctx.translate(rx, ry);

        // 3. Additive phantom aura
        if (glowScale > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const auraR = isOverdrive ? 40 : 34;
            const rgb = slowActive ? '56, 189, 248' : isOverdrive ? '236, 72, 153' : '168, 85, 247';
            const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, auraR);
            grad.addColorStop(0, `rgba(${rgb}, ${0.38 * glowScale})`);
            grad.addColorStop(0.55, `rgba(${rgb}, ${0.12 * glowScale})`);
            grad.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, auraR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 4. Corrupted rotating broken ring
        ctx.save();
        ctx.rotate(-time * (reducedMotion ? 0.5 : 2.1 * speedMult) + this.glitchSeed);
        ctx.strokeStyle = isOverdrive ? PALETTE.danger : edgeColor;
        ctx.globalAlpha = baseAlpha * 0.65;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([7, 4, 3, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 5. Chromatic RGB split ghost copies
        if (!reducedMotion) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.translate(3, -1);
            ctx.rotate(this.angle);
            ctx.globalAlpha = baseAlpha * 0.36;
            this._traceEchoShape(ctx);
            ctx.strokeStyle = PALETTE.danger;
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.translate(-3, 1);
            ctx.rotate(this.angle);
            ctx.globalAlpha = baseAlpha * 0.28;
            this._traceEchoShape(ctx);
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
        }

        // 6. Main Corrupted Echo Craft
        ctx.save();
        ctx.rotate(this.angle);
        if (glowScale > 0) {
            ctx.shadowColor = primary;
            ctx.shadowBlur = 16 * glowScale;
        }
        this._traceEchoShape(ctx);
        const bodyGrad = ctx.createLinearGradient(-13, -10, 16, 10);
        if (slowActive) {
            bodyGrad.addColorStop(0, 'rgba(23, 37, 84, 0.85)');
            bodyGrad.addColorStop(1, 'rgba(56, 189, 248, 0.9)');
        } else if (isOverdrive) {
            bodyGrad.addColorStop(0, 'rgba(80, 7, 36, 0.84)');
            bodyGrad.addColorStop(0.55, 'rgba(219, 39, 119, 0.86)');
            bodyGrad.addColorStop(1, 'rgba(255, 56, 96, 0.95)');
        } else {
            bodyGrad.addColorStop(0, 'rgba(59, 7, 100, 0.84)');
            bodyGrad.addColorStop(0.6, 'rgba(168, 85, 247, 0.86)');
            bodyGrad.addColorStop(1, 'rgba(233, 213, 255, 0.95)');
        }
        ctx.fillStyle = bodyGrad;
        ctx.fill();
        ctx.strokeStyle = isSpawning ? '#FFFFFF' : edgeColor;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Fractured hollow skull/diamond core
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(0, 6);
        ctx.lineTo(-7, 0);
        ctx.lineTo(0, -6);
        ctx.closePath();
        ctx.fillStyle = '#060913';
        ctx.fill();
        ctx.strokeStyle = PALETTE.danger;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Menacing pulsing eye core
        ctx.fillStyle = isOverdrive ? '#FFE4E6' : slowActive ? PALETTE.slow : '#F5D0FE';
        ctx.beginPath();
        ctx.arc(0, 0, 2.3 + (reducedMotion ? 0 : Math.sin(time * 12 + this.id) * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 7. Intermittent horizontal VHS glitch slice bars
        if (this.sliceActive && !reducedMotion) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
            ctx.fillRect(-18, -4 + (Math.random() * 8), 36, 2);
            ctx.fillStyle = 'rgba(255, 56, 96, 0.45)';
            ctx.fillRect(-14, -8 + (Math.random() * 14), 28, 1.5);
        }

        // 8. Sleek micro ID badge + mini playback progress bar
        ctx.shadowBlur = 0;
        ctx.globalAlpha = baseAlpha * 0.88;
        ctx.font = '700 9px Rajdhani, Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = edgeColor;
        ctx.fillText(this.label, 0, -(this.radius + 14));

        const bw = 20;
        const prog = this.playbackTime / this.duration;
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(-bw * 0.5, -(this.radius + 11), bw, 2);
        ctx.fillStyle = isOverdrive ? PALETTE.danger : primary;
        ctx.fillRect(-bw * 0.5, -(this.radius + 11), bw * prog, 2);

        ctx.restore();
    }

    _traceEchoShape(ctx) {
        ctx.beginPath();
        ctx.moveTo(17.5, 0);
        ctx.lineTo(1.5, 8.8);
        ctx.lineTo(-4.5, 14.5);
        ctx.lineTo(-14, 10.5);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, -10.5);
        ctx.lineTo(-4.5, -14.5);
        ctx.lineTo(1.5, -8.8);
        ctx.closePath();
    }
}

/**
 * Dramatic Echo spawn warning reticle with contracting rings and crosshair ticks.
 */
export function renderEchoWarning(ctx, warning, time = 0, glowScale = 1, reducedMotion = false) {
    if (!warning || !warning.active) return;
    const p = warning.progress;
    const x = warning.x;
    const y = warning.y;

    ctx.save();
    ctx.translate(x, y);

    const pulse = reducedMotion ? 1 : 0.92 + 0.16 * Math.sin(time * (12 + p * 18));
    const outerR = (46 - p * 22) * pulse;
    const danger = p > 0.65;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, outerR + 18);
    grad.addColorStop(0, danger ? `rgba(255, 56, 96, ${0.22 + p * 0.4})` : `rgba(168, 85, 247, ${0.18 + p * 0.36})`);
    grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, outerR + 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Contracting crosshair ring
    ctx.save();
    ctx.rotate(time * (reducedMotion ? 0.8 : 3.4));
    ctx.strokeStyle = danger ? PALETTE.danger : PALETTE.echoAlt;
    ctx.globalAlpha = 0.6 + p * 0.4;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Countdown ring
    ctx.beginPath();
    ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
    ctx.strokeStyle = danger ? PALETTE.danger : PALETTE.echo;
    ctx.lineWidth = 2.8;
    if (glowScale > 0) {
        ctx.shadowColor = danger ? PALETTE.danger : PALETTE.echo;
        ctx.shadowBlur = 12 * glowScale;
    }
    ctx.stroke();

    // 4 targeting crosshair ticks
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FFFFFF';
    ctx.globalAlpha = 0.55 + p * 0.4;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
        ctx.stroke();
    }

    ctx.restore();
}
