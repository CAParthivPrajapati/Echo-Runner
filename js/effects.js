/**
 * High-craft Cyberpunk Arena Environment & Effects Engine.
 * Features:
 * - Multi-layered parallax circuit-city sub-floor
 * - Reactive illuminated floor tiles (entities leave glowing energy footprints)
 * - Sweeping volumetric light shafts & holo-scan wave
 * - Armored neon-framed arena walls with caution chevrons & animated conduits
 * - Proximity tension danger vignette as Echoes close in
 * - Screen shake, flash pulses, and collision freeze-frame
 */

import { ARENA, PALETTE } from './config.js';

export class EffectsManager {
    constructor() {
        this.tileSize = ARENA.tileSize;
        this.cols = Math.ceil((ARENA.width - ARENA.wallThickness * 2) / this.tileSize);
        this.rows = Math.ceil((ARENA.height - ARENA.wallThickness * 2) / this.tileSize);
        // Flat typed arrays for zero-GC reactive tile illumination
        this.tileCyan = new Float32Array(this.cols * this.rows);
        this.tileViolet = new Float32Array(this.cols * this.rows);
        this.tileDanger = new Float32Array(this.cols * this.rows);
        this.circuits = this._generateCircuits();
        this.outerStars = this._generateStars(75);
        this.reset();
    }

    _generateCircuits() {
        const list = [];
        const rng = (s) => {
            const x = Math.sin(s * 127.1 + 311.7) * 43758.5453;
            return x - Math.floor(x);
        };
        for (let i = 0; i < 36; i++) {
            const x = rng(i * 3.1) * ARENA.width;
            const y = rng(i * 7.3) * ARENA.height;
            const len = 45 + rng(i * 11.7) * 110;
            const horiz = i % 2 === 0;
            const bend = (rng(i * 5.9) - 0.5) * 65;
            list.push({
                x, y, len, horiz, bend,
                speed: 0.35 + rng(i * 2.3) * 0.65,
                phase: rng(i * 13.1) * Math.PI * 2,
                color: i % 3 === 0 ? PALETTE.echo : PALETTE.player,
            });
        }
        return list;
    }

    _generateStars(count) {
        const list = [];
        for (let i = 0; i < count; i++) {
            list.push({
                nx: Math.random(),
                ny: Math.random(),
                r: 0.7 + Math.random() * 1.9,
                alpha: 0.14 + Math.random() * 0.42,
                speed: 0.006 + Math.random() * 0.015,
                color: i % 4 === 0 ? PALETTE.echoAlt : i % 3 === 0 ? PALETTE.player : '#93C5FD',
                phase: Math.random() * Math.PI * 2,
            });
        }
        return list;
    }

    reset() {
        this.shakeTime = 0;
        this.shakeDuration = 0.25;
        this.shakeIntensity = 0;
        this.flashAlpha = 0;
        this.flashColor = PALETTE.player;
        this.pulseWave = -1;
        this.pulseColor = PALETTE.echoAlt;
        this.freezeTimer = 0;
        this.bgOffset = 0;
        this.scanY = 0;
        this.proximityLevel = 0;
        this.tileCyan.fill(0);
        this.tileViolet.fill(0);
        this.tileDanger.fill(0);
    }

    /**
     * Illuminate floor tiles beneath moving entities for tactile cyber-deck feedback.
     */
    paintTile(x, y, kind = 'cyan', intensity = 0.75) {
        const wt = ARENA.wallThickness;
        const c = Math.floor((x - wt) / this.tileSize);
        const r = Math.floor((y - wt) / this.tileSize);
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return;
        const idx = r * this.cols + c;
        if (kind === 'cyan') {
            this.tileCyan[idx] = Math.min(1, Math.max(this.tileCyan[idx], intensity));
        } else if (kind === 'violet') {
            this.tileViolet[idx] = Math.min(1, Math.max(this.tileViolet[idx], intensity));
        } else {
            this.tileDanger[idx] = Math.min(1, Math.max(this.tileDanger[idx], intensity));
        }
    }

    setProximityDanger(level) {
        this.proximityLevel = Math.min(1, Math.max(0, level));
    }

    shake(intensity = 8, duration = 0.28, reducedMotion = false) {
        if (reducedMotion) return;
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeDuration = Math.max(0.05, duration);
        this.shakeTime = Math.max(this.shakeTime, duration);
    }

    flash(color, alpha = 0.25) {
        this.flashColor = color;
        this.flashAlpha = Math.max(this.flashAlpha, alpha);
    }

    triggerArenaPulse(color = PALETTE.echoAlt) {
        this.pulseWave = 0;
        this.pulseColor = color;
    }

    freeze(duration) {
        this.freezeTimer = Math.max(this.freezeTimer, duration);
    }

    consumeFreeze(dt) {
        if (this.freezeTimer > 0) {
            this.freezeTimer = Math.max(0, this.freezeTimer - dt);
            return true;
        }
        return false;
    }

    update(dt, tier, reducedMotion = false) {
        if (this.shakeTime > 0) {
            this.shakeTime = Math.max(0, this.shakeTime - dt);
            if (this.shakeTime === 0) this.shakeIntensity = 0;
        }

        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.55);

        if (this.pulseWave >= 0) {
            this.pulseWave += dt * 1.25;
            if (this.pulseWave > 1.25) this.pulseWave = -1;
        }

        const driftSpeed = reducedMotion ? 2 : 12 + tier.atmosphere * 7;
        this.bgOffset = (this.bgOffset + dt * driftSpeed) % this.tileSize;

        // Smooth holographic floor scanner bar
        this.scanY = (this.scanY + dt * (reducedMotion ? 16 : 68 + tier.atmosphere * 22)) % (ARENA.height + 160);

        // Decay reactive floor tile lights
        const decay = Math.pow(0.16, dt);
        for (let i = 0; i < this.tileCyan.length; i++) {
            if (this.tileCyan[i] > 0.005) this.tileCyan[i] *= decay;
            else this.tileCyan[i] = 0;
            if (this.tileViolet[i] > 0.005) this.tileViolet[i] *= decay;
            else this.tileViolet[i] = 0;
            if (this.tileDanger[i] > 0.005) this.tileDanger[i] *= Math.pow(0.08, dt);
            else this.tileDanger[i] = 0;
        }

        // Gently drift outer starfield
        for (let i = 0; i < this.outerStars.length; i++) {
            const s = this.outerStars[i];
            s.ny -= s.speed * dt;
            if (s.ny < -0.02) {
                s.ny = 1.02;
                s.nx = Math.random();
            }
        }
    }

    getShakeOffset() {
        if (this.shakeTime <= 0 || this.shakeIntensity <= 0) return { x: 0, y: 0 };
        const decay = this.shakeTime / this.shakeDuration;
        const mag = this.shakeIntensity * decay;
        return {
            x: (Math.random() - 0.5) * 2 * mag,
            y: (Math.random() - 0.5) * 2 * mag,
        };
    }

    /**
     * Full-viewport deep space/cyber-city backdrop behind the arena.
     */
    renderOuterBackdrop(ctx, viewportW, viewportH, time, tier) {
        const atm = tier ? tier.atmosphere : 0;
        const grad = ctx.createRadialGradient(
            viewportW * 0.5, viewportH * 0.5, 40,
            viewportW * 0.5, viewportH * 0.5, Math.max(viewportW, viewportH) * 0.78
        );
        grad.addColorStop(0, '#101830');
        grad.addColorStop(0.48, PALETTE.bg);
        grad.addColorStop(1, '#020308');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, viewportW, viewportH);

        // Subtle outer perspective grid horizon
        ctx.save();
        ctx.strokeStyle = atm >= 3 ? 'rgba(168, 85, 247, 0.07)' : 'rgba(0, 245, 212, 0.055)';
        ctx.lineWidth = 1;
        const gridGap = 64;
        for (let x = (time * 12) % gridGap; x < viewportW; x += gridGap) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, viewportH);
            ctx.stroke();
        }
        for (let y = (time * 8) % gridGap; y < viewportH; y += gridGap) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(viewportW, y);
            ctx.stroke();
        }

        // Drifting neon dust particles
        for (let i = 0; i < this.outerStars.length; i++) {
            const s = this.outerStars[i];
            const tw = 0.6 + 0.4 * Math.sin(time * 2 + s.phase);
            ctx.globalAlpha = s.alpha * tw * (0.7 + atm * 0.14);
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(s.nx * viewportW, s.ny * viewportH, s.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        // Atmospheric corner light blooms
        const pulse = 0.85 + 0.15 * Math.sin(time * (1.0 + atm * 0.4));
        const alpha1 = (0.09 + atm * 0.035) * pulse;
        const g1 = ctx.createRadialGradient(0, viewportH * 0.1, 10, 0, viewportH * 0.1, viewportW * 0.48);
        g1.addColorStop(0, `rgba(0, 245, 212, ${alpha1})`);
        g1.addColorStop(1, 'rgba(0, 245, 212, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, viewportW, viewportH);

        const g2 = ctx.createRadialGradient(viewportW, viewportH * 0.9, 10, viewportW, viewportH * 0.9, viewportW * 0.5);
        g2.addColorStop(0, `rgba(168, 85, 247, ${(alpha1 + 0.03)})`);
        g2.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, viewportW, viewportH);

        if (atm >= 3 || this.proximityLevel > 0.1) {
            const dangerAlpha = Math.max(atm >= 3 ? (atm - 2) * 0.06 : 0, this.proximityLevel * 0.22);
            const g3 = ctx.createRadialGradient(viewportW * 0.5, viewportH * 0.5, viewportW * 0.2, viewportW * 0.5, viewportH * 0.5, viewportW * 0.62);
            g3.addColorStop(0, 'rgba(255, 56, 96, 0)');
            g3.addColorStop(1, `rgba(255, 56, 96, ${dangerAlpha * pulse})`);
            ctx.fillStyle = g3;
            ctx.fillRect(0, 0, viewportW, viewportH);
        }
    }

    /**
     * Render inner arena deck with parallax circuits, reactive tiles,
     * volumetric light shafts, armored border rails, and caution chevrons.
     */
    renderArena(ctx, time, tier, glowScale = 1, slowActive = false, reducedMotion = false, echoProgress = 0) {
        const w = ARENA.width;
        const h = ARENA.height;
        const wt = ARENA.wallThickness;
        const atm = tier.atmosphere;

        ctx.save();

        // Outer metallic casing drop shadow
        ctx.save();
        this._roundRect(ctx, 2, 2, w - 4, h - 4, ARENA.cornerRadius);
        ctx.fillStyle = 'rgba(2, 4, 10, 0.85)';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 32;
        ctx.fill();
        ctx.restore();

        // Outer armored deck frame
        this._roundRect(ctx, 4, 4, w - 8, h - 8, ARENA.cornerRadius - 2);
        const frameGrad = ctx.createLinearGradient(0, 0, w, h);
        frameGrad.addColorStop(0, '#141D33');
        frameGrad.addColorStop(0.5, '#0C1222');
        frameGrad.addColorStop(1, '#1A132B');
        ctx.fillStyle = frameGrad;
        ctx.fill();

        // Clip inner playable floor
        this._roundRect(ctx, wt, wt, w - wt * 2, h - wt * 2, ARENA.cornerRadius - 8);
        const floorGrad = ctx.createLinearGradient(0, 0, w, h);
        if (slowActive) {
            floorGrad.addColorStop(0, '#071429');
            floorGrad.addColorStop(0.5, '#0D2140');
            floorGrad.addColorStop(1, '#071224');
        } else {
            floorGrad.addColorStop(0, '#090E1D');
            floorGrad.addColorStop(0.5, '#10192E');
            floorGrad.addColorStop(1, '#0E1024');
        }
        ctx.fillStyle = floorGrad;
        ctx.fill();

        ctx.save();
        ctx.clip();

        // 1. Sub-floor parallax data circuit traces
        ctx.save();
        for (let i = 0; i < this.circuits.length; i++) {
            const c = this.circuits[i];
            ctx.strokeStyle = c.color;
            ctx.globalAlpha = 0.055 + atm * 0.014;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(c.x, c.y);
            if (c.horiz) {
                ctx.lineTo(c.x + c.len, c.y);
                ctx.lineTo(c.x + c.len + Math.abs(c.bend) * 0.5, c.y + c.bend);
            } else {
                ctx.lineTo(c.x, c.y + c.len);
                ctx.lineTo(c.x + c.bend, c.y + c.len + Math.abs(c.bend) * 0.5);
            }
            ctx.stroke();

            // Traveling glowing data packet along each circuit trace
            if (!reducedMotion) {
                const p = (time * c.speed * (0.4 + atm * 0.12) + c.phase) % 1;
                const px = c.horiz ? c.x + c.len * p : c.x;
                const py = c.horiz ? c.y : c.y + c.len * p;
                ctx.globalAlpha = 0.22 + atm * 0.06;
                ctx.fillStyle = c.color;
                ctx.beginPath();
                ctx.arc(px, py, 2.2, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();

        // 2. Reactive illuminated floor tiles (player cyan / echo violet / hazard crimson)
        const ts = this.tileSize;
        for (let r = 0; r < this.rows; r++) {
            const ty = wt + r * ts;
            for (let c = 0; c < this.cols; c++) {
                const idx = r * this.cols + c;
                const cy = this.tileCyan[idx];
                const vi = this.tileViolet[idx];
                const dg = this.tileDanger[idx];
                if (cy <= 0.01 && vi <= 0.01 && dg <= 0.01) continue;
                const tx = wt + c * ts;
                if (cy > 0.01) {
                    ctx.fillStyle = `rgba(0, 245, 212, ${(cy * 0.19).toFixed(3)})`;
                    ctx.fillRect(tx + 2, ty + 2, ts - 4, ts - 4);
                    ctx.strokeStyle = `rgba(0, 245, 212, ${(cy * 0.42).toFixed(3)})`;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(tx + 2.5, ty + 2.5, ts - 5, ts - 5);
                }
                if (vi > 0.01) {
                    ctx.fillStyle = `rgba(168, 85, 247, ${(vi * 0.18).toFixed(3)})`;
                    ctx.fillRect(tx + 2, ty + 2, ts - 4, ts - 4);
                    ctx.strokeStyle = `rgba(216, 180, 254, ${(vi * 0.34).toFixed(3)})`;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(tx + 2.5, ty + 2.5, ts - 5, ts - 5);
                }
                if (dg > 0.01) {
                    ctx.fillStyle = `rgba(255, 56, 96, ${(dg * 0.24).toFixed(3)})`;
                    ctx.fillRect(tx + 2, ty + 2, ts - 4, ts - 4);
                }
            }
        }

        // 3. Crisp layered floor grid
        ctx.strokeStyle = slowActive
            ? 'rgba(56, 189, 248, 0.12)'
            : `rgba(120, 155, 200, ${0.075 + atm * 0.018})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = wt + ts; x < w - wt; x += ts) {
            ctx.moveTo(x, wt);
            ctx.lineTo(x, h - wt);
        }
        for (let y = wt + ts; y < h - wt; y += ts) {
            ctx.moveTo(wt, y);
            ctx.lineTo(w - wt, y);
        }
        ctx.stroke();

        // Intersection precision cross ticks
        ctx.strokeStyle = atm >= 2 ? 'rgba(192, 132, 252, 0.22)' : 'rgba(0, 245, 212, 0.16)';
        ctx.lineWidth = 1;
        for (let x = wt + ts; x < w - wt; x += ts * 2) {
            for (let y = wt + ts; y < h - wt; y += ts * 2) {
                ctx.beginPath();
                ctx.moveTo(x - 4, y);
                ctx.lineTo(x + 4, y);
                ctx.moveTo(x, y - 4);
                ctx.lineTo(x, y + 4);
                ctx.stroke();
            }
        }

        // 4. Central futuristic reactor emblem
        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        const coreColor = slowActive ? '56, 189, 248' : atm >= 3 ? '236, 72, 153' : '0, 245, 212';
        const cPulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * (1.8 + atm * 0.5));

        const radGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, 220);
        radGlow.addColorStop(0, `rgba(${coreColor}, ${(0.1 + atm * 0.025) * cPulse})`);
        radGlow.addColorStop(1, 'rgba(8, 11, 22, 0)');
        ctx.fillStyle = radGlow;
        ctx.beginPath();
        ctx.arc(0, 0, 220, 0, Math.PI * 2);
        ctx.fill();

        // Slowly rotating concentric arena rings
        ctx.rotate(time * (reducedMotion ? 0.05 : 0.18));
        ctx.strokeStyle = `rgba(${coreColor}, ${0.12 + atm * 0.03})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([14, 18]);
        ctx.beginPath();
        ctx.arc(0, 0, 96, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.rotate(-time * (reducedMotion ? 0.08 : 0.3));
        ctx.strokeStyle = `rgba(168, 85, 247, ${0.12 + atm * 0.03})`;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([6, 14]);
        ctx.beginPath();
        ctx.arc(0, 0, 175, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Center hexagon watermark
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = Math.cos(a) * 52;
            const py = Math.sin(a) * 52;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${coreColor}, 0.14)`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        // 5. Sweeping diagonal volumetric light shafts
        if (!reducedMotion && glowScale > 0) {
            ctx.save();
            const beamX = ((time * 52) % (w + 460)) - 230;
            const beamGrad = ctx.createLinearGradient(beamX, 0, beamX + 180, h);
            beamGrad.addColorStop(0, 'rgba(0, 245, 212, 0)');
            beamGrad.addColorStop(0.5, `rgba(${slowActive ? '56, 189, 248' : '0, 245, 212'}, ${0.038 * glowScale})`);
            beamGrad.addColorStop(1, 'rgba(0, 245, 212, 0)');
            ctx.fillStyle = beamGrad;
            ctx.beginPath();
            ctx.moveTo(beamX, 0);
            ctx.lineTo(beamX + 160, 0);
            ctx.lineTo(beamX - 20, h);
            ctx.lineTo(beamX - 180, h);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // Subtle holographic scan wave moving vertically
            const sy = this.scanY - 80;
            const sGrad = ctx.createLinearGradient(0, sy, 0, sy + 60);
            sGrad.addColorStop(0, 'rgba(0, 245, 212, 0)');
            sGrad.addColorStop(0.85, `rgba(${coreColor}, 0.045)`);
            sGrad.addColorStop(1, `rgba(${coreColor}, 0.14)`);
            ctx.fillStyle = sGrad;
            ctx.fillRect(wt, sy, w - wt * 2, 60);
        }

        // 6. Expanding arena pulse wave (on Echo spawn / milestones)
        if (this.pulseWave >= 0 && !reducedMotion) {
            const p = Math.min(1, this.pulseWave);
            const r = 36 + p * Math.hypot(w, h) * 0.6;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = this.pulseColor;
            ctx.globalAlpha = (1 - p) * 0.36;
            ctx.lineWidth = 4 + (1 - p) * 6;
            ctx.beginPath();
            ctx.arc(w * 0.5, h * 0.5, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 7. Subtle danger chevron strips inside top/bottom wall rim
        ctx.save();
        ctx.globalAlpha = 0.12 + atm * 0.03;
        ctx.fillStyle = atm >= 3 ? PALETTE.danger : PALETTE.player;
        for (let cx = wt + 24; cx < w - wt - 40; cx += 48) {
            ctx.fillRect(cx, wt + 3, 18, 2.5);
            ctx.fillRect(cx, h - wt - 5.5, 18, 2.5);
        }
        ctx.restore();

        // 8. Inner depth vignette
        const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, w * 0.66);
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, 'rgba(3, 5, 12, 0.58)');
        ctx.fillStyle = vig;
        ctx.fillRect(wt, wt, w - wt * 2, h - wt * 2);

        // Proximity warning rim pulse inside arena
        if (this.proximityLevel > 0.08) {
            const proxGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, w * 0.58);
            const pA = this.proximityLevel * (0.28 + 0.1 * Math.sin(time * 14));
            proxGrad.addColorStop(0, 'rgba(255, 56, 96, 0)');
            proxGrad.addColorStop(1, `rgba(255, 56, 96, ${pA.toFixed(3)})`);
            ctx.fillStyle = proxGrad;
            ctx.fillRect(wt, wt, w - wt * 2, h - wt * 2);
        }

        ctx.restore(); // end clip

        // === Armored Neon Border & Echo Countdown Edge Conduit ===
        const borderColor = slowActive
            ? PALETTE.slow
            : atm >= 4
                ? PALETTE.danger
                : atm >= 2
                    ? PALETTE.echoHot
                    : PALETTE.player;

        if (glowScale > 0) {
            ctx.shadowColor = borderColor;
            ctx.shadowBlur = (12 + tier.borderGlow * 16) * glowScale;
        }
        ctx.strokeStyle = borderColor;
        ctx.globalAlpha = 0.7 + tier.borderGlow * 0.3;
        ctx.lineWidth = 2.6;
        this._roundRect(ctx, wt, wt, w - wt * 2, h - wt * 2, ARENA.cornerRadius - 8);
        ctx.stroke();

        // Outer metallic rail echo-charge bar along top & bottom bezel
        ctx.shadowBlur = 0;
        const barW = (w - 140) * Math.min(1, Math.max(0, echoProgress));
        if (barW > 2) {
            const barColor = echoProgress > 0.74 ? PALETTE.danger : PALETTE.echoAlt;
            ctx.fillStyle = barColor;
            ctx.globalAlpha = 0.75;
            if (glowScale > 0) {
                ctx.shadowColor = barColor;
                ctx.shadowBlur = 8 * glowScale;
            }
            ctx.fillRect(w * 0.5 - barW * 0.5, 8, barW, 3.5);
            ctx.fillRect(w * 0.5 - barW * 0.5, h - 11.5, barW, 3.5);
        }

        // Corner armored bracket clamps
        ctx.shadowBlur = 0;
        this._drawCornerBrackets(ctx, 8, 8, w - 16, h - 16, 36, borderColor);

        // Corner energy bolts
        const bolts = [
            [14, 14], [w - 14, 14], [w - 14, h - 14], [14, h - 14],
        ];
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = 0.75;
        for (const [bx, by] of bolts) {
            ctx.beginPath();
            ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    renderOverlays(ctx, scanlines = true) {
        const w = ARENA.width;
        const h = ARENA.height;
        const wt = ARENA.wallThickness;

        if (this.flashAlpha > 0.005) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = this.flashColor;
            ctx.globalAlpha = this.flashAlpha;
            ctx.fillRect(wt, wt, w - wt * 2, h - wt * 2);
            ctx.restore();
        }

        if (scanlines) {
            ctx.save();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
            for (let y = wt; y < h - wt; y += 3) {
                ctx.fillRect(wt, y, w - wt * 2, 1);
            }
            ctx.restore();
        }
    }

    _drawCornerBrackets(ctx, x, y, w, h, len, color) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
        ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
        ctx.moveTo(x + w, y + h - len); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - len, y + h);
        ctx.moveTo(x + len, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - len);
        ctx.stroke();
        ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }
}
