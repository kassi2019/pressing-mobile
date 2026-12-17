/**
 * =============================================================================
 * ESPACE CONNECTÉ
 * =============================================================================
 * Onglets (accueil, atelier, scanner, commandes, profil) + écrans de détail
 * (fiche vêtement, détail commande) + scanner plein écran.
 * Mot de passe provisoire (créé par le gérant) : seul l'écran de changement
 * de mot de passe est accessible tant qu'il n'est pas changé.
 * =============================================================================
 */
import { Stack } from 'expo-router';
import { useSession } from '@/session/SessionContext';
import { couleurs } from '@/theme';

export default function EspaceConnecte() {
  const { utilisateur } = useSession();
  const provisoire = !!utilisateur?.doitChangerMdp;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: couleurs.fond },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Protected guard={!provisoire}>
        <Stack.Screen name="(onglets)" />
        <Stack.Screen name="vetement/[id]" />
        <Stack.Screen name="commande/[id]" />
        <Stack.Screen name="retrait/[id]" />
        <Stack.Screen name="scanner" options={{ presentation: 'fullScreenModal', animation: 'fade_from_bottom' }} />
        <Stack.Screen name="imprimante" />
        <Stack.Screen name="retraits-du-jour" />
        <Stack.Screen name="nouvelle-commande" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Screen name="mot-de-passe" />
    </Stack>
  );
}
