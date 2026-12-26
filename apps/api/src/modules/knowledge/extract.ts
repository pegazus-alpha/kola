// Lecture du texte des fichiers d'entraînement et découpage en passages.
import mammoth from 'mammoth';
import { extractText as extractPdf, getDocumentProxy } from 'unpdf';
import { badRequest } from '../../lib/errors.js';

const TEXT_TYPES = /^(text\/|application\/(json|csv|xml))/;
const EXT_TEXT = /\.(txt|md|csv|json|xml|html?)$/i;

export const ACCEPTED_FILES = '.pdf,.docx,.txt,.md,.csv';

/** Texte brut d'un fichier PDF, Word (.docx) ou texte. */
export async function extractText(buffer: Buffer, mimeType: string, filename: string): Promise<string> {
  const name = filename.toLowerCase();
  let text: string;
  if (mimeType === 'application/pdf' || name.endsWith('.pdf')) {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    text = (await extractPdf(pdf, { mergePages: true })).text;
  } else if (name.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
    text = (await mammoth.extractRawText({ buffer })).value;
  } else if (TEXT_TYPES.test(mimeType) || EXT_TEXT.test(name)) {
    text = buffer.toString('utf8');
  } else {
    throw badRequest('Format non pris en charge : envoyez un PDF, un Word (.docx) ou un fichier texte');
  }
  return normalizeText(text);
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Découpe un texte en passages d'environ `size` caractères, sur les paragraphes puis les phrases,
 * avec un léger recouvrement pour ne pas couper une information en deux.
 */
export function chunkText(text: string, size = 1200, overlap = 150): string[] {
  const pieces = text
    .split(/\n{2,}/)
    .flatMap((p) => (p.length <= size ? [p] : (p.match(/[^.!?\n]+[.!?]*\s*/g) ?? [p])))
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  for (const piece of pieces) {
    if (current && current.length + piece.length + 2 > size) {
      chunks.push(current);
      current = current.slice(-overlap).replace(/^\S*\s/, '') + ' ';
    }
    current = current ? `${current.trimEnd()}\n\n${piece}`.replace(/^\s+/, '') : piece;
    while (current.length > size * 1.5) {
      chunks.push(current.slice(0, size));
      current = current.slice(size - overlap);
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}
