/**
 * =============================================================================
 * IMPRIMANTE DE CE TÉLÉPHONE (Profil → Imprimante)
 * =============================================================================
 * 1. Liaison : Wi-Fi / Ethernet (adresse IP de l'imprimante) ou Bluetooth
 *    (recherche des appareils proches, puis choix dans la liste) ;
 * 2. Papier : 80 mm ou 58 mm ;
 * 3. Caractères : table PC850, PC858 ou sans accents (selon l'imprimante) ;
 *    Bluetooth : débit normal ou lent (si le ticket sort avec des parasites) ;
 * 4. Page d'essai pour tout vérifier avant d'enregistrer.
 * L'adresse IP s'imprime en général en maintenant le bouton FEED de
 * l'imprimante à l'allumage (page d'auto-test).
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EnTete } from '@/components/EnTete';
import { useMessages } from '@/components/Messages';
import { Bouton, Carte, Champ, Section } from '@/components/ui';
import { pageEssai } from '@/impression/documents';
import type { JeuCaracteres } from '@/impression/escpos';
import { enregistrerImprimante, lireImprimante, PORT_PAR_DEFAUT, type ConfigImprimante, type DebitImpression } from '@/impression/reglages';
import {
  envoyer, ErreurImpression, impressionDirecteDisponible, rechercherBluetooth, type AppareilBluetooth,
} from '@/impression/transport';
import { couleurs, espaces, rayons, textes } from '@/theme';

type Connexion = 'WIFI' | 'BLUETOOTH';

const ADRESSE_IP = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

export default function ReglagesImprimante() {
  const router = useRouter();
  const message = useMessages();
  const [chargee, setChargee] = useState(false);
  const [connexion, setConnexion] = useState<Connexion>('WIFI');
  const [hote, setHote] = useState('');
  const [port, setPort] = useState(String(PORT_PAR_DEFAUT));
  const [appareil, setAppareil] = useState<{ id: string; nom: string } | null>(null);
  const [largeur, setLargeur] = useState<58 | 80>(80);
  const [accents, setAccents] = useState<JeuCaracteres>('PC850');
  const [debit, setDebit] = useState<DebitImpression>('NORMAL');
  const [enregistree, setEnregistree] = useState(false);

  const [recherche, setRecherche] = useState(false);
  const [trouves, setTrouves] = useState<AppareilBluetooth[]>([]);
  const arretRecherche = useRef<(() => void) | null>(null);
  const [essai, setEssai] = useState(false);

  useEffect(() => {
    lireImprimante().then((c) => {
      if (c) {
        setConnexion(c.connexion);
        setLargeur(c.largeur);
        setAccents(c.accents);
        setDebit(c.debit ?? 'NORMAL');
        if (c.connexion === 'WIFI') { setHote(c.hote); setPort(String(c.port)); }
        else setAppareil({ id: c.appareilId, nom: c.appareilNom });
        setEnregistree(true);
      }
      setChargee(true);
    });
    return () => arretRecherche.current?.();
  }, []);

  const portNombre = Number(port);
  const erreurHote = hote.trim() && !ADRESSE_IP.test(hote.trim()) ? 'Adresse IP attendue, ex. 192.168.1.50' : '';
  const erreurPort = !Number.isInteger(portNombre) || portNombre < 1 || portNombre > 65535 ? 'Port invalide' : '';

  /** Configuration saisie, ou null si elle est incomplète. */
  function config(): ConfigImprimante | null {
    if (connexion === 'WIFI') {
      if (!ADRESSE_IP.test(hote.trim()) || erreurPort) return null;
      return { connexion, hote: hote.trim(), port: portNombre, largeur, accents };
    }
    if (!appareil) return null;
    return { connexion, appareilId: appareil.id, appareilNom: appareil.nom, largeur, accents, debit };
  }
  const complete = config() !== null;

  async function chercher() {
    arretRecherche.current?.();
    setTrouves([]);
    setRecherche(true);
    try {
      arretRecherche.current = await rechercherBluetooth(
        (a) => setTrouves((liste) => [...liste, a].sort((x, y) => (y.signal ?? -999) - (x.signal ?? -999))),
        (erreur) => {
          setRecherche(false);
          arretRecherche.current = null;
          if (erreur) message.erreur(erreur);
        },
      );
    } catch (e) {
      setRecherche(false);
      message.erreur(e instanceof ErreurImpression ? e.message : `Recherche Bluetooth impossible${e instanceof Error && e.message ? ` (${e.message})` : ''}.`);
    }
  }

  async function imprimerEssai() {
    const c = config();
    if (!c) return;
    arretRecherche.current?.();
    setEssai(true);
    try {
      await envoyer(c, pageEssai(c));
      message.succes('Page d’essai envoyée. Vérifiez qu’elle est bien sortie.');
    } catch (e) {
      message.erreur(e instanceof ErreurImpression ? e.message : 'L’envoi à l’imprimante a échoué.');
    } finally {
      setEssai(false);
    }
  }

  async function enregistrer() {
    const c = config();
    if (!c) return;
    await enregistrerImprimante(c);
    message.succes('Imprimante enregistrée sur ce téléphone');
    router.back();
  }

  async function oublier() {
    await enregistrerImprimante(null);
    message.info('Imprimante retirée de ce téléphone');
    router.back();
  }

  if (!chargee) return <EnTete titre="Imprimante" retour />;

  return (
    <View style={{ flex: 1 }}>
      <EnTete titre="Imprimante" sousTitre="Tickets, reçus et étiquettes" retour />
      <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
        {!impressionDirecteDisponible && (
          <Carte style={styles.avertissement}>
            <Ionicons name="warning-outline" size={20} color={couleurs.alerte} />
            <Text style={[textes.corps, { flex: 1 }]}>
              L’impression directe demande l’application installée sur le téléphone (pas Expo Go ni le navigateur).
            </Text>
          </Carte>
        )}

        {/* ------------------------------------------------ Liaison */}
        <Section titre="Liaison">
          <View style={styles.choix}>
            <Option icone="wifi" titre="Wi-Fi / Ethernet" texte="Imprimante fixe de l’agence" actif={connexion === 'WIFI'} onPress={() => setConnexion('WIFI')} />
            <Option icone="bluetooth" titre="Bluetooth" texte="Près du téléphone, sans réseau" actif={connexion === 'BLUETOOTH'} onPress={() => setConnexion('BLUETOOTH')} />
          </View>
        </Section>

        {connexion === 'WIFI' ? (
          <Carte>
            <Champ
              libelle="Adresse IP de l’imprimante" icone="globe-outline" value={hote} onChangeText={setHote}
              placeholder="ex. 192.168.1.50" keyboardType="numeric" autoCapitalize="none" autoCorrect={false} erreur={erreurHote}
            />
            <Champ libelle="Port" icone="git-network-outline" value={port} onChangeText={setPort} keyboardType="number-pad" erreur={erreurPort} />
            <Text style={textes.petit}>
              L’adresse figure sur la page d’auto-test de l’imprimante (en général : maintenir FEED en l’allumant).
              Le téléphone doit être connecté au même Wi-Fi.
            </Text>
          </Carte>
        ) : (
          <Carte>
            {appareil && (
              <View style={[styles.appareil, styles.appareilChoisi]}>
                <Ionicons name="print" size={22} color={couleurs.primaire} />
                <View style={{ flex: 1 }}>
                  <Text style={[textes.corps, { fontWeight: '700' }]}>{appareil.nom}</Text>
                  <Text style={textes.petit}>Imprimante choisie</Text>
                </View>
                <Ionicons name="checkmark-circle" size={22} color={couleurs.succes} />
              </View>
            )}
            <Bouton
              titre={recherche ? 'Recherche en cours…' : appareil ? 'Choisir une autre imprimante' : 'Rechercher les imprimantes'}
              icone="search" variante={appareil ? 'secondaire' : 'primaire'} desactive={recherche} onPress={chercher}
              style={{ marginTop: appareil ? espaces.m : 0 }}
            />
            {(recherche || trouves.length > 0) && (
              <View style={{ marginTop: espaces.m, gap: espaces.s }}>
                {trouves.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => { setAppareil({ id: a.id, nom: a.nom }); arretRecherche.current?.(); setTrouves([]); }}
                    style={({ pressed }) => [styles.appareil, pressed && { backgroundColor: couleurs.primaireClair }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name="bluetooth" size={20} color={couleurs.primaire} />
                    <Text style={[textes.corps, { flex: 1 }]}>{a.nom}</Text>
                    {a.signal !== null && <Text style={textes.petit}>{a.signal > -70 ? 'proche' : 'loin'}</Text>}
                  </Pressable>
                ))}
                {recherche && (
                  <View style={styles.attente}>
                    <ActivityIndicator color={couleurs.primaire} />
                    <Text style={textes.doux}>Allumez l’imprimante et gardez-la près du téléphone…</Text>
                  </View>
                )}
              </View>
            )}
          </Carte>
        )}

        {/* ------------------------------------------------ Papier */}
        <Section titre="Papier">
          <View style={styles.choix}>
            <Option icone="receipt-outline" titre="80 mm" texte="48 caractères par ligne" actif={largeur === 80} onPress={() => setLargeur(80)} />
            <Option icone="receipt-outline" titre="58 mm" texte="32 caractères par ligne" actif={largeur === 58} onPress={() => setLargeur(58)} />
          </View>
        </Section>

        {/* ------------------------------------------------ Caractères */}
        <Section titre="Accents">
          <View style={styles.choix}>
            <Option titre="PC850" texte="Le plus courant" actif={accents === 'PC850'} onPress={() => setAccents('PC850')} />
            <Option titre="PC858" texte="Variante Epson" actif={accents === 'PC858'} onPress={() => setAccents('PC858')} />
            <Option titre="Sans" texte="é → e" actif={accents === 'SANS'} onPress={() => setAccents('SANS')} />
          </View>
          <Text style={[textes.petit, { marginTop: espaces.s }]}>Imprimez une page d’essai : si les accents sont mal imprimés, essayez un autre choix.</Text>
        </Section>

        {/* ------------------------------------------------ Débit (Bluetooth) */}
        {connexion === 'BLUETOOTH' && (
          <Section titre="Vitesse d’envoi">
            <View style={styles.choix}>
              <Option titre="Normale" texte="Recommandée" actif={debit === 'NORMAL'} onPress={() => setDebit('NORMAL')} />
              <Option titre="Lente" texte="Plus sûre" actif={debit === 'LENT'} onPress={() => setDebit('LENT')} />
            </View>
            <Text style={[textes.petit, { marginTop: espaces.s }]}>Si le ticket sort avec des caractères parasites ou des lignes mélangées, choisissez « Lente ».</Text>
          </Section>
        )}

        <View style={{ gap: espaces.m, marginTop: espaces.xl }}>
          <Bouton titre="Imprimer une page d’essai" icone="print-outline" variante="secondaire" desactive={!complete} enCours={essai} onPress={imprimerEssai} />
          <Bouton titre="Enregistrer" icone="checkmark" desactive={!complete || essai} onPress={enregistrer} />
          {enregistree && <Bouton titre="Oublier cette imprimante" icone="trash-outline" variante="fantome" onPress={oublier} />}
        </View>
      </ScrollView>
    </View>
  );
}

function Option({ icone, titre, texte, actif, onPress }: {
  icone?: keyof typeof Ionicons.glyphMap; titre: string; texte: string; actif: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.option, actif && styles.optionActive]}
      accessibilityRole="radio"
      accessibilityState={{ checked: actif }}
    >
      {icone && <Ionicons name={icone} size={22} color={actif ? couleurs.primaire : couleurs.texteDoux} />}
      <Text style={[styles.optionTitre, actif && { color: couleurs.primaire }]}>{titre}</Text>
      <Text style={styles.optionTexte}>{texte}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contenu: { padding: espaces.l, paddingBottom: espaces.xxl * 2, width: '100%', maxWidth: 720, alignSelf: 'center' },
  avertissement: { flexDirection: 'row', gap: espaces.m, alignItems: 'center', backgroundColor: couleurs.alerteClair, marginBottom: espaces.m },
  choix: { flexDirection: 'row', gap: espaces.m },
  option: {
    flex: 1, alignItems: 'center', gap: 4, paddingVertical: espaces.l, paddingHorizontal: espaces.s,
    borderRadius: rayons.moyen, borderWidth: 1.5, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  optionActive: { borderColor: couleurs.primaire, backgroundColor: couleurs.primaireClair },
  optionTitre: { fontSize: 15, fontWeight: '700', color: couleurs.texte, textAlign: 'center' },
  optionTexte: { fontSize: 12, color: couleurs.texteDoux, textAlign: 'center' },
  appareil: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, padding: espaces.m,
    borderRadius: rayons.petit, borderWidth: 1, borderColor: couleurs.bordure,
  },
  appareilChoisi: { borderColor: couleurs.primaire, backgroundColor: couleurs.primaireClair },
  attente: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, padding: espaces.m },
});
