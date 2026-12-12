/**
 * =============================================================================
 * RÉGLAGES DE L'IMPRIMANTE (propres à ce téléphone)
 * =============================================================================
 * Enregistrés sur le téléphone : une imprimante Bluetooth est appairée à un
 * appareil précis, et chaque agence a son adresse Wi-Fi.
 *   - Wi-Fi / Ethernet : adresse IP de l'imprimante, port 9100 (standard RAW) ;
 *   - Bluetooth : l'imprimante choisie dans la liste des appareils proches.
 * =============================================================================
 */
import { lireAdresseServeur } from '@/api/client';
import { lire, ecrire } from '@/session/stockage';
import type { JeuCaracteres } from './escpos';

const CLE = 'psc.imprimante';

/** Débit d'envoi Bluetooth : LENT pour les imprimantes qui impriment des caractères parasites. */
export type DebitImpression = 'NORMAL' | 'LENT';

export type ConfigImprimante = {
  largeur: 58 | 80;
  accents: JeuCaracteres;
  /** Absent dans les réglages enregistrés avant son ajout : NORMAL. */
  debit?: DebitImpression;
} & (
  | { connexion: 'WIFI'; hote: string; port: number }
  | { connexion: 'BLUETOOTH'; appareilId: string; appareilNom: string }
);

export const PORT_PAR_DEFAUT = 9100;

export async function lireImprimante(): Promise<ConfigImprimante | null> {
  const texte = await lire(CLE);
  if (!texte) return null;
  try {
    return JSON.parse(texte) as ConfigImprimante;
  } catch {
    return null;
  }
}

export async function enregistrerImprimante(config: ConfigImprimante | null) {
  await ecrire(CLE, config ? JSON.stringify(config) : null);
}

export function descriptionImprimante(c: ConfigImprimante) {
  const lien = c.connexion === 'WIFI' ? `Wi-Fi · ${c.hote}${c.port !== PORT_PAR_DEFAUT ? `:${c.port}` : ''}` : `Bluetooth · ${c.appareilNom}`;
  return `${lien} · ${c.largeur} mm`;
}

/**
 * Adresse de l'application web, pour le QR des tickets (« …/q/<jeton> ») :
 * scanné par un téléphone quelconque, il ouvre la commande sur le web.
 * EXPO_PUBLIC_WEB_URL, sinon déduite de l'adresse du serveur
 * (en développement : même ordinateur, port 5175 au lieu de 3010).
 */
export function adresseWeb() {
  const env = process.env.EXPO_PUBLIC_WEB_URL;
  if (env) return env.replace(/\/+$/, '');
  return lireAdresseServeur().replace(/\/api$/, '').replace(/:3010$/, ':5175');
}
