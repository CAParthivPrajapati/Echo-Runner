/**
 * Safe LocalStorage persistence wrapper.
 * Handles unavailable storage, private browsing quotas, and malformed JSON gracefully.
 */

import { DEFAULT_SETTINGS, STORAGE_KEYS } from './config.js';

function isStorageAvailable() {
    try {
        const testKey = '__echo_runner_test__';
        window.localStorage.setItem(testKey, '1');
        window.localStorage.removeItem(testKey);
        return true;
    } catch {
        return false;
    }
}

export class StorageManager {
    constructor() {
        this.available = typeof window !== 'undefined' && isStorageAvailable();
        this._memory = {
            bestScore: 0,
            bestTime: 0,
            totalRuns: 0,
            settings: { ...DEFAULT_SETTINGS },
        };
    }

    _readRaw(key) {
        if (!this.available) return null;
        try {
            return window.localStorage.getItem(key);
        } catch {
            return null;
        }
    }

    _writeRaw(key, value) {
        if (!this.available) return false;
        try {
            window.localStorage.setItem(key, value);
            return true;
        } catch {
            return false;
        }
    }

    getBestScore() {
        const raw = this._readRaw(STORAGE_KEYS.bestScore);
        if (raw === null) return this._memory.bestScore;
        const parsed = Number.parseInt(raw, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }

    setBestScore(score) {
        const safeScore = Math.max(0, Math.floor(Number(score) || 0));
        this._memory.bestScore = safeScore;
        return this._writeRaw(STORAGE_KEYS.bestScore, String(safeScore));
    }

    getBestTime() {
        const raw = this._readRaw(STORAGE_KEYS.bestTime);
        if (raw === null) return this._memory.bestTime;
        const parsed = Number.parseFloat(raw);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }

    setBestTime(seconds) {
        const safeTime = Math.max(0, Number(seconds) || 0);
        this._memory.bestTime = safeTime;
        return this._writeRaw(STORAGE_KEYS.bestTime, safeTime.toFixed(2));
    }

    getTotalRuns() {
        const raw = this._readRaw(STORAGE_KEYS.totalRuns);
        if (raw === null) return this._memory.totalRuns;
        const parsed = Number.parseInt(raw, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }

    incrementRuns() {
        const next = this.getTotalRuns() + 1;
        this._memory.totalRuns = next;
        this._writeRaw(STORAGE_KEYS.totalRuns, String(next));
        return next;
    }

    getSettings() {
        const raw = this._readRaw(STORAGE_KEYS.settings);
        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const base = {
            ...DEFAULT_SETTINGS,
            reducedMotion: Boolean(prefersReduced),
        };

        if (!raw) return { ...base, ...this._memory.settings, reducedMotion: this._memory.settings.reducedMotion ?? base.reducedMotion };

        try {
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return base;
            return {
                musicVolume: clamp01(parsed.musicVolume, base.musicVolume),
                sfxVolume: clamp01(parsed.sfxVolume, base.sfxVolume),
                muted: typeof parsed.muted === 'boolean' ? parsed.muted : base.muted,
                quality: ['high', 'medium', 'low'].includes(parsed.quality) ? parsed.quality : base.quality,
                reducedMotion: typeof parsed.reducedMotion === 'boolean' ? parsed.reducedMotion : base.reducedMotion,
                predictionMode: ['auto', 'on', 'off'].includes(parsed.predictionMode) ? parsed.predictionMode : base.predictionMode,
            };
        } catch {
            return base;
        }
    }

    saveSettings(settings) {
        const clean = {
            musicVolume: clamp01(settings.musicVolume, DEFAULT_SETTINGS.musicVolume),
            sfxVolume: clamp01(settings.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
            muted: Boolean(settings.muted),
            quality: ['high', 'medium', 'low'].includes(settings.quality) ? settings.quality : DEFAULT_SETTINGS.quality,
            reducedMotion: Boolean(settings.reducedMotion),
            predictionMode: ['auto', 'on', 'off'].includes(settings.predictionMode) ? settings.predictionMode : DEFAULT_SETTINGS.predictionMode,
        };
        this._memory.settings = clean;
        return this._writeRaw(STORAGE_KEYS.settings, JSON.stringify(clean));
    }

    clearRecords() {
        this._memory.bestScore = 0;
        this._memory.bestTime = 0;
        this._memory.totalRuns = 0;
        if (this.available) {
            try {
                window.localStorage.removeItem(STORAGE_KEYS.bestScore);
                window.localStorage.removeItem(STORAGE_KEYS.bestTime);
                window.localStorage.removeItem(STORAGE_KEYS.totalRuns);
            } catch {
                // ignore
            }
        }
    }
}

function clamp01(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
}
