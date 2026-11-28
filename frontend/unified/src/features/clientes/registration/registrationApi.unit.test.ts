import { describe, expect, test } from 'vitest';
import { clearPendingRegistrationToken, normalizeRegistrationPhone, normalizeRegistrationToken, readRegistrationTokenFromHash, validRegistrationInput } from './registrationApi';

describe('ticket registration input', () => {
  test('normalizes a scanner QR prefix only in the submitted value', () => {
    expect(normalizeRegistrationToken(`cafeteria:register:${'a'.repeat(43)}`)).toBe('a'.repeat(43));
  });
  test('extracts the one-use token from the public registration URL fragment', () => {
    const token = 'b'.repeat(43);
    expect(normalizeRegistrationToken(`https://demo.test/cliente/registro-ticket#token=${token}`)).toBe(token);
    expect(normalizeRegistrationToken(`#token=${token}`)).toBe(token);
  });
  test('keeps the QR token in memory across a remount and clears the fragment', () => {
    const token = 'c'.repeat(43);
    clearPendingRegistrationToken();
    window.history.replaceState(null, '', `/cliente/registro-ticket#token=${token}`);
    expect(readRegistrationTokenFromHash()).toBe(token);
    expect(window.location.hash).toBe('');
    expect(readRegistrationTokenFromHash()).toBe(token);
    clearPendingRegistrationToken();
    expect(readRegistrationTokenFromHash()).toBe('');
  });
  test('uses the customer-registration contract validation', () => {
    expect(validRegistrationInput({ token: 'a'.repeat(43), name: 'Ana', phone: '+525512345678', pin: '1234' })).toBe(true);
    expect(validRegistrationInput({ token: 'cash-token', name: 'Ana', phone: normalizeRegistrationPhone('5512345678'), pin: '1234' })).toBe(false);
  });
});
