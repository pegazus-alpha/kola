/** Erreur métier, renvoyée telle quelle au client avec son code HTTP. */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Élément') => new AppError(404, 'not_found', `${what} introuvable`);
export const unauthorized = () => new AppError(401, 'unauthorized', 'Connexion requise');
export const conflict = (message: string) => new AppError(409, 'conflict', message);
export const badRequest = (message: string) => new AppError(400, 'bad_request', message);
