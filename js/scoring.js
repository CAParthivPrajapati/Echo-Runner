/**
 * Scoring & survival milestone tracker.
 * Guarantees milestone bonuses are never awarded twice.
 */

import { SCORING } from './config.js';

export class ScoringSystem {
    constructor(storage) {
        this.storage = storage;
        this.bestScore = storage ? storage.getBestScore() : 0;
        this.bestTime = storage ? storage.getBestTime() : 0;
        this.reset();
    }

    reset() {
        this.elapsed = 0;
        this.survivalSecondsAwarded = 0;
        this.lastMilestoneIndex = 0;
        this.bonusScore = 0;
        this.collectiblesCount = 0;
        this.grazeCount = 0;
        this.combo = 1;
        this.comboTimer = 0;
        this.score = 0;
        this.isNewBest = false;
        this.bestBrokenNotified = false;
    }

    /**
     * Update survival score & trigger milestone bonuses once per 5s interval.
     * Returns { milestoneTriggered: boolean, bonusAwarded: number, newBestCrossed: boolean }
     */
    update(dt) {
        this.elapsed += dt;
        if (this.comboTimer > 0) {
            this.comboTimer = Math.max(0, this.comboTimer - dt);
            if (this.comboTimer === 0) this.combo = 1;
        }

        const wholeSec = Math.floor(this.elapsed);
        if (wholeSec > this.survivalSecondsAwarded) {
            this.survivalSecondsAwarded = wholeSec;
        }

        let milestoneTriggered = false;
        let bonusAwarded = 0;
        const milestoneIndex = Math.floor(this.elapsed / SCORING.milestoneInterval);
        if (milestoneIndex > this.lastMilestoneIndex) {
            const count = milestoneIndex - this.lastMilestoneIndex;
            this.lastMilestoneIndex = milestoneIndex;
            bonusAwarded = count * SCORING.milestoneBonus;
            this.bonusScore += bonusAwarded;
            milestoneTriggered = true;
        }

        this._recompute();

        let newBestCrossed = false;
        if (this.bestScore > 0 && this.score > this.bestScore && !this.bestBrokenNotified) {
            this.bestBrokenNotified = true;
            newBestCrossed = true;
        }

        return { milestoneTriggered, bonusAwarded, newBestCrossed };
    }

    addBonus(points, isCollectible = false, boostCombo = false) {
        if (boostCombo) {
            this.combo = Math.min(SCORING.maxCombo, this.combo + (this.comboTimer > 0 ? 1 : 0));
            this.comboTimer = SCORING.comboWindow;
        }
        const mult = boostCombo ? this.combo : 1;
        const val = Math.max(0, Math.floor(points * mult));
        this.bonusScore += val;
        if (isCollectible) this.collectiblesCount += 1;
        this._recompute();
        return val;
    }

    addGraze(basePoints = SCORING.grazeBonus) {
        this.grazeCount += 1;
        return this.addBonus(basePoints, false, true);
    }

    _recompute() {
        this.score = this.survivalSecondsAwarded * SCORING.pointsPerSecond + this.bonusScore;
    }

    finalize() {
        this._recompute();
        this.isNewBest = false;
        if (this.score > this.bestScore) {
            this.bestScore = this.score;
            this.isNewBest = true;
            if (this.storage) this.storage.setBestScore(this.bestScore);
        }
        if (this.elapsed > this.bestTime) {
            this.bestTime = this.elapsed;
            if (this.storage) this.storage.setBestTime(this.bestTime);
        }
        if (this.storage) this.storage.incrementRuns();
        return {
            score: this.score,
            elapsed: this.elapsed,
            bestScore: this.bestScore,
            bestTime: this.bestTime,
            isNewBest: this.isNewBest,
            collectiblesCount: this.collectiblesCount,
        };
    }

    refreshBestFromStorage() {
        if (!this.storage) return;
        this.bestScore = this.storage.getBestScore();
        this.bestTime = this.storage.getBestTime();
    }

    static formatTime(seconds) {
        const s = Math.max(0, seconds);
        const mins = Math.floor(s / 60);
        const secs = Math.floor(s % 60);
        const tenths = Math.floor((s - Math.floor(s)) * 10);
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
    }
}
