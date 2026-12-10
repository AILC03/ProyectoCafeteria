import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { APPEARANCE_DEFAULTS } from '../shared/theme/theme';

const openStore = {
  state: 'OPEN',
  acceptingOrders: true,
  warningMinutes: 30,
  closesAt: '24:00',
  nextOpen: null,
  timeZone: 'America/Tijuana',
};

export const server = setupServer(
  http.get('/api/v1/store/status', () => HttpResponse.json({ data: openStore })),
  http.get('/api/v1/theme', () => HttpResponse.json({ data: APPEARANCE_DEFAULTS })),
);
