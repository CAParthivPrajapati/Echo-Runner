/**
 * Timestamp-based player movement recorder.
 * Maintains a rolling buffer of movement snapshots and extracts exact
 * historical windows using linear + angular interpolation so playback
 * is frame-rate independent and accurate.
 */

import { GAMEPLAY } from './config.js';

export function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
}

export class MovementRecorder {
    constructor(options = {}) {
        this.sampleInterval = options.sampleInterval ?? GAMEPLAY.sampleInterval;
        this.retention = options.retention ?? GAMEPLAY.historyRetention;
        this.samples = [];
        this.lastSampleTime = -Infinity;
    }

    reset() {
        this.samples.length = 0;
        this.lastSampleTime = -Infinity;
    }

    /**
     * Record a snapshot if enough time elapsed or force is true.
     */
    record(timestamp, state, force = false) {
        if (!force && timestamp - this.lastSampleTime < this.sampleInterval - 1e-6) {
            return false;
        }

        const entry = {
            t: timestamp,
            x: state.x,
            y: state.y,
            vx: state.vx ?? 0,
            vy: state.vy ?? 0,
            angle: state.angle ?? 0,
            speed: state.speed ?? 0,
            animState: state.animState ?? 'idle',
        };

        // Ensure strictly non-decreasing timestamps
        const last = this.samples[this.samples.length - 1];
        if (last && timestamp <= last.t) {
            this.samples[this.samples.length - 1] = entry;
        } else {
            this.samples.push(entry);
        }

        this.lastSampleTime = timestamp;
        this._prune(timestamp);
        return true;
    }

    _prune(currentTime) {
        const cutoff = currentTime - this.retention;
        // Keep one sample older than cutoff so interpolation at cutoff works cleanly
        let removeCount = 0;
        while (removeCount + 1 < this.samples.length && this.samples[removeCount + 1].t < cutoff) {
            removeCount++;
        }
        if (removeCount > 0) {
            this.samples.splice(0, removeCount);
        }
    }

    /**
     * Interpolated sample at an exact timestamp inside the buffer.
     */
    sampleAt(targetTime) {
        const arr = this.samples;
        if (arr.length === 0) return null;
        if (targetTime <= arr[0].t) {
            return { ...arr[0], t: targetTime };
        }
        const last = arr[arr.length - 1];
        if (targetTime >= last.t) {
            return { ...last, t: targetTime };
        }

        // Binary search for bracketing samples
        let lo = 0;
        let hi = arr.length - 1;
        while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (arr[mid].t <= targetTime) lo = mid;
            else hi = mid;
        }

        const a = arr[lo];
        const b = arr[hi];
        const span = b.t - a.t;
        const alpha = span > 1e-6 ? Math.min(1, Math.max(0, (targetTime - a.t) / span)) : 0;

        return {
            t: targetTime,
            x: a.x + (b.x - a.x) * alpha,
            y: a.y + (b.y - a.y) * alpha,
            vx: a.vx + (b.vx - a.vx) * alpha,
            vy: a.vy + (b.vy - a.vy) * alpha,
            angle: lerpAngle(a.angle, b.angle, alpha),
            speed: a.speed + (b.speed - a.speed) * alpha,
            animState: alpha < 0.5 ? a.animState : b.animState,
        };
    }

    /**
     * Extract an exact normalized [0, duration] clip covering [startTime, endTime].
     * Always includes interpolated boundary samples at exact start & end times.
     */
    extractWindow(startTime, endTime) {
        if (this.samples.length === 0 || endTime <= startTime) return [];

        const clip = [];
        const startSample = this.sampleAt(startTime);
        if (startSample) {
            clip.push({ ...startSample, t: 0 });
        }

        for (let i = 0; i < this.samples.length; i++) {
            const s = this.samples[i];
            if (s.t > startTime + 1e-5 && s.t < endTime - 1e-5) {
                clip.push({
                    t: s.t - startTime,
                    x: s.x,
                    y: s.y,
                    vx: s.vx,
                    vy: s.vy,
                    angle: s.angle,
                    speed: s.speed,
                    animState: s.animState,
                });
            }
        }

        const endSample = this.sampleAt(endTime);
        if (endSample) {
            clip.push({ ...endSample, t: endTime - startTime });
        }

        return clip;
    }

    /**
     * Sample a recorded clip (with normalized t in [0, duration]) at local time t.
     */
    static sampleClip(clip, localTime) {
        if (!clip || clip.length === 0) return null;
        if (localTime <= clip[0].t) return clip[0];
        const last = clip[clip.length - 1];
        if (localTime >= last.t) return last;

        let lo = 0;
        let hi = clip.length - 1;
        while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (clip[mid].t <= localTime) lo = mid;
            else hi = mid;
        }

        const a = clip[lo];
        const b = clip[hi];
        const span = b.t - a.t;
        const alpha = span > 1e-6 ? Math.min(1, Math.max(0, (localTime - a.t) / span)) : 0;

        return {
            t: localTime,
            x: a.x + (b.x - a.x) * alpha,
            y: a.y + (b.y - a.y) * alpha,
            vx: a.vx + (b.vx - a.vx) * alpha,
            vy: a.vy + (b.vy - a.vy) * alpha,
            angle: lerpAngle(a.angle, b.angle, alpha),
            speed: a.speed + (b.speed - a.speed) * alpha,
            animState: alpha < 0.5 ? a.animState : b.animState,
        };
    }
}
