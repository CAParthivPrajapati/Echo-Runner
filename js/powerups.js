/**
 * Power-up system: Slow Motion, Shield, Phase, and Echo Clear.
 * Pickups can be stored in the SPACE ability slot (so players can trigger
 * them tactically). Picking up a new power-up while holding one auto-activates it.
 */

import { POWERUPS } from './config.js';
import { dist } from './collision.js';

export class PowerUpManager {
    constructor() {
        this.reset();
    }

    reset() {
        this.pickups = [];
        this.heldType = null;      // Stored ability ready for SPACE
        this.active = {
            slow: 0,
            shield: 0,
            phase: 0,
            clear: 0,
        };
        this.cooldowns = {
            slow: 0,
            shield: 0,
            phase: 0,
            clear: 0,
        };
        this.globalCooldown = 0;
        this.spawnTimer = POWERUPS.firstSpawnDelay;
    }

    _pickRandomType() {
        const defs = Object.values(POWERUPS.types);
        const total = defs.reduce((acc, d) => acc + d.weight, 0);
        let r = Math.random() * total;
        for (const d of defs) {
            r -= d.weight;
            if (r <= 0) return d.id;
        }
        return defs[0].id;
    }

    update(dt, obstacleManager, player) {
        // Decay active effect timers
        for (const key of Object.keys(this.active)) {
            if (this.active[key] > 0) {
                this.active[key] = Math.max(0, this.active[key] - dt);
            }
        }
        // Decay cooldowns
        for (const key of Object.keys(this.cooldowns)) {
            if (this.cooldowns[key] > 0) {
                this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
            }
        }
        this.globalCooldown = Math.max(0, this.globalCooldown - dt);

        // Spawn timer
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && this.pickups.length < POWERUPS.maxOnField) {
            const pt = obstacleManager.findSafePoint(POWERUPS.pickupRadius, player, 140);
            if (pt) {
                const typeId = this._pickRandomType();
                this.pickups.push({
                    type: typeId,
                    x: pt.x,
                    y: pt.y,
                    radius: POWERUPS.pickupRadius,
                    age: 0,
                    lifetime: POWERUPS.pickupLifetime,
                    pulse: Math.random() * Math.PI * 2,
                });
            }
            this.spawnTimer =
                POWERUPS.spawnIntervalMin +
                Math.random() * (POWERUPS.spawnIntervalMax - POWERUPS.spawnIntervalMin);
        }

        // Age pickups
        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const p = this.pickups[i];
            p.age += dt;
            p.pulse += dt * 3.8;
            if (p.age >= p.lifetime) {
                this.pickups.splice(i, 1);
            }
        }
    }

    /**
     * Check player overlap with power-up pickups.
     * Returns array of { type, action: 'stored' | 'activated', x, y }
     */
    checkPickups(player) {
        const events = [];
        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const p = this.pickups[i];
            if (dist(player.x, player.y, p.x, p.y) <= player.radius + p.radius + 4) {
                this.pickups.splice(i, 1);
                if (!this.heldType) {
                    this.heldType = p.type;
                    events.push({ type: p.type, action: 'stored', x: p.x, y: p.y });
                } else {
                    // Already holding an ability -> activate immediately
                    this.activate(p.type);
                    events.push({ type: p.type, action: 'activated', x: p.x, y: p.y });
                }
            }
        }
        return events;
    }

    canActivateHeld() {
        if (!this.heldType) return false;
        if (this.globalCooldown > 0) return false;
        if ((this.cooldowns[this.heldType] || 0) > 0) return false;
        return true;
    }

    triggerHeld() {
        if (!this.canActivateHeld()) return null;
        const type = this.heldType;
        this.heldType = null;
        this.activate(type);
        return type;
    }

    activate(type) {
        const def = POWERUPS.types[type];
        if (!def) return false;
        this.active[type] = def.duration;
        this.cooldowns[type] = def.cooldown;
        this.globalCooldown = POWERUPS.globalCooldown;
        return true;
    }

    consumeShield() {
        if (this.active.shield > 0) {
            this.active.shield = 0;
            return true;
        }
        return false;
    }

    getEchoSpeedFactor() {
        return this.active.slow > 0 ? POWERUPS.types.slow.echoSpeedFactor : 1.0;
    }

    getObstacleSpeedFactor() {
        return this.active.slow > 0 ? POWERUPS.types.slow.obstacleSpeedFactor : 1.0;
    }

    isShieldActive() {
        return this.active.shield > 0;
    }

    isPhaseActive() {
        return this.active.phase > 0;
    }

    isSlowActive() {
        return this.active.slow > 0;
    }

    getHudSnapshot() {
        return {
            heldType: this.heldType,
            canTrigger: this.canActivateHeld(),
            globalCooldown: this.globalCooldown,
            active: Object.entries(this.active)
                .filter(([, rem]) => rem > 0)
                .map(([id, rem]) => ({
                    id,
                    name: POWERUPS.types[id].name,
                    short: POWERUPS.types[id].short,
                    color: POWERUPS.types[id].color,
                    remaining: rem,
                    ratio: Math.min(1, rem / POWERUPS.types[id].duration),
                })),
        };
    }

    render(ctx, time = 0, glowScale = 1) {
        for (const p of this.pickups) {
            const def = POWERUPS.types[p.type];
            const fadeOut = p.age > p.lifetime - 3.0 ? Math.max(0, (p.lifetime - p.age) / 3.0) : 1;
            const pulse = 1 + 0.08 * Math.sin(p.pulse);
            const r = p.radius * pulse;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.globalAlpha = fadeOut;

            // Soft colored aura
            if (glowScale > 0) {
                const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.2);
                grad.addColorStop(0, `${def.color}55`);
                grad.addColorStop(1, `${def.color}00`);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
                ctx.fill();
            }

            // Rotating outer hexagon badge
            ctx.save();
            ctx.rotate(time * 1.15);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = (i * Math.PI) / 3;
                const hx = Math.cos(a) * r;
                const hy = Math.sin(a) * r;
                if (i === 0) ctx.moveTo(hx, hy);
                else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fillStyle = 'rgba(8, 11, 22, 0.85)';
            ctx.fill();
            ctx.strokeStyle = def.color;
            ctx.lineWidth = 2.2;
            if (glowScale > 0) {
                ctx.shadowColor = def.color;
                ctx.shadowBlur = 12 * glowScale;
            }
            ctx.stroke();
            ctx.restore();

            // Distinct glyph per power-up type
            ctx.shadowBlur = 0;
            ctx.strokeStyle = def.color;
            ctx.fillStyle = def.color;
            ctx.lineWidth = 2;
            if (p.type === 'slow') {
                // Clock icon
                ctx.beginPath();
                ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(0, -4);
                ctx.lineTo(0, 0);
                ctx.lineTo(3.5, 2);
                ctx.stroke();
            } else if (p.type === 'shield') {
                // Shield crest
                ctx.beginPath();
                ctx.moveTo(0, -7.5);
                ctx.lineTo(6.5, -4);
                ctx.lineTo(5.5, 3);
                ctx.lineTo(0, 8);
                ctx.lineTo(-5.5, 3);
                ctx.lineTo(-6.5, -4);
                ctx.closePath();
                ctx.stroke();
            } else if (p.type === 'phase') {
                // Overlapping twin diamonds
                ctx.beginPath();
                ctx.moveTo(-2, -6.5);
                ctx.lineTo(3, 0);
                ctx.lineTo(-2, 6.5);
                ctx.lineTo(-7, 0);
                ctx.closePath();
                ctx.stroke();
                ctx.globalAlpha = fadeOut * 0.65;
                ctx.beginPath();
                ctx.moveTo(3, -6.5);
                ctx.lineTo(8, 0);
                ctx.lineTo(3, 6.5);
                ctx.lineTo(-2, 0);
                ctx.closePath();
                ctx.stroke();
            } else if (p.type === 'clear') {
                // Starburst EMP
                for (let i = 0; i < 4; i++) {
                    const a = (i * Math.PI) / 4;
                    ctx.beginPath();
                    ctx.moveTo(Math.cos(a) * -7.5, Math.sin(a) * -7.5);
                    ctx.lineTo(Math.cos(a) * 7.5, Math.sin(a) * 7.5);
                    ctx.stroke();
                }
                ctx.beginPath();
                ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
                ctx.fill();
            }

            // Tiny crisp label beneath pickup
            ctx.globalAlpha = fadeOut * 0.85;
            ctx.font = '700 8.5px Rajdhani, Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = def.color;
            ctx.fillText(def.short, 0, r + 11);

            ctx.restore();
        }
    }
}
