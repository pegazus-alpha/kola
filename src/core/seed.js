// Kola — données d'exemple pour la démo (entreprise et clients fictifs).
// Les échanges sont rejoués à travers le vrai moteur : les priorités affichées sont calculées, pas écrites à la main.
import { addDays } from './dates.js';

export const DEMO_BUSINESS = {
  name: 'Ndolo Matériaux SARL', ownerName: 'Paul', ownerPhone: '',
  address: 'Rue Joss, Bonanjo, Douala', hours: 'du lundi au samedi, 8 h - 18 h',
  mtnNumber: '670 00 00 00', orangeNumber: '690 00 00 00',
  catalog: [
    { name: 'Ciment CPJ 42.5', price: 5200, unit: 'le sac' },
    { name: 'Fer à béton de 10', price: 4800, unit: 'la barre' },
    { name: 'Tôle bac alu', price: 7500, unit: 'la feuille' },
    { name: 'Carreaux 60x60', price: 9500, unit: 'le m²' },
    { name: 'Peinture à eau 25 L', price: 32000, unit: 'le seau' },
  ],
};

// [jours avant aujourd'hui, sens, texte, par]
const SCRIPTS = [
  { name: 'M. Kamga', company: 'Kamga BTP', phone: '677112233', events: [
    [-6, 'in', 'Bonjour, il me faut 300 sacs de ciment pour un chantier à Logbessou. Vous pouvez me faire un devis ?'],
    [-6, 'out', 'Bonjour M. Kamga, voici le devis : 300 sacs de CPJ 42.5, total 1 560 000 F livraison comprise.', 'humain'],
    [-4, 'in', 'Merci. Je vous rappelle mercredi pour confirmer, je dois voir avec le maître d\u2019ouvrage.'],
  ] },
  { name: 'Mme Ngo Biyong', company: '', phone: '699445566', events: [
    [-1, 'in', 'Bonsoir, vous avez les carreaux 60x60 en blanc ? C\u2019est combien le m² ?'],
  ] },
  { name: 'Mme Essomba', company: 'Résidence Les Palmiers', phone: '655778899', events: [
    [-9, 'in', 'Bonjour, devis pour la peinture de 4 appartements svp.'],
    [-8, 'out', 'Bonjour Madame, le devis pour la peinture : 12 seaux, total 384 000 F.', 'humain'],
  ] },
  { name: 'M. Tchoumi', company: 'Garage Tchoumi', phone: '678990011', events: [
    [-12, 'in', 'Je cherche de la tôle pour couvrir mon atelier.'],
    [-12, 'out', 'Bonjour M. Tchoumi, pour 80 feuilles de tôle bac alu, le devis est de 600 000 F.', 'humain'],
    [-8, 'in', 'D\u2019accord, je vais vous revenir.'],
  ] },
  { name: 'M. Fotso', company: 'Fotso Immobilier', phone: '691223344', events: [
    [-14, 'in', 'Bonjour, nous lançons un immeuble R+4 à Kotto. Il nous faut tout le gros œuvre.'],
    [-12, 'out', 'Bonjour M. Fotso, voici notre devis pour le gros œuvre : total 8 750 000 F. Je reste disponible.', 'humain'],
  ] },
  { name: 'Mme Ateba', company: '', phone: '656001122', events: [
    [-30, 'in', 'Vous livrez à Japoma ?'],
    [-29, 'out', 'Bonjour Madame, oui nous livrons à Japoma. Que vous faut-il ?', 'humain'],
    [-22, 'out', 'Bonjour Madame, je me permets de revenir vers vous pour votre besoin à Japoma.', 'humain'],
    [-15, 'out', 'Bonjour Madame, avez-vous toujours un projet à Japoma ?', 'humain'],
  ] },
  { name: 'M. Nkoulou', company: 'Hôtel Wouri Plaza', phone: '670334455', contractEndIn: 12, stage: 'client', events: [
    [-40, 'in', 'Merci pour la livraison, tout est arrivé.'],
    [-40, 'out', 'Merci à vous M. Nkoulou, à bientôt !', 'humain'],
  ] },
  { name: 'Mme Mbarga', company: 'Pharmacie du Rond-Point', phone: '694112200', events: [
    [-2, 'in', 'Bonjour, il nous faut des carreaux pour refaire l’officine, environ 25 m².'],
    [-1, 'out', 'Bonjour Madame, voici le devis pour 25 m² de carreaux 60x60 : total 237 500 F, pose non comprise.', 'humain'],
  ] },
  { name: 'M. Ndzana', company: 'Boulangerie Ndzana', phone: '675009988', events: [
    [-4, 'in', 'Il me faut de la tôle pour l’arrière-boutique, c’est combien ?'],
    [-4, 'out', 'Bonjour M. Ndzana, la tôle bac alu est à 7 500 F la feuille. Pour 30 feuilles, le devis fait 225 000 F.', 'humain'],
    [-2, 'in', 'Merci, je vous reviens après les fêtes.'],
  ] },
  { name: 'Mme Djoumessi', company: '', phone: '696554433', events: [
    [-1, 'in', 'Je passe à la boutique jeudi prochain pour choisir la peinture.'],
  ] },
  { name: 'M. Owona', company: 'Collège La Réussite', phone: '677445566', contractEndIn: 19, stage: 'client', events: [
    [-60, 'in', 'Merci, la livraison mensuelle est bien arrivée.'],
    [-60, 'out', 'Merci à vous M. Owona, à le mois prochain !', 'humain'],
  ] },
  { name: 'Mme Abena', company: 'Boutique Abena Déco', phone: '697887766', paymentDue: { amount: 95000, inDays: -1 }, events: [
    [-5, 'in', 'C\u2019est bon pour moi, je prends les 10 m² de carreaux.'],
    [-5, 'out', 'Merci Madame ! Le total est de 95 000 F, payable à la livraison.', 'humain'],
    [-3, 'in', 'Livraison reçue, merci. Je fais le dépôt le 5.'],
  ] },
];

/** Remplit une instance Kola avec l'entreprise et les clients d'exemple. */
export async function seedDemo(kola) {
  Object.assign(kola.state.business, DEMO_BUSINESS);
  const realClock = kola.clock;
  const base = realClock();
  const realSend = kola.whatsapp;
  kola.whatsapp = { send: async () => ({ ok: true }) };
  const autoReply = kola.state.settings.autoReply;
  kola.state.settings.autoReply = false; // l'historique est rejoué sans réponses de l'agent
  for (const s of SCRIPTS) {
    for (const [days, dir, text, by] of s.events) {
      const at = addDays(base, days); at.setHours(10, 15, 0, 0);
      kola.clock = () => at;
      if (dir === 'in') await kola.handleInbound({ phone: s.phone, name: s.name, text, at });
      else { const c = kola.findByPhone(s.phone); await kola.sendMessage(c.id, text, { by }); }
    }
    const c = kola.findByPhone(s.phone);
    c.name = s.name; c.company = s.company;
    if (s.stage) c.stage = s.stage;
    if (s.contractEndIn) c.contractEnd = addDays(base, s.contractEndIn).toISOString().slice(0, 10);
    if (s.paymentDue) {
      const d = addDays(base, s.paymentDue.inDays);
      c.paymentDue = { amount: s.paymentDue.amount, dueDate: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, status: 'en_attente' };
      c.stage = 'gagne'; c.quoteAmount = null; c.lastIntent = 'promesse_datee'; c.promiseDate = null;
    }
  }
  kola.clock = realClock;
  kola.whatsapp = realSend;
  kola.state.settings.autoReply = autoReply;
  kola.state.log = [];
}
