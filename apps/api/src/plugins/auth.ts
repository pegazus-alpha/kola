import type { FastifyReply, FastifyRequest } from 'fastify';
import { unauthorized } from '../lib/errors.js';
import type { AuthService, SessionInfo } from '../modules/auth/service.js';

export const SESSION_COOKIE = 'kola_session';

declare module 'fastify' {
  interface FastifyRequest {
    session: SessionInfo | null;
  }
}

/** Lit le cookie de session et rattache l'utilisateur et son entreprise à la requête. */
export function sessionHook(auth: AuthService) {
  return async (request: FastifyRequest) => {
    const token = request.cookies[SESSION_COOKIE];
    request.session = token ? await auth.resolve(token) : null;
  };
}

export async function requireSession(request: FastifyRequest, _reply: FastifyReply) {
  if (!request.session) throw unauthorized();
}

/** Session garantie dans les routes protégées. */
export function sessionOf(request: FastifyRequest): SessionInfo {
  if (!request.session) throw unauthorized();
  return request.session;
}
