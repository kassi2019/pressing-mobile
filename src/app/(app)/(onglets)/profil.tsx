/**
 * =============================================================================
 * PROFIL — compte, pressing, agences, mot de passe, déconnexion
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lireAdresseServeur } from '@/api/client';
import { descriptionImprimante, lireImprimante } from '@/impression/reglages';
import { FeuilleBas } from '@/components/FeuilleBas';
import { Avatar, Bouton, Carte, Section, Touchable, type NomIcone } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, rayons, textes } from '@/theme';
import { initiales, nomPersonne, telephone } from '@/utils/format';

export default function Profil() {
  const { utilisateur, deconnecter } = useSession();
  const router = useRouter();
  const marges = useSafeAreaInsets();
  const [confirmation, setConfirmation] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [imprimante, setImprimante] = useState<string | null>(null);
  // Relu au retour de l'écran « Imprimante »
  useFocusEffect(useCallback(() => {
    lireImprimante().then((c) => setImprimante(c ? descriptionImprimante(c) : null));
  }, []));
  if (!utilisateur) return null;

  async function seDeconnecter() {
    setEnCours(true);
    await deconnecter();
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: espaces.xxl }}>
        <LinearGradient colors={[couleurs.primaire, couleurs.primaireFonce]} style={[styles.bandeau, { paddingTop: marges.top + espaces.xl }]}>
          <Avatar texte={initiales(utilisateur)} taille={76} clair />
          <Text style={styles.nom}>{nomPersonne(utilisateur)}</Text>
          <View style={styles.matricule}>
            <Ionicons name="id-card-outline" size={14} color="#FFFFFF" />
            <Text style={styles.matriculeTexte}>{utilisateur.matricule}</Text>
          </View>
          <View style={styles.roles}>
            {utilisateur.roles.map((r) => (
              <View key={r.code} style={styles.role}><Text style={styles.roleTexte}>{r.libelle}</Text></View>
            ))}
          </View>
        </LinearGradient>

        <View style={styles.contenu}>
          <Carte style={{ paddingVertical: espaces.xs }}>
            <Element icone="storefront-outline" libelle="Pressing" valeur={utilisateur.pressing?.nom ?? '—'} />
            <Element
              icone="business-outline"
              libelle={utilisateur.agences.length > 1 ? `Agences (${utilisateur.agences.length})` : 'Agence'}
              valeur={utilisateur.agences.map((a) => a.nom).join(', ') || '—'}
            />
            {!!utilisateur.telephone && <Element icone="call-outline" libelle="Téléphone" valeur={telephone(utilisateur.telephone)} />}
            {!!utilisateur.email && <Element icone="mail-outline" libelle="E-mail" valeur={utilisateur.email} derniere />}
          </Carte>

          <Section titre="Appareils">
            <Carte style={{ padding: 0 }}>
              <Touchable onPress={() => router.push('/imprimante')} style={styles.action} echelle={0.99} accessibilityRole="button">
                <View style={styles.actionIcone}><Ionicons name="print-outline" size={20} color={couleurs.primaire} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={[textes.corps, { fontWeight: '600' }]}>Imprimante</Text>
                  <Text style={textes.petit}>{imprimante ?? 'Aucune : touchez pour la relier'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={couleurs.texteTresDoux} />
              </Touchable>
            </Carte>
          </Section>

          <Section titre="Sécurité">
            <Carte style={{ padding: 0 }}>
              <Touchable onPress={() => router.push('/mot-de-passe')} style={styles.action} echelle={0.99} accessibilityRole="button">
                <View style={styles.actionIcone}><Ionicons name="key-outline" size={20} color={couleurs.primaire} /></View>
                <Text style={[textes.corps, { flex: 1, fontWeight: '600' }]}>Changer mon mot de passe</Text>
                <Ionicons name="chevron-forward" size={20} color={couleurs.texteTresDoux} />
              </Touchable>
            </Carte>
          </Section>

          <Bouton
            titre="Se déconnecter"
            icone="log-out-outline"
            variante="secondaire"
            onPress={() => setConfirmation(true)}
            style={{ marginTop: espaces.xl }}
          />

          <Text style={styles.version}>
            PRESSING SMART CI · version {Constants.expoConfig?.version ?? '1.0.0'}{'\n'}
            Serveur : {lireAdresseServeur().replace(/^https?:\/\//, '')}
          </Text>
        </View>
      </ScrollView>

      <FeuilleBas visible={confirmation} titre="Se déconnecter ?" sousTitre="Vous devrez saisir à nouveau votre mot de passe." onFermer={() => setConfirmation(false)}>
        <View style={{ flexDirection: 'row', gap: espaces.m }}>
          <Bouton titre="Annuler" variante="secondaire" onPress={() => setConfirmation(false)} style={{ flex: 1 }} />
          <Bouton titre="Se déconnecter" variante="danger" icone="log-out-outline" enCours={enCours} onPress={seDeconnecter} style={{ flex: 1.3 }} />
        </View>
      </FeuilleBas>
    </View>
  );
}

function Element({ icone, libelle, valeur, derniere }: { icone: NomIcone; libelle: string; valeur: string; derniere?: boolean }) {
  return (
    <View style={[styles.element, !derniere && styles.bord]}>
      <View style={styles.actionIcone}><Ionicons name={icone} size={20} color={couleurs.primaire} /></View>
      <View style={{ flex: 1 }}>
        <Text style={textes.petit}>{libelle}</Text>
        <Text style={[textes.corps, { fontWeight: '600' }]}>{valeur}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bandeau: { alignItems: 'center', paddingBottom: 56, paddingHorizontal: espaces.xl },
  nom: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', marginTop: espaces.m, textAlign: 'center' },
  matricule: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: espaces.s, paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: rayons.rond, backgroundColor: 'rgba(255,255,255,0.16)',
  },
  matriculeTexte: { color: '#FFFFFF', fontWeight: '700', letterSpacing: 0.5 },
  roles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: espaces.m },
  role: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: rayons.rond, backgroundColor: 'rgba(20,163,154,0.35)' },
  roleTexte: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  contenu: { paddingHorizontal: espaces.l, marginTop: -36, width: '100%', maxWidth: 720, alignSelf: 'center' },
  element: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m },
  bord: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: couleurs.bordure },
  action: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, padding: espaces.l },
  actionIcone: { width: 38, height: 38, borderRadius: 12, backgroundColor: couleurs.primaireClair, alignItems: 'center', justifyContent: 'center' },
  version: { ...textes.petit, textAlign: 'center', marginTop: espaces.xl, lineHeight: 18 },
});
