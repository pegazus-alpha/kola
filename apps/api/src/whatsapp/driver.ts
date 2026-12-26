// Connexion WhatsApp d'une entreprise, au choix de deux bibliothèques (comme OpenWA) :
//   baileys : protocole WhatsApp Web direct, léger, sans navigateur (recommandé)
//   wwebjs  : whatsapp-web.js, pilote un vrai WhatsApp Web dans Chromium
// Le numéro se lie en scannant un QR depuis WhatsApp > Appareils connectés.
// Ces bibliothèques ne sont pas officielles : un numéro qui envoie beaucoup de messages non sollicités peut être bloqué.

export const DRIVERS = ['baileys', 'wwebjs'] as const;
export type DriverName = (typeof DRIVERS)[number];

/** « erreur » : le serveur n'arrive pas à joindre WhatsApp ; on cesse de réessayer jusqu'à ce qu'on relance. */
export type ConnectionState = 'arrete' | 'connexion' | 'qr' | 'connecte' | 'reconnexion' | 'deconnecte' | 'erreur';

export interface IncomingMessage {
  phone: string;
  name: string;
  text: string;
  at: Date;
}

export interface DriverEvents {
  onState(state: ConnectionState): void;
  onQr(qr: string): void;
  onReady(phone: string | null): void;
  /** `loggedOut` : le téléphone a retiré l'appareil, il faudra rescanner un QR. */
  onClosed(loggedOut: boolean): void;
  onMessage(message: IncomingMessage): void;
  onError(error: unknown): void;
  /** Échec durable : la connexion s'arrête et l'app montre le message. */
  onFailed(message: string): void;
}

export interface WhatsAppDriver {
  readonly name: DriverName;
  start(): Promise<void>;
  send(phone: string, text: string): Promise<void>;
  /** Ferme la connexion en gardant la session (reconnexion sans QR). */
  stop(): Promise<void>;
  /** Délie l'appareil et efface la session. */
  logout(): Promise<void>;
}

export interface DriverOptions {
  sessionDir: string;
  events: DriverEvents;
}

/** « 237699445566@s.whatsapp.net » ou « 237699445566:12@s.whatsapp.net » → « 237699445566 ». */
export const phoneFromJid = (jid: string) => jid.split('@')[0]!.split(':')[0]!;

export async function loadDriver(name: DriverName, options: DriverOptions): Promise<WhatsAppDriver> {
  if (name === 'wwebjs') {
    const { WwebjsDriver } = await import('./wwebjs-driver.js');
    return new WwebjsDriver(options);
  }
  const { BaileysDriver } = await import('./baileys-driver.js');
  return new BaileysDriver(options);
}
