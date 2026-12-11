/**
 * Keyboard input for the play phase.
 *
 * Movement keys are tracked as held state (`keys`); everything else is a one-shot
 * command looked up in KEY_COMMANDS. To add a shortcut, add an entry there and a
 * matching method to `InputCommands`.
 */

/** Held movement keys (WASD / arrows) and Shift. */
export type HeldKeys = Partial<Record<'up' | 'down' | 'left' | 'right' | 'shift', boolean>>;

const MOVE_KEYS: Record<string, keyof HeldKeys> = {
  arrowup: 'up',
  w: 'up',
  arrowdown: 'down',
  s: 'down',
  arrowleft: 'left',
  a: 'left',
  arrowright: 'right',
  d: 'right',
};

export interface InputCommands {
  /** Escape: close whatever is open, or open the menu. */
  back(): void;
  isMenuOpen(): boolean;
  openChat(): void;
  closeChat(): void;
  /** Y / N; return false when there is nothing to answer (the key then falls through). */
  answerCouple(accept: boolean): boolean;
  interact(): void;
  primaryAction(): void;
  toggleHands(): void;
  toggleMap(): void;
  /** The map explorer is open (M closes it; other keys are ignored). */
  isMapOpen(): boolean;
  takePhoto(): void;
  /** F: throw a snowball on snowy maps. */
  throwSnowball(): void;
  /** Number keys 1..9, 0 = emote slot 0..9. */
  emoteSlot(slot: number): void;
  /** Q or Tab: open / close the action wheel (hold and release to pick, components/ActionWheel.tsx). */
  toggleWheel(): void;
  /** Tab: insist while our request waits, push back while being insisted on; else the wheel. */
  tabKey(): void;
  /** X: stop the running couple moment, or take back our request. */
  cancelAction(): void;
  reconnect(): void;
}

/** Single-key commands (lower-case `KeyboardEvent.key`). */
const KEY_COMMANDS: Record<string, (c: InputCommands) => void> = {
  e: (c) => c.interact(),
  ' ': (c) => c.primaryAction(),
  h: (c) => c.toggleHands(),
  m: (c) => c.toggleMap(),
  p: (c) => c.takePhoto(),
  f: (c) => c.throwSnowball(),
  q: (c) => c.toggleWheel(),
  x: (c) => c.cancelAction(),
};

export class KeyboardInput {
  keys: HeldKeys = {};
  private ac: AbortController | null = null;

  /** Starts listening (replaces any previous binding). */
  bind(commands: InputCommands): void {
    this.unbind();
    this.ac = new AbortController();
    const opt = { signal: this.ac.signal };

    window.addEventListener('keydown', (e) => this.onKeyDown(e, commands), opt);
    window.addEventListener(
      'keyup',
      (e) => {
        const lk = e.key.toLowerCase();
        if (MOVE_KEYS[lk]) this.keys[MOVE_KEYS[lk]] = false;
        if (e.key === 'Shift') this.keys.shift = false;
      },
      opt,
    );
    window.addEventListener('blur', () => this.release(), opt);
    window.addEventListener('online', () => commands.reconnect(), opt);
  }

  unbind(): void {
    if (this.ac) {
      this.ac.abort();
      this.ac = null;
    }
  }

  /** Forget held keys (e.g. when a text field or menu takes focus). */
  release(): void {
    this.keys = {};
  }

  private onKeyDown(e: KeyboardEvent, c: InputCommands): void {
    const k = e.key;
    const lk = k.toLowerCase();
    const active = document.activeElement;
    if (active && active.tagName === 'INPUT') {
      if (k === 'Escape') {
        e.preventDefault();
        c.closeChat();
      }
      return;
    }
    if (k === 'Escape') {
      e.preventDefault();
      c.back();
      return;
    }
    if (k === 'Tab' && !c.isMenuOpen()) {
      // Tab opens the action wheel, as in many games (not focus hopping round the HUD).
      e.preventDefault();
      if (!e.repeat) c.tabKey();
      return;
    }
    if (c.isMapOpen() && lk === 'm') {
      e.preventDefault();
      c.toggleMap();
      return;
    }
    if (c.isMenuOpen()) return;
    if (k === 'Enter') {
      e.preventDefault();
      c.openChat();
      return;
    }
    if (MOVE_KEYS[lk]) {
      this.keys[MOVE_KEYS[lk]] = true;
      e.preventDefault();
    }
    if (k === 'Shift') this.keys.shift = true;
    if (k === ' ') e.preventDefault();
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((lk === 'y' || lk === 'n') && c.answerCouple(lk === 'y')) return;
    if (/^[0-9]$/.test(k)) {
      c.emoteSlot((+k + 9) % 10);
      return;
    }
    KEY_COMMANDS[lk]?.(c);
  }
}
