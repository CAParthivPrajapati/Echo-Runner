/**
 * High-impact additive-blended pooled particle system.
 * Supports shockwave rings, glowing sparks, diamonds, electric arc flashes,
 * floating popups, and ambient drifting cyber motes.
 */

import { ARENA, PALETTE } from './config.js';

export class ParticleSystem {
    constructor(maxParticles = 520) {
        this.maxParticles = maxParticles;
        this.pool = [];
        for (let i = 0; i < 550; i++) {
            this.pool.push({
                active: false,
                x: 0,
                y: 0,
                vx: 0,
                vy: 0,
                life: 0,
                maxLife: 1,
                size: 2,
                color: '#FFFFFF',
                drag: 0.95,
                shape: 'circle',
                angle: 0,
                spin: 0,
            });
        }
        this.rings = [];
        this.popups = [];
        this.arcs = [];
        this.ambient = [];
        this.cursor = 0;
        this.initAmbient(80);
    }

    setMaxParticles(max) {
        this.maxParticles = Math.max(60, Math.min(this.pool.length, max));
    }

    initAmbient(count) {
        this.ambient.length = 0;
        for (let i = 0; i < count; i++) {
            this.ambient.push({
                x: Math.random() * ARENA.width,
                y: Math.random() * ARENA.height,
                vx: (Math.random() - 0.5) * 20,
                vy: -10 - Math.random() * 18,
                size: 1.0 + Math.random() * 2.4,
                alpha: 0.16 + Math.random() * 0.42,
                color: i % 5 === 0 ? PALETTE.echoAlt : i % 3 === 0 ? PALETTE.player : '#60A5FA',
                phase: Math.random() * Math.PI * 2,
            });
        }
    }

    clearDynamic() {
        for (let i = 0; i < this.pool.length; i++) this.pool[i].active = false;
        this.rings.length = 0;
        this.popups.length = 0;
        this.arcs.length = 0;
    }

    _acquire() {
        const cap = this.maxParticles;
        for (let n = 0; n < cap; n++) {
            const idx = (this.cursor + n) % cap;
            if (!this.pool[idx].active) {
                this.cursor = (idx + 1) % cap;
                return this.pool[idx];
            }
        }
        const slot = this.pool[this.cursor % cap];
        this.cursor = (this.cursor + 1) % cap;
        return slot;
    }

    emit(x, y, options = {}) {
        const count = options.count ?? 10;
        const color = options.color ?? PALETTE.player;
        const speedMin = options.speedMin ?? 45;
        const speedMax = options.speedMax ?? 185;
        const sizeMin = options.sizeMin ?? 2;
        const sizeMax = options.sizeMax ?? 4.8;
        const lifeMin = options.lifeMin ?? 0.25;
        const lifeMax = options.lifeMax ?? 0.72;
        const drag = options.drag ?? 0.94;
        const shape = options.shape ?? 'circle';
        const baseAngle = options.baseAngle ?? 0;
        const spread = options.spread ?? Math.PI * 2;

        for (let i = 0; i < count; i++) {
            const p = this._acquire();
            const a = baseAngle + (Math.random() - 0.5) * spread;
            const spd = speedMin + Math.random() * (speedMax - speedMin);
            p.active = true;
            p.x = x;
            p.y = y;
            p.vx = Math.cos(a) * spd;
            p.vy = Math.sin(a) * spd;
            p.life = 0;
            p.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
            p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
            p.color = color;
            p.drag = drag;
            p.shape = shape;
            p.angle = a;
            p.spin = (Math.random() - 0.5) * 7;
        }
    }

    spawnTrail(x, y, color, size = 2.6) {
        const p = this._acquire();
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 7;
        p.y = y + (Math.random() - 0.5) * 7;
        p.vx = (Math.random() - 0.5) * 26;
        p.vy = (Math.random() - 0.5) * 26;
        p.life = 0;
        p.maxLife = 0.26 + Math.random() * 0.2;
        p.size = size;
        p.color = color;
        p.drag = 0.9;
        p.shape = Math.random() < 0.45 ? 'spark' : 'circle';
        p.angle = Math.random() * Math.PI * 2;
        p.spin = 0;
    }

    spawnArc(ax, ay, bx, by, color = PALETTE.player, duration = 0.18) {
        this.arcs.push({ ax, ay, bx, by, color, age: 0, duration });
    }

    spawnRing(x, y, maxRadius, color, duration = 0.55, lineWidth = 3.2) {
        this.rings.push({ x, y, radius: 8, maxRadius, color, age: 0, duration, lineWidth });
    }

    spawnPopup(x, y, text, color = PALETTE.collectible, scale = 1) {
        this.popups.push({ x, y, text, color, age: 0, duration: 1.0, scale });
    }

    update(dt, atmosphereLevel = 0, reducedMotion = false) {
        const speedMult = reducedMotion ? 0.25 : 1 + atmosphereLevel * 0.4;
        for (let i = 0; i < this.ambient.length; i++) {
            const m = this.ambient[i];
            m.x += m.vx * dt * speedMult;
            m.y += m.vy * dt * speedMult;
            m.phase += dt * 1.6;
            if (m.y < -12) {
                m.y = ARENA.height + 12;
                m.x = Math.random() * ARENA.width;
            }
            if (m.x < -12) m.x = ARENA.width + 12;
            else if (m.x > ARENA.width + 12) m.x = -12;
        }

        const dragStep = dt * 60;
        for (let i = 0; i < this.pool.length; i++) {
            const p = this.pool[i];
            if (!p.active) continue;
            p.life += dt;
            if (p.life >= p.maxLife) {
                p.active = false;
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            const d = Math.pow(p.drag, dragStep);
            p.vx *= d;
            p.vy *= d;
            p.angle += p.spin * dt;
        }

        for (let i = this.rings.length - 1; i >= 0; i--) {
            const r = this.rings[i];
            r.age += dt;
            if (r.age >= r.duration) {
                this.rings.splice(i, 1);
                continue;
            }
            const t = r.age / r.duration;
            r.radius = 8 + (r.maxRadius - 8) * (1 - Math.pow(1 - t, 3));
        }

        for (let i = this.arcs.length - 1; i >= 0; i--) {
            const arc = this.arcs[i];
            arc.age += dt;
            if (arc.age >= arc.duration) this.arcs.splice(i, 1);
        }

        for (let i = this.popups.length - 1; i >= 0; i--) {
            const pop = this.popups[i];
            pop.age += dt;
            pop.y -= 38 * dt;
            if (pop.age >= pop.duration) this.popups.splice(i, 1);
        }
    }

    renderAmbient(ctx, alphaScale = 0.6) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < this.ambient.length; i++) {
            const m = this.ambient[i];
            const twinkle = 0.6 + 0.4 * Math.sin(m.phase);
            ctx.globalAlpha = m.alpha * twinkle * alphaScale;
            ctx.fillStyle = m.color;
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    render(ctx, glowScale = 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Electric graze / link arcs
        for (let i = 0; i < this.arcs.length; i++) {
            const arc = this.arcs[i];
            const fade = 1 - arc.age / arc.duration;
            ctx.globalAlpha = fade * 0.9;
            ctx.strokeStyle = arc.color;
            ctx.lineWidth = 2.2 * fade;
            ctx.beginPath();
            ctx.moveTo(arc.ax, arc.ay);
            const segs = 5;
            for (let s = 1; s < segs; s++) {
                const f = s / segs;
                const jx = (Math.random() - 0.5) * 14;
                const jy = (Math.random() - 0.5) * 14;
                ctx.lineTo(arc.ax + (arc.bx - arc.ax) * f + jx, arc.ay + (arc.by - arc.ay) * f + jy);
            }
            ctx.lineTo(arc.bx, arc.by);
            ctx.stroke();
        }

        // Shockwave rings
        for (let i = 0; i < this.rings.length; i++) {
            const r = this.rings[i];
            const fade = 1 - r.age / r.duration;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.strokeStyle = r.color;
            ctx.globalAlpha = fade * 0.85;
            ctx.lineWidth = Math.max(0.9, r.lineWidth * fade);
            if (glowScale > 0) {
                ctx.shadowColor = r.color;
                ctx.shadowBlur = 12 * glowScale;
            }
            ctx.stroke();
        }
        ctx.shadowBlur = 0;

        // Glowing additive particles
        for (let i = 0; i < this.pool.length; i++) {
            const p = this.pool[i];
            if (!p.active) continue;
            const frac = 1 - p.life / p.maxLife;
            ctx.globalAlpha = Math.max(0, frac);
            ctx.fillStyle = p.color;

            if (p.shape === 'spark') {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle);
                const w = p.size * (2.2 + frac * 1.4);
                const h = Math.max(1, p.size * 0.42);
                ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
                ctx.restore();
            } else if (p.shape === 'diamond') {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle);
                const s = p.size * frac + 1.0;
                ctx.beginPath();
                ctx.moveTo(0, -s);
                ctx.lineTo(s * 0.72, 0);
                ctx.lineTo(0, s);
                ctx.lineTo(-s * 0.72, 0);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            } else {
                ctx.beginPath();
                ctx.arc(p.x, p.y, Math.max(0.8, p.size * frac), 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.restore();

        // Crisp floating popups on normal composite for maximum readability
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < this.popups.length; i++) {
            const pop = this.popups[i];
            const t = pop.age / pop.duration;
            const popScale = pop.scale * (t < 0.15 ? 0.7 + (t / 0.15) * 0.45 : 1.05);
            ctx.save();
            ctx.translate(pop.x, pop.y);
            ctx.scale(popScale, popScale);
            ctx.globalAlpha = Math.max(0, 1 - t * t);
            ctx.font = '800 13px Orbitron, Rajdhani, sans-serif';
            ctx.shadowColor = pop.color;
            ctx.shadowBlur = 10;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(pop.text, 0, 0);
            ctx.fillStyle = pop.color;
            ctx.globalAlpha *= 0.85;
            ctx.fillText(pop.text, 0, 0);
            ctx.restore();
        }
        ctx.restore();
    }
}
