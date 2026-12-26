/** Horloge injectable : la vraie en production, une horloge fixe dans les tests. */
export type Clock = () => Date;
export const systemClock: Clock = () => new Date();
