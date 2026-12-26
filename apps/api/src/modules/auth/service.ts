import { and, eq, gt, sql } from 'drizzle-orm';
import type { AppContext } from '../../context.js';
import { memberships, organizations, sessions, users } from '../../db/schema.js';
import { AppError, conflict } from '../../lib/errors.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { newToken, sha256 } from '../../lib/tokens.js';

export interface SessionInfo {
  user: { id: string; email: string; name: string };
  organization: { id: string; name: string };
  role: 'owner' | 'member';
  /** Administrateur de la plateforme Kola (ADMIN_EMAILS). */
  isAdmin: boolean;
}

export function createAuthService({ db, clock, config }: AppContext) {
  async function openSession(userId: string, organizationId: string): Promise<string> {
    const token = newToken();
    const expiresAt = new Date(clock().getTime() + config.SESSION_DAYS * 86_400_000);
    await db.insert(sessions).values({ tokenHash: sha256(token), userId, organizationId, expiresAt });
    return token;
  }

  return {
    /** Crée l'entreprise et son premier compte (propriétaire). */
    async signup(input: { email: string; password: string; name: string; organizationName: string }) {
      const email = input.email.trim().toLowerCase();
      const passwordHash = await hashPassword(input.password);
      return db
        .transaction(async (tx) => {
          const existing = await tx
            .select({ id: users.id })
            .from(users)
            .where(sql`lower(${users.email}) = ${email}`);
          if (existing.length) throw conflict('Un compte existe déjà avec cet email');
          const [org] = await tx.insert(organizations).values({ name: input.organizationName.trim(), ownerName: input.name.trim() }).returning();
          const [user] = await tx.insert(users).values({ email, name: input.name.trim(), passwordHash }).returning();
          await tx.insert(memberships).values({ userId: user!.id, organizationId: org!.id, role: 'owner' });
          return { userId: user!.id, organizationId: org!.id };
        })
        .then(async ({ userId, organizationId }) => ({ token: await openSession(userId, organizationId) }));
    },

    async login(input: { email: string; password: string }) {
      const email = input.email.trim().toLowerCase();
      const [user] = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`);
      // Même message que le compte existe ou non, pour ne rien révéler.
      const ok = user && (await verifyPassword(user.passwordHash, input.password));
      if (!user || !ok) throw new AppError(401, 'invalid_credentials', 'Email ou mot de passe incorrect');
      const [membership] = await db.select().from(memberships).where(eq(memberships.userId, user.id)).limit(1);
      if (!membership) throw new AppError(403, 'no_organization', 'Ce compte n’est rattaché à aucune entreprise');
      return { token: await openSession(user.id, membership.organizationId) };
    },

    async logout(token: string) {
      await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
    },

    async resolve(token: string): Promise<SessionInfo | null> {
      const [row] = await db
        .select({ user: users, organization: organizations, role: memberships.role })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .innerJoin(organizations, eq(organizations.id, sessions.organizationId))
        .innerJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.organizationId, organizations.id)))
        .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, clock())));
      if (!row) return null;
      return {
        user: { id: row.user.id, email: row.user.email, name: row.user.name },
        organization: { id: row.organization.id, name: row.organization.name },
        role: row.role,
        isAdmin: config.ADMIN_EMAILS.includes(row.user.email.toLowerCase()),
      };
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
