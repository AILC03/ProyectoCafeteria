import { Router } from 'express';
import type { AuthService } from '../auth/auth.service.js';
import { principal } from '../auth/auth.http.js';
import { authenticate, authorize } from '../../middleware/authenticate.js';
import { csrf } from '../../middleware/csrf.js';
import { jsonValue } from '../../shared/http/serialization.js';
import { StoreService } from './store.service.js';
import * as input from './store.validation.js';

export function storeRoutes(service: StoreService) {
  const router = Router();
  router.get('/store/status', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json(jsonValue(await service.status()));
  });
  return router;
}

export function adminStoreRoutes(auth: AuthService, service: StoreService) {
  const router = Router();
  router.use(authenticate(auth), authorize('ADMINISTRADOR'));
  router.use((request, response, next) => {
    response.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method))
      return csrf(auth)(request, response, next);
    next();
  });
  router.get('/', async (_request, response) => {
    response.json(jsonValue(await service.admin(principal(response))));
  });
  router.put('/hours', async (request, response) => {
    response.json(
      await service.updateHours(
        principal(response),
        input.storeHoursInput.parse(request.body).days,
      ),
    );
  });
  router.patch('/pause', async (request, response) => {
    const body = input.storePauseInput.parse(request.body);
    response.json(await service.setPaused(principal(response), body.paused, body.reason));
  });
  return router;
}
