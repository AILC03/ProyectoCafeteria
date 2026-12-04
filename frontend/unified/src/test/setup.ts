import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { clearAdminContext } from '../features/terminal/admin/navigation/adminSections';
import { server } from './server';

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  cleanup();
  clearAdminContext();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
