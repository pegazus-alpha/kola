import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { normalize } from '@kola/core';
import type { AppContext } from '../../context.js';
import { knowledgeChunks, knowledgeSources, type KnowledgeSource } from '../../db/schema.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { chunkText, extractText, normalizeText } from './extract.js';

/** En dessous de cette taille, toute la base de connaissances tient dans la consigne du modèle. */
const FULL_CONTEXT_CHARS = 24_000;
const MAX_SOURCE_CHARS = 400_000;

export interface KnowledgeSourceView {
  id: string;
  kind: KnowledgeSource['kind'];
  title: string;
  filename: string | null;
  sizeBytes: number | null;
  chars: number;
  createdAt: string;
}

export interface KnowledgePassage {
  source: string;
  content: string;
}

const view = (s: KnowledgeSource): KnowledgeSourceView => ({
  id: s.id,
  kind: s.kind,
  title: s.title,
  filename: s.filename,
  sizeBytes: s.sizeBytes,
  chars: s.chars,
  createdAt: s.createdAt.toISOString(),
});

/** Mots utiles d'une question, pour une recherche « l'un ou l'autre » plus tolérante qu'un ET strict. */
function orQuery(question: string): string | null {
  const words = normalize(question)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
  return words.length ? [...new Set(words)].slice(0, 24).join(' | ') : null;
}

export function createKnowledgeService({ db, clock }: AppContext) {
  async function store(orgId: string, source: Omit<typeof knowledgeSources.$inferInsert, 'organizationId' | 'chars'>, rawText: string) {
    const text = normalizeText(rawText);
    if (text.length < 20) throw badRequest('Ce contenu est vide ou trop court pour être appris');
    if (text.length > MAX_SOURCE_CHARS) throw badRequest('Ce contenu est trop long : découpez-le en plusieurs parties');
    return db.transaction(async (tx) => {
      const [s] = await tx
        .insert(knowledgeSources)
        .values({ ...source, organizationId: orgId, chars: text.length, createdAt: clock() })
        .returning();
      const chunks = chunkText(text);
      await tx.insert(knowledgeChunks).values(chunks.map((content, position) => ({ organizationId: orgId, sourceId: s!.id, position, content })));
      return view(s!);
    });
  }

  return {
    async list(orgId: string): Promise<KnowledgeSourceView[]> {
      const rows = await db
        .select()
        .from(knowledgeSources)
        .where(eq(knowledgeSources.organizationId, orgId))
        .orderBy(desc(knowledgeSources.createdAt));
      return rows.map(view);
    },

    addText(orgId: string, title: string, text: string) {
      return store(orgId, { kind: 'texte', title: title.trim() || 'Texte' }, text);
    },

    async addFile(orgId: string, file: { filename: string; mimeType: string; buffer: Buffer }) {
      const text = await extractText(file.buffer, file.mimeType, file.filename);
      return store(
        orgId,
        {
          kind: 'fichier',
          title: file.filename.replace(/\.[^.]+$/, ''),
          filename: file.filename,
          mimeType: file.mimeType,
          sizeBytes: file.buffer.length,
        },
        text,
      );
    },

    /** Ce que Kola a lu dans une source : le début du texte appris, pour vérifier qu'il est correct. */
    async preview(orgId: string, id: string) {
      const [src] = await db
        .select()
        .from(knowledgeSources)
        .where(and(eq(knowledgeSources.organizationId, orgId), eq(knowledgeSources.id, id)));
      if (!src) throw notFound('Source');
      const chunks = await db
        .select({ content: knowledgeChunks.content })
        .from(knowledgeChunks)
        .where(eq(knowledgeChunks.sourceId, id))
        .orderBy(asc(knowledgeChunks.position))
        .limit(3);
      return {
        ...view(src),
        excerpt: chunks
          .map((c) => c.content)
          .join('\n\n')
          .slice(0, 2500),
      };
    },

    async remove(orgId: string, id: string) {
      const deleted = await db
        .delete(knowledgeSources)
        .where(and(eq(knowledgeSources.organizationId, orgId), eq(knowledgeSources.id, id)))
        .returning({ id: knowledgeSources.id });
      if (!deleted.length) throw notFound('Source');
    },

    /** Titres des sources les plus proches d'un échange, pour montrer d'où vient une réponse. */
    async sourcesFor(orgId: string, text: string, limit = 2): Promise<string[]> {
      const q = orQuery(text);
      if (!q) return [];
      const query = sql`to_tsquery('french', ${q})`;
      const rows = await db
        .select({ title: knowledgeSources.title, rank: sql<number>`max(ts_rank(${knowledgeChunks.search}, ${query}))` })
        .from(knowledgeChunks)
        .innerJoin(knowledgeSources, eq(knowledgeSources.id, knowledgeChunks.sourceId))
        .where(and(eq(knowledgeChunks.organizationId, orgId), sql`${knowledgeChunks.search} @@ ${query}`))
        .groupBy(knowledgeSources.id, knowledgeSources.title)
        .orderBy(sql`2 desc`)
        .limit(limit);
      // On ne garde que les sources proches de la meilleure, pour ne pas citer un document à peine effleuré.
      const best = rows[0]?.rank ?? 0;
      return rows.filter((r) => r.rank >= best * 0.6).map((r) => r.title);
    },

    /**
     * Passages utiles pour répondre à une question. Petite base : tout est rendu.
     * Sinon, recherche plein texte en français sur les passages, les plus pertinents d'abord.
     */
    async passagesFor(orgId: string, question: string, limit = 6): Promise<KnowledgePassage[]> {
      const [{ total } = { total: 0 }] = await db
        .select({ total: sql<number>`coalesce(sum(${knowledgeSources.chars}), 0)::int` })
        .from(knowledgeSources)
        .where(eq(knowledgeSources.organizationId, orgId));
      const base = db
        .select({ source: knowledgeSources.title, content: knowledgeChunks.content })
        .from(knowledgeChunks)
        .innerJoin(knowledgeSources, eq(knowledgeSources.id, knowledgeChunks.sourceId));
      if (total === 0) return [];
      if (total <= FULL_CONTEXT_CHARS) {
        return base.where(eq(knowledgeChunks.organizationId, orgId)).orderBy(asc(knowledgeSources.createdAt), asc(knowledgeChunks.position));
      }
      const q = orQuery(question);
      if (!q) return [];
      const query = sql`to_tsquery('french', ${q})`;
      return base
        .where(and(eq(knowledgeChunks.organizationId, orgId), sql`${knowledgeChunks.search} @@ ${query}`))
        .orderBy(sql`ts_rank(${knowledgeChunks.search}, ${query}) desc`)
        .limit(limit);
    },
  };
}

export type KnowledgeService = ReturnType<typeof createKnowledgeService>;
