/**
 * =============================================================================
 * PROFIL — photo, nom et coordonnées, pressing, agences, mot de passe,
 * imprimante, déconnexion
 * =============================================================================
 * - Toucher la photo : prendre une photo, choisir dans la galerie ou la retirer
 *   (réduite à 512 px avant l'envoi, POST /profil/photo).
 * - « Modifier mes informations » : nom, prénoms, téléphone, e-mail
 *   (PATCH /profil). Matricule, rôles, agences et menus : gérés par le gérant.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, lireAdresseServeur, messageErreur } from '@/api/client';
import type { Utilisateur } from '@/api/types';
import { descriptionImprimante, lireImprimante } from '@/impression/reglages';
import { AvatarUtilisateur } from '@/components/AvatarUtilisateur';
import { FeuilleBas } from '@/components/FeuilleBas';
import { useMessages } from '@/components/Messages';
import { Bouton, Carte, Champ, Section, Touchable, type NomIcone } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, rayons, textes } from '@/theme';
import { nomPersonne, telephone } from '@/utils/format';
import { ErreurPhoto, prendrePhoto } from '@/utils/photos';

interface Infos { nom: string; prenoms: string; telephone: string; email: string }

export default function Profil() {
  const { utilisateur, deconnecter, majUtilisateur, imprimanteA4 } = useSession();
  const message = useMessages();
  const router = useRouter();
  const marges = useSafeAreaInsets();
  const [confirmation, setConfirmation] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [imprimante, setImprimante] = useState<string | null>(null);
  // Relu au retour de l'écran « Imprimante »
  useFocusEffect(useCallback(() => {
    lireImprimante().then((c) => setImprimante(c ? descriptionImprimante(c) : null));
  }, []));
  // Photo de profil
  const [feuillePhoto, setFeuillePhoto] = useState(false);
  const [envoiPhoto, setEnvoiPhoto] = useState(false);
  // Modification du nom et des coordonnées
  const [infos, setInfos] = useState<Infos | null>(null);
  const [erreurInfos, setErreurInfos] = useState('');
  const [enCoursInfos, setEnCoursInfos] = useState(false);
  if (!utilisateur) return null;

  async function changerPhoto(source: 'camera' | 'galerie') {
    try {
      const photo = await prendrePhoto(source, 512);
      if (!photo) return;
      setEnvoiPhoto(true);
      const r = await api.envoyerPhoto<Utilisateur>('/profil/photo', photo);
      majUtilisateur(r.data);
      setFeuillePhoto(false);
      message.succes(r.message ?? 'Photo de profil enregistrée');
    } catch (e) {
      message.erreur(e instanceof ErreurPhoto ? e.message : messageErreur(e));
    } finally {
      setEnvoiPhoto(false);
    }
  }

  async function retirerPhoto() {
    setEnvoiPhoto(true);
    try {
      const r = await api.envoyer<Utilisateur>('DELETE', '/profil/photo');
      majUtilisateur(r.data);
      setFeuillePhoto(false);
      message.succes(r.message ?? 'Photo de profil retirée');
    } catch (e) {
      message.erreur(messageErreur(e));
    } finally {
      setEnvoiPhoto(false);
    }
  }

  function ouvrirInfos() {
    setErreurInfos('');
    setInfos({
      nom: utilisateur!.nom ?? '', prenoms: utilisateur!.prenoms ?? '',
      telephone: utilisateur!.telephone ?? '', email: utilisateur!.email ?? '',
    });
  }

  async function enregistrerInfos() {
    if (!infos) return;
    if (!infos.nom.trim()) { setErreurInfos('Le nom est obligatoire.'); return; }
    setErreurInfos('');
    setEnCoursInfos(true);
    try {
      const r = await api.envoyer<Utilisateur>('PATCH', '/profil', {
        nom: infos.nom.trim(), prenoms: infos.prenoms.trim(), telephone: infos.telephone.trim(), email: infos.email.trim(),
      });
      majUtilisateur(r.data);
      setInfos(null);
      message.succes(r.message ?? 'Profil mis à jour');
    } catch (e) {
      setErreurInfos(messageErreur(e));
    } finally {
      setEnCoursInfos(false);
    }
  }

  async function seDeconnecter() {
    setEnCours(true);
    await deconnecter();
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: espaces.xxl }}>
        <LinearGradient colors={[couleurs.primaire, couleurs.primaireFonce]} style={[styles.bandeau, { paddingTop: marges.top + espaces.xl }]}>
          <Touchable onPress={() => setFeuillePhoto(true)} accessibilityRole="button" accessibilityLabel="Changer ma photo de profil">
            <AvatarUtilisateur utilisateur={utilisateur} taille={88} clair />
            <View style={styles.pastillePhoto}><Ionicons name="camera" size={16} color={couleurs.primaire} /></View>
          </Touchable>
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

          <Carte style={{ padding: 0, marginTop: espaces.m }}>
            <Touchable onPress={ouvrirInfos} style={styles.action} echelle={0.99} accessibilityRole="button">
              <View style={styles.actionIcone}><Ionicons name="create-outline" size={20} color={couleurs.primaire} /></View>
              <Text style={[textes.corps, { flex: 1, fontWeight: '600' }]}>Modifier mes informations</Text>
              <Ionicons name="chevron-forward" size={20} color={couleurs.texteTresDoux} />
            </Touchable>
          </Carte>

          <Section titre="Appareils">
            <Carte style={{ padding: 0 }}>
              <Touchable onPress={() => router.push('/imprimante')} style={styles.action} echelle={0.99} accessibilityRole="button">
                <View style={styles.actionIcone}><Ionicons name="print-outline" size={20} color={couleurs.primaire} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={[textes.corps, { fontWeight: '600' }]}>Imprimante</Text>
                  <Text style={textes.petit}>{imprimante ?? 'Aucune : touchez pour la relier'}</Text>
                  {imprimanteA4 && <Text style={textes.petit}>Reçus : imprimante A4 (service d’impression du téléphone). Thermique : étiquettes.</Text>}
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

      <FeuilleBas visible={feuillePhoto} titre="Photo de profil" sousTitre="Visible par vos collègues du pressing." onFermer={() => setFeuillePhoto(false)}>
        <View style={{ gap: espaces.m }}>
          <Bouton titre="Prendre une photo" icone="camera-outline" enCours={envoiPhoto} onPress={() => changerPhoto('camera')} />
          <Bouton titre="Choisir dans la galerie" icone="images-outline" variante="secondaire" desactive={envoiPhoto} onPress={() => changerPhoto('galerie')} />
          {utilisateur.aPhoto && (
            <Bouton titre="Retirer la photo" icone="trash-outline" variante="danger" desactive={envoiPhoto} onPress={retirerPhoto} />
          )}
        </View>
      </FeuilleBas>

      <FeuilleBas visible={!!infos} titre="Mes informations" sousTitre="Le matricule et les rôles sont gérés par le gérant." onFermer={() => setInfos(null)}>
        {infos && (
          <View>
            {!!erreurInfos && <Text style={styles.erreur}>{erreurInfos}</Text>}
            <Champ libelle="Nom *" icone="person-outline" value={infos.nom} onChangeText={(v) => setInfos({ ...infos, nom: v })} maxLength={80} autoCapitalize="characters" />
            <Champ libelle="Prénoms" icone="person-outline" value={infos.prenoms} onChangeText={(v) => setInfos({ ...infos, prenoms: v })} maxLength={120} autoCapitalize="words" />
            <Champ libelle="Téléphone" icone="call-outline" value={infos.telephone} onChangeText={(v) => setInfos({ ...infos, telephone: v })} maxLength={30} keyboardType="phone-pad" />
            <Champ libelle="E-mail" icone="mail-outline" value={infos.email} onChangeText={(v) => setInfos({ ...infos, email: v })} maxLength={180} keyboardType="email-address" autoCapitalize="none" />
            <View style={{ flexDirection: 'row', gap: espaces.m }}>
              <Bouton titre="Annuler" variante="secondaire" onPress={() => setInfos(null)} style={{ flex: 1 }} />
              <Bouton titre="Enregistrer" icone="checkmark" enCours={enCoursInfos} onPress={enregistrerInfos} style={{ flex: 1.3 }} />
            </View>
          </View>
        )}
      </FeuilleBas>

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
  pastillePhoto: {
    position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15,
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  erreur: { color: couleurs.danger, fontWeight: '600', marginBottom: espaces.m },
  version: { ...textes.petit, textAlign: 'center', marginTop: espaces.xl, lineHeight: 18 },
});
