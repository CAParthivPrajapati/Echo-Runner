/**
 * Entry point for ECHO RUNNER.
 */

import { EchoRunnerGame } from './game.js';
import { UIController } from './ui.js';

function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
        console.error('Echo Runner: #game-canvas not found.');
        return;
    }

    const ui = new UIController();
    const game = new EchoRunnerGame(canvas, ui);
    ui.bind(game);
    game.init();

    // Clean teardown on unload
    window.addEventListener('beforeunload', () => game.destroy(), { once: true });

    // Expose read-only state reference for QA inspection without modifying gameplay
    window.__echoRunner = game;
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
    bootstrap();
}
