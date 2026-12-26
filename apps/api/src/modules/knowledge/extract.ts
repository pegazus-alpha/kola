// Lecture du texte des fichiers d'entraînement et découpage en passages.
import mammoth from 'mammoth';
import { extractText as extractPdf, getDocumentProxy } from 'unpdf';
import { badRequest } from '../../lib/errors.js';

const TEXT_TYPES = /^(text\/|application\/(json|csv|xml))/;
const EXT_TEXT = /\.(txt|md|csv|json|xml|html?)$/i;

export const ACCEPTED_FILES = '.pdf,.docx,.txt,.md,.csv';

/**
 * Texte brut d'un fichier PDF, Word (.docx) ou texte.
 * Refuse clairement un fichier dont le texte ne peut pas être lu (scan, mot de passe, police encodée),
 * plutôt que d'apprendre du charabia en silence.
 */
export async function extractText(bytes: Uint8Array, mimeType: string, filename: string): Promise<string> {
  // Même code sur le serveur et dans l'aperçu du navigateur.
  const name = filename.toLowerCase();
  let text: string;
  if (mimeType === 'application/pdf' || name.endsWith('.pdf')) {
    let pages: number;
    try {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      pages = pdf.numPages;
      text = (await extractPdf(pdf, { mergePages: true })).text;
    } catch (e) {
      const locked = e instanceof Error && /password/i.test(e.message);
      throw badRequest(
        locked ? 'Ce PDF est protégé par un mot de passe : enregistrez-le sans mot de passe, puis réessayez' : 'Ce PDF est abîmé ou illisible',
      );
    }
    const clean = normalizeText(text);
    if (clean.replace(/\s/g, '').length < 40 * pages)
      throw badRequest(
        'Ce PDF ne contient que des images (un scan, par exemple) : Kola ne peut pas en lire le texte. Envoyez la version d’origine, ou copiez le texte avec « Texte ».',
      );
    return assertReadable(clean);
  }
  if (name.endsWith('.doc') && !name.endsWith('.docx'))
    throw badRequest('Ancien format Word (.doc) : ouvrez-le dans Word et enregistrez-le en .docx');
  if (name.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
    try {
      // mammoth lit un Buffer sous Node et un ArrayBuffer dans le navigateur (aperçu).
      const input =
        typeof Buffer !== 'undefined'
          ? { buffer: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) }
          : { arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
      text = (await mammoth.extractRawText(input as Parameters<typeof mammoth.extractRawText>[0])).value;
    } catch {
      throw badRequest('Ce fichier Word est abîmé ou illisible');
    }
    return assertReadable(normalizeText(text));
  }
  if (TEXT_TYPES.test(mimeType) || EXT_TEXT.test(name)) return assertReadable(normalizeText(new TextDecoder('utf-8').decode(bytes)));
  throw badRequest('Format non pris en charge : envoyez un PDF, un Word (.docx) ou un fichier texte');
}

/** Part de lettres et de chiffres dans le texte : sous ce seuil, c'est du charabia (police encodée, fichier binaire). */
export function readableRatio(text: string): number {
  const chars = text.replace(/\s/g, '');
  if (!chars.length) return 0;
  return (chars.match(/[\p{L}\p{N}]/gu)?.length ?? 0) / chars.length;
}

function assertReadable(text: string): string {
  if (text.length >= 20 && (readableRatio(text) < 0.6 || text.includes('\ufffd'.repeat(3))))
    throw badRequest('Le texte de ce fichier est illisible : Kola ne peut pas l’apprendre. Copiez le texte avec « Texte » à la place.');
  return text;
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
