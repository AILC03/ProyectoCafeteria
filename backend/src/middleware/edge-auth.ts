import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { RequestHandler } from 'express';
import { HttpProblem } from '../shared/http/problem.js';

export const EDGE_PROXY_SECRET_HEADER = 'x-edge-proxy-secret';
export const CLIENT_IP_HEADER = 'x-cafeteria-client-ip';

const publicHealthPaths = new Set(['/api/v1/health', '/api/v1/ready']);

function isPublicHealthRequest(method: string, path: string) {
  return method === 'GET' && publicHealthPaths.has(path);
}

function secretMatches(provided: string | undefined, expected: string) {
  if (!provided) return false;
  const providedHash = createHash('sha256').update(provided).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  return timingSafeEqual(providedHash, expectedHash);
}

/**
 * Valida el secreto servidor-a-servidor del borde antes de cualquier router
 * funcional. Solo las rutas exactas de salud pueden omitirlo.
 */
export function edgeAuth(secret: string): RequestHandler {
  return (request, _response, next) => {
    if (isPublicHealthRequest(request.method, request.path)) return next();

    if (!secretMatches(request.get(EDGE_PROXY_SECRET_HEADER), secret)) {
      return next(new HttpProblem(401, 'EDGE_AUTH_REQUIRED', 'Origen no autenticado'));
    }

    const clientIp = request.get(CLIENT_IP_HEADER)?.trim();
    if (!clientIp || isIP(clientIp) === 0) {
      return next(new HttpProblem(400, 'CLIENT_IP_INVALID', 'IP de cliente inválida'));
    }

    // La cabecera de IP solo se acepta después de autenticar el borde.
    Object.defineProperty(request, 'ip', {
      value: clientIp,
      configurable: true,
      enumerable: false,
    });
    next();
  };
}
