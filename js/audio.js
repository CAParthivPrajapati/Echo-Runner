/**
 * Procedural Web Audio API synthesizer for ECHO RUNNER.
 * Zero external assets needed; respects browser autoplay policy by unlocking
 * strictly on first user gesture. Supports independent Music & SFX volumes and Mute.
 */

export class AudioManager {
    constructor(settings = {}) {
        this.ctx = null;
        this.masterGain = null;
        this.musicGain = null;
        this.sfxGain = null;
        this.musicVolume = settings.musicVolume ?? 0.35;
        this.sfxVolume = settings.sfxVolume ?? 0.65;
        this.muted = Boolean(settings.muted);
        this.unlocked = false;
        this._musicTimer = null;
        this._musicStep = 0;
        this._musicPlaying = false;
        this._musicIntensity = 0;
    }

    unlock() {
        if (this.unlocked) {
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            return;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();
            this.masterGain = this.ctx.createGain();
            this.musicGain = this.ctx.createGain();
            this.sfxGain = this.ctx.createGain();

            this.musicGain.connect(this.masterGain);
            this.sfxGain.connect(this.masterGain);
            this.masterGain.connect(this.ctx.destination);

            this._applyVolumes();
            this.unlocked = true;
            if (this._musicPlaying && !this._musicTimer) {
                this._scheduleMusicLoop();
            }
        } catch {
            // Audio unavailable
        }
    }

    applySettings(settings) {
        this.musicVolume = Number.isFinite(settings.musicVolume) ? settings.musicVolume : this.musicVolume;
        this.sfxVolume = Number.isFinite(settings.sfxVolume) ? settings.sfxVolume : this.sfxVolume;
        this.muted = Boolean(settings.muted);
        this._applyVolumes();
    }

    _applyVolumes() {
        if (!this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.03);
        this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.42, now, 0.05);
        this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.6, now, 0.03);
    }

    setIntensity(level) {
        this._musicIntensity = Math.max(0, Math.min(4, level));
    }

    startMusic() {
        this._musicPlaying = true;
        if (!this.unlocked || this._musicTimer) return;
        this._scheduleMusicLoop();
    }

    stopMusic() {
        this._musicPlaying = false;
        if (this._musicTimer) {
            clearInterval(this._musicTimer);
            this._musicTimer = null;
        }
    }

    _scheduleMusicLoop() {
        // Subtle cyberpunk arpeggio + sub pulse that escalates with survival tier
        const scale = [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66]; // A minor
        const pattern = [0, 2, 4, 2, 3, 5, 4, 1];
        const beatMs = 280;

        this._musicTimer = setInterval(() => {
            if (!this._musicPlaying || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
            const now = this.ctx.currentTime;
            const step = this._musicStep++;

            // Deep pulsing bass on every 2nd step
            if (step % 2 === 0) {
                const bassNote = step % 16 < 8 ? 55 : step % 16 < 12 ? 65.41 : 49;
                const osc = this.ctx.createOscillator();
                const filter = this.ctx.createBiquadFilter();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(bassNote, now);
                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(160 + this._musicIntensity * 75, now);
                filter.frequency.exponentialRampToValueAtTime(90, now + 0.24);
                gain.gain.setValueAtTime(0.001, now);
                gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
                osc.connect(filter);
                filter.connect(gain);
                gain.connect(this.musicGain);
                osc.start(now);
                osc.stop(now + 0.27);
            }

            // Airy neon arpeggio (brighter as intensity rises)
            if (this._musicIntensity >= 1 || step % 2 === 1) {
                const noteFreq = scale[pattern[step % pattern.length]] * (this._musicIntensity >= 3 && step % 4 === 3 ? 2 : 1);
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(noteFreq, now);
                const vol = 0.08 + this._musicIntensity * 0.02;
                gain.gain.setValueAtTime(0.001, now);
                gain.gain.linearRampToValueAtTime(vol, now + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
                osc.connect(gain);
                gain.connect(this.musicGain);
                osc.start(now);
                osc.stop(now + 0.25);
            }
        }, beatMs);
    }

    _tone({ freq, endFreq = null, type = 'sine', duration = 0.16, volume = 0.3, delay = 0 }) {
        if (!this.unlocked || !this.ctx || this.muted || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== null) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
        }
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + duration + 0.01);
    }

    playUiClick() {
        this._tone({ freq: 580, endFreq: 860, type: 'triangle', duration: 0.07, volume: 0.22 });
    }

    playEchoWarning() {
        this._tone({ freq: 240, endFreq: 420, type: 'sine', duration: 0.42, volume: 0.2 });
        this._tone({ freq: 480, endFreq: 360, type: 'triangle', duration: 0.25, volume: 0.12, delay: 0.08 });
    }

    playEchoSpawn() {
        this._tone({ freq: 180, endFreq: 75, type: 'sawtooth', duration: 0.32, volume: 0.26 });
        this._tone({ freq: 520, endFreq: 210, type: 'triangle', duration: 0.28, volume: 0.22, delay: 0.02 });
    }

    playCollectible() {
        this._tone({ freq: 660, endFreq: 880, type: 'sine', duration: 0.11, volume: 0.26 });
        this._tone({ freq: 990, endFreq: 1320, type: 'triangle', duration: 0.16, volume: 0.22, delay: 0.06 });
    }

    playMilestone() {
        this._tone({ freq: 440, type: 'triangle', duration: 0.12, volume: 0.2 });
        this._tone({ freq: 554.37, type: 'triangle', duration: 0.12, volume: 0.2, delay: 0.06 });
        this._tone({ freq: 659.25, type: 'triangle', duration: 0.2, volume: 0.24, delay: 0.12 });
    }

    playPowerupPickup() {
        this._tone({ freq: 523.25, endFreq: 783.99, type: 'sine', duration: 0.15, volume: 0.24 });
        this._tone({ freq: 1046.5, type: 'triangle', duration: 0.2, volume: 0.2, delay: 0.07 });
    }

    playPowerupActivate(type) {
        if (type === 'slow') {
            this._tone({ freq: 620, endFreq: 160, type: 'sine', duration: 0.45, volume: 0.3 });
        } else if (type === 'shield') {
            this._tone({ freq: 330, endFreq: 660, type: 'triangle', duration: 0.28, volume: 0.28 });
            this._tone({ freq: 660, endFreq: 990, type: 'sine', duration: 0.25, volume: 0.18, delay: 0.08 });
        } else if (type === 'phase') {
            this._tone({ freq: 380, endFreq: 920, type: 'sawtooth', duration: 0.26, volume: 0.18 });
        } else if (type === 'clear') {
            this._tone({ freq: 160, endFreq: 40, type: 'sawtooth', duration: 0.55, volume: 0.36 });
            this._tone({ freq: 980, endFreq: 220, type: 'triangle', duration: 0.42, volume: 0.25 });
        }
    }

    playShieldBreak() {
        this._tone({ freq: 440, endFreq: 110, type: 'sawtooth', duration: 0.32, volume: 0.32 });
        this._tone({ freq: 880, endFreq: 320, type: 'square', duration: 0.18, volume: 0.14 });
    }

    playCollision() {
        this._tone({ freq: 190, endFreq: 42, type: 'sawtooth', duration: 0.48, volume: 0.38 });
        this._tone({ freq: 120, endFreq: 36, type: 'square', duration: 0.38, volume: 0.22 });
    }

    playGameOver() {
        this._tone({ freq: 293.66, endFreq: 220, type: 'triangle', duration: 0.28, volume: 0.26, delay: 0.08 });
        this._tone({ freq: 220, endFreq: 146.83, type: 'sawtooth', duration: 0.45, volume: 0.22, delay: 0.28 });
        this._tone({ freq: 130.81, endFreq: 65.41, type: 'sine', duration: 0.65, volume: 0.3, delay: 0.5 });
    }

    playNewBest() {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => {
            this._tone({ freq: n, type: 'triangle', duration: 0.24, volume: 0.24, delay: i * 0.08 });
        });
    }

    playGraze() {
        this._tone({ freq: 880, endFreq: 1480, type: 'sine', duration: 0.09, volume: 0.19 });
    }

    playPulseCharge() {
        this._tone({ freq: 220, endFreq: 520, type: 'sine', duration: 0.35, volume: 0.16 });
    }

    playPulseDetonate() {
        this._tone({ freq: 150, endFreq: 42, type: 'sawtooth', duration: 0.32, volume: 0.3 });
    }

    playLaserCharge() {
        this._tone({ freq: 340, endFreq: 980, type: 'triangle', duration: 0.65, volume: 0.18 });
    }

    playLaserFire() {
        this._tone({ freq: 920, endFreq: 140, type: 'sawtooth', duration: 0.36, volume: 0.28 });
        this._tone({ freq: 180, endFreq: 65, type: 'square', duration: 0.28, volume: 0.18 });
    }

    dispose() {
        this.stopMusic();
        if (this.ctx) {
            this.ctx.close().catch(() => {});
            this.ctx = null;
        }
        this.unlocked = false;
    }
}
