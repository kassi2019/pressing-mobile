/**
 * =============================================================================
 * LIAISON AVEC L'IMPRIMANTE — version navigateur (aperçu web de l'application)
 * =============================================================================
 * Un navigateur ne peut ouvrir ni une connexion réseau brute (port 9100) ni
 * une liaison Bluetooth avec une imprimante. La vraie liaison est dans
 * transport.native.ts (Android / iOS), choisi automatiquement par Expo.
 * Les deux fichiers exportent exactement les mêmes fonctions.
 * =============================================================================
 */
import type { ConfigImprimante } from './reglages';

export class ErreurImpression extends Error {}

export interface AppareilBluetooth {
  id: string;
  nom: string;
  signal: number | null;
}

const indisponible = () =>
  new ErreurImpression('L’impression directe fonctionne dans l’application installée sur le téléphone, pas dans le navigateur.');

export const impressionDirecteDisponible = false;

export async function envoyer(_config: ConfigImprimante, _octets: Uint8Array): Promise<void> {
  throw indisponible();
}

export async function rechercherBluetooth(
  _surAppareil: (a: AppareilBluetooth) => void,
  _surFin: (erreur?: string) => void,
): Promise<() => void> {
  throw indisponible();
}
