/**
 * =============================================================================
 * DOCUMENTS IMPRIMÉS : même contenu que sur le web (cahier §12.1 et §12.4)
 * =============================================================================
 *   TICKET_DEPOT        ticket de dépôt avec le QR de la commande
 *   ETIQUETTE_VETEMENT  une étiquette détachable par vêtement, avec son QR
 *   RECU_PAIEMENT       reçu de paiement ou de remboursement
 *   RECU_RETRAIT        reçu de retrait, avec place pour la signature
 * Les données viennent de POST /commandes/:id/impressions, qui décide aussi
 * s'il s'agit de l'original ou d'un DUPLICATA.
 * Le logo n'est pas imprimé (il faudrait le convertir en image point par point).
 * =============================================================================
 */
import type { Montant, Personne } from '@/api/types';
import { date, dateHeure, LIBELLES_MOYEN, montant } from '@/utils/format';
import { TicketEscPos } from './escpos';
import { adresseWeb, type ConfigImprimante } from './reglages';

export type TypeDocument = 'TICKET_DEPOT' | 'ETIQUETTE_VETEMENT' | 'RECU_PAIEMENT' | 'RECU_RETRAIT';

export interface DemandeImpression {
  impression: { id: number; numeroCopie: number; duplicata: boolean; creeLe: string };
  commande: CommandeImprimable;
}

export interface CommandeImprimable {
  numero: string;
  priorite: string;
  deposeLe: string;
  retraitPrevuLe: string | null;
  montantTotal: Montant;
  montantPaye: Montant;
  montantRemise: Montant;
  /** Réductions de la promotion et des points de fidélité */
  montantPromotion?: Montant;
  promotion?: { nom: string } | null;
  pointsUtilises?: number;
  montantPoints?: Montant;
  pointsGagnes?: number;
  solde: Montant;
  jeton: string | null;
  pressing: {
    nom: string; telephone: string | null; enteteTicket: string | null; piedTicket: string | null; conditionsTicket?: string | null;
    logoUrl?: string | null; typeImprimante?: 'THERMIQUE' | 'A4';
  };
  agence: { nom: string; telephone: string | null; adresse: string | null; demiFeuilleDisponible?: boolean };
  client: { nomComplet: string; telephoneMasque: string; soldePoints?: number };
  creePar: Personne;
  supplements: { id: number; libelle: string; montant: Montant }[];
  vetements: {
    id: number; code: string; libelle: string; statut: string; couleur: string | null; prixUnitaire: Montant; montantLigne: Montant;
    jeton: string | null; typeVetement: { nom: string } | null; prestation: { nom: string } | null;
  }[];
  paiements: {
    id: number; type: string; moyen: string; montant: Montant; montantRecu: Montant | null; reference: string | null;
    motif: string | null; statut: string; payeLe: string; recuPar: Personne;
  }[];
  retraits: {
    id: number; remisLe: string; retireePar: string | null; soldeRestant: Montant; motifCredit: string | null;
    remisPar: Personne; vetements: { id: number; code: string; libelle: string }[]; paiement: { montant: Montant } | null;
  }[];
}

export const urlQr = (jeton: string) => `${adresseWeb()}/q/${jeton}`;

/** « Jean Kouadio » → « Jean K. » (nom abrégé sur le ticket, §12.4) */
function nomAbrege(nom: string) {
  const mots = nom.trim().split(/\s+/);
  return mots.length > 1 ? `${mots[0]} ${mots.slice(1).map((m) => `${m[0].toUpperCase()}.`).join(' ')}` : mots[0];
}

const numeroRecu = (n: number) => String(n).padStart(6, '0');

/** Construit les octets à envoyer à l'imprimante. referenceId : paiement ou retrait. */
export function construireDocument(type: TypeDocument, d: DemandeImpression, config: ConfigImprimante, referenceId?: number) {
  const t = new TicketEscPos({ largeur: config.largeur, accents: config.accents });
  switch (type) {
    case 'TICKET_DEPOT': ticketDepot(t, d); break;
    case 'ETIQUETTE_VETEMENT': etiquettes(t, d); break;
    case 'RECU_PAIEMENT': recuPaiement(t, d, referenceId); break;
    case 'RECU_RETRAIT': recuRetrait(t, d, referenceId); break;
  }
  return t.octets();
}

function entete(t: TicketEscPos, c: CommandeImprimable, avecAdresse: boolean) {
  t.centre().grand().gras().texte(c.pressing.nom.toUpperCase()).normal().centre();
  if (c.pressing.enteteTicket) t.texte(c.pressing.enteteTicket);
  t.texte(`Agence : ${c.agence.nom}`);
  const tel = c.agence.telephone || c.pressing.telephone;
  if (tel) t.texte(`Tél : ${tel}`);
  if (avecAdresse && c.agence.adresse) t.texte(c.agence.adresse);
}

function mentionDuplicata(t: TicketEscPos, d: DemandeImpression) {
  if (d.impression.duplicata) t.centre().gras().texte(`*** DUPLICATA n° ${d.impression.numeroCopie} ***`).normal();
}

const reimpression = (d: DemandeImpression) => (d.impression.duplicata ? ` · réimprimé le ${dateHeure(d.impression.creeLe)}` : '');

// ------------------------------------------------------------ Ticket de dépôt
function ticketDepot(t: TicketEscPos, d: DemandeImpression) {
  const c = d.commande;
  const actifs = c.vetements.filter((v) => v.statut !== 'CANCELLED');
  entete(t, c, true);
  mentionDuplicata(t, d);
  t.gauche().separateur();
  t.gras().texte(`COMMANDE : ${c.numero}`).normal();
  t.texte(`Client : ${nomAbrege(c.client.nomComplet)} (${c.client.telephoneMasque})`);
  t.texte(`Dépôt : ${dateHeure(c.deposeLe)}`);
  t.gras().texte(`Retrait prévu : ${date(c.retraitPrevuLe)}`).normal();
  if (c.priorite === 'EXPRESS') t.haut().gras().texte('>> EXPRESS <<').normal();
  t.separateur();

  // « 3 × Chemise — Lavage + repassage » : vêtements identiques regroupés
  const groupes = new Map<string, { libelle: string; quantite: number; montant: number }>();
  for (const v of actifs) {
    const cle = `${v.libelle}|${v.prixUnitaire}`;
    const g = groupes.get(cle) ?? { libelle: v.libelle, quantite: 0, montant: 0 };
    g.quantite += 1;
    g.montant += Number(v.montantLigne);
    groupes.set(cle, g);
  }
  for (const g of groupes.values()) t.ligne(`${g.quantite} x ${g.libelle}`, montant(g.montant));
  for (const s of c.supplements) t.ligne(s.libelle, montant(s.montant));
  if (Number(c.montantRemise) > 0) t.ligne('Remise', `-${montant(c.montantRemise)}`);
  if (Number(c.montantPromotion) > 0) t.ligne(c.promotion?.nom || 'Promotion', `-${montant(c.montantPromotion)}`);
  if (Number(c.montantPoints) > 0) t.ligne(`Points fidélité (${c.pointsUtilises})`, `-${montant(c.montantPoints)}`);
  t.separateur();

  t.gras().ligne('TOTAL', montant(c.montantTotal)).normal();
  t.ligne(Number(c.solde) > 0 ? 'AVANCE' : 'PAYÉ', montant(c.montantPaye));
  t.gras().ligne('RESTE', montant(c.solde)).normal();
  const moyens = [...new Set(c.paiements.filter((p) => p.statut === 'CONFIRME').map((p) => LIBELLES_MOYEN[p.moyen] ?? p.moyen))];
  if (moyens.length) t.texte(`Paiement : ${moyens.join(', ')}`);
  const pointsGagnes = c.pointsGagnes ?? 0;
  const soldePoints = c.client.soldePoints ?? 0;
  if (pointsGagnes > 0 || soldePoints > 0) {
    t.texte(`Points fidélité${pointsGagnes > 0 ? ` : +${pointsGagnes}` : ''} - solde ${soldePoints}`);
  }
  t.separateur();

  t.centre().texte('Scanner le QR pour identifier la commande auprès du pressing.');
  if (c.jeton) t.qr(urlQr(c.jeton), t.colonnes === 32 ? 5 : 6);
  t.texte(`${actifs.length} pièce(s)`);
  t.texte(c.pressing.piedTicket || 'Conservez ce ticket pour le retrait. MERCI !');
  t.texte(`Reçu par ${c.creePar.matricule}${reimpression(d)}`);
  // Conditions générales du pressing, à gauche, après un trait
  const conditions = c.pressing.conditionsTicket?.trim();
  if (conditions) t.gauche().separateur().texte(conditions);
  t.avancer(2).couper();
}

// ------------------------------------------------------------ Étiquettes
/**
 * Une étiquette par vêtement, séparée par une coupe partielle : on la détache
 * et on l'agrafe ou l'attache au vêtement.
 */
function etiquettes(t: TicketEscPos, d: DemandeImpression) {
  const c = d.commande;
  const actifs = c.vetements.filter((v) => v.statut !== 'CANCELLED');
  actifs.forEach((v, i) => {
    t.centre();
    if (v.jeton) t.qr(urlQr(v.jeton), 5);
    t.gras().texte(v.code).normal().centre();
    t.texte(v.typeVetement?.nom ? `${v.typeVetement.nom}${v.prestation ? ` · ${v.prestation.nom}` : ''}` : v.libelle);
    if (v.couleur) t.texte(v.couleur);
    t.texte(`${i + 1}/${actifs.length} · retrait ${date(c.retraitPrevuLe)}`);
    if (c.priorite === 'EXPRESS') t.gras().texte('EXPRESS').normal();
    if (d.impression.duplicata) t.texte('(duplicata)');
    t.avancer(1).couper();
  });
}

// ------------------------------------------------------------ Reçu de paiement
function recuPaiement(t: TicketEscPos, d: DemandeImpression, referenceId?: number) {
  const c = d.commande;
  const p = c.paiements.find((x) => x.id === referenceId);
  if (!p) throw new Error('Paiement introuvable');
  const remboursement = p.type === 'REMBOURSEMENT';
  entete(t, c, false);
  t.separateur();
  t.centre().gras().texte(remboursement ? 'REÇU DE REMBOURSEMENT' : 'REÇU DE PAIEMENT').normal();
  mentionDuplicata(t, d);
  t.centre().texte(`N° P${numeroRecu(p.id)} · ${dateHeure(p.payeLe)}`);
  t.gauche().separateur();
  t.gras().texte(`COMMANDE : ${c.numero}`).normal();
  t.texte(`Client : ${nomAbrege(c.client.nomComplet)} (${c.client.telephoneMasque})`);
  t.separateur();
  t.gras().ligne(remboursement ? 'REMBOURSÉ' : 'PAYÉ', montant(p.montant)).normal();
  t.ligne('Moyen', LIBELLES_MOYEN[p.moyen] ?? p.moyen);
  if (p.reference) t.ligne('Référence', p.reference);
  if (p.montantRecu) {
    t.ligne('Reçu', montant(p.montantRecu));
    t.ligne('Rendu', montant(Number(p.montantRecu) - Number(p.montant)));
  }
  if (p.motif) t.texte(`Motif : ${p.motif}`);
  t.separateur();

  // Situation AU MOMENT du paiement (pas celle d'aujourd'hui)
  let paye = 0;
  for (const x of c.paiements) {
    if (x.statut !== 'CONFIRME') continue;
    paye += Number(x.montant) * (x.type === 'REMBOURSEMENT' ? -1 : 1);
    if (x.id === p.id) break;
  }
  t.ligne('Total commande', montant(c.montantTotal));
  t.ligne('Total payé', montant(paye));
  t.gras().ligne('RESTE', montant(Number(c.montantTotal) - paye)).normal();
  t.centre().texte(`Encaissé par ${p.recuPar.matricule}${reimpression(d)}`);
  t.texte('MERCI DE VOTRE CONFIANCE !');
  t.avancer(2).couper();
}

// ------------------------------------------------------------ Reçu de retrait
function recuRetrait(t: TicketEscPos, d: DemandeImpression, referenceId?: number) {
  const c = d.commande;
  const r = c.retraits.find((x) => x.id === referenceId);
  if (!r) throw new Error('Retrait introuvable');
  const nonRetires = c.vetements.filter((v) => !['DELIVERED', 'CANCELLED'].includes(v.statut)).length;
  entete(t, c, false);
  t.separateur();
  t.centre().gras().texte('REÇU DE RETRAIT').normal();
  mentionDuplicata(t, d);
  t.centre().texte(`N° R${numeroRecu(r.id)} · ${dateHeure(r.remisLe)}`);
  t.gauche().separateur();
  t.gras().texte(`COMMANDE : ${c.numero}`).normal();
  t.texte(`Client : ${nomAbrege(c.client.nomComplet)} (${c.client.telephoneMasque})`);
  t.texte(`Remis à : ${r.retireePar || nomAbrege(c.client.nomComplet)}`);
  t.separateur();
  t.gras().texte(`${r.vetements.length} pièce(s) remise(s) :`).normal();
  for (const v of r.vetements) t.ligne(v.code, v.libelle.split(' — ')[0]);
  if (nonRetires) t.texte(`Restent au pressing : ${nonRetires} pièce(s)`);
  t.separateur();
  t.ligne('Total commande', montant(c.montantTotal));
  if (r.paiement) t.ligne('Payé au retrait', montant(r.paiement.montant));
  t.gras().ligne('RESTE DÛ', montant(r.soldeRestant)).normal();
  if (Number(r.soldeRestant) > 0) t.texte(`Crédit autorisé : ${r.motifCredit ?? ''}`);
  t.avancer(1).texte('Signature du client :').avancer(3).separateur('_');
  t.centre().texte(`Remis par ${r.remisPar.matricule}${reimpression(d)}`);
  t.texte('MERCI DE VOTRE CONFIANCE !');
  t.avancer(2).couper();
}

/** Page d'essai : vérifie la liaison, la largeur, les accents et le QR. */
export function pageEssai(config: ConfigImprimante) {
  const t = new TicketEscPos({ largeur: config.largeur, accents: config.accents });
  t.centre().grand().gras().texte('PRESSING SMART CI').normal().centre();
  t.texte('Page d’essai de l’imprimante');
  t.texte(dateHeure(new Date().toISOString()));
  t.gauche().separateur();
  t.texte(`Liaison : ${config.connexion === 'WIFI' ? `Wi-Fi ${config.hote}:${config.port}` : `Bluetooth ${config.appareilNom}`}`);
  t.texte(`Papier : ${config.largeur} mm (${t.colonnes} caractères)`);
  t.texte(`Caractères : ${config.accents === 'SANS' ? 'sans accents' : config.accents}`);
  t.separateur();
  t.texte('Accents : é è ê à â ç ô û ù ï î É È À Ç');
  t.texte('Si cette ligne est mal imprimée, choisissez un autre jeu de caractères dans les réglages.');
  t.separateur();
  t.ligne('Article', '12 500 F');
  t.gras().ligne('TOTAL', '12 500 F').normal();
  t.centre().texte('QR Code :').qr('PRESSING SMART CI', 5);
  t.texte('Impression réussie !');
  t.avancer(2).couper();
  return t.octets();
}
