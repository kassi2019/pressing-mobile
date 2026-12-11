/**
 * =============================================================================
 * STOCKAGE LOCAL
 * =============================================================================
 * - Jeton de renouvellement : dans le coffre sécurisé du téléphone
 *   (Keychain iOS / Keystore Android) via expo-secure-store.
 * - Le jeton d'accès (15 min) reste seulement en mémoire.
 * - Sur le web (aperçu de développement), SecureStore n'existe pas : on
 *   utilise localStorage.
 * =============================================================================
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const CLES = {
  jetonRenouvellement: 'psc.jeton_renouvellement',
  adresseServeur: 'psc.adresse_serveur',
  dernierMatricule: 'psc.dernier_matricule',
};

const web = Platform.OS === 'web';

export async function lire(cle: string): Promise<string | null> {
  try {
    if (web) return globalThis.localStorage?.getItem(cle) ?? null;
    return await SecureStore.getItemAsync(cle);
  } catch {
    return null;
  }
}

export async function ecrire(cle: string, valeur: string | null) {
  if (web) {
    if (valeur === null) globalThis.localStorage?.removeItem(cle);
    else globalThis.localStorage?.setItem(cle, valeur);
    return;
  }
  if (valeur === null) await SecureStore.deleteItemAsync(cle);
  else await SecureStore.setItemAsync(cle, valeur);
}
