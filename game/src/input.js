// Input handling for keyboard and gamepad
// Returns continuous state for driving, one-shot actions for UI

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_BOOST = 4;
export const ACTION_LOOK_BACK = 8;

const KEY_MAP = {
  accelerate: new Set(['ArrowUp', 'KeyW']),
  brake: new Set(['ArrowDown', 'KeyS']),
  left: new Set(['ArrowLeft', 'KeyA']),
  right: new Set(['ArrowRight', 'KeyD']),
  boost: new Set(['ShiftLeft', 'ShiftRight', 'Space']),
  confirm: new Set(['Enter', 'Space']),
  pause: new Set(['Escape', 'KeyP']),
  lookBack: new Set(['KeyB']),
};

export function createInput(canvas) {
  const state = {
    accelerate: false,
    brake: false,
    left: false,
    right: false,
    boost: false,
    lookBack: false,
  };
  
  let actions = 0;
  let gamepadIndex = -1;
  
  function handleKey(event, pressed) {
    let handled = false;
    
    for (const [action, keys] of Object.entries(KEY_MAP)) {
      if (keys.has(event.code)) {
        if (action === 'confirm' || action === 'pause') {
          if (pressed && !event.repeat) {
            actions |= action === 'confirm' ? ACTION_CONFIRM : ACTION_PAUSE;
          }
        } else if (action === 'boost') {
          state.boost = pressed;
        } else if (action === 'lookBack') {
          state.lookBack = pressed;
        } else {
          state[action] = pressed;
        }
        handled = true;
        break;
      }
    }
    
    if (handled) event.preventDefault();
  }
  
  window.addEventListener('keydown', (e) => handleKey(e, true));
  window.addEventListener('keyup', (e) => handleKey(e, false));
  
  // Handle blur (tab hidden) - release all keys
  window.addEventListener('blur', () => {
    state.accelerate = false;
    state.brake = false;
    state.left = false;
    state.right = false;
    state.boost = false;
    state.lookBack = false;
  });
  
  // Pointer/touch for mobile - tap to accelerate, drag to steer
  let touchStartX = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      touchStartX = e.clientX;
      state.accelerate = true;
      actions |= ACTION_CONFIRM;
      e.preventDefault();
    }
  });
  
  canvas.addEventListener('pointermove', (e) => {
    if ((e.pointerType === 'touch' || e.pointerType === 'pen') && e.buttons === 1) {
      const delta = (e.clientX - touchStartX) / window.innerWidth;
      state.left = delta < -0.1;
      state.right = delta > 0.1;
      e.preventDefault();
    }
  });
  
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      state.accelerate = false;
      state.left = false;
      state.right = false;
    }
  });
  
  // Gamepad polling
  function pollGamepad() {
    const gamepads = navigator.getGamepads();
    for (let i = 0; i < gamepads.length; i++) {
      const gp = gamepads[i];
      if (gp && gp.connected) {
        gamepadIndex = i;
        break;
      }
    }
    
    if (gamepadIndex >= 0) {
      const gp = gamepads[gamepadIndex];
      if (gp) {
        // Left stick X for steering
        const stickX = gp.axes[0] || 0;
        const stickY = gp.axes[1] || 0;
        const triggerR = gp.axes[5] !== undefined ? (gp.axes[5] + 1) / 2 : (gp.buttons[7]?.value || 0);
        const triggerL = gp.axes[2] !== undefined ? (gp.axes[2] + 1) / 2 : (gp.buttons[6]?.value || 0);
        
        state.left = stickX < -0.2;
        state.right = stickX > 0.2;
        state.accelerate = triggerR > 0.1;
        state.brake = triggerL > 0.1;
        state.boost = gp.buttons[5]?.pressed || gp.buttons[1]?.pressed; // RB or B
        
        // Buttons
        if (gp.buttons[9]?.pressed) actions |= ACTION_PAUSE; // Start
        if (gp.buttons[0]?.pressed) actions |= ACTION_CONFIRM; // A
        if (gp.buttons[1]?.pressed) state.boost = true; // B
      }
    }
  }
  
  return {
    /** Get current continuous input state */
    getState() {
      pollGamepad();
      return { ...state };
    },
    /** Get one-shot actions since last call */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Check if any gamepad is connected */
    hasGamepad() {
      return navigator.getGamepads().some(gp => gp && gp.connected);
    },
  };
}