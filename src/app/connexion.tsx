/**
 * =============================================================================
 * E01 — CONNEXION (matricule + mot de passe)
 * =============================================================================
 * - le dernier matricule utilisé sur ce téléphone est pré-rempli ;
 * - mot de passe avec bouton afficher / masquer ;
 * - message d'erreur neutre renvoyé par l'API (on ne dit pas ce qui est faux) ;
 * - « Serveur » : adresse de l'API (utile en installation locale / Wi-Fi).
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { adresseParDefaut, changerAdresseServeur, lireAdresseServeur, messageErreur, testerServeur } from '@/api/client';
import { FeuilleBas } from '@/components/FeuilleBas';
import { Bouton, Champ } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { CLES, lire } from '@/session/stockage';
import { couleurs, espaces, ombre, rayons, textes } from '@/theme';

export default function Connexion() {
  const { connecter } = useSession();
  const marges = useSafeAreaInsets();
  const [matricule, setMatricule] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [aideOuverte, setAideOuverte] = useState(false);
  const [serveurOuvert, setServeurOuvert] = useState(false);
  const [cleServeur, setCleServeur] = useState(0);
  const champMotDePasse = useRef<TextInputInstance>(null);

  useEffect(() => {
    lire(CLES.dernierMatricule).then((m) => m && setMatricule(m));
  }, []);

  async function seConnecter() {
    if (!matricule.trim() || !motDePasse || enCours) return;
    setErreur('');
    setEnCours(true);
    try {
      await connecter(matricule, motDePasse);
      // la navigation bascule seule vers l'espace de travail
    } catch (e) {
      setErreur(messageErreur(e));
      setMotDePasse('');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: couleurs.fond }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <LinearGradient colors={[couleurs.primaire, couleurs.primaireFonce]} style={[styles.entete, { paddingTop: marges.top + 48 }]}>
          <View style={styles.cercleDeco1} />
          <View style={styles.cercleDeco2} />
          <View style={styles.logo}>
            <Ionicons name="shirt" size={40} color={couleurs.primaire} />
          </View>
          <Text style={styles.marque}>PRESSING SMART CI</Text>
          <Text style={styles.slogan}>Espace du personnel</Text>
        </LinearGradient>

        <View style={styles.enveloppe}>
        <View style={styles.carte}>
          <Text style={textes.titre}>Bonjour 👋</Text>
          <Text style={[textes.doux, { marginTop: 4, marginBottom: espaces.xl }]}>Connectez-vous avec votre matricule.</Text>

          {!!erreur && (
            <View style={styles.erreur} accessibilityRole="alert">
              <Ionicons name="alert-circle" size={20} color={couleurs.danger} />
              <Text style={styles.erreurTexte}>{erreur}</Text>
            </View>
          )}

          <Champ
            libelle="Matricule"
            icone="id-card-outline"
            value={matricule}
            onChangeText={(t) => setMatricule(t.toUpperCase())}
            placeholder="ex. PSC-0001"
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="username"
            returnKeyType="next"
            onSubmitEditing={() => champMotDePasse.current?.focus()}
            maxLength={30}
          />
          <Champ
            ref={champMotDePasse}
            libelle="Mot de passe"
            icone="lock-closed-outline"
            motDePasse
            value={motDePasse}
            onChangeText={setMotDePasse}
            placeholder="Votre mot de passe"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="password"
            returnKeyType="go"
            onSubmitEditing={seConnecter}
            maxLength={100}
          />

          <Bouton
            titre="Se connecter"
            icone="log-in-outline"
            onPress={seConnecter}
            enCours={enCours}
            desactive={!matricule.trim() || !motDePasse}
            style={{ marginTop: espaces.s }}
          />

          <Pressable onPress={() => setAideOuverte((x) => !x)} style={styles.lien} accessibilityRole="button">
            <Text style={styles.lienTexte}>Mot de passe oublié ?</Text>
          </Pressable>
          {aideOuverte && (
            <Text style={[textes.doux, { textAlign: 'center', marginTop: -4 }]}>
              Demandez à votre gérant de réinitialiser votre mot de passe depuis l’application web.
            </Text>
          )}
        </View>
        </View>

        <Pressable onPress={() => { setCleServeur((k) => k + 1); setServeurOuvert(true); }} style={[styles.serveur, { marginBottom: marges.bottom + espaces.l }]}>
          <Ionicons name="server-outline" size={15} color={couleurs.texteTresDoux} />
          <Text style={styles.serveurTexte} numberOfLines={1}>Serveur : {lireAdresseServeur().replace(/^https?:\/\//, '')}</Text>
        </Pressable>
      </ScrollView>

      <ReglageServeur key={cleServeur} visible={serveurOuvert} onFermer={() => setServeurOuvert(false)} />
    </KeyboardAvoidingView>
  );
}

/** Saisie et test de l'adresse de l'API. */
function ReglageServeur({ visible, onFermer }: { visible: boolean; onFermer: () => void }) {
  // Remonté à chaque ouverture (clé) : repart de l'adresse enregistrée
  const [adresse, setAdresse] = useState(lireAdresseServeur);
  const [etat, setEtat] = useState<'' | 'test' | 'ok' | 'ko'>('');

  async function enregistrer() {
    setEtat('test');
    const a = await changerAdresseServeur(adresse);
    setAdresse(a);
    const ok = await testerServeur(a);
    setEtat(ok ? 'ok' : 'ko');
    if (ok) setTimeout(onFermer, 700);
  }

  return (
    <FeuilleBas visible={visible} titre="Adresse du serveur" sousTitre="Ordinateur ou serveur où tourne l’API PRESSING SMART CI." onFermer={onFermer}>
      <Champ
        libelle="Adresse"
        icone="globe-outline"
        value={adresse}
        onChangeText={(t) => { setAdresse(t); setEtat(''); }}
        placeholder="ex. 192.168.1.20 ou https://api.monpressing.ci/api"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      {etat === 'ok' && <Text style={[styles.test, { color: couleurs.succes }]}>✓ Serveur joint avec succès</Text>}
      {etat === 'ko' && (
        <Text style={[styles.test, { color: couleurs.danger }]}>
          Serveur injoignable. Le téléphone et l’ordinateur doivent être sur le même Wi-Fi, et l’API démarrée.
        </Text>
      )}
      <View style={{ flexDirection: 'row', gap: espaces.m }}>
        <Bouton
          titre="Par défaut"
          variante="secondaire"
          onPress={() => { setAdresse(adresseParDefaut()); setEtat(''); }}
          style={{ flex: 1 }}
        />
        <Bouton titre="Enregistrer" icone="checkmark" onPress={enregistrer} enCours={etat === 'test'} style={{ flex: 1.4 }} />
      </View>
    </FeuilleBas>
  );
}

const styles = StyleSheet.create({
  entete: { alignItems: 'center', paddingBottom: 72, overflow: 'hidden' },
  cercleDeco1: { position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(255,255,255,0.06)', top: -80, right: -70 },
  cercleDeco2: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(20,163,154,0.18)', bottom: -60, left: -40 },
  logo: {
    width: 84, height: 84, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  marque: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: 1, marginTop: espaces.l },
  slogan: { color: 'rgba(255,255,255,0.8)', fontSize: 15, marginTop: 4 },
  enveloppe: { marginTop: -44, paddingHorizontal: espaces.l, alignItems: 'center' },
  carte: {
    backgroundColor: couleurs.surface, borderRadius: rayons.grand + 4,
    padding: espaces.xl, width: '100%', maxWidth: 480, ...ombre,
  },
  erreur: {
    flexDirection: 'row', gap: espaces.s, alignItems: 'flex-start', backgroundColor: couleurs.dangerClair,
    padding: espaces.m, borderRadius: rayons.petit, marginBottom: espaces.l,
  },
  erreurTexte: { color: couleurs.danger, fontSize: 15, flex: 1, fontWeight: '500' },
  lien: { alignSelf: 'center', paddingVertical: espaces.m, marginTop: espaces.s },
  lienTexte: { color: couleurs.primaire, fontSize: 15, fontWeight: '600' },
  serveur: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 'auto', paddingTop: espaces.xl, paddingHorizontal: espaces.xl },
  serveurTexte: { color: couleurs.texteTresDoux, fontSize: 13 },
  test: { fontSize: 14, marginTop: -espaces.s, marginBottom: espaces.l, lineHeight: 20 },
});
