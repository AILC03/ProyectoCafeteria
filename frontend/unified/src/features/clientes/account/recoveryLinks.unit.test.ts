import { describe, expect, it } from 'vitest';
import { tokenFromHash } from './recoveryLinks';

const token = 'A'.repeat(43);

describe('tokenFromHash', () => {
  it('accepts the exact one-use token format', () => {
    expect(tokenFromHash(`#token=${token}`)).toBe(token);
  });

  it('rejects missing, malformed or unrelated fragments', () => {
    expect(tokenFromHash('')).toBeNull();
    expect(tokenFromHash('#token=')).toBeNull();
    expect(tokenFromHash('#token=short')).toBeNull();
    expect(tokenFromHash(`#other=${token}`)).toBeNull();
    expect(tokenFromHash(`#token=${token}&extra=1`)).toBe(token);
  });
});
