import { describe, expect, it } from 'vitest';
import { ThemeEvents } from '../src/modules/store/theme.events.js';
import { APPEARANCE_DEFAULTS } from '../src/modules/store/store.appearance.js';

describe('theme events', () => {
  it('publica solo a suscriptores activos y permite darse de baja', () => {
    const events = new ThemeEvents();
    const received: unknown[] = [];
    const off = events.subscribe((theme) => received.push(theme));
    events.publish(APPEARANCE_DEFAULTS);
    off();
    events.publish(APPEARANCE_DEFAULTS);
    expect(received).toEqual([APPEARANCE_DEFAULTS]);
  });
});
