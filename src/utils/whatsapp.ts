/**
 * =============================================================================
 * MESSAGES WHATSAPP (étape 1 : envoi manuel, gratuit) — mêmes textes que le web
 * =============================================================================
 * Le téléphone ouvre WhatsApp avec le message déjà écrit ; l'employé n'a plus
 * qu'à appuyer sur « Envoyer ». Aucun coût.
 * Numéros : un numéro ivoirien à 10 chiffres reçoit l'indicatif 225 ; un
 * numéro étranger garde le sien.
 * =============================================================================
 */
import { Linking } from 'react-native';
import type { Montant } from '@/api/types';
import { date, montant } from './format';

/** « 0707123456 » → « 2250707123456 » (format international sans +) */
export function numeroInternational(telephone: string | null | undefined) {
  const chiffres = String(telephone || '').replace(/\D/g, '');
  return chiffres.length === 10 ? `225${chiffres}` : chiffres;
}

export const lienWhatsapp = (telephone: string | null | undefined, message: string) =>
  `https://wa.me/${numeroInternational(telephone)}?text=${encodeURIComponent(message)}`;

/** Ouvre WhatsApp (application) avec le message prêt. Renvoie false si impossible. */
export async function ouvrirWhatsapp(telephone: string | null | undefined, message: string) {
  try {
    await Linking.openURL(lienWhatsapp(telephone, message));
    return true;
  } catch {
    return false;
  }
}

const lieu = (pressing?: { nom?: string } | null, agence?: { nom?: string } | null) =>
  [pressing?.nom, agence?.nom].filter(Boolean).join(' – ');

/** Commande prête (ou relance si le retrait prévu est passé). */
export function messageRetrait(
  c: {
    numero: string; solde: Montant; retraitPrevuLe: string | null; enRetard?: boolean;
    client: { nomComplet: string }; agence?: { nom?: string; telephone?: string | null } | null; _count?: { vetements: number };
  },
  pressing?: { nom?: string; telephone?: string | null } | null,
) {
  const nb = c._count?.vetements ?? 0;
  const solde = Number(c.solde) || 0;
  const nom = c.client.nomComplet.trim();
  const debut = c.enRetard
    ? `Bonjour ${nom}, votre commande ${c.numero} (${nb} vêtement(s)) vous attend depuis le ${date(c.retraitPrevuLe)} au pressing ${lieu(pressing, c.agence)}.`
    : `Bonjour ${nom}, votre commande ${c.numero} (${nb} vêtement(s)) est prête au pressing ${lieu(pressing, c.agence)}.`;
  const paiement = solde > 0 ? `Reste à payer : ${montant(solde)}.` : 'Elle est entièrement réglée.';
  const contact = c.agence?.telephone || pressing?.telephone;
  return [debut, paiement, contact ? `Renseignements : ${contact}.` : '', 'À bientôt !'].filter(Boolean).join('\n');
}

/** Après le retrait : remerciement, avec les points de fidélité s'il y en a. */
export function messageRemerciement(c: {
  numero: string; pointsGagnes?: number; pressing?: { nom?: string } | null;
  client: { nomComplet: string; soldePoints?: number };
}) {
  return [
    `Merci ${c.client.nomComplet.trim()} ! Vous avez récupéré votre commande ${c.numero} au pressing ${c.pressing?.nom || ''}.`.replace(' .', '.'),
    (c.pointsGagnes ?? 0) > 0 ? `Vous avez gagné ${c.pointsGagnes} points de fidélité : votre solde est de ${c.client.soldePoints ?? 0} points.` : '',
    'À bientôt !',
  ].filter(Boolean).join('\n');
}

/** Réduction lisible : « −20 % », « −1 000 F » */
export const libelleReduction = (p: { type: string; valeur: Montant }) =>
  (p.type === 'POURCENTAGE' ? `−${Number(p.valeur)} %` : `−${montant(p.valeur)}`);
