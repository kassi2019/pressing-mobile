/**
 * Emplacement de l'onglet central « Scanner ». Son bouton ouvre directement
 * l'écran /scanner (plein écran) : cette page n'est jamais affichée.
 */
import { Redirect } from 'expo-router';

export default function OngletScan() {
  return <Redirect href="/scanner" />;
}
