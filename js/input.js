/**
 * Unified Keyboard & Mobile Touch Input Manager.
 * Handles WASD, Arrow keys, ESC pause, SPACE ability, virtual joystick,
 * and clean listener teardown.
 */

const MOVE_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);

export class InputManager {
    constructor(callbacks = {}) {
        this.callbacks = callbacks;
        this.keys = new Set();
        this.touchVec = { x: 0, y: 0 };
        this.joystick = null;
        this.abilityBtn = null;
        this._activeTouchId = null;
        this._joyOrigin = { x: 0, y: 0 };
        this._joyMaxRadius = 46;
        this._active = false;
        this._gameplayActive = false;

        this._onKeyDown = this._onKeyDown.bind(this);
        this._onKeyUp = this._onKeyUp.bind(this);
        this._onBlur = this._onBlur.bind(this);
        this._onTouchStart = this._onTouchStart.bind(this);
        this._onTouchMove = this._onTouchMove.bind(this);
        this._onTouchEnd = this._onTouchEnd.bind(this);
        this._onAbilityPress = this._onAbilityPress.bind(this);
    }

    setGameplayActive(flag) {
        this._gameplayActive = Boolean(flag);
        if (!flag) {
            this.resetJoystick();
        }
    }

    attach() {
        if (this._active) return;
        this._active = true;
        window.addEventListener('keydown', this._onKeyDown, { passive: false });
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
    }

    bindMobileControls(joystickEl, knobEl, abilityBtnEl) {
        this.detachMobileControls();
        this.joystick = joystickEl;
        this.knob = knobEl;
        this.abilityBtn = abilityBtnEl;

        if (this.joystick) {
            this.joystick.addEventListener('pointerdown', this._onTouchStart, { passive: false });
            window.addEventListener('pointermove', this._onTouchMove, { passive: false });
            window.addEventListener('pointerup', this._onTouchEnd);
            window.addEventListener('pointercancel', this._onTouchEnd);
        }
        if (this.abilityBtn) {
            this.abilityBtn.addEventListener('pointerdown', this._onAbilityPress, { passive: false });
        }
    }

    detachMobileControls() {
        if (this.joystick) {
            this.joystick.removeEventListener('pointerdown', this._onTouchStart);
            window.removeEventListener('pointermove', this._onTouchMove);
            window.removeEventListener('pointerup', this._onTouchEnd);
            window.removeEventListener('pointercancel', this._onTouchEnd);
        }
        if (this.abilityBtn) {
            this.abilityBtn.removeEventListener('pointerdown', this._onAbilityPress);
        }
        this.joystick = null;
        this.knob = null;
        this.abilityBtn = null;
    }

    detach() {
        if (!this._active) return;
        this._active = false;
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
        this.detachMobileControls();
        this.keys.clear();
        this.resetJoystick();
    }

    _onKeyDown(e) {
        if (this._gameplayActive && (MOVE_KEYS.has(e.code) || e.code === 'Space')) {
            e.preventDefault();
        }

        if (e.code === 'Escape' && !e.repeat) {
            e.preventDefault();
            if (this.callbacks.onPauseToggle) this.callbacks.onPauseToggle();
            return;
        }

        if (e.code === 'Space' && !e.repeat && this._gameplayActive) {
            if (this.callbacks.onAbility) this.callbacks.onAbility();
            return;
        }

        if (MOVE_KEYS.has(e.code)) {
            this.keys.add(e.code);
        }
    }

    _onKeyUp(e) {
        if (MOVE_KEYS.has(e.code)) {
            this.keys.delete(e.code);
        }
    }

    _onBlur() {
        this.keys.clear();
        this.resetJoystick();
    }

    _onTouchStart(e) {
        if (!this.joystick || this._activeTouchId !== null) return;
        e.preventDefault();
        this._activeTouchId = e.pointerId;
        const rect = this.joystick.getBoundingClientRect();
        this._joyOrigin.x = rect.left + rect.width * 0.5;
        this._joyOrigin.y = rect.top + rect.height * 0.5;
        this._joyMaxRadius = Math.max(30, rect.width * 0.36);
        this._updateJoystick(e.clientX, e.clientY);
    }

    _onTouchMove(e) {
        if (this._activeTouchId === null || e.pointerId !== this._activeTouchId) return;
        e.preventDefault();
        this._updateJoystick(e.clientX, e.clientY);
    }

    _onTouchEnd(e) {
        if (this._activeTouchId === null || e.pointerId !== this._activeTouchId) return;
        this.resetJoystick();
    }

    _updateJoystick(clientX, clientY) {
        const dx = clientX - this._joyOrigin.x;
        const dy = clientY - this._joyOrigin.y;
        const d = Math.hypot(dx, dy);
        const clamped = Math.min(d, this._joyMaxRadius);
        const nx = d > 1e-4 ? dx / d : 0;
        const ny = d > 1e-4 ? dy / d : 0;
        const strength = clamped / this._joyMaxRadius;

        // Small deadzone for clean neutral stops
        if (strength < 0.12) {
            this.touchVec.x = 0;
            this.touchVec.y = 0;
        } else {
            this.touchVec.x = nx * strength;
            this.touchVec.y = ny * strength;
        }

        if (this.knob) {
            const ox = nx * clamped;
            const oy = ny * clamped;
            this.knob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
        }
    }

    resetJoystick() {
        this._activeTouchId = null;
        this.touchVec.x = 0;
        this.touchVec.y = 0;
        if (this.knob) {
            this.knob.style.transform = 'translate(0px, 0px)';
        }
    }

    _onAbilityPress(e) {
        e.preventDefault();
        if (this.callbacks.onAbility) this.callbacks.onAbility();
    }

    /**
     * Returns a normalized 2D movement vector combining keyboard + virtual joystick.
     */
    getMoveVector() {
        let x = 0;
        let y = 0;

        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

        if (x === 0 && y === 0) {
            return { x: this.touchVec.x, y: this.touchVec.y };
        }

        const mag = Math.hypot(x, y);
        return mag > 1e-4 ? { x: x / mag, y: y / mag } : { x: 0, y: 0 };
    }

    clearKeys() {
        this.keys.clear();
        this.resetJoystick();
    }
}
