/**
 * =============================================================================
 * RACINE DE L'APPLICATION MOBILE — PRESSING SMART CI
 * =============================================================================
 * - Non connecté : seul l'écran de connexion est accessible.
 * - Connecté : l'espace de travail (app) avec ses onglets.
 * Pendant l'ouverture de la session (lecture du jeton enregistré), un écran
 * d'accueil aux couleurs du pressing est affiché à la place de la navigation.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Bouton } from '@/components/ui';
import { MessagesProvider } from '@/components/Messages';
import { SessionProvider, useSession } from '@/session/SessionContext';
import { couleurs, espaces } from '@/theme';

export default function Racine() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <MessagesProvider>
          <StatusBar style="dark" />
          <Navigation />
        </MessagesProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

function Navigation() {
  const { etat, utilisateur } = useSession();
  const connecte = !!utilisateur;
  // Tant que la session n'est pas connue, pas de navigation : l'écran demandé
  // (lien, rechargement) est ouvert ensuite au lieu d'être perdu par une redirection.
  if (etat !== 'pret') return <EcranDemarrage />;
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond }, animation: 'fade' }}>
        <Stack.Protected guard={connecte}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!connecte}>
          <Stack.Screen name="connexion" />
        </Stack.Protected>
      </Stack>
    </View>
  );
}

/** Logo + chargement ; sans réseau : message et bouton « Réessayer ». */
function EcranDemarrage() {
  const { etat, erreurDemarrage, reessayer } = useSession();
  return (
    <LinearGradient colors={[couleurs.primaire, couleurs.primaireFonce]} style={[StyleSheet.absoluteFill, styles.demarrage]}>
      <StatusBar style="light" />
      <View style={styles.logo}>
        <Ionicons name="shirt" size={46} color={couleurs.primaire} />
      </View>
      <Text style={styles.nom}>PRESSING SMART CI</Text>
      <Text style={styles.slogan}>Chaque vêtement suivi, chaque client servi</Text>
      {etat === 'demarrage' ? (
        <ActivityIndicator color="#FFFFFF" size="large" style={{ marginTop: espaces.xxl }} />
      ) : (
        <View style={styles.horsLigne}>
          <Ionicons name="cloud-offline-outline" size={28} color="#FFFFFF" />
          <Text style={styles.horsLigneTexte}>{erreurDemarrage}</Text>
          <Bouton titre="Réessayer" icone="refresh" variante="secondaire" onPress={reessayer} style={{ alignSelf: 'stretch' }} />
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  demarrage: { alignItems: 'center', justifyContent: 'center', padding: espaces.xl },
  logo: {
    width: 96, height: 96, borderRadius: 30, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center', marginBottom: espaces.xl,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  nom: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', letterSpacing: 1 },
  slogan: { color: 'rgba(255,255,255,0.8)', fontSize: 15, marginTop: espaces.s },
  horsLigne: { marginTop: espaces.xxl, alignItems: 'center', gap: espaces.m, width: '100%', maxWidth: 360 },
  horsLigneTexte: { color: '#FFFFFF', fontSize: 16, textAlign: 'center', lineHeight: 22 },
});
