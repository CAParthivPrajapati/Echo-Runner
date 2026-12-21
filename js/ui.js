/**
 * DOM UI controller for ECHO RUNNER.
 * Manages screen transitions, HUD rendering, Settings, Pause, Game Over,
 * and live animated mini-canvas demos inside the How to Play modal.
 */

import { POWERUPS } from './config.js';
import { ScoringSystem } from './scoring.js';

export class UIController {
    constructor() {
        this.els = {
            menuScreen: document.getElementById('menu-screen'),
            hudLayer: document.getElementById('hud-layer'),
            pauseScreen: document.getElementById('pause-screen'),
            gameOverScreen: document.getElementById('gameover-screen'),
            howToModal: document.getElementById('howto-modal'),
            settingsModal: document.getElementById('settings-modal'),

            // Buttons
            playBtn: document.getElementById('btn-play'),
            howToBtn: document.getElementById('btn-howto'),
            settingsBtn: document.getElementById('btn-settings'),
            pauseBtn: document.getElementById('btn-pause'),
            resumeBtn: document.getElementById('btn-resume'),
            pauseRestartBtn: document.getElementById('btn-pause-restart'),
            pauseMenuBtn: document.getElementById('btn-pause-menu'),
            pauseMuteBtn: document.getElementById('btn-pause-mute'),
            goRestartBtn: document.getElementById('btn-go-restart'),
            goMenuBtn: document.getElementById('btn-go-menu'),
            howToCloseBtn: document.getElementById('btn-howto-close'),
            howToPlayBtn: document.getElementById('btn-howto-play'),
            settingsCloseBtn: document.getElementById('btn-settings-close'),
            resetRecordsBtn: document.getElementById('btn-reset-records'),

            // Menu values
            menuBestScore: document.getElementById('menu-best-score'),
            menuBestTime: document.getElementById('menu-best-time'),

            // HUD values
            hudScore: document.getElementById('hud-score'),
            hudTime: document.getElementById('hud-time'),
            hudBest: document.getElementById('hud-best'),
            hudCombo: document.getElementById('hud-combo'),
            hudEchoActive: document.getElementById('hud-echo-active'),
            hudEchoTotal: document.getElementById('hud-echo-total'),
            hudEchoRing: document.getElementById('hud-echo-ring-fg'),
            hudEchoCountdown: document.getElementById('hud-echo-countdown'),
            hudTier: document.getElementById('hud-tier'),
            hudHeldSlot: document.getElementById('hud-held-slot'),
            hudHeldIcon: document.getElementById('hud-held-icon'),
            hudHeldLabel: document.getElementById('hud-held-label'),
            hudActiveList: document.getElementById('hud-active-powerups'),
            hudPredictBadge: document.getElementById('hud-predict-badge'),

            // Mobile controls
            mobileControls: document.getElementById('mobile-controls'),
            joystick: document.getElementById('virtual-joystick'),
            joystickKnob: document.getElementById('joystick-knob'),
            mobileAbilityBtn: document.getElementById('btn-mobile-ability'),
            mobileAbilityLabel: document.getElementById('mobile-ability-label'),

            // Game Over values
            goNewBestBanner: document.getElementById('go-new-best'),
            goScore: document.getElementById('go-score'),
            goTime: document.getElementById('go-time'),
            goEchoes: document.getElementById('go-echoes'),
            goBest: document.getElementById('go-best'),

            // Settings inputs
            optMusic: document.getElementById('opt-music'),
            optMusicVal: document.getElementById('opt-music-val'),
            optSfx: document.getElementById('opt-sfx'),
            optSfxVal: document.getElementById('opt-sfx-val'),
            optMute: document.getElementById('opt-mute'),
            optQuality: document.getElementById('opt-quality'),
            optReducedMotion: document.getElementById('opt-reduced-motion'),
            optPrediction: document.getElementById('opt-prediction'),

            // How to play animated canvases
            demoCanvas1: document.getElementById('howto-demo-1'),
            demoCanvas2: document.getElementById('howto-demo-2'),
            demoCanvas3: document.getElementById('howto-demo-3'),
        };

        this._demoRaf = null;
        this._demoStart = 0;
        this._lastScreen = 'menu';
    }

    bind(game) {
        this.game = game;

        this.els.playBtn.addEventListener('click', () => game.startGame());
        this.els.howToBtn.addEventListener('click', () => {
            game.audio.unlock();
            game.audio.playUiClick();
            this.openModal('howto');
        });
        this.els.settingsBtn.addEventListener('click', () => {
            game.audio.unlock();
            game.audio.playUiClick();
            this.openModal('settings');
        });

        this.els.pauseBtn.addEventListener('click', () => game.togglePause());
        this.els.resumeBtn.addEventListener('click', () => game.resumeGame());
        this.els.pauseRestartBtn.addEventListener('click', () => game.startGame());
        this.els.pauseMenuBtn.addEventListener('click', () => game.returnToMenu());
        this.els.pauseMuteBtn.addEventListener('click', () => {
            game.audio.unlock();
            game.updateSettings({ muted: !game.settings.muted });
            game.audio.playUiClick();
        });

        this.els.goRestartBtn.addEventListener('click', () => game.startGame());
        this.els.goMenuBtn.addEventListener('click', () => game.returnToMenu());

        this.els.howToCloseBtn.addEventListener('click', () => {
            game.audio.playUiClick();
            this.closeModals();
        });
        this.els.howToPlayBtn.addEventListener('click', () => {
            this.closeModals();
            game.startGame();
        });
        this.els.settingsCloseBtn.addEventListener('click', () => {
            game.audio.playUiClick();
            this.closeModals();
        });

        this.els.hudHeldSlot.addEventListener('click', () => {
            game.triggerAbility();
        });

        // Close modal when clicking backdrop
        [this.els.howToModal, this.els.settingsModal].forEach((modal) => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    game.audio.playUiClick();
                    this.closeModals();
                }
            });
        });

        // Settings bindings
        this.els.optMusic.addEventListener('input', (e) => {
            const v = Number(e.target.value) / 100;
            this.els.optMusicVal.textContent = `${e.target.value}%`;
            game.updateSettings({ musicVolume: v });
        });
        this.els.optSfx.addEventListener('input', (e) => {
            const v = Number(e.target.value) / 100;
            this.els.optSfxVal.textContent = `${e.target.value}%`;
            game.updateSettings({ sfxVolume: v });
        });
        this.els.optMute.addEventListener('change', (e) => {
            game.audio.unlock();
            game.updateSettings({ muted: e.target.checked });
        });
        this.els.optQuality.addEventListener('change', (e) => {
            game.updateSettings({ quality: e.target.value });
        });
        this.els.optReducedMotion.addEventListener('change', (e) => {
            game.updateSettings({ reducedMotion: e.target.checked });
        });
        this.els.optPrediction.addEventListener('change', (e) => {
            game.updateSettings({ predictionMode: e.target.value });
        });
        this.els.resetRecordsBtn.addEventListener('click', () => {
            game.resetRecords();
        });

        // Bind mobile touch controls
        game.input.bindMobileControls(
            this.els.joystick,
            this.els.joystickKnob,
            this.els.mobileAbilityBtn
        );
    }

    showScreen(name) {
        this._lastScreen = name;
        this.els.menuScreen.classList.toggle('is-active', name === 'menu');
        this.els.hudLayer.classList.toggle('is-active', name === 'hud' || name === 'pause');
        this.els.pauseScreen.classList.toggle('is-active', name === 'pause');
        this.els.gameOverScreen.classList.toggle('is-active', name === 'gameover');
        this.els.mobileControls.classList.toggle('is-active', name === 'hud');
        if (name !== 'menu') {
            this.closeModals();
        }
    }

    openModal(which) {
        this.closeModals();
        if (which === 'howto') {
            this.els.howToModal.classList.add('is-active');
            this._startHowToDemos();
        } else if (which === 'settings') {
            this.els.settingsModal.classList.add('is-active');
        }
    }

    closeModals() {
        this.els.howToModal.classList.remove('is-active');
        this.els.settingsModal.classList.remove('is-active');
        this._stopHowToDemos();
    }

    setBestScore(score, timeSec = 0) {
        this.els.menuBestScore.textContent = String(score);
        if (this.els.menuBestTime) {
            this.els.menuBestTime.textContent = ScoringSystem.formatTime(timeSec);
        }
    }

    syncSettings(settings) {
        const musicPct = Math.round(settings.musicVolume * 100);
        const sfxPct = Math.round(settings.sfxVolume * 100);
        this.els.optMusic.value = String(musicPct);
        this.els.optMusicVal.textContent = `${musicPct}%`;
        this.els.optSfx.value = String(sfxPct);
        this.els.optSfxVal.textContent = `${sfxPct}%`;
        this.els.optMute.checked = settings.muted;
        this.els.optQuality.value = settings.quality;
        this.els.optReducedMotion.checked = settings.reducedMotion;
        this.els.optPrediction.value = settings.predictionMode;
        this.els.pauseMuteBtn.textContent = settings.muted ? 'SOUND: OFF' : 'SOUND: ON';
        this.els.pauseMuteBtn.classList.toggle('is-muted', settings.muted);
    }

    updateHud(snap) {
        this.els.hudScore.textContent = String(snap.score);
        this.els.hudTime.textContent = ScoringSystem.formatTime(snap.elapsed);
        this.els.hudBest.textContent = String(snap.bestScore);
        if (this.els.hudCombo) {
            const c = snap.combo || 1;
            this.els.hudCombo.textContent = `×${c}`;
            this.els.hudCombo.classList.toggle('is-hot', c > 1);
        }
        this.els.hudEchoActive.textContent = String(snap.activeEchoes);
        this.els.hudEchoTotal.textContent = String(snap.totalEchoes);
        this.els.hudTier.textContent = snap.tierLabel;

        // Echo countdown ring (circumference = 2 * pi * 15 ≈ 94.25)
        const frac = Math.min(1, Math.max(0, 1 - snap.timeToNextEcho / snap.echoInterval));
        const circ = 94.25;
        this.els.hudEchoRing.style.strokeDashoffset = String(circ * (1 - frac));
        this.els.hudEchoCountdown.textContent = snap.timeToNextEcho.toFixed(1);
        this.els.hudEchoRing.classList.toggle('is-warning', snap.timeToNextEcho <= 1.3);

        // Held ability slot (SPACE)
        const held = snap.powerups.heldType;
        if (held) {
            const def = POWERUPS.types[held];
            this.els.hudHeldSlot.classList.add('has-item');
            this.els.hudHeldSlot.style.setProperty('--ability-color', def.color);
            this.els.hudHeldIcon.textContent = this._glyphFor(held);
            this.els.hudHeldLabel.textContent = `${def.short} · SPACE`;
            this.els.mobileAbilityBtn.classList.add('has-item');
            this.els.mobileAbilityBtn.style.setProperty('--ability-color', def.color);
            this.els.mobileAbilityLabel.textContent = def.short;
        } else {
            this.els.hudHeldSlot.classList.remove('has-item');
            this.els.hudHeldSlot.style.removeProperty('--ability-color');
            this.els.hudHeldIcon.textContent = '◇';
            this.els.hudHeldLabel.textContent = 'NO ABILITY';
            this.els.mobileAbilityBtn.classList.remove('has-item');
            this.els.mobileAbilityLabel.textContent = 'SKILL';
        }

        // Prediction indicator
        if (this.els.hudPredictBadge) {
            this.els.hudPredictBadge.classList.toggle('is-on', snap.predictionActive);
        }

        // Active power-up duration bars
        const active = snap.powerups.active;
        const html = active
            .map(
                (p) => `
                <div class="active-pup" style="--pup-color:${p.color}">
                    <span class="active-pup-name">${p.short}</span>
                    <div class="active-pup-track">
                        <div class="active-pup-fill" style="width:${(p.ratio * 100).toFixed(1)}%"></div>
                    </div>
                    <span class="active-pup-time">${p.remaining.toFixed(1)}s</span>
                </div>`
            )
            .join('');
        if (this.els.hudActiveList.innerHTML !== html) {
            this.els.hudActiveList.innerHTML = html;
        }
    }

    _glyphFor(type) {
        switch (type) {
            case 'slow': return '◷';
            case 'shield': return '⬡';
            case 'phase': return '◈';
            case 'clear': return '✺';
            default: return '◇';
        }
    }

    showGameOver(summary) {
        this.els.goScore.textContent = String(summary.score);
        this.els.goTime.textContent = ScoringSystem.formatTime(summary.elapsed);
        this.els.goEchoes.textContent = String(summary.totalEchoes);
        this.els.goBest.textContent = String(summary.bestScore);
        this.els.goNewBestBanner.classList.toggle('is-visible', Boolean(summary.isNewBest));
        this.showScreen('gameover');
    }

    _startHowToDemos() {
        this._stopHowToDemos();
        this._demoStart = performance.now();
        const loop = (ts) => {
            const t = (ts - this._demoStart) / 1000;
            this._drawDemo1(t);
            this._drawDemo2(t);
            this._drawDemo3(t);
            this._demoRaf = requestAnimationFrame(loop);
        };
        this._demoRaf = requestAnimationFrame(loop);
    }

    _stopHowToDemos() {
        if (this._demoRaf !== null) {
            cancelAnimationFrame(this._demoRaf);
            this._demoRaf = null;
        }
    }

    _drawDemoBg(ctx, w, h) {
        ctx.fillStyle = '#080B16';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(132,147,171,0.12)';
        ctx.lineWidth = 1;
        for (let x = 20; x < w; x += 24) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }
        for (let y = 16; y < h; y += 24) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
    }

    _drawMiniShip(ctx, x, y, angle, fill, stroke) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-2, 7.5);
        ctx.lineTo(-8, 4.5);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-8, -4.5);
        ctx.lineTo(-2, -7.5);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
    }

    _drawDemo1(t) {
        const c = this.els.demoCanvas1;
        if (!c) return;
        const ctx = c.getContext('2d');
        const w = c.width, h = c.height;
        this._drawDemoBg(ctx, w, h);

        // Player leaving a glowing recorded path
        ctx.beginPath();
        for (let i = 0; i <= 28; i++) {
            const p = i / 28;
            const px = 22 + p * (w - 44);
            const py = h * 0.5 + Math.sin(p * Math.PI * 2 + t * 0.4) * 20;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(0,245,212,0.35)';
        ctx.lineWidth = 3;
        ctx.stroke();

        const prog = (t * 0.36) % 1;
        const px = 22 + prog * (w - 44);
        const py = h * 0.5 + Math.sin(prog * Math.PI * 2 + t * 0.4) * 20;
        const ny = h * 0.5 + Math.sin((prog + 0.02) * Math.PI * 2 + t * 0.4) * 20;
        this._drawMiniShip(ctx, px, py, Math.atan2(ny - py, 0.02 * (w - 44)), '#00F5D4', '#E6FFF9');
    }

    _drawDemo2(t) {
        const c = this.els.demoCanvas2;
        if (!c) return;
        const ctx = c.getContext('2d');
        const w = c.width, h = c.height;
        this._drawDemoBg(ctx, w, h);

        // Shared historical loop with purple Echo chasing player
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
            const a = (i / 40) * Math.PI * 2;
            const px = w * 0.5 + Math.cos(a) * 58;
            const py = h * 0.5 + Math.sin(a) * 24;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(168,85,247,0.32)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        const aP = t * 1.5;
        const aE = aP - 1.4;
        this._drawMiniShip(ctx, w * 0.5 + Math.cos(aP) * 58, h * 0.5 + Math.sin(aP) * 24, aP + Math.PI / 2, '#00F5D4', '#E6FFF9');
        this._drawMiniShip(ctx, w * 0.5 + Math.cos(aE) * 58, h * 0.5 + Math.sin(aE) * 24, aE + Math.PI / 2, 'rgba(168,85,247,0.75)', '#F3E8FF');

        ctx.fillStyle = '#E6EDF7';
        ctx.font = '700 10px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('5s ECHO', w * 0.5, h * 0.5 + 3);
    }

    _drawDemo3(t) {
        const c = this.els.demoCanvas3;
        if (!c) return;
        const ctx = c.getContext('2d');
        const w = c.width, h = c.height;
        this._drawDemoBg(ctx, w, h);

        // Obstacle + collectible shard + player dodging
        ctx.fillStyle = '#0D1528';
        ctx.strokeStyle = 'rgba(56,189,248,0.5)';
        ctx.lineWidth = 1.6;
        ctx.fillRect(w * 0.5 - 12, h * 0.5 - 24, 24, 48);
        ctx.strokeRect(w * 0.5 - 12, h * 0.5 - 24, 24, 48);

        // Golden shard
        ctx.save();
        ctx.translate(w - 34, h * 0.5);
        ctx.rotate(t * 2);
        ctx.fillStyle = '#FFD166';
        ctx.beginPath();
        ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Moving red hazard
        const hy = 16 + (0.5 + 0.5 * Math.sin(t * 2.2)) * (h - 46);
        ctx.fillStyle = 'rgba(255,69,103,0.45)';
        ctx.strokeStyle = '#FF4567';
        ctx.fillRect(28, hy, 22, 12);
        ctx.strokeRect(28, hy, 22, 12);

        // Player weaving
        const px = 22 + ((t * 48) % (w - 50));
        const py = h * 0.5 + Math.cos(t * 2.5) * 26;
        this._drawMiniShip(ctx, px, py, 0, '#00F5D4', '#E6FFF9');
    }
}
