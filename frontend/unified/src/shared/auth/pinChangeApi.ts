import { apiFetch } from '../api/client';

export function changeRequiredPin(currentPin: string, newPin: string): Promise<void> {
  return apiFetch<void>('/auth/pin', {
    method: 'PATCH',
    body: { currentPin, newPin },
  });
}
