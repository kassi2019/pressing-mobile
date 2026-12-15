/**
 * =============================================================================
 * BARRE D'ONGLETS
 * =============================================================================
 *   Accueil · Atelier · [ SCANNER ] · Commandes · Profil
 * Le bouton central, rond et surélevé, ouvre le scanner plein écran.
 * Les onglets suivent les droits : sans « production.voir », pas d'Atelier ;
 * sans « commandes.voir », pas de Commandes. En circuit SIMPLE (dépôt →
 * retrait), pas d'Atelier. Si le gérant a choisi les menus de l'utilisateur,
 * seuls les onglets de ces menus apparaissent (voitMenu).
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Touchable, type NomIcone } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs } from '@/theme';

function icone(actif: NomIcone, inactif: NomIcone) {
  return function IconeOnglet({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? actif : inactif} size={24} color={color as string} />;
  };
}

export default function Onglets() {
  const { peut, voitMenu, circuitSimple } = useSession();
  const router = useRouter();
  const marges = useSafeAreaInsets();
  // Le menu « Scanner » n'existe pas sur le web en circuit simple : on ne le filtre pas alors
  const peutScanner = (peut('production.voir') || peut('commandes.voir')) && (circuitSimple || voitMenu('scanner'));

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: couleurs.primaire,
        tabBarInactiveTintColor: couleurs.texteTresDoux,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: [styles.barre, { height: 70 + marges.bottom, paddingBottom: Math.max(marges.bottom, 10) }],
        tabBarItemStyle: { paddingTop: 2 },
        sceneStyle: { backgroundColor: couleurs.fond },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icone('home', 'home-outline') }} />
      <Tabs.Screen
        name="atelier"
        options={{ title: 'Atelier', tabBarIcon: icone('color-wand', 'color-wand-outline'), href: peut('production.voir') && !circuitSimple && voitMenu('atelier') ? undefined : null }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: 'Scanner',
          href: peutScanner ? undefined : null,
          tabBarButton: () => (
            <View style={styles.emplacementScan}>
              <Touchable
                onPress={() => router.push('/scanner')}
                style={styles.boutonScan}
                echelle={0.92}
                accessibilityRole="button"
                accessibilityLabel="Scanner un QR Code"
              >
                <Ionicons name="qr-code" size={28} color="#FFFFFF" />
              </Touchable>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="commandes"
        options={{ title: 'Commandes', tabBarIcon: icone('receipt', 'receipt-outline'), href: peut('commandes.voir') && voitMenu('commandes') ? undefined : null }}
      />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: icone('person-circle', 'person-circle-outline') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barre: {
    backgroundColor: couleurs.surface,
    borderTopWidth: 0,
    paddingTop: 6,
    shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  emplacementScan: { flex: 1, alignItems: 'center' },
  boutonScan: {
    width: 62, height: 62, borderRadius: 31, marginTop: -26,
    backgroundColor: couleurs.primaire, alignItems: 'center', justifyContent: 'center',
    borderWidth: 4, borderColor: couleurs.surface,
    shadowColor: couleurs.primaire, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
});
