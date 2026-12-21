/**
 * Core Game Simulation & State Machine for ECHO RUNNER.
 * Orchestrates fixed-step physics, timestamped Echo recording/playback,
 * obstacles, power-ups, scoring, particles, audio, rendering, and UI updates.
 */

import {
    ARENA,
    GAMEPLAY,
    PALETTE,
    POWERUPS,
    PREDICTION,
    QUALITY_PRESETS,
    SCORING,
    getDifficultyTier,
} from './config.js';
import { StorageManager } from './storage.js';
import { AudioManager } from './audio.js';
import { InputManager } from './input.js';
import { MovementRecorder } from './recording.js';
import { Player } from './player.js';
import { Echo, renderEchoWarning } from './echo.js';
import { ObstacleManager } from './obstacle.js';
import { PowerUpManager } from './powerups.js';
import { ScoringSystem } from './scoring.js';
import { ParticleSystem } from './particles.js';
import { EffectsManager } from './effects.js';
import { sweptCircleCircle } from './collision.js';

export class EchoRunnerGame {
    constructor(canvas, ui) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.ui = ui;

        this.storage = new StorageManager();
        this.settings = this.storage.getSettings();
        this.audio = new AudioManager(this.settings);
        this.player = new Player();
        this.recorder = new MovementRecorder();
        this.obstacles = new ObstacleManager();
        this.powerups = new PowerUpManager();
        this.scoring = new ScoringSystem(this.storage);
        this.particles = new ParticleSystem();
        this.effects = new EffectsManager();

        this.input = new InputManager({
            onPauseToggle: () => this.togglePause(),
            onAbility: () => this.triggerAbility(),
        });

        this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'freezing' | 'gameover'
        this.echoes = [];
        this.totalEchoesCreated = 0;
        this.nextEchoTime = GAMEPLAY.echoInterval;
        this.warningSoundPlayedFor = 0;
        this.warningState = { active: false, x: 0, y: 0, progress: 0 };

        this.menuEchoes = [];
        this._initMenuEchoes();

        this.simTime = 0;
        this.visualTime = 0;
        this.deathPos = { x: ARENA.width * 0.5, y: ARENA.height * 0.5 };
        this.gameOverOrbitAngle = 0;
        this.finalSummary = null;
        this.lastHudUpdate = 0;
        this._accumulator = 0;
        this._trailEmitAccum = 0;
        this._grazeCooldown = 0;
        this._rafId = null;
        this._lastFrameTs = 0;

        this.viewportW = 1280;
        this.viewportH = 720;
        this.scale = 1;
        this.offsetX = 0;
        this.offsetY = 0;

        this._boundLoop = this._loop.bind(this);
        this._boundResize = this.resize.bind(this);
        this._boundVisibility = this._onVisibilityChange.bind(this);
        this._boundFirstGesture = this._onFirstGesture.bind(this);

        this._applyQualitySettings();
    }

    init() {
        this.input.attach();
        window.addEventListener('resize', this._boundResize);
        document.addEventListener('visibilitychange', this._boundVisibility);
        window.addEventListener('pointerdown', this._boundFirstGesture, { once: true });
        window.addEventListener('keydown', this._boundFirstGesture, { once: true });

        this.resize();
        this.ui.syncSettings(this.settings);
        this.ui.setBestScore(this.scoring.bestScore, this.scoring.bestTime);
        this.ui.showScreen('menu');

        this._lastFrameTs = performance.now();
        this._rafId = requestAnimationFrame(this._boundLoop);
    }

    _onFirstGesture() {
        this.audio.unlock();
        if (this.state === 'playing') {
            this.audio.startMusic();
        }
    }

    _onVisibilityChange() {
        if (document.hidden && this.state === 'playing') {
            this.pauseGame();
        }
        this._lastFrameTs = performance.now();
    }

    resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.viewportW = w;
        this.viewportH = h;
        this.canvas.width = Math.max(1, Math.floor(w * dpr));
        this.canvas.height = Math.max(1, Math.floor(h * dpr));
        this.canvas.style.width = `${w}px`;
        this.canvas.style.height = `${h}px`;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Scale the virtual arena with breathing room for HUD bars
        const isCompact = w < 768;
        const padX = isCompact ? 10 : 28;
        const padTop = isCompact ? 62 : 70;
        const padBottom = isCompact ? 86 : 74;
        const availW = Math.max(240, w - padX * 2);
        const availH = Math.max(200, h - padTop - padBottom);
        this.scale = Math.min(availW / ARENA.width, availH / ARENA.height);
        this.offsetX = (w - ARENA.width * this.scale) * 0.5;
        this.offsetY = padTop + (availH - ARENA.height * this.scale) * 0.5;
    }

    _applyQualitySettings() {
        const q = QUALITY_PRESETS[this.settings.quality] || QUALITY_PRESETS.high;
        this.quality = q;
        this.particles.setMaxParticles(q.maxParticles);
        this.particles.initAmbient(q.ambientCount);
    }

    _initMenuEchoes() {
        this.menuEchoes = [];
        const centers = [
            { cx: 210, cy: 175, rx: 120, ry: 78, speed: 0.65, phase: 0.2 },
            { cx: 770, cy: 425, rx: 130, ry: 82, speed: -0.58, phase: 1.9 },
            { cx: 720, cy: 175, rx: 105, ry: 70, speed: 0.72, phase: 3.5 },
            { cx: 250, cy: 435, rx: 115, ry: 68, speed: -0.66, phase: 4.7 },
            { cx: 490, cy: 300, rx: 240, ry: 130, speed: 0.44, phase: 0.9 },
        ];
        centers.forEach((c, idx) => {
            this.menuEchoes.push({
                id: idx + 1,
                ...c,
                trail: [],
                x: c.cx + Math.cos(c.phase) * c.rx,
                y: c.cy + Math.sin(c.phase) * c.ry,
                angle: 0,
            });
        });
    }

    startGame() {
        this.audio.unlock();
        this.audio.playUiClick();

        this.player.reset();
        this.recorder.reset();
        this.obstacles.reset();
        this.powerups.reset();
        this.scoring.reset();
        this.scoring.refreshBestFromStorage();
        this.particles.clearDynamic();
        this.effects.reset();

        this.echoes = [];
        this.totalEchoesCreated = 0;
        this.simTime = 0;
        this.nextEchoTime = GAMEPLAY.echoInterval;
        this.warningSoundPlayedFor = 0;
        this.warningState = { active: false, x: 0, y: 0, progress: 0 };
        this._accumulator = 0;
        this._trailEmitAccum = 0;
        this._grazeCooldown = 0;
        this.finalSummary = null;

        // Seed initial recording sample at t=0
        this.recorder.record(0, this.player.getRecordState(), true);

        this.state = 'playing';
        this.input.clearKeys();
        this.input.setGameplayActive(true);
        this.audio.setIntensity(0);
        this.audio.startMusic();
        this.ui.showScreen('hud');
        this._pushHudSnapshot(true);
    }

    pauseGame() {
        if (this.state !== 'playing') return;
        this.audio.playUiClick();
        this.state = 'paused';
        this.input.setGameplayActive(false);
        this.ui.showScreen('pause');
    }

    resumeGame() {
        if (this.state !== 'paused') return;
        this.audio.playUiClick();
        this.state = 'playing';
        this.input.clearKeys();
        this.input.setGameplayActive(true);
        this._lastFrameTs = performance.now();
        this.ui.showScreen('hud');
    }

    togglePause() {
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
    }

    returnToMenu() {
        this.audio.playUiClick();
        this.state = 'menu';
        this.input.setGameplayActive(false);
        this.input.clearKeys();
        this.audio.stopMusic();
        this.effects.reset();
        this.particles.clearDynamic();
        this.scoring.refreshBestFromStorage();
        this.ui.setBestScore(this.scoring.bestScore, this.scoring.bestTime);
        this.ui.showScreen('menu');
    }

    triggerAbility() {
        if (this.state !== 'playing') return;
        const activated = this.powerups.triggerHeld();
        if (!activated) return;
        this._handlePowerupActivated(activated, this.player.x, this.player.y);
        this._pushHudSnapshot(true);
    }

    _handlePowerupActivated(type, x, y) {
        const def = POWERUPS.types[type];
        this.audio.playPowerupActivate(type);
        this.effects.flash(def.color, type === 'clear' ? 0.34 : 0.16);
        this.particles.spawnPopup(x, y - 24, def.name, def.color);
        this.particles.spawnRing(x, y, type === 'clear' ? 520 : 120, def.color, type === 'clear' ? 0.72 : 0.48, type === 'clear' ? 4.5 : 2.8);

        if (type === 'clear') {
            this.effects.shake(12, 0.38, this.settings.reducedMotion);
            const cleared = this.echoes.length;
            for (const e of this.echoes) {
                this.particles.emit(e.x, e.y, {
                    count: 16,
                    color: PALETTE.echoAlt,
                    speedMin: 60,
                    speedMax: 220,
                    shape: 'diamond',
                });
                this.particles.spawnRing(e.x, e.y, 44, PALETTE.clear, 0.36, 2);
            }
            this.echoes = [];
            if (cleared > 0) {
                const bonus = cleared * SCORING.echoClearBonusPerEcho;
                this.scoring.addBonus(bonus, false);
                this.particles.spawnPopup(this.player.x, this.player.y - 46, `+${bonus} EMP`, PALETTE.clear);
            }
        } else {
            this.particles.emit(x, y, {
                count: 14,
                color: def.color,
                speedMin: 40,
                speedMax: 150,
                shape: 'spark',
            });
        }
    }

    updateSettings(partial) {
        this.settings = { ...this.settings, ...partial };
        this.storage.saveSettings(this.settings);
        this.audio.applySettings(this.settings);
        this._applyQualitySettings();
        this.ui.syncSettings(this.settings);
    }

    resetRecords() {
        this.storage.clearRecords();
        this.scoring.refreshBestFromStorage();
        this.ui.setBestScore(0, 0);
        this.audio.playUiClick();
    }

    _loop(ts) {
        const rawDt = (ts - this._lastFrameTs) / 1000;
        this._lastFrameTs = ts;
        const dt = Math.min(GAMEPLAY.maxDt, Math.max(0, rawDt));
        this.visualTime += dt;

        this._update(dt);
        this._render();

        this._rafId = requestAnimationFrame(this._boundLoop);
    }

    _update(dt) {
        if (this.state === 'paused') {
            // Complete simulation freeze during pause (spec requirement)
            return;
        }

        if (this.state === 'menu') {
            const tier = getDifficultyTier(0);
            this.effects.update(dt, tier, this.settings.reducedMotion);
            this.particles.update(dt, 0.5, this.settings.reducedMotion);
            this._updateMenuEchoes(dt);
            return;
        }

        if (this.state === 'freezing') {
            const tier = getDifficultyTier(this.simTime);
            this.effects.update(dt, tier, this.settings.reducedMotion);
            this.particles.update(dt, tier.atmosphere, this.settings.reducedMotion);
            if (!this.effects.consumeFreeze(dt)) {
                this._finalizeGameOver();
            }
            return;
        }

        if (this.state === 'gameover') {
            const tier = getDifficultyTier(this.simTime);
            this.effects.update(dt, tier, this.settings.reducedMotion);
            this.particles.update(dt, tier.atmosphere, this.settings.reducedMotion);
            this.gameOverOrbitAngle += dt * (this.settings.reducedMotion ? 0.3 : 0.72);
            return;
        }

        // === PLAYING STATE (Fixed substep for accurate recording & swept collision) ===
        this._accumulator += dt;
        const step = GAMEPLAY.fixedStep;
        let substeps = 0;
        while (this._accumulator >= step && substeps < 8) {
            this._stepSimulation(step);
            this._accumulator -= step;
            substeps++;
            if (this.state !== 'playing') break;
        }
        // Prevent spiral of death if tab lags momentarily
        if (this._accumulator > step * 4) this._accumulator = 0;

        // Ambient & particle updates at display dt
        const tier = getDifficultyTier(this.simTime);
        this.effects.update(dt, tier, this.settings.reducedMotion);
        this.particles.update(dt, tier.atmosphere, this.settings.reducedMotion);

        // Emit subtle player movement trail particles
        if (this.state === 'playing' && this.player.speed > 45) {
            this._trailEmitAccum += dt;
            if (this._trailEmitAccum >= 0.04) {
                this._trailEmitAccum = 0;
                const col = this.player.phaseActive ? PALETTE.phase : PALETTE.player;
                this.particles.spawnTrail(this.player.x, this.player.y, col, this.player.animState === 'fast' ? 2.6 : 1.9);
            }
        }

        // Throttled DOM HUD update (~15Hz) so zero unnecessary DOM churn occurs
        if (this.visualTime - this.lastHudUpdate >= 0.066) {
            this._pushHudSnapshot(false);
        }
    }

    _stepSimulation(dt) {
        this.simTime += dt;
        const tier = getDifficultyTier(this.simTime);
        this.audio.setIntensity(tier.atmosphere);
        this._grazeCooldown = Math.max(0, this._grazeCooldown - dt);

        // Sync obstacle complexity smoothly with difficulty tier
        this.obstacles.syncWithTier(tier, this.player);

        // Update power-ups & pickups
        this.powerups.update(dt, this.obstacles, this.player);
        this.player.shieldActive = this.powerups.isShieldActive();
        this.player.phaseActive = this.powerups.isPhaseActive();
        this.player.slowActive = this.powerups.isSlowActive();

        // Update player movement & illuminate floor deck beneath player
        const moveVec = this.input.getMoveVector();
        this.player.update(dt, moveVec, this.quality.trailLength, this.settings.reducedMotion);
        this.effects.paintTile(this.player.x, this.player.y, 'cyan', this.player.speed > 40 ? 0.92 : 0.45);

        // Resolve obstacle collisions (static blocks, moving/rotating/mines/lasers trigger hazard hit)
        const obsResult = this.obstacles.resolvePlayerCollisions(this.player, this.player.phaseActive);
        if (obsResult.hitHazard && this.player.invulnTimer <= 0) {
            const survived = this._handleDangerImpact(obsResult.hitX, obsResult.hitY, 'obstacle');
            if (!survived) return;
        }

        // Record player state continuously on simulation clock
        this.recorder.record(this.simTime, this.player.getRecordState());

        // Check golden collectibles (builds COMBO multiplier!)
        const collected = this.obstacles.checkCollectibles(this.player);
        for (const c of collected) {
            const pts = this.scoring.addBonus(SCORING.collectibleBonus, true, true);
            this.audio.playCollectible();
            this.particles.emit(c.x, c.y, {
                count: 18,
                color: PALETTE.collectible,
                speedMin: 55,
                speedMax: 210,
                shape: 'diamond',
            });
            this.particles.spawnRing(c.x, c.y, 48, PALETTE.collectible, 0.38, 2.5);
            const label = this.scoring.combo > 1 ? `+${pts} ×${this.scoring.combo}` : `+${pts}`;
            this.particles.spawnPopup(c.x, c.y - 14, label, PALETTE.collectible, this.scoring.combo > 1 ? 1.15 : 1.0);
        }

        // Check power-up pickups
        const pickedUp = this.powerups.checkPickups(this.player);
        for (const ev of pickedUp) {
            const def = POWERUPS.types[ev.type];
            if (ev.action === 'stored') {
                this.audio.playPowerupPickup();
                this.particles.emit(ev.x, ev.y, {
                    count: 16,
                    color: def.color,
                    speedMin: 45,
                    speedMax: 155,
                    shape: 'spark',
                });
                this.particles.spawnPopup(ev.x, ev.y - 18, `${def.short} READY`, def.color);
            } else {
                this._handlePowerupActivated(ev.type, ev.x, ev.y);
            }
            this._pushHudSnapshot(true);
        }

        // Update moving, rotating, pulse mine, and sweeper laser hazards
        const obsSpeedFactor = this.powerups.getObstacleSpeedFactor();
        this.obstacles.update(dt, this.player, obsSpeedFactor, tier, {
            onPulseCharge: () => this.audio.playPulseCharge(),
            onPulseDetonate: (m) => {
                this.audio.playPulseDetonate();
                this.effects.shake(7, 0.24, this.settings.reducedMotion);
                this.effects.paintTile(m.x, m.y, 'danger', 1.0);
                this.particles.spawnRing(m.x, m.y, m.radius * 1.35, PALETTE.danger, 0.42, 4);
                this.particles.emit(m.x, m.y, {
                    count: 22,
                    color: PALETTE.danger,
                    speedMin: 80,
                    speedMax: 260,
                    shape: 'spark',
                });
            },
            onLaserCharge: () => this.audio.playLaserCharge(),
            onLaserFire: (l) => {
                this.audio.playLaserFire();
                this.effects.shake(9, 0.26, this.settings.reducedMotion);
                this.effects.flash(PALETTE.danger, 0.14);
                const steps = 12;
                for (let s = 0; s <= steps; s++) {
                    const lx = l.horiz ? ARENA.wallThickness + ((ARENA.width - ARENA.wallThickness * 2) * s) / steps : l.pos;
                    const ly = l.horiz ? l.pos : ARENA.wallThickness + ((ARENA.height - ARENA.wallThickness * 2) * s) / steps;
                    this.effects.paintTile(lx, ly, 'danger', 0.85);
                }
            },
        });

        // Echo warning indicator before next spawn
        const timeToNext = this.nextEchoTime - this.simTime;
        if (timeToNext <= GAMEPLAY.echoWarningLead && timeToNext > 0) {
            const spawnT = Math.max(0, this.nextEchoTime - GAMEPLAY.echoDuration);
            const futureStart = this.recorder.sampleAt(spawnT);
            if (futureStart) {
                this.warningState = {
                    active: true,
                    x: futureStart.x,
                    y: futureStart.y,
                    progress: Math.min(1, Math.max(0, 1 - timeToNext / GAMEPLAY.echoWarningLead)),
                };
            }
            if (this.warningSoundPlayedFor < this.nextEchoTime) {
                this.warningSoundPlayedFor = this.nextEchoTime;
                this.audio.playEchoWarning();
            }
        } else {
            this.warningState.active = false;
        }

        // Spawn a new Echo every 5 seconds with exact preceding 5s clip
        if (this.simTime >= this.nextEchoTime) {
            this._spawnEcho(this.nextEchoTime);
            this.nextEchoTime += GAMEPLAY.echoInterval;
            this.warningState.active = false;
        }

        // Update all active Echoes (with escalating playback speed!), swept collision, graze & proximity tension
        const echoSpeedFactor = this.powerups.getEchoSpeedFactor() * tier.echoSpeedMult;
        let closestDist = Infinity;
        for (let i = 0; i < this.echoes.length; i++) {
            const echo = this.echoes[i];
            echo.update(dt, echoSpeedFactor, this.quality.echoTrailLength, this.settings.reducedMotion);
            this.effects.paintTile(echo.x, echo.y, 'violet', 0.72);

            if (!echo.isLethal) continue;

            const d = Math.hypot(this.player.x - echo.x, this.player.y - echo.y);
            if (d < closestDist) closestDist = d;

            if (this.player.invulnTimer <= 0) {
                const hit = sweptCircleCircle(
                    this.player.prevX, this.player.prevY,
                    this.player.x, this.player.y,
                    this.player.hitboxRadius,
                    echo.prevX, echo.prevY,
                    echo.x, echo.y,
                    echo.hitboxRadius
                );
                if (hit) {
                    const survived = this._handleDangerImpact((this.player.x + echo.x) * 0.5, (this.player.y + echo.y) * 0.5, 'echo');
                    if (!survived) return;
                } else if (d <= GAMEPLAY.grazeDistance && this._grazeCooldown <= 0) {
                    // Reward bold near-miss dodges!
                    this._grazeCooldown = GAMEPLAY.grazeCooldown;
                    this.player.grazeFlash = 1.0;
                    const pts = this.scoring.addGraze();
                    this.audio.playGraze();
                    this.particles.spawnArc(this.player.x, this.player.y, echo.x, echo.y, PALETTE.collectible, 0.22);
                    this.particles.emit((this.player.x + echo.x) * 0.5, (this.player.y + echo.y) * 0.5, {
                        count: 10,
                        color: PALETTE.collectible,
                        speedMin: 60,
                        speedMax: 160,
                        shape: 'spark',
                    });
                    this.particles.spawnPopup(
                        this.player.x,
                        this.player.y - 26,
                        `GRAZE +${pts}`,
                        PALETTE.collectible,
                        0.95
                    );
                }
            }
        }

        // Screen edge danger pulse as Echoes close in
        const prox = closestDist < GAMEPLAY.proximityWarnDist
            ? Math.max(0, 1 - closestDist / GAMEPLAY.proximityWarnDist)
            : 0;
        this.effects.setProximityDanger(prox);

        // Scoring & milestones
        const scoreRes = this.scoring.update(dt);
        if (scoreRes.milestoneTriggered) {
            this.audio.playMilestone();
            this.effects.triggerArenaPulse(PALETTE.player);
            this.particles.spawnPopup(
                this.player.x,
                this.player.y - 32,
                `+${scoreRes.bonusAwarded}`,
                PALETTE.player
            );
        }
        if (scoreRes.newBestCrossed) {
            this.audio.playNewBest();
            this.particles.spawnPopup(this.player.x, this.player.y - 54, 'NEW BEST!', PALETTE.collectible, 1.25);
            this.particles.emit(this.player.x, this.player.y, {
                count: 26,
                color: PALETTE.collectible,
                speedMin: 70,
                speedMax: 220,
                shape: 'diamond',
            });
        }
    }

    _spawnEcho(endTimestamp) {
        const startTimestamp = Math.max(0, endTimestamp - GAMEPLAY.echoDuration);
        const clip = this.recorder.extractWindow(startTimestamp, endTimestamp);
        if (!clip || clip.length < 2) return;

        this.totalEchoesCreated += 1;
        const echo = new Echo(this.totalEchoesCreated, clip, GAMEPLAY.echoDuration, GAMEPLAY.echoLoopMode);

        // Enforce safety cap by recycling oldest Echo
        if (this.echoes.length >= GAMEPLAY.maxActiveEchoes) {
            const oldest = this.echoes.shift();
            if (oldest) {
                this.particles.emit(oldest.x, oldest.y, { count: 8, color: PALETTE.echo, speedMax: 90 });
            }
        }

        this.echoes.push(echo);
        this.audio.playEchoSpawn();
        this.effects.triggerArenaPulse();
        this.effects.flash(PALETTE.echo, 0.11);
        this.particles.spawnRing(echo.x, echo.y, 78, PALETTE.echoAlt, 0.52, 3);
        this.particles.emit(echo.x, echo.y, {
            count: 16,
            color: PALETTE.echoAlt,
            speedMin: 40,
            speedMax: 160,
            shape: 'diamond',
        });
        this._pushHudSnapshot(true);
    }

    _handleDangerImpact(hitX, hitY, source) {
        // Shield protects against one lethal impact!
        if (this.powerups.consumeShield()) {
            this.player.shieldActive = false;
            this.player.invulnTimer = GAMEPLAY.shieldInvulnDuration;
            this.player.hitFlash = 0.6;
            this.audio.playShieldBreak();
            this.effects.shake(10, 0.3, this.settings.reducedMotion);
            this.effects.flash(PALETTE.shield, 0.28);
            this.particles.spawnRing(hitX, hitY, 110, PALETTE.shield, 0.45, 4);
            this.particles.emit(hitX, hitY, {
                count: 22,
                color: PALETTE.shield,
                speedMin: 60,
                speedMax: 240,
                shape: 'spark',
            });
            this.particles.spawnPopup(hitX, hitY - 22, 'SHIELD BROKEN', PALETTE.shield);
            this._pushHudSnapshot(true);
            return true;
        }

        // Lethal hit -> freeze frame & explosion -> Game Over
        this.player.alive = false;
        this.player.hitFlash = 1.0;
        this.deathPos = { x: this.player.x, y: this.player.y };
        this.input.setGameplayActive(false);

        this.audio.playCollision();
        this.effects.freeze(GAMEPLAY.gameOverFreezeDuration);
        this.effects.shake(16, 0.55, this.settings.reducedMotion);
        this.effects.flash(PALETTE.danger, 0.42);
        this.particles.spawnRing(hitX, hitY, 145, PALETTE.danger, 0.62, 5);
        this.particles.spawnRing(hitX, hitY, 95, source === 'echo' ? PALETTE.echoAlt : '#FFA3B5', 0.48, 3);
        this.particles.emit(hitX, hitY, {
            count: 34,
            color: PALETTE.player,
            speedMin: 60,
            speedMax: 290,
            sizeMin: 2.5,
            sizeMax: 5.5,
            shape: 'diamond',
        });
        this.particles.emit(hitX, hitY, {
            count: 28,
            color: PALETTE.danger,
            speedMin: 80,
            speedMax: 260,
            sizeMin: 2,
            sizeMax: 5,
            shape: 'spark',
        });

        this.state = 'freezing';
        return false;
    }

    _finalizeGameOver() {
        const summary = this.scoring.finalize();
        this.finalSummary = {
            ...summary,
            totalEchoes: this.totalEchoesCreated,
            activeEchoes: this.echoes.length,
        };
        this.gameOverOrbitAngle = 0;
        this.audio.playGameOver();
        if (summary.isNewBest) {
            this.audio.playNewBest();
            this.particles.emit(ARENA.width * 0.5, ARENA.height * 0.35, {
                count: 40,
                color: PALETTE.collectible,
                speedMin: 90,
                speedMax: 300,
                shape: 'diamond',
                lifeMin: 0.6,
                lifeMax: 1.4,
            });
        }
        this.state = 'gameover';
        this.ui.showGameOver(this.finalSummary);
    }

    _updateMenuEchoes(dt) {
        for (const m of this.menuEchoes) {
            const prevX = m.x;
            const prevY = m.y;
            m.phase += dt * m.speed;
            m.x = m.cx + Math.cos(m.phase) * m.rx;
            m.y = m.cy + Math.sin(m.phase * 1.25) * m.ry;
            m.angle = Math.atan2(m.y - prevY, m.x - prevX);
            m.trail.push({ x: m.x, y: m.y });
            if (m.trail.length > 26) m.trail.shift();
            this.effects.paintTile(m.x, m.y, m.id % 2 === 0 ? 'cyan' : 'violet', 0.65);
        }
    }

    _shouldShowPrediction() {
        if (this.settings.predictionMode === 'off') return false;
        if (this.settings.predictionMode === 'on') return true;
        return this.simTime >= PREDICTION.unlockTime || this.powerups.isSlowActive();
    }

    _render() {
        const ctx = this.ctx;
        const tier = this.state === 'menu' ? getDifficultyTier(0) : getDifficultyTier(this.simTime);
        const glowScale = this.quality.glowScale;
        const slowActive = this.state === 'playing' && this.powerups.isSlowActive();

        // 1. Full viewport deep ambient backdrop
        this.effects.renderOuterBackdrop(ctx, this.viewportW, this.viewportH, this.visualTime, tier);

        // 2. Transform into centered virtual arena with screen shake
        const shake = this.effects.getShakeOffset();
        ctx.save();
        ctx.translate(this.offsetX + shake.x, this.offsetY + shake.y);
        ctx.scale(this.scale, this.scale);

        // 3. Arena floor, animated grid, border & ambient motes
        const echoProgress = this.state === 'playing' || this.state === 'paused'
            ? Math.min(1, Math.max(0, 1 - (this.nextEchoTime - this.simTime) / GAMEPLAY.echoInterval))
            : (this.visualTime * 0.22) % 1;
        this.effects.renderArena(ctx, this.visualTime, tier, glowScale, slowActive, this.settings.reducedMotion, echoProgress);
        this.particles.renderAmbient(ctx, tier.ambientAlpha);

        if (this.state === 'menu') {
            this._renderMenuScene(ctx, glowScale);
        } else {
            // Obstacles & collectibles
            this.obstacles.render(ctx, {
                glowScale,
                time: this.visualTime,
                phaseActive: this.player.phaseActive,
            });

            // Power-up pickups
            this.powerups.render(ctx, this.visualTime, glowScale);

            // Upcoming Echo warning distortion
            if (this.state === 'playing' || this.state === 'paused') {
                renderEchoWarning(ctx, this.warningState, this.visualTime, glowScale, this.settings.reducedMotion);
            }

            // Echo prediction paths (faint, short lookahead)
            if (this._shouldShowPrediction() && (this.state === 'playing' || this.state === 'paused')) {
                const lookahead = slowActive ? PREDICTION.lookaheadSeconds * 1.45 : PREDICTION.lookaheadSeconds;
                for (let i = 0; i < this.echoes.length; i++) {
                    this.echoes[i].renderPrediction(ctx, this.visualTime, lookahead);
                }
            }

            // Active Echoes
            for (let i = 0; i < this.echoes.length; i++) {
                this.echoes[i].render(ctx, {
                    glowScale,
                    reducedMotion: this.settings.reducedMotion,
                    slowActive,
                    speedMult: tier.echoSpeedMult,
                    time: this.visualTime,
                });
            }

            // Game Over dramatic surrounding Echo phantoms around death spot
            if (this.state === 'gameover') {
                this._renderGameOverRing(ctx, glowScale);
            }

            // Main Player
            this.player.render(ctx, {
                glowScale,
                reducedMotion: this.settings.reducedMotion,
                time: this.visualTime,
            });

            // Dynamic particles, shockwave rings, popups
            this.particles.render(ctx, glowScale);
        }

        // Flash & optional subtle scanlines inside arena
        this.effects.renderOverlays(ctx, this.quality.scanlines);

        ctx.restore();
    }

    _renderMenuScene(ctx, glowScale) {
        // Showcase spinning neon reactor rings & chasing additive-bloom ships behind the translucent menu card
        const t = this.visualTime;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const m of this.menuEchoes) {
            if (m.trail.length > 1) {
                for (let i = 1; i < m.trail.length; i++) {
                    const p0 = m.trail[i - 1];
                    const p1 = m.trail[i];
                    const frac = i / m.trail.length;
                    const color = m.id % 2 === 0 ? PALETTE.player : PALETTE.echoHot;
                    ctx.beginPath();
                    ctx.moveTo(p0.x, p0.y);
                    ctx.lineTo(p1.x, p1.y);
                    ctx.strokeStyle = color;
                    ctx.globalAlpha = frac * frac * 0.45;
                    ctx.lineWidth = frac * 10;
                    ctx.lineCap = 'round';
                    ctx.stroke();

                    ctx.strokeStyle = '#FFFFFF';
                    ctx.globalAlpha = frac * frac * 0.24;
                    ctx.lineWidth = frac * 2.8;
                    ctx.stroke();
                }
            }

            ctx.save();
            ctx.translate(m.x, m.y);
            ctx.rotate(m.angle);
            const col = m.id % 2 === 0 ? PALETTE.player : PALETTE.echoAlt;
            ctx.globalAlpha = 0.85;
            if (glowScale > 0) {
                ctx.shadowColor = col;
                ctx.shadowBlur = 20 * glowScale;
            }
            ctx.beginPath();
            ctx.moveTo(18, 0);
            ctx.lineTo(2, 9);
            ctx.lineTo(-4, 15);
            ctx.lineTo(-14, 10.5);
            ctx.lineTo(-9, 0);
            ctx.lineTo(-14, -10.5);
            ctx.lineTo(-4, -15);
            ctx.lineTo(2, -9);
            ctx.closePath();
            ctx.fillStyle = m.id % 2 === 0 ? 'rgba(0, 245, 212, 0.32)' : 'rgba(168, 85, 247, 0.36)';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.restore();
        }

        // Subtle showcase pulse rings around menu arena
        const pr = 120 + ((t * 90) % 340);
        const pa = Math.max(0, 1 - pr / 460) * 0.2;
        ctx.globalAlpha = pa;
        ctx.strokeStyle = PALETTE.echoAlt;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ARENA.width * 0.5, ARENA.height * 0.5, pr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    _renderGameOverRing(ctx, glowScale) {
        const count = Math.min(8, Math.max(4, this.echoes.length || 5));
        const r = 74;
        ctx.save();
        ctx.translate(this.deathPos.x, this.deathPos.y);

        ctx.strokeStyle = 'rgba(255, 69, 103, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (let i = 0; i < count; i++) {
            const a = this.gameOverOrbitAngle + (i * Math.PI * 2) / count;
            const ex = Math.cos(a) * r;
            const ey = Math.sin(a) * r;
            ctx.save();
            ctx.translate(ex, ey);
            ctx.rotate(a + Math.PI); // Facing inward toward player's final position
            ctx.globalAlpha = 0.72;
            if (glowScale > 0) {
                ctx.shadowColor = PALETTE.echo;
                ctx.shadowBlur = 10 * glowScale;
            }
            ctx.beginPath();
            ctx.moveTo(12, 0);
            ctx.lineTo(-2, 9);
            ctx.lineTo(-10, 6);
            ctx.lineTo(-6, 0);
            ctx.lineTo(-10, -6);
            ctx.lineTo(-2, -9);
            ctx.closePath();
            ctx.fillStyle = 'rgba(168, 85, 247, 0.5)';
            ctx.fill();
            ctx.strokeStyle = PALETTE.echoAlt;
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.restore();
        }

        // Cross marker at final death spot
        ctx.strokeStyle = PALETTE.danger;
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(-10, -10);
        ctx.lineTo(10, 10);
        ctx.moveTo(10, -10);
        ctx.lineTo(-10, 10);
        ctx.stroke();
        ctx.restore();
    }

    _pushHudSnapshot(force = false) {
        if (!force && this.visualTime - this.lastHudUpdate < 0.06) return;
        this.lastHudUpdate = this.visualTime;
        const tier = getDifficultyTier(this.simTime);
        const timeToNext = Math.max(0, this.nextEchoTime - this.simTime);
        this.ui.updateHud({
            score: this.scoring.score,
            elapsed: this.scoring.elapsed,
            bestScore: Math.max(this.scoring.bestScore, this.scoring.score),
            combo: this.scoring.combo,
            activeEchoes: this.echoes.length,
            totalEchoes: this.totalEchoesCreated,
            timeToNextEcho: timeToNext,
            echoInterval: GAMEPLAY.echoInterval,
            tierLabel: tier.label,
            powerups: this.powerups.getHudSnapshot(),
            predictionActive: this._shouldShowPrediction(),
        });
    }

    destroy() {
        if (this._rafId !== null) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
        window.removeEventListener('resize', this._boundResize);
        document.removeEventListener('visibilitychange', this._boundVisibility);
        window.removeEventListener('pointerdown', this._boundFirstGesture);
        window.removeEventListener('keydown', this._boundFirstGesture);
        this.input.detach();
        this.audio.dispose();
    }
}
