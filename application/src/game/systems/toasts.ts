export interface ToastItem {
  id: number;
  text: string;
  leaving: boolean;
}

const SHOW_MS = 3400;
const LEAVE_MS = 320;
const MAX_TOASTS = 4;

/** Short floating notifications at the top of the screen. */
export class ToastSystem {
  private items: ToastItem[] = [];
  private seq = 0;

  constructor(private readonly onChange: () => void) {}

  push(text: string): void {
    const id = ++this.seq;
    this.items.push({ id, text, leaving: false });
    if (this.items.length > MAX_TOASTS) this.items.shift();
    this.onChange();
    setTimeout(() => {
      const target = this.items.find((t) => t.id === id);
      if (target) {
        target.leaving = true;
        this.onChange();
      }
      setTimeout(() => {
        this.items = this.items.filter((t) => t.id !== id);
        this.onChange();
      }, LEAVE_MS);
    }, SHOW_MS);
  }

  list(): ToastItem[] {
    return [...this.items];
  }
}
