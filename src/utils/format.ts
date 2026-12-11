/**
 * =============================================================================
 * MISE EN FORME : statuts, montants, dates, QR Codes
 * =============================================================================
 * Mêmes libellés et mêmes règles que l'application web (utils/format.js).
 * Les dates arrivent en UTC et sont affichées à l'heure d'Abidjan.
 * =============================================================================
 */
const FUSEAU = 'Africa/Abidjan';

export const LIBELLES_STATUT: Record<string, string> = {
  // Vêtements
  RECEIVED: 'Réceptionné',
  SORTING: 'Tri',
  QUEUED: 'En attente',
  CLEANING: 'Lavage',
  DRYING: 'Séchage',
  IRONING: 'Repassage',
  QUALITY_CHECK: 'Contrôle qualité',
  PACKAGING: 'Emballage',
  READY: 'Prêt',
  DELIVERED: 'Remis',
  ON_HOLD: 'Bloqué',
  CANCELLED: 'Annulé',
  // Commandes
  IN_PROGRESS: 'En production',
  PARTIALLY_DELIVERED: 'Retrait partiel',
};
export const libelleStatut = (code: string) => LIBELLES_STATUT[code] ?? code;

/** Verbe affiché sur le bouton qui fait passer à cette étape. */
const ACTIONS_ETAPE: Record<string, string> = {
  SORTING: 'Trier',
  QUEUED: 'Mettre en attente',
  CLEANING: 'Lancer le lavage',
  DRYING: 'Passer au séchage',
  IRONING: 'Passer au repassage',
  QUALITY_CHECK: 'Contrôle qualité',
  PACKAGING: 'Emballer',
  READY: 'Marquer prêt',
};
export const actionEtape = (code: string) => ACTIONS_ETAPE[code] ?? `Passer à : ${libelleStatut(code)}`;

export const STATUTS_RECLAMATION: Record<string, string> = {
  OUVERTE: 'Ouverte',
  EN_COURS: 'En cours',
  RESOLUE: 'Résolue',
  REJETEE: 'Rejetée',
  CLOTUREE: 'Clôturée',
};

export const LIBELLES_MOYEN: Record<string, string> = {
  ESPECES: 'Espèces',
  MOBILE_MONEY: 'Mobile Money',
  CARTE: 'Carte',
  AUTRE: 'Autre',
};

/** 12500 → « 12 500 F » (montants en F CFA, sans décimales) */
export function montant(valeur: number | string | null | undefined) {
  const n = Number(valeur ?? 0);
  const texte = Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${texte} F`;
}

export function date(valeur: string | null | undefined) {
  if (!valeur) return '—';
  return new Date(valeur).toLocaleDateString('fr-FR', { timeZone: FUSEAU, day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function heure(valeur: string | null | undefined) {
  if (!valeur) return '—';
  return new Date(valeur).toLocaleTimeString('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' });
}

export function dateHeure(valeur: string | null | undefined) {
  if (!valeur) return '—';
  return `${date(valeur)} à ${heure(valeur)}`;
}

/** « il y a 5 min », « il y a 3 h », « il y a 2 j » : temps passé à une étape. */
export function depuis(valeur: string | null | undefined) {
  if (!valeur) return '';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(valeur).getTime()) / 60000));
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const heures = Math.floor(minutes / 60);
  if (heures < 24) return `il y a ${heures} h`;
  return `il y a ${Math.floor(heures / 24)} j`;
}

/** Le retrait prévu est dépassé ? */
export const enRetard = (retraitPrevuLe: string | null | undefined) =>
  !!retraitPrevuLe && new Date(retraitPrevuLe).getTime() < Date.now();

/** « 0707123456 » → « 07 07 12 34 56 » */
export function telephone(valeur: string | null | undefined) {
  if (!valeur) return '';
  return valeur.replace(/(\d{2})(?=\d)/g, '$1 ');
}

export function nomPersonne(p: { nom?: string | null; prenoms?: string | null } | null | undefined) {
  if (!p) return '';
  return [p.prenoms, p.nom].filter(Boolean).join(' ');
}

export function initiales(p: { nom?: string | null; prenoms?: string | null } | null | undefined) {
  const lettres = [p?.prenoms, p?.nom].filter(Boolean).map((m) => m!.trim()[0]?.toUpperCase());
  return lettres.join('').slice(0, 2) || '?';
}

/**
 * Contenu d'un QR Code imprimé par l'application : une adresse « …/q/<jeton> »
 * (jeton opaque de 32 caractères hexadécimaux, sans donnée personnelle).
 * Renvoie le jeton, ou null si ce n'est pas un QR de l'application.
 */
export function jetonDepuisScan(texte: string) {
  const t = String(texte || '').trim().toLowerCase();
  const m = t.match(/\/q\/([0-9a-f]{32})\b/) || t.match(/^([0-9a-f]{32})$/);
  return m ? m[1] : null;
}
