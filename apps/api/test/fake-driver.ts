import type { DriverName, DriverOptions, IncomingMessage, WhatsAppDriver } from '../src/whatsapp/driver.js';

/** Pilote WhatsApp de test : on simule le QR, la connexion et les messages reçus. */
export class FakeDriver implements WhatsAppDriver {
  static last: FakeDriver | null = null;
  readonly sent: { phone: string; text: string }[] = [];
  started = false;
  loggedOut = false;

  constructor(
    readonly name: DriverName,
    private readonly o: DriverOptions,
  ) {
    FakeDriver.last = this;
  }

  async start() {
    this.started = true;
    this.o.events.onState('qr');
    this.o.events.onQr('code-qr-de-test');
  }
  scanned(phone = '237690000000') {
    this.o.events.onState('connecte');
    this.o.events.onReady(phone);
  }
  /** Le téléphone retire l'appareil (WhatsApp > Appareils connectés > Déconnexion). */
  unlinkedFromPhone() {
    this.o.events.onState('deconnecte');
    this.o.events.onClosed(true);
  }
  /** Le serveur n'arrive pas à joindre WhatsApp. */
  unreachable() {
    this.o.events.onFailed('Le serveur n’arrive pas à joindre WhatsApp.');
  }
  receive(message: Partial<IncomingMessage> & { text: string }) {
    this.o.events.onMessage({ phone: '237677112233', name: 'Kamga', at: new Date(), ...message });
  }
  async send(phone: string, text: string) {
    this.sent.push({ phone, text });
  }
  async stop() {}
  async logout() {
    this.loggedOut = true;
  }
}
