/**
 * Upgraded Obstacle & Hazard System with 5 distinct cyber threats:
 * 1. Static Monoliths — 3D beveled reactor blocks with drop shadow & recessed power core
 * 2. Moving Laser Barriers — Mechanical rail pylons, recessed magnetic track, plasma beam
 * 3. Rotating Plasma Blades — Heavy reactor hub, radar sweep cone, blazing energy blade
 * 4. Pulse Hazard Mines (NEW!) — Telegraphed countdown ring -> explosive shockwave zone
 * 5. Sweeper Laser Beams (NEW!) — Twin wall emitters -> sightline charge -> full-span beam
 * Plus Golden Risk-Reward Collectible Shards!
 */

import { ARENA, GAMEPLAY, PALETTE } from './config.js';
import { circleCapsule, circleRect, dist, resolveCircleCapsule, resolveCircleRect } from './collision.js';

export class ObstacleManager {
    constructor() {
        this.reset();
    }

    reset() {
        this.obstacles = [];
        this.collectibles = [];
        this.pulseMines = [];
        this.lasers = [];
        this.nextCollectibleTimer = 2.6;
        this.nextPulseTimer = 4.5;
        this.nextLaserTimer = 6.0;
        this._idCounter = 1;
        this._spawnInitialStatic();
    }

    _spawnInitialStatic() {
        // Balanced, architectural tactical layout creating real corridors right away
        const presets = [
            { x: 180, y: 150, w: 108, h: 36 },
            { x: ARENA.width - 288, y: ARENA.height - 186, w: 108, h: 36 },
            { x: ARENA.width * 0.5 - 20, y: 120, w: 40, h: 92 },
        ];
        const flipX = Math.random() < 0.5;
        const flipY = Math.random() < 0.5;
        for (let i = 0; i < Math.min(GAMEPLAY.initialObstacleCount, presets.length); i++) {
            const p = presets[i];
            const x = flipX ? ARENA.width - p.x - p.w : p.x;
            const y = flipY ? ARENA.height - p.y - p.h : p.y;
            this.obstacles.push({
                id: this._idCounter++,
                type: 'static',
                x,
                y,
                w: p.w,
                h: p.h,
                spawnAlpha: 1,
                pulsePhase: Math.random() * Math.PI * 2,
            });
        }
    }

    syncWithTier(tier, player) {
        const staticCount = this.obstacles.filter((o) => o.type === 'static').length;
        const movingCount = this.obstacles.filter((o) => o.type === 'moving').length;
        const rotatingCount = this.obstacles.filter((o) => o.type === 'rotating').length;

        if (staticCount < tier.maxStatic) this._trySpawnStatic(player);
        if (movingCount < tier.maxMoving) this._trySpawnMoving(player, tier.movingSpeedMult);
        if (rotatingCount < tier.maxRotating) this._trySpawnRotating(player, tier.rotatingSpeedMult);

        for (const o of this.obstacles) {
            if (o.type === 'moving') o.speedMult = tier.movingSpeedMult;
            else if (o.type === 'rotating') o.speedMult = tier.rotatingSpeedMult;
        }
    }

    _isRectSafe(rect, player, pad = 28) {
        const minWall = ARENA.wallThickness + 44;
        if (
            rect.x < minWall ||
            rect.y < minWall ||
            rect.x + rect.w > ARENA.width - minWall ||
            rect.y + rect.h > ARENA.height - minWall
        ) {
            return false;
        }
        if (player && circleRect(player.x, player.y, player.radius + 92, rect.x, rect.y, rect.w, rect.h)) {
            return false;
        }
        for (const o of this.obstacles) {
            if (o.type === 'static' || o.type === 'moving') {
                const ox = o.type === 'moving' ? Math.min(o.minX, o.x) : o.x;
                const oy = o.type === 'moving' ? Math.min(o.minY, o.y) : o.y;
                const ow = o.type === 'moving' ? (o.axis === 'x' ? o.maxX - o.minX + o.w : o.w) : o.w;
                const oh = o.type === 'moving' ? (o.axis === 'y' ? o.maxY - o.minY + o.h : o.h) : o.h;
                if (
                    rect.x < ox + ow + pad &&
                    rect.x + rect.w + pad > ox &&
                    rect.y < oy + oh + pad &&
                    rect.y + rect.h + pad > oy
                ) {
                    return false;
                }
            } else if (o.type === 'rotating') {
                if (circleRect(o.cx, o.cy, o.halfLen + 42, rect.x, rect.y, rect.w, rect.h)) return false;
            }
        }
        return true;
    }

    _trySpawnStatic(player) {
        for (let attempt = 0; attempt < 25; attempt++) {
            const horizontal = Math.random() < 0.5;
            const w = horizontal ? 84 + Math.random() * 44 : 32 + Math.random() * 12;
            const h = horizontal ? 32 + Math.random() * 12 : 84 + Math.random() * 44;
            const x = ARENA.wallThickness + 56 + Math.random() * (ARENA.width - ARENA.wallThickness * 2 - 112 - w);
            const y = ARENA.wallThickness + 56 + Math.random() * (ARENA.height - ARENA.wallThickness * 2 - 112 - h);
            if (this._isRectSafe({ x, y, w, h }, player, 32)) {
                this.obstacles.push({
                    id: this._idCounter++,
                    type: 'static',
                    x, y, w, h,
                    spawnAlpha: 0,
                    graceTimer: 0.9,
                    pulsePhase: Math.random() * Math.PI * 2,
                });
                return true;
            }
        }
        return false;
    }

    _trySpawnMoving(player, speedMult = 1.0) {
        for (let attempt = 0; attempt < 30; attempt++) {
            const axis = Math.random() < 0.5 ? 'x' : 'y';
            const w = axis === 'x' ? 84 : 24;
            const h = axis === 'x' ? 24 : 84;
            const travel = axis === 'x' ? 190 + Math.random() * 120 : 140 + Math.random() * 100;

            const minX = ARENA.wallThickness + 56 + Math.random() * (ARENA.width - ARENA.wallThickness * 2 - 112 - (axis === 'x' ? travel + w : w));
            const minY = ARENA.wallThickness + 56 + Math.random() * (ARENA.height - ARENA.wallThickness * 2 - 112 - (axis === 'y' ? travel + h : h));
            const maxX = axis === 'x' ? minX + travel : minX;
            const maxY = axis === 'y' ? minY + travel : minY;

            const box = {
                x: minX,
                y: minY,
                w: axis === 'x' ? travel + w : w,
                h: axis === 'y' ? travel + h : h,
            };

            if (this._isRectSafe(box, player, 20)) {
                const phase = Math.random() * Math.PI * 2;
                const t = 0.5 + 0.5 * Math.sin(phase);
                this.obstacles.push({
                    id: this._idCounter++,
                    type: 'moving',
                    axis,
                    x: minX + (maxX - minX) * t,
                    y: minY + (maxY - minY) * t,
                    w, h,
                    minX, maxX, minY, maxY,
                    phase,
                    dir: 1,
                    lastPos: axis === 'x' ? minX + (maxX - minX) * t : minY + (maxY - minY) * t,
                    baseSpeed: 1.15 + Math.random() * 0.45,
                    speedMult,
                    spawnAlpha: 0,
                    graceTimer: 1.2,
                    pulsePhase: Math.random() * Math.PI * 2,
                });
                return true;
            }
        }
        return false;
    }

    _trySpawnRotating(player, speedMult = 1.0) {
        const halfLen = 76;
        const halfThick = 10;
        for (let attempt = 0; attempt < 30; attempt++) {
            const margin = ARENA.wallThickness + halfLen + 42;
            const cx = margin + Math.random() * (ARENA.width - margin * 2);
            const cy = margin + Math.random() * (ARENA.height - margin * 2);

            if (player && dist(cx, cy, player.x, player.y) < halfLen + 100) continue;

            let blocked = false;
            for (const o of this.obstacles) {
                if (o.type === 'static' || o.type === 'moving') {
                    const ox = o.type === 'moving' ? Math.min(o.minX, o.x) : o.x;
                    const oy = o.type === 'moving' ? Math.min(o.minY, o.y) : o.y;
                    const ow = o.type === 'moving' ? (o.axis === 'x' ? o.maxX - o.minX + o.w : o.w) : o.w;
                    const oh = o.type === 'moving' ? (o.axis === 'y' ? o.maxY - o.minY + o.h : o.h) : o.h;
                    if (circleRect(cx, cy, halfLen + 26, ox, oy, ow, oh)) {
                        blocked = true;
                        break;
                    }
                } else if (o.type === 'rotating') {
                    if (dist(cx, cy, o.cx, o.cy) < halfLen + o.halfLen + 40) {
                        blocked = true;
                        break;
                    }
                }
            }
            if (!blocked) {
                this.obstacles.push({
                    id: this._idCounter++,
                    type: 'rotating',
                    cx, cy,
                    halfLen,
                    halfThick,
                    angle: Math.random() * Math.PI * 2,
                    angularSpeed: (Math.random() < 0.5 ? 1 : -1) * (1.1 + Math.random() * 0.4),
                    speedMult,
                    spawnAlpha: 0,
                    graceTimer: 1.5,
                    pulsePhase: Math.random() * Math.PI * 2,
                });
                return true;
            }
        }
        return false;
    }

    _spawnPulseMine(player) {
        // Place near player's general zone to punish standing still or camping!
        const angle = Math.random() * Math.PI * 2;
        const offset = 30 + Math.random() * 140;
        const pad = ARENA.wallThickness + 68;
        const x = Math.min(ARENA.width - pad, Math.max(pad, player.x + Math.cos(angle) * offset));
        const y = Math.min(ARENA.height - pad, Math.max(pad, player.y + Math.sin(angle) * offset));
        this.pulseMines.push({
            x, y,
            radius: 76,
            age: 0,
            chargeDuration: 1.75,
            activeDuration: 0.36,
            detonated: false,
        });
    }

    _spawnLaser(player) {
        const horiz = Math.random() < 0.55;
        const pad = ARENA.wallThickness + 52;
        // Aim close enough to player lane so they must actively step aside
        const jitter = (Math.random() - 0.5) * 110;
        const pos = horiz
            ? Math.min(ARENA.height - pad, Math.max(pad, player.y + jitter))
            : Math.min(ARENA.width - pad, Math.max(pad, player.x + jitter));
        this.lasers.push({
            horiz,
            pos,
            halfWidth: 11,
            age: 0,
            chargeDuration: 1.55,
            activeDuration: 0.48,
            fired: false,
        });
    }

    update(dt, player, speedFactor = 1.0, tier = null, events = null) {
        for (const o of this.obstacles) {
            o.spawnAlpha = Math.min(1, o.spawnAlpha + dt * 1.6);
            o.graceTimer = Math.max(0, (o.graceTimer || 0) - dt);
            o.pulsePhase += dt * 3.5;

            if (o.type === 'moving') {
                o.phase += dt * o.baseSpeed * (o.speedMult || 1) * speedFactor;
                const t = 0.5 + 0.5 * Math.sin(o.phase);
                const nextPos = o.axis === 'x'
                    ? o.minX + (o.maxX - o.minX) * t
                    : o.minY + (o.maxY - o.minY) * t;
                o.dir = nextPos >= o.lastPos ? 1 : -1;
                o.lastPos = nextPos;
                if (o.axis === 'x') o.x = nextPos;
                else o.y = nextPos;
            } else if (o.type === 'rotating') {
                o.angle += dt * o.angularSpeed * (o.speedMult || 1) * speedFactor;
            }
        }

        // Pulse hazard mines (anti-camping pressure!)
        if (tier && tier.pulseInterval > 0) {
            this.nextPulseTimer -= dt * speedFactor;
            if (this.nextPulseTimer <= 0) {
                this._spawnPulseMine(player);
                this.nextPulseTimer = tier.pulseInterval * (0.85 + Math.random() * 0.3);
                if (events && events.onPulseCharge) events.onPulseCharge();
            }
        }
        for (let i = this.pulseMines.length - 1; i >= 0; i--) {
            const m = this.pulseMines[i];
            m.age += dt * speedFactor;
            if (!m.detonated && m.age >= m.chargeDuration) {
                m.detonated = true;
                if (events && events.onPulseDetonate) events.onPulseDetonate(m);
            }
            if (m.age >= m.chargeDuration + m.activeDuration) {
                this.pulseMines.splice(i, 1);
            }
        }

        // Sweeper laser beams
        if (tier && tier.laserInterval > 0) {
            this.nextLaserTimer -= dt * speedFactor;
            if (this.nextLaserTimer <= 0) {
                this._spawnLaser(player);
                this.nextLaserTimer = tier.laserInterval * (0.85 + Math.random() * 0.3);
                if (events && events.onLaserCharge) events.onLaserCharge();
            }
        }
        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const l = this.lasers[i];
            l.age += dt * speedFactor;
            if (!l.fired && l.age >= l.chargeDuration) {
                l.fired = true;
                if (events && events.onLaserFire) events.onLaserFire(l);
            }
            if (l.age >= l.chargeDuration + l.activeDuration) {
                this.lasers.splice(i, 1);
            }
        }

        // Golden collectibles
        this.nextCollectibleTimer -= dt;
        if (this.nextCollectibleTimer <= 0 && this.collectibles.length < GAMEPLAY.maxCollectibles) {
            this._spawnCollectible(player);
            this.nextCollectibleTimer =
                GAMEPLAY.collectibleIntervalMin +
                Math.random() * (GAMEPLAY.collectibleIntervalMax - GAMEPLAY.collectibleIntervalMin);
        }

        for (let i = this.collectibles.length - 1; i >= 0; i--) {
            const c = this.collectibles[i];
            c.age += dt;
            c.pulse += dt * 5.0;
            if (c.age >= c.lifetime) this.collectibles.splice(i, 1);
        }
    }

    findSafePoint(radius, player, minPlayerDist = 110) {
        const margin = ARENA.wallThickness + radius + 34;
        for (let attempt = 0; attempt < 40; attempt++) {
            const x = margin + Math.random() * (ARENA.width - margin * 2);
            const y = margin + Math.random() * (ARENA.height - margin * 2);
            if (player && dist(x, y, player.x, player.y) < minPlayerDist) continue;
            if (this.isPointBlocked(x, y, radius + 18)) continue;
            return { x, y };
        }
        return null;
    }

    isPointBlocked(x, y, radius) {
        for (const o of this.obstacles) {
            if (o.type === 'static' || o.type === 'moving') {
                if (circleRect(x, y, radius, o.x, o.y, o.w, o.h)) return true;
            } else if (o.type === 'rotating') {
                const { ax, ay, bx, by } = this.getRotatingEndpoints(o);
                if (circleCapsule(x, y, radius, ax, ay, bx, by, o.halfThick)) return true;
            }
        }
        return false;
    }

    _spawnCollectible(player) {
        const pt = this.findSafePoint(GAMEPLAY.collectibleRadius, player, 120);
        if (!pt) return false;
        this.collectibles.push({
            x: pt.x,
            y: pt.y,
            radius: GAMEPLAY.collectibleRadius,
            age: 0,
            lifetime: GAMEPLAY.collectibleLifetime,
            pulse: Math.random() * Math.PI * 2,
        });
        return true;
    }

    getRotatingEndpoints(o) {
        const dx = Math.cos(o.angle) * o.halfLen;
        const dy = Math.sin(o.angle) * o.halfLen;
        return { ax: o.cx - dx, ay: o.cy - dy, bx: o.cx + dx, by: o.cy + dy };
    }

    resolvePlayerCollisions(player, phaseActive = false) {
        if (phaseActive) return { hitHazard: false };

        let hitHazard = false;
        let hitX = player.x;
        let hitY = player.y;

        for (const o of this.obstacles) {
            const isGrace = (o.graceTimer || 0) > 0;
            if (o.type === 'static') {
                resolveCircleRect(player, o);
            } else if (o.type === 'moving') {
                if (!isGrace && circleRect(player.x, player.y, player.hitboxRadius, o.x, o.y, o.w, o.h)) {
                    hitHazard = true; hitX = player.x; hitY = player.y;
                }
                resolveCircleRect(player, o);
            } else if (o.type === 'rotating') {
                const { ax, ay, bx, by } = this.getRotatingEndpoints(o);
                if (!isGrace && circleCapsule(player.x, player.y, player.hitboxRadius, ax, ay, bx, by, o.halfThick)) {
                    hitHazard = true; hitX = player.x; hitY = player.y;
                }
                resolveCircleCapsule(player, ax, ay, bx, by, o.halfThick);
            }
        }

        // Active Pulse Mine blast check
        for (const m of this.pulseMines) {
            if (m.detonated && dist(player.x, player.y, m.x, m.y) <= m.radius + player.hitboxRadius * 0.6) {
                hitHazard = true; hitX = player.x; hitY = player.y;
            }
        }

        // Active Sweeper Laser beam check
        for (const l of this.lasers) {
            if (!l.fired) continue;
            if (l.horiz && Math.abs(player.y - l.pos) <= l.halfWidth + player.hitboxRadius * 0.6) {
                hitHazard = true; hitX = player.x; hitY = player.y;
            } else if (!l.horiz && Math.abs(player.x - l.pos) <= l.halfWidth + player.hitboxRadius * 0.6) {
                hitHazard = true; hitX = player.x; hitY = player.y;
            }
        }

        return { hitHazard, hitX, hitY };
    }

    checkCollectibles(player) {
        const collected = [];
        for (let i = this.collectibles.length - 1; i >= 0; i--) {
            const c = this.collectibles[i];
            if (dist(player.x, player.y, c.x, c.y) <= player.radius + c.radius + 5) {
                collected.push(c);
                this.collectibles.splice(i, 1);
            }
        }
        return collected;
    }

    render(ctx, options = {}) {
        const glowScale = options.glowScale ?? 1;
        const time = options.time ?? 0;
        const phaseActive = Boolean(options.phaseActive);

        // 1. Floor-layer telegraphs: Pulse Mines & Sweeper Lasers
        this._renderPulseMines(ctx, glowScale, time, phaseActive);
        this._renderLasers(ctx, glowScale, time, phaseActive);

        // 2. Golden Collectibles (Additive halo + faceted crystal)
        for (const c of this.collectibles) {
            const fadeOut = c.age > c.lifetime - 2.5 ? Math.max(0, (c.lifetime - c.age) / 2.5) : 1;
            const bob = Math.sin(c.pulse) * 2.5;
            const r = c.radius + Math.sin(c.pulse * 1.4) * 1.4;

            ctx.save();
            ctx.translate(c.x, c.y + bob);
            ctx.globalAlpha = fadeOut;

            if (glowScale > 0) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 3.0);
                grad.addColorStop(0, `rgba(255, 209, 102, ${0.55 * glowScale})`);
                grad.addColorStop(0.5, `rgba(245, 158, 11, ${0.18 * glowScale})`);
                grad.addColorStop(1, 'rgba(255, 209, 102, 0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(0, 0, r * 3.0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // Spinning outer diamond ring
            ctx.save();
            ctx.rotate(-time * 2.4);
            ctx.strokeStyle = 'rgba(255, 209, 102, 0.5)';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
            ctx.restore();

            ctx.rotate(time * 2.2 + c.pulse * 0.25);
            ctx.fillStyle = PALETTE.collectible;
            ctx.strokeStyle = '#FFFBEB';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(0, -r * 1.1);
            ctx.lineTo(r * 0.85, 0);
            ctx.lineTo(0, r * 1.1);
            ctx.lineTo(-r * 0.85, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 3. Solid & Kinetic Obstacles
        for (const o of this.obstacles) {
            const isGrace = (o.graceTimer || 0) > 0;
            const alpha = o.spawnAlpha * (phaseActive ? 0.34 : 1.0) * (isGrace ? 0.52 + 0.24 * Math.sin(time * 18) : 1.0);

            if (o.type === 'static') this._renderStatic(ctx, o, alpha, glowScale, time);
            else if (o.type === 'moving') this._renderMoving(ctx, o, alpha, glowScale, time, isGrace);
            else if (o.type === 'rotating') this._renderRotating(ctx, o, alpha, glowScale, time, isGrace);
        }
    }

    _renderPulseMines(ctx, glowScale, time, phaseActive) {
        for (const m of this.pulseMines) {
            ctx.save();
            ctx.translate(m.x, m.y);
            ctx.globalAlpha = phaseActive ? 0.35 : 1.0;

            if (!m.detonated) {
                const p = Math.min(1, m.age / m.chargeDuration);
                const danger = p > 0.68;

                // Danger blast footprint fill
                ctx.fillStyle = danger
                    ? `rgba(255, 56, 96, ${0.14 + p * 0.2})`
                    : `rgba(255, 110, 60, ${0.06 + p * 0.1})`;
                ctx.beginPath();
                ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
                ctx.fill();

                // Outer dashed blast perimeter
                ctx.strokeStyle = danger ? PALETTE.danger : '#FB923C';
                ctx.lineWidth = 2;
                ctx.setLineDash([8, 6]);
                ctx.lineDashOffset = -time * 40;
                ctx.beginPath();
                ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);

                // Expanding inner charge circle reaching rim right at detonation!
                ctx.fillStyle = `rgba(255, 56, 96, ${0.12 + p * 0.26})`;
                ctx.beginPath();
                ctx.arc(0, 0, m.radius * p, 0, Math.PI * 2);
                ctx.fill();

                // Blinking warning core
                const blink = Math.sin(time * (12 + p * 28)) > 0 ? '#FFFFFF' : PALETTE.danger;
                ctx.fillStyle = blink;
                ctx.beginPath();
                ctx.arc(0, 0, 5 + p * 3, 0, Math.PI * 2);
                ctx.fill();
            } else {
                // Active explosion plasma disk!
                const t = (m.age - m.chargeDuration) / m.activeDuration;
                const fade = Math.max(0, 1 - t);
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                const g = ctx.createRadialGradient(0, 0, 4, 0, 0, m.radius * 1.15);
                g.addColorStop(0, `rgba(255, 255, 255, ${fade * 0.95})`);
                g.addColorStop(0.45, `rgba(255, 56, 96, ${fade * 0.78})`);
                g.addColorStop(1, 'rgba(255, 56, 96, 0)');
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(0, 0, m.radius * 1.15, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();

                ctx.strokeStyle = '#FFFFFF';
                ctx.globalAlpha = fade;
                ctx.lineWidth = 3.5;
                if (glowScale > 0) {
                    ctx.shadowColor = PALETTE.danger;
                    ctx.shadowBlur = 18 * glowScale;
                }
                ctx.beginPath();
                ctx.arc(0, 0, m.radius * (0.94 + t * 0.08), 0, Math.PI * 2);
                ctx.stroke();
            }

            ctx.restore();
        }
    }

    _renderLasers(ctx, glowScale, time, phaseActive) {
        const wt = ARENA.wallThickness;
        for (const l of this.lasers) {
            ctx.save();
            ctx.globalAlpha = phaseActive ? 0.35 : 1.0;

            const x1 = l.horiz ? wt : l.pos;
            const y1 = l.horiz ? l.pos : wt;
            const x2 = l.horiz ? ARENA.width - wt : l.pos;
            const y2 = l.horiz ? l.pos : ARENA.height - wt;

            if (!l.fired) {
                const p = Math.min(1, l.age / l.chargeDuration);
                const flash = p > 0.72 ? (Math.sin(time * 42) > 0 ? 1 : 0.45) : 0.85;

                // Soft warning corridor band
                ctx.fillStyle = `rgba(255, 56, 96, ${(0.05 + p * 0.14) * flash})`;
                if (l.horiz) ctx.fillRect(wt, l.pos - l.halfWidth, ARENA.width - wt * 2, l.halfWidth * 2);
                else ctx.fillRect(l.pos - l.halfWidth, wt, l.halfWidth * 2, ARENA.height - wt * 2);

                // Crisp flickering targeting laser sightline
                ctx.strokeStyle = p > 0.7 ? '#FFFFFF' : PALETTE.danger;
                ctx.lineWidth = 1.5 + p * 2;
                ctx.globalAlpha = (0.45 + p * 0.5) * flash;
                ctx.setLineDash([12, 8]);
                ctx.lineDashOffset = -time * 120;
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
                ctx.setLineDash([]);
            } else {
                // High-energy fired plasma beam!
                const t = (l.age - l.chargeDuration) / l.activeDuration;
                const fade = Math.max(0, 1 - t * 0.65);
                const wScale = 1 + Math.sin(time * 65) * 0.18;

                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                // Outer crimson bloom
                ctx.strokeStyle = PALETTE.danger;
                ctx.globalAlpha = fade * 0.6;
                ctx.lineWidth = l.halfWidth * 3.1 * wScale;
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();

                // Mid hot magenta core
                ctx.strokeStyle = '#FF8FA8';
                ctx.globalAlpha = fade * 0.9;
                ctx.lineWidth = l.halfWidth * 1.45 * wScale;
                ctx.stroke();

                // Blazing white center beam
                ctx.strokeStyle = '#FFFFFF';
                ctx.globalAlpha = fade;
                ctx.lineWidth = Math.max(2, l.halfWidth * 0.65 * fade);
                ctx.stroke();
                ctx.restore();
            }

            // Wall-mounted mechanical emitter pods
            ctx.globalAlpha = 1;
            const pods = [[x1, y1], [x2, y2]];
            for (const [px, py] of pods) {
                ctx.fillStyle = '#141B2D';
                ctx.strokeStyle = l.fired ? '#FFFFFF' : PALETTE.danger;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(px, py, l.fired ? 11 : 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = l.fired ? '#FFFFFF' : PALETTE.danger;
                ctx.beginPath();
                ctx.arc(px, py, l.fired ? 5 : 3.2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
    }

    _renderStatic(ctx, o, alpha, glowScale, time) {
        ctx.save();
        ctx.globalAlpha = alpha;

        // 3D cast drop shadow onto the deck floor
        ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
        this._roundRect(ctx, o.x + 6, o.y + 8, o.w, o.h, 8);
        ctx.fill();

        // Outer armored brushed-metal monolith casing
        const metalGrad = ctx.createLinearGradient(o.x, o.y, o.x + o.w, o.y + o.h);
        metalGrad.addColorStop(0, '#1D2944');
        metalGrad.addColorStop(0.5, '#0F172A');
        metalGrad.addColorStop(1, '#090F1E');
        ctx.fillStyle = metalGrad;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 2;
        this._roundRect(ctx, o.x, o.y, o.w, o.h, 8);
        ctx.fill();
        ctx.stroke();

        // Diagonal industrial caution stripes inside clip
        ctx.save();
        this._roundRect(ctx, o.x + 3, o.y + 3, o.w - 6, o.h - 6, 5);
        ctx.clip();
        ctx.strokeStyle = 'rgba(100, 175, 225, 0.14)';
        ctx.lineWidth = 3;
        const step = 13;
        for (let sx = -o.h; sx < o.w + o.h; sx += step) {
            ctx.beginPath();
            ctx.moveTo(o.x + sx, o.y);
            ctx.lineTo(o.x + sx + o.h, o.y + o.h);
            ctx.stroke();
        }
        ctx.restore();

        // Recessed glowing neon energy strip inside monolith
        const horiz = o.w >= o.h;
        const p = 0.72 + 0.28 * Math.sin(time * 3 + o.pulsePhase);
        if (glowScale > 0) {
            ctx.shadowColor = '#00F5D4';
            ctx.shadowBlur = 10 * glowScale;
        }
        ctx.fillStyle = `rgba(0, 245, 212, ${0.52 * p})`;
        if (horiz) ctx.fillRect(o.x + 14, o.y + o.h * 0.5 - 2, o.w - 28, 4);
        else ctx.fillRect(o.x + o.w * 0.5 - 2, o.y + 14, 4, o.h - 28);

        // Top bevel specular highlight
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(226, 242, 255, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(o.x + 8, o.y + 1.5);
        ctx.lineTo(o.x + o.w - 8, o.y + 1.5);
        ctx.stroke();

        // Corner LED bolts
        ctx.fillStyle = 'rgba(0, 245, 212, 0.85)';
        ctx.fillRect(o.x + 6, o.y + 6, 4, 4);
        ctx.fillRect(o.x + o.w - 10, o.y + 6, 4, 4);
        ctx.fillRect(o.x + 6, o.y + o.h - 10, 4, 4);
        ctx.fillRect(o.x + o.w - 10, o.y + o.h - 10, 4, 4);

        ctx.restore();
    }

    _renderMoving(ctx, o, alpha, glowScale, time, isGrace) {
        ctx.save();

        // Recessed magnetic track channel on floor
        ctx.globalAlpha = 0.42 * alpha;
        ctx.fillStyle = 'rgba(255, 56, 96, 0.08)';
        ctx.strokeStyle = 'rgba(255, 56, 96, 0.45)';
        ctx.lineWidth = 1.6;
        if (o.axis === 'x') {
            this._roundRect(ctx, o.minX + 4, o.y + o.h * 0.5 - 5, o.maxX - o.minX + o.w - 8, 10, 5);
            ctx.fill(); ctx.stroke();
        } else {
            this._roundRect(ctx, o.x + o.w * 0.5 - 5, o.minY + 4, 10, o.maxY - o.minY + o.h - 8, 5);
            ctx.fill(); ctx.stroke();
        }

        // End mechanical anchor pylons
        const ends = o.axis === 'x'
            ? [[o.minX + 6, o.y + o.h * 0.5], [o.maxX + o.w - 6, o.y + o.h * 0.5]]
            : [[o.x + o.w * 0.5, o.minY + 6], [o.x + o.w * 0.5, o.maxY + o.h - 6]];
        ctx.globalAlpha = alpha;
        for (const [ex, ey] of ends) {
            ctx.fillStyle = '#192238';
            ctx.strokeStyle = PALETTE.danger;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(ex, ey, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        // Barrier body with additive crimson glow
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        this._roundRect(ctx, o.x + 4, o.y + 6, o.w, o.h, 7);
        ctx.fill();

        if (glowScale > 0) {
            ctx.shadowColor = PALETTE.danger;
            ctx.shadowBlur = (isGrace ? 8 : 18) * glowScale;
        }
        const bGrad = ctx.createLinearGradient(o.x, o.y, o.x + o.w, o.y + o.h);
        bGrad.addColorStop(0, 'rgba(136, 19, 55, 0.9)');
        bGrad.addColorStop(0.5, 'rgba(255, 56, 96, 0.72)');
        bGrad.addColorStop(1, 'rgba(136, 19, 55, 0.9)');
        ctx.fillStyle = bGrad;
        ctx.strokeStyle = '#FF99B0';
        ctx.lineWidth = 2;
        this._roundRect(ctx, o.x, o.y, o.w, o.h, 7);
        ctx.fill();
        ctx.stroke();

        // Blazing plasma core filament
        ctx.shadowBlur = 0;
        const coreA = 0.75 + 0.25 * Math.sin(time * 12 + o.pulsePhase);
        ctx.globalAlpha = alpha * coreA;
        ctx.fillStyle = '#FFFFFF';
        if (o.axis === 'x') ctx.fillRect(o.x + 10, o.y + o.h * 0.5 - 2, o.w - 20, 4);
        else ctx.fillRect(o.x + o.w * 0.5 - 2, o.y + 10, 4, o.h - 20);

        ctx.restore();
    }

    _renderRotating(ctx, o, alpha, glowScale, time, isGrace) {
        ctx.save();
        ctx.translate(o.cx, o.cy);

        // Danger sweep radar cone showing rotation direction clearly
        const sweepDir = o.angularSpeed >= 0 ? 1 : -1;
        ctx.save();
        ctx.rotate(o.angle);
        ctx.globalAlpha = alpha * 0.16;
        const coneGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, o.halfLen);
        coneGrad.addColorStop(0, 'rgba(255, 56, 96, 0.05)');
        coneGrad.addColorStop(1, 'rgba(255, 56, 96, 0.45)');
        ctx.fillStyle = coneGrad;
        for (const base of [0, Math.PI]) {
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, o.halfLen, base, base + sweepDir * 0.45, sweepDir < 0);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();

        // Faint swept danger ring
        ctx.globalAlpha = alpha * 0.2;
        ctx.strokeStyle = PALETTE.danger;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, o.halfLen, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Rotating plasma blade
        ctx.save();
        ctx.rotate(o.angle);
        ctx.globalAlpha = alpha;
        if (glowScale > 0) {
            ctx.shadowColor = PALETTE.danger;
            ctx.shadowBlur = (isGrace ? 8 : 22) * glowScale;
        }
        ctx.fillStyle = 'rgba(255, 56, 96, 0.42)';
        ctx.strokeStyle = '#FF99B0';
        ctx.lineWidth = 2;
        this._roundRect(ctx, -o.halfLen, -o.halfThick, o.halfLen * 2, o.halfThick * 2, o.halfThick);
        ctx.fill();
        ctx.stroke();

        // White-hot inner energy beam
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-o.halfLen + 12, 0);
        ctx.lineTo(o.halfLen - 12, 0);
        ctx.stroke();

        // Glowing blade tip emitter nodes
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-o.halfLen + 5, 0, 4, 0, Math.PI * 2);
        ctx.arc(o.halfLen - 5, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Heavy armored central turret hub
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#121B30';
        ctx.strokeStyle = PALETTE.danger;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Spinning core reactor ring inside hub
        ctx.save();
        ctx.rotate(-o.angle * 2.2);
        ctx.strokeStyle = '#FF99B0';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = Math.sin(time * 11 + o.pulsePhase) > 0 ? '#FFFFFF' : PALETTE.danger;
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
    }
}
