/**
 * Centralized configuration for ECHO RUNNER — V2.5 Overdrive Edition.
 * Tighter arena, richer difficulty escalation, Echo playback speed scaling,
 * Pulse Mines, Sweeper Lasers, Near-Miss Graze, and Combo scoring.
 */

export const PALETTE = Object.freeze({
    bg: '#060913',
    bgSecondary: '#0D1426',
    grid: 'rgba(120, 155, 200, 0.09)',
    gridBright: 'rgba(0, 245, 212, 0.2)',
    player: '#00F5D4',
    playerCore: '#F0FFFD',
    echo: '#A855F7',
    echoAlt: '#D8B4FE',
    echoHot: '#EC4899',
    echoDark: '#581C87',
    danger: '#FF3860',
    dangerCore: '#FFE0E8',
    dangerSoft: 'rgba(255, 56, 96, 0.24)',
    collectible: '#FFD166',
    slow: '#38BDF8',
    shield: '#00F5D4',
    phase: '#E879F9',
    clear: '#FFD166',
    text: '#EDF3FC',
    textSecondary: '#8EA2C0',
    border: 'rgba(0, 245, 212, 0.38)',
    surface: 'rgba(11, 17, 32, 0.8)',
});

// Tighter arena makes 240 px/s movement crisp, urgent, and leaves less dead space
export const ARENA = Object.freeze({
    width: 980,
    height: 600,
    wallThickness: 22,
    cornerRadius: 22,
    spawnPadding: 84,
    tileSize: 49,
});

export const GAMEPLAY = Object.freeze({
    targetFps: 60,
    maxDt: 0.05,
    fixedStep: 1 / 120,
    playerSpeed: 245,           // Responsive arcade pace
    playerRadius: 15,
    playerHitboxRadius: 11.5,
    echoRadius: 15,
    echoHitboxRadius: 12,
    echoInterval: 5.0,          // Core spec: new Echo every 5s
    echoDuration: 5.0,          // Core spec: replays preceding 5s
    echoWarningLead: 1.25,
    echoSpawnGrace: 0.72,       // Tighter grace keeps pressure high
    echoLoopMode: 'pingpong',
    maxActiveEchoes: 20,
    sampleInterval: 1 / 60,
    historyRetention: 8.0,
    initialObstacleCount: 3,    // Initial static monoliths + moving barrier kicks in fast
    difficultyInterval: 15.0,
    gameOverFreezeDuration: 0.45,
    shieldInvulnDuration: 1.0,
    collectibleIntervalMin: 4.2,
    collectibleIntervalMax: 6.8,
    collectibleRadius: 10.5,
    maxCollectibles: 4,
    collectibleLifetime: 12.0,
    grazeDistance: 44,          // Distance from lethal Echo/blade to trigger Near-Miss graze
    grazeCooldown: 0.9,
    proximityWarnDist: 165,     // Screen edge danger pulse radius
});

export const SCORING = Object.freeze({
    pointsPerSecond: 1,
    milestoneInterval: 5.0,
    milestoneBonus: 10,
    collectibleBonus: 5,
    grazeBonus: 4,
    echoClearBonusPerEcho: 4,
    comboWindow: 6.5,           // Seconds to chain shards/grazes
    maxCombo: 5,
});

export const DIFFICULTY_TIERS = Object.freeze([
    {
        minTime: 0,
        label: 'INIT',
        atmosphere: 0,
        maxStatic: 3,
        maxMoving: 1,           // Action immediately from second 0!
        maxRotating: 0,
        echoSpeedMult: 1.0,
        movingSpeedMult: 1.05,
        rotatingSpeedMult: 1.0,
        pulseInterval: 0,       // No pulse mines in very first 10s
        laserInterval: 0,
        gridPulseRate: 0.5,
        borderGlow: 0.45,
        ambientAlpha: 0.5,
    },
    {
        minTime: 10,
        label: 'ACTIVE',
        atmosphere: 1,
        maxStatic: 4,
        maxMoving: 2,
        maxRotating: 1,         // First rotating plasma blade at 10s!
        echoSpeedMult: 1.08,
        movingSpeedMult: 1.22,
        rotatingSpeedMult: 1.05,
        pulseInterval: 7.0,     // Telegraphed pulse mines begin
        laserInterval: 0,
        gridPulseRate: 0.85,
        borderGlow: 0.62,
        ambientAlpha: 0.64,
    },
    {
        minTime: 25,
        label: 'CHARGED',
        atmosphere: 2,
        maxStatic: 4,
        maxMoving: 3,
        maxRotating: 1,
        echoSpeedMult: 1.18,
        movingSpeedMult: 1.38,
        rotatingSpeedMult: 1.25,
        pulseInterval: 5.2,
        laserInterval: 9.5,     // Sweeper laser beams force movement across lanes!
        gridPulseRate: 1.25,
        borderGlow: 0.78,
        ambientAlpha: 0.78,
    },
    {
        minTime: 45,
        label: 'SURGE',
        atmosphere: 3,
        maxStatic: 5,
        maxMoving: 3,
        maxRotating: 2,
        echoSpeedMult: 1.28,
        movingSpeedMult: 1.54,
        rotatingSpeedMult: 1.42,
        pulseInterval: 3.9,
        laserInterval: 7.2,
        gridPulseRate: 1.65,
        borderGlow: 0.92,
        ambientAlpha: 0.9,
    },
    {
        minTime: 70,
        label: 'OVERDRIVE',
        atmosphere: 4,
        maxStatic: 5,
        maxMoving: 4,
        maxRotating: 2,
        echoSpeedMult: 1.42,    // Echoes become genuinely faster than before!
        movingSpeedMult: 1.72,
        rotatingSpeedMult: 1.62,
        pulseInterval: 2.9,
        laserInterval: 5.4,
        gridPulseRate: 2.1,
        borderGlow: 1.0,
        ambientAlpha: 1.0,
    },
]);

export const PREDICTION = Object.freeze({
    unlockTime: 12.0,
    lookaheadSeconds: 1.05,
    sampleSteps: 10,
});

export const POWERUPS = Object.freeze({
    firstSpawnDelay: 9.5,
    spawnIntervalMin: 12.5,
    spawnIntervalMax: 18.0,
    maxOnField: 2,
    pickupRadius: 17,
    pickupLifetime: 14.0,
    globalCooldown: 1.2,
    types: {
        slow: {
            id: 'slow',
            name: 'SLOW MO',
            short: 'SLOW',
            description: 'Slows Echoes and hazards for 4.8s',
            color: PALETTE.slow,
            duration: 4.8,
            cooldown: 2.0,
            echoSpeedFactor: 0.36,
            obstacleSpeedFactor: 0.5,
            weight: 30,
        },
        shield: {
            id: 'shield',
            name: 'SHIELD',
            short: 'SHLD',
            description: 'Absorbs one Echo or hazard impact',
            color: PALETTE.shield,
            duration: 16.0,
            cooldown: 1.5,
            weight: 28,
        },
        phase: {
            id: 'phase',
            name: 'PHASE',
            short: 'PHSE',
            description: 'Pass through obstacles for 4.0s',
            color: PALETTE.phase,
            duration: 4.0,
            cooldown: 2.0,
            weight: 26,
        },
        clear: {
            id: 'clear',
            name: 'ECHO CLEAR',
            short: 'EMP',
            description: 'Shatters all active Echoes',
            color: PALETTE.clear,
            duration: 0.9,
            cooldown: 3.0,
            weight: 16,
        },
    },
});

export const QUALITY_PRESETS = Object.freeze({
    high: {
        label: 'High',
        maxParticles: 520,
        ambientCount: 80,
        glowScale: 1.0,
        trailLength: 20,
        echoTrailLength: 22,
        scanlines: true,
    },
    medium: {
        label: 'Medium',
        maxParticles: 280,
        ambientCount: 45,
        glowScale: 0.65,
        trailLength: 13,
        echoTrailLength: 14,
        scanlines: false,
    },
    low: {
        label: 'Low',
        maxParticles: 130,
        ambientCount: 20,
        glowScale: 0.0,
        trailLength: 8,
        echoTrailLength: 9,
        scanlines: false,
    },
});

export const DEFAULT_SETTINGS = Object.freeze({
    musicVolume: 0.35,
    sfxVolume: 0.65,
    muted: false,
    quality: 'high',
    reducedMotion: false,
    predictionMode: 'auto',
});

export const STORAGE_KEYS = Object.freeze({
    bestScore: 'echo_runner_best_score_v1',
    bestTime: 'echo_runner_best_time_v1',
    totalRuns: 'echo_runner_total_runs_v1',
    settings: 'echo_runner_settings_v1',
});

export function getDifficultyTier(elapsedSeconds) {
    let tier = DIFFICULTY_TIERS[0];
    for (let i = 1; i < DIFFICULTY_TIERS.length; i++) {
        if (elapsedSeconds >= DIFFICULTY_TIERS[i].minTime) {
            tier = DIFFICULTY_TIERS[i];
        } else {
            break;
        }
    }
    return tier;
}
