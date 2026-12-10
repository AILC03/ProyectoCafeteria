import { EventEmitter } from 'node:events';
import type { AppearanceTheme } from './store.appearance.js';

/** Bus en memoria para el proceso único del backend. No persiste ni sustituye la BD. */
export class ThemeEvents {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(500);
  }

  publish(theme: AppearanceTheme): void {
    this.emitter.emit('theme', theme);
  }

  subscribe(listener: (theme: AppearanceTheme) => void): () => void {
    this.emitter.on('theme', listener);
    return () => this.emitter.off('theme', listener);
  }
}
