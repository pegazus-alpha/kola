import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../../context.js';
import { SESSION_COOKIE, requireSession, sessionOf } from '../../plugins/auth.js';
import type { AuthService } from './service.js';

const credentials = z.object({ email: z.string().email(), password: z.string().min(8, 'Au moins 8 caractères') });
const signupBody = credentials.extend({ name: z.string().min(1).max(80), organizationName: z.string().min(1).max(120) });

export function authRoutes(app: FastifyInstance, auth: AuthService, { config }: AppContext) {
  const cookie = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.NODE_ENV === 'production',
    maxAge: config.SESSION_DAYS * 86_400,
  };

  app.post('/api/auth/signup', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { token } = await auth.signup(signupBody.parse(req.body));
    reply.setCookie(SESSION_COOKIE, token, cookie).code(201);
    return auth.resolve(token);
  });

  app.post('/api/auth/login', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { token } = await auth.login(credentials.parse(req.body));
    reply.setCookie(SESSION_COOKIE, token, cookie);
    return auth.resolve(token);
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await auth.logout(token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' }).code(204);
  });

  app.get('/api/auth/me', { preHandler: requireSession }, async (req) => sessionOf(req));
}
