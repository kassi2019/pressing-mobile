/**
 * =============================================================================
 * E07 — SCANNER QR (plein écran)
 * =============================================================================
 * - zone caméra avec cadre de visée animé, lampe torche ;
 * - QR vêtement → fiche du vêtement (le scan est enregistré dans son historique) ;
 *   QR commande → détail de la commande ;
 * - le QR ne contient qu'un jeton opaque : c'est l'API qui vérifie les droits
 *   (pressing, agence) avant de répondre (cahier §4.2, tests T03 à T05) ;
 * - « Saisir un code » : saisie manuelle quand l'étiquette est abîmée —
 *   code vêtement ou numéro de commande (ticket).
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, messageErreur } from '@/api/client';
import type { ResolutionQr } from '@/api/types';
import { FeuilleBas } from '@/components/FeuilleBas';
import { Bouton, Champ } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, rayons } from '@/theme';
import { jetonDepuisScan } from '@/utils/format';
import { chercherCode } from '@/utils/rechercheCode';

const TAILLE_CADRE = 250;

type Etat =
  | { type: 'attente' }
  | { type: 'recherche' }
  | { type: 'trouve'; titre: string; detail: string }
  | { type: 'erreur'; texte: string };

export default function Scanner() {
  const router = useRouter();
  const marges = useSafeAreaInsets();
  const focus = useIsFocused();
  const { peut } = useSession();
  const [permission, demanderPermission] = useCameraPermissions();
  const [lampe, setLampe] = useState(false);
  const [etat, setEtat] = useState<Etat>({ type: 'attente' });
  const [saisieOuverte, setSaisieOuverte] = useState(false);
  const [code, setCode] = useState('');
  const verrou = useRef(false);
  /** Dernier QR refusé : on ne le signale pas en boucle tant qu'il reste devant la caméra. */
  const dernierRefus = useRef({ contenu: '', moment: 0 });

  // Ligne de balayage qui monte et descend dans le cadre
  const [balayage] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(balayage, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(balayage, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [balayage]);

  function vibrer(succes: boolean) {
    if (Platform.OS === 'web') return;
    Haptics.notificationAsync(succes ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
  }

  /** Ouvre la bonne fiche après la résolution du QR. */
  function ouvrir(r: ResolutionQr) {
    if (r.vetementId) {
      setEtat({ type: 'trouve', titre: `Vêtement ${r.codeVetement}`, detail: `Commande ${r.numero}` });
      setTimeout(() => router.replace(`/vetement/${r.vetementId}?scan=1`), 450);
    } else if (peut('commandes.voir')) {
      setEtat({ type: 'trouve', titre: `Commande ${r.numero}`, detail: 'Ouverture du dossier…' });
      setTimeout(() => router.replace(`/commande/${r.commandeId}`), 450);
    } else {
      setEtat({ type: 'erreur', texte: `QR de la commande ${r.numero}. Scannez plutôt l'étiquette d'un vêtement.` });
      verrou.current = false;
    }
  }

  function refuser(contenu: string, texte: string) {
    vibrer(false);
    dernierRefus.current = { contenu, moment: Date.now() };
    setEtat({ type: 'erreur', texte });
    setTimeout(() => { verrou.current = false; }, 1200);
  }

  async function traiterScan(contenu: string) {
    if (verrou.current) return;
    if (contenu === dernierRefus.current.contenu && Date.now() - dernierRefus.current.moment < 5000) return;
    verrou.current = true;
    const jeton = jetonDepuisScan(contenu);
    if (!jeton) {
      refuser(contenu, "Ce QR Code n'est pas une étiquette PRESSING SMART CI.");
      return;
    }
    setEtat({ type: 'recherche' });
    try {
      const r = await api.get<ResolutionQr>(`/qr/${jeton}`);
      vibrer(true);
      ouvrir(r);
    } catch (e) {
      refuser(contenu, messageErreur(e));
    }
  }

  /** Saisie manuelle : code vêtement, ou contenu d'un QR (jeton). */
  async function validerCode() {
    const texte = code.trim();
    if (!texte) return;
    setSaisieOuverte(false);
    if (jetonDepuisScan(texte)) return traiterScan(texte);
    verrou.current = true;
    setEtat({ type: 'recherche' });
    try {
      const r = await chercherCode(texte);
      setCode('');
      if (r.type === 'vetement') {
        setEtat({ type: 'trouve', titre: `Vêtement ${r.code}`, detail: 'Ouverture de la fiche…' });
        setTimeout(() => router.replace(`/vetement/${r.id}`), 350);
      } else if (r.type === 'commande') {
        setEtat({ type: 'trouve', titre: `Commande ${r.numero}`, detail: 'Ouverture de la commande…' });
        setTimeout(() => router.replace(`/commande/${r.id}`), 350);
      } else {
        router.replace({ pathname: '/commandes', params: { recherche: r.recherche } });
      }
    } catch (e) {
      setEtat({ type: 'erreur', texte: messageErreur(e) });
      verrou.current = false;
    }
  }

  const fermer = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // ------------------------------------------------------------ Autorisation caméra
  if (!permission) {
    return <View style={[styles.ecran, styles.centre]}><ActivityIndicator color="#FFFFFF" size="large" /></View>;
  }
  if (!permission.granted) {
    return (
      <View style={[styles.ecran, styles.centre, { padding: espaces.xl }]}>
        <StatusBar style="light" />
        <View style={styles.permissionIcone}>
          <Ionicons name="camera-outline" size={40} color="#FFFFFF" />
        </View>
        <Text style={styles.permissionTitre}>Accès à la caméra</Text>
        <Text style={styles.permissionTexte}>
          La caméra sert uniquement à lire les QR Codes des tickets et des étiquettes. Aucune photo n’est enregistrée.
        </Text>
        {permission.canAskAgain ? (
          <Bouton titre="Autoriser la caméra" icone="camera" onPress={demanderPermission} style={styles.permissionBouton} />
        ) : (
          <Bouton titre="Ouvrir les réglages" icone="settings-outline" onPress={() => Linking.openSettings()} style={styles.permissionBouton} />
        )}
        <Bouton titre="Saisir un code à la main" variante="surSombre" onPress={() => setSaisieOuverte(true)} style={{ marginTop: espaces.s }} />
        <Bouton titre="Fermer" variante="surSombre" onPress={fermer} />
        <SaisieCode visible={saisieOuverte} code={code} setCode={setCode} onValider={validerCode} onFermer={() => setSaisieOuverte(false)} />
      </View>
    );
  }

  // ------------------------------------------------------------ Caméra
  return (
    <View style={styles.ecran}>
      <StatusBar style="light" />
      {focus && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={lampe}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={etat.type === 'attente' || etat.type === 'erreur' ? ({ data }) => traiterScan(data) : undefined}
        />
      )}

      {/* Voile sombre autour du cadre */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.voile} />
        <View style={{ flexDirection: 'row', height: TAILLE_CADRE }}>
          <View style={styles.voile} />
          <View style={styles.cadre}>
            <View style={[styles.coin, styles.coinHG]} />
            <View style={[styles.coin, styles.coinHD]} />
            <View style={[styles.coin, styles.coinBG]} />
            <View style={[styles.coin, styles.coinBD]} />
            {etat.type === 'attente' && (
              <Animated.View
                style={[
                  styles.ligneBalayage,
                  { transform: [{ translateY: balayage.interpolate({ inputRange: [0, 1], outputRange: [12, TAILLE_CADRE - 14] }) }] },
                ]}
              />
            )}
          </View>
          <View style={styles.voile} />
        </View>
        <View style={[styles.voile, { alignItems: 'center', paddingTop: espaces.xl }]}>
          <Text style={styles.consigne}>Placez le QR Code dans le cadre</Text>
        </View>
      </View>

      {/* Barre du haut */}
      <View style={[styles.haut, { paddingTop: marges.top + espaces.s }]}>
        <BoutonRond icone="close" libelle="Fermer le scanner" onPress={fermer} />
        <Text style={styles.titre}>Scanner</Text>
        <BoutonRond icone={lampe ? 'flashlight' : 'flashlight-outline'} libelle={lampe ? 'Éteindre la lampe' : 'Allumer la lampe'} onPress={() => setLampe((x) => !x)} actif={lampe} />
      </View>

      {/* Résultat + saisie manuelle */}
      <View style={[styles.bas, { paddingBottom: marges.bottom + espaces.l }]}>
        {etat.type !== 'attente' && <Resultat etat={etat} />}
        <Bouton titre="Saisir un code" icone="keypad-outline" variante="secondaire" onPress={() => setSaisieOuverte(true)} />
      </View>

      <SaisieCode visible={saisieOuverte} code={code} setCode={setCode} onValider={validerCode} onFermer={() => setSaisieOuverte(false)} />
    </View>
  );
}

function Resultat({ etat }: { etat: Exclude<Etat, { type: 'attente' }> }) {
  const [apparition] = useState(() => new Animated.Value(0));
  useEffect(() => {
    apparition.setValue(0);
    Animated.spring(apparition, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
  }, [etat, apparition]);

  const style = {
    opacity: apparition,
    transform: [{ translateY: apparition.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
  };
  if (etat.type === 'recherche') {
    return (
      <Animated.View style={[styles.resultat, style]}>
        <ActivityIndicator color={couleurs.primaire} />
        <Text style={styles.resultatTitre}>Recherche…</Text>
      </Animated.View>
    );
  }
  if (etat.type === 'trouve') {
    return (
      <Animated.View style={[styles.resultat, style]}>
        <View style={[styles.resultatIcone, { backgroundColor: couleurs.succesClair }]}>
          <Ionicons name="checkmark" size={22} color={couleurs.succes} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.resultatTitre}>{etat.titre}</Text>
          <Text style={styles.resultatDetail}>{etat.detail}</Text>
        </View>
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[styles.resultat, style]}>
      <View style={[styles.resultatIcone, { backgroundColor: couleurs.dangerClair }]}>
        <Ionicons name="close" size={22} color={couleurs.danger} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.resultatTitre}>QR Code non reconnu</Text>
        <Text style={styles.resultatDetail}>{etat.texte}</Text>
      </View>
    </Animated.View>
  );
}

function SaisieCode({ visible, code, setCode, onValider, onFermer }: {
  visible: boolean; code: string; setCode: (t: string) => void; onValider: () => void; onFermer: () => void;
}) {
  return (
    <FeuilleBas visible={visible} titre="Saisir un code" sousTitre="N° de commande du ticket, ou code imprimé sous le QR de l’étiquette." onFermer={onFermer}>
      <Champ
        libelle="N° de commande ou code vêtement"
        icone="pricetag-outline"
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        placeholder="ex. 125 ou MAR26-000125-01"
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus
        returnKeyType="go"
        onSubmitEditing={onValider}
      />
      <Bouton titre="Ouvrir" icone="arrow-forward" onPress={onValider} desactive={!code.trim()} />
    </FeuilleBas>
  );
}

function BoutonRond({ icone, libelle, onPress, actif }: { icone: keyof typeof Ionicons.glyphMap; libelle: string; onPress: () => void; actif?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.rond, actif && { backgroundColor: '#FFFFFF' }, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={libelle}
    >
      <Ionicons name={icone} size={24} color={actif ? couleurs.primaire : '#FFFFFF'} />
    </Pressable>
  );
}

const COIN = 34;
const EPAISSEUR = 5;

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: '#05121C' },
  centre: { alignItems: 'center', justifyContent: 'center' },
  voile: { flex: 1, backgroundColor: 'rgba(3,12,20,0.62)' },
  cadre: { width: TAILLE_CADRE, height: TAILLE_CADRE },
  coin: { position: 'absolute', width: COIN, height: COIN, borderColor: '#FFFFFF' },
  coinHG: { top: 0, left: 0, borderTopWidth: EPAISSEUR, borderLeftWidth: EPAISSEUR, borderTopLeftRadius: 18 },
  coinHD: { top: 0, right: 0, borderTopWidth: EPAISSEUR, borderRightWidth: EPAISSEUR, borderTopRightRadius: 18 },
  coinBG: { bottom: 0, left: 0, borderBottomWidth: EPAISSEUR, borderLeftWidth: EPAISSEUR, borderBottomLeftRadius: 18 },
  coinBD: { bottom: 0, right: 0, borderBottomWidth: EPAISSEUR, borderRightWidth: EPAISSEUR, borderBottomRightRadius: 18 },
  ligneBalayage: {
    position: 'absolute', left: 16, right: 16, height: 3, borderRadius: 2, backgroundColor: couleurs.accent,
    shadowColor: couleurs.accent, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 },
  },
  consigne: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', opacity: 0.92 },

  haut: {
    position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: espaces.l,
  },
  titre: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  rond: {
    width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },

  bas: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: espaces.l, gap: espaces.m },
  resultat: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, backgroundColor: couleurs.surface,
    borderRadius: rayons.moyen + 2, padding: espaces.l,
  },
  resultatIcone: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  resultatTitre: { fontSize: 16, fontWeight: '700', color: couleurs.texte },
  resultatDetail: { fontSize: 14, color: couleurs.texteDoux, marginTop: 2 },

  permissionIcone: {
    width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center', marginBottom: espaces.xl,
  },
  permissionTitre: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  permissionTexte: { color: 'rgba(255,255,255,0.8)', fontSize: 16, textAlign: 'center', lineHeight: 23, marginTop: espaces.s, maxWidth: 360 },
  permissionBouton: { marginTop: espaces.xl, alignSelf: 'stretch', maxWidth: 360, width: '100%' },
});
