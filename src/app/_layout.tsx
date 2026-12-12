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
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Bouton } from '@/components/ui';
import { MessagesProvider } from '@/components/Messages';
import { SessionProvider, useSession } from '@/session/SessionContext';
import { couleurs, espaces } from '@/theme';

const LOGO = require('../../assets/marque/logo-640.png');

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
    <View style={[StyleSheet.absoluteFill, styles.demarrage]}>
      <StatusBar style="dark" />
      {/* Même logo et même fond que l'écran de lancement natif : transition invisible */}
      <Image source={LOGO} style={styles.logo} resizeMode="contain" accessibilityLabel="Pressing Smart CI" />
      {etat === 'demarrage' ? (
        <ActivityIndicator color={couleurs.primaire} size="large" style={{ marginTop: espaces.xxl }} />
      ) : (
        <View style={styles.horsLigne}>
          <Ionicons name="cloud-offline-outline" size={28} color={couleurs.texteDoux} />
          <Text style={styles.horsLigneTexte}>{erreurDemarrage}</Text>
          <Bouton titre="Réessayer" icone="refresh" onPress={reessayer} style={{ alignSelf: 'stretch' }} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  demarrage: { alignItems: 'center', justifyContent: 'center', padding: espaces.xl, backgroundColor: '#FFFFFF' },
  logo: { width: 240, height: 188 },
  horsLigne: { marginTop: espaces.xxl, alignItems: 'center', gap: espaces.m, width: '100%', maxWidth: 360 },
  horsLigneTexte: { color: couleurs.texte, fontSize: 16, textAlign: 'center', lineHeight: 22 },
});
