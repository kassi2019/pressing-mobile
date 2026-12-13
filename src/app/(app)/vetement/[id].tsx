/**
 * =============================================================================
 * E05 — FICHE VÊTEMENT (ouverte par scan, saisie du code ou depuis l'atelier)
 * =============================================================================
 * - statut courant, temps passé à l'étape, emplacement, motif de blocage ;
 * - progression dans le circuit de la prestation ;
 * - avec « production.modifier » :
 *     · un grand bouton pour passer à l'étape suivante ;
 *     · Bloquer (motif obligatoire) / Débloquer ;
 *     · Autre étape (retour en arrière : raison obligatoire) ;
 *     · Emplacement (rayon, casier…) ;
 * - photos d'état : consultation, et ajout (appareil photo ou galerie) pour
 *   ceux qui peuvent créer/modifier une commande ou faire avancer la production ;
 * - détails, commande, historique des scans et statuts.
 * Ouverte par un scan (?scan=1) : le scan est noté dans l'historique et les
 * changements de statut sont enregistrés avec la source « SCAN ».
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, lireAdresseServeur, lireJetonAcces, messageErreur } from '@/api/client';
import { ErreurPhoto, prendrePhoto } from '@/utils/photos';
import type { FicheVetement } from '@/api/types';
import { EnTete } from '@/components/EnTete';
import { FeuilleBas } from '@/components/FeuilleBas';
import { Historique } from '@/components/Historique';
import { useMessages } from '@/components/Messages';
import { BadgeStatut, Bouton, Carte, Champ, Chargement, Etiquette, Ligne, MessageErreur, Section, Touchable } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, rayons, teinteStatut, textes } from '@/theme';
import { actionEtape, date, dateHeure, depuis, enRetard, libelleStatut, montant, STATUTS_RECLAMATION } from '@/utils/format';
import { useDonnees } from '@/utils/useDonnees';

/** Même limite que le serveur. */
const MAX_PHOTOS = 10;

const MOTIFS_BLOCAGE = ['Tache persistante', 'Bouton manquant', 'Accroc / déchirure', 'Décoloration', 'Avis du client à demander'];

type Feuille = null | 'bloquer' | 'etape' | 'emplacement' | 'photo';

export default function FicheVetementEcran() {
  const { id, scan } = useLocalSearchParams<{ id: string; scan?: string }>();
  const parScan = scan === '1';
  const router = useRouter();
  const message = useMessages();
  const { peut, circuitSimple } = useSession();
  // Circuit simple : pas d'atelier, le statut ne s'avance pas (refusé par le serveur)
  const peutModifier = peut('production.modifier') && !circuitSimple;
  // Mêmes droits que le serveur (POST /vetements/:id/photos)
  const peutPhotographier = ['commandes.creer', 'commandes.modifier', 'production.modifier'].some(peut);

  const { donnees: v, erreur, chargement, actualisation, actualiser, recharger, remplacer } = useDonnees(
    () => api.get<FicheVetement>(`/vetements/${id}`),
    [id],
  );

  const [feuille, setFeuille] = useState<Feuille>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [commentaire, setCommentaire] = useState('');
  const [cible, setCible] = useState<string | null>(null);
  const [emplacement, setEmplacement] = useState('');
  const [photo, setPhoto] = useState<number | null>(null);

  // Ouvert par un scan : on note le passage dans l'historique (une seule fois)
  const scanNote = useRef(false);
  useEffect(() => {
    if (!parScan || scanNote.current) return;
    scanNote.current = true;
    api.post<{ enregistre: boolean }>(`/vetements/${id}/scans`)
      .then((r) => { if (r.enregistre) recharger(); })
      .catch(() => {});
  }, [id, parScan, recharger]);

  async function changerStatut(nouveauStatut: string, texte?: string) {
    if (!v || enCours) return;
    setEnCours(nouveauStatut);
    try {
      const r = await api.envoyer<{ vetement: FicheVetement; statutCommande: string }>('POST', `/vetements/${v.id}/statut`, {
        nouveauStatut,
        commentaire: texte?.trim() || undefined,
        source: parScan ? 'SCAN' : 'MANUEL',
      });
      remplacer(r.data.vetement);
      setFeuille(null);
      setCommentaire('');
      setCible(null);
      message.succes(`${libelleStatut(nouveauStatut)} — ${r.data.vetement.libelle}`);
      if (r.data.statutCommande === 'READY' && nouveauStatut === 'READY') {
        setTimeout(() => message.info(`Commande ${r.data.vetement.commande.numero} complète : tous les vêtements sont prêts.`), 400);
      }
    } catch (e) {
      message.erreur(messageErreur(e));
      if (e && typeof e === 'object' && 'statut' in e && e.statut === 409) recharger();
    } finally {
      setEnCours(null);
    }
  }

  async function ajouterPhoto(source: 'camera' | 'galerie') {
    if (!v || enCours) return;
    setFeuille(null);
    // iOS refuse d'ouvrir l'appareil photo pendant la fermeture de la feuille
    await new Promise((fin) => setTimeout(fin, 350));
    let photoPrete;
    try {
      photoPrete = await prendrePhoto(source);
    } catch (e) {
      message.erreur(e instanceof ErreurPhoto ? e.message : 'Impossible d’ouvrir l’appareil photo.');
      return;
    }
    if (!photoPrete) return; // annulé
    setEnCours('photo');
    try {
      const r = await api.envoyerPhoto(`/vetements/${v.id}/photos`, photoPrete);
      message.succes(r.message || 'Photo ajoutée');
      recharger();
    } catch (e) {
      message.erreur(messageErreur(e));
    } finally {
      setEnCours(null);
    }
  }

  async function enregistrerEmplacement() {
    if (!v) return;
    setEnCours('emplacement');
    try {
      const r = await api.envoyer<FicheVetement>('PATCH', `/vetements/${v.id}`, { emplacement: emplacement.trim() });
      remplacer(r.data);
      setFeuille(null);
      message.succes(r.message || 'Emplacement enregistré');
    } catch (e) {
      message.erreur(messageErreur(e));
    } finally {
      setEnCours(null);
    }
  }

  if (chargement) return <><EnTete titre="Vêtement" retour /><Chargement /></>;
  if (!v) return <><EnTete titre="Vêtement" retour /><MessageErreur texte={erreur} onReessayer={actualiser} /></>;

  const bloque = v.statut === 'ON_HOLD';
  const indexActuel = v.etapes.indexOf(bloque ? v.statutAvantBlocage ?? '' : v.statut);
  const retard = enRetard(v.commande.retraitPrevuLe) && !['READY', 'DELIVERED'].includes(v.statut);
  const t = teinteStatut(v.statut);
  const photographiable = peutPhotographier && v.statut !== 'CANCELLED';

  return (
    <View style={{ flex: 1 }}>
      <EnTete titre={v.libelle} sousTitre={v.code} retour />
      <ScrollView
        contentContainerStyle={styles.contenu}
        refreshControl={<RefreshControl refreshing={actualisation} onRefresh={actualiser} tintColor={couleurs.primaire} colors={[couleurs.primaire]} />}
      >
        {/* ------------------------------------------------ Statut */}
        <Carte style={{ borderTopWidth: 4, borderTopColor: t.texte }}>
          <View style={styles.statutHaut}>
            <BadgeStatut statut={v.statut} grand />
            <Text style={textes.doux}>{depuis(v.statutDepuis)}</Text>
          </View>
          <View style={styles.etiquettes}>
            {v.commande.priorite === 'EXPRESS' && <Etiquette texte="Express" icone="flash" />}
            {retard && <Etiquette texte="Retrait dépassé" icone="alarm-outline" couleur={couleurs.danger} fond={couleurs.dangerClair} />}
            {parScan && <Etiquette texte="Scanné" icone="qr-code-outline" couleur={couleurs.primaire} fond={couleurs.primaireClair} />}
          </View>

          {bloque && (
            <View style={styles.blocage}>
              <Ionicons name="hand-left" size={20} color={couleurs.danger} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: couleurs.danger, fontWeight: '700', fontSize: 15 }}>Bloqué</Text>
                <Text style={{ color: couleurs.danger, fontSize: 15 }}>{v.motifBlocage || 'Motif non précisé'}</Text>
              </View>
            </View>
          )}

          <Touchable
            onPress={peutModifier && v.modifiable ? () => { setEmplacement(v.emplacement ?? ''); setFeuille('emplacement'); } : undefined}
            style={styles.emplacement}
            echelle={0.99}
          >
            <Ionicons name="location-outline" size={18} color={couleurs.texteDoux} />
            <Text style={[textes.corps, { flex: 1 }]}>
              {v.emplacement ? <Text style={{ fontWeight: '600' }}>{v.emplacement}</Text> : <Text style={textes.doux}>Emplacement non renseigné</Text>}
            </Text>
            {peutModifier && v.modifiable && <Text style={styles.modifier}>Modifier</Text>}
          </Touchable>

          {/* Progression dans le circuit */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.circuit}>
            {v.etapes.map((e, i) => {
              const fait = i < indexActuel || v.statut === 'DELIVERED';
              const actuel = i === indexActuel && v.statut !== 'DELIVERED';
              return (
                <View key={e} style={styles.etape}>
                  {i > 0 && <View style={[styles.trait, (fait || actuel) && { backgroundColor: couleurs.primaire }]} />}
                  <View style={[styles.point, fait && styles.pointFait, actuel && (bloque ? styles.pointBloque : styles.pointActuel)]}>
                    {fait && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                    {actuel && <View style={styles.pointCoeur} />}
                  </View>
                  <Text style={[styles.etapeTexte, actuel && { color: couleurs.texte, fontWeight: '700' }]} numberOfLines={2}>
                    {libelleStatut(e)}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          {/* Actions */}
          {peutModifier && v.modifiable && (
            <View style={{ gap: espaces.m, marginTop: espaces.l }}>
              {bloque ? (
                v.statutAvantBlocage && (
                  <Bouton
                    titre={`Débloquer : reprendre à « ${libelleStatut(v.statutAvantBlocage)} »`}
                    icone="play"
                    variante="succes"
                    enCours={enCours === v.statutAvantBlocage}
                    onPress={() => changerStatut(v.statutAvantBlocage!)}
                  />
                )
              ) : (
                v.etapeSuivante && (
                  <Bouton
                    titre={actionEtape(v.etapeSuivante)}
                    icone={v.etapeSuivante === 'READY' ? 'checkmark-done' : 'arrow-forward-circle'}
                    variante={v.etapeSuivante === 'READY' ? 'succes' : 'primaire'}
                    enCours={enCours === v.etapeSuivante}
                    onPress={() => changerStatut(v.etapeSuivante!)}
                  />
                )
              )}
              <View style={{ flexDirection: 'row', gap: espaces.m }}>
                {!bloque && (
                  <Bouton titre="Bloquer" icone="hand-left-outline" variante="secondaire" petit style={{ flex: 1 }}
                    onPress={() => { setCommentaire(''); setFeuille('bloquer'); }} />
                )}
                <Bouton titre="Autre étape" icone="git-branch-outline" variante="secondaire" petit style={{ flex: 1 }}
                  onPress={() => { setCible(null); setCommentaire(''); setFeuille('etape'); }} />
              </View>
            </View>
          )}
          {!v.modifiable && (
            <Text style={[textes.doux, { marginTop: espaces.l }]}>
              {v.statut === 'DELIVERED' ? 'Ce vêtement a été remis au client.' : 'Ce vêtement est annulé.'}
            </Text>
          )}
        </Carte>

        {/* ------------------------------------------------ Photos */}
        {(v.photos.length > 0 || photographiable) && (
          <Section titre={`Photos d’état (${v.photos.length})`}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaces.m }}>
              {photographiable && (
                <Touchable
                  onPress={() => setFeuille('photo')}
                  disabled={!!enCours || v.photos.length >= MAX_PHOTOS}
                  style={[styles.vignette, styles.ajoutPhoto, v.photos.length >= MAX_PHOTOS && { opacity: 0.45 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Ajouter une photo"
                  accessibilityState={{ busy: enCours === 'photo' }}
                >
                  {enCours === 'photo' ? (
                    <ActivityIndicator color={couleurs.primaire} />
                  ) : (
                    <Ionicons name="camera-outline" size={30} color={couleurs.primaire} />
                  )}
                  <Text style={styles.ajoutPhotoTexte}>
                    {enCours === 'photo' ? 'Envoi…' : v.photos.length >= MAX_PHOTOS ? `${MAX_PHOTOS} au maximum` : 'Ajouter'}
                  </Text>
                </Touchable>
              )}
              {v.photos.map((p) => (
                <Touchable key={p.id} onPress={() => setPhoto(p.id)} accessibilityRole="imagebutton" accessibilityLabel="Agrandir la photo">
                  <ImageProtegee id={p.id} style={styles.vignette} />
                </Touchable>
              ))}
            </ScrollView>
            {v.photos.length === 0 && (
              <Text style={[textes.doux, { marginTop: espaces.s }]}>
                Photographiez les taches ou défauts visibles : elles serviront de constat.
              </Text>
            )}
          </Section>
        )}

        {/* ------------------------------------------------ Détails */}
        <Section titre="Détails">
          <Carte style={{ paddingVertical: espaces.xs }}>
            <Ligne libelle="Prestation" valeur={v.prestation?.nom ?? '—'} />
            {!!v.typeVetement && <Ligne libelle="Type" valeur={v.typeVetement.nom} />}
            {!!v.couleur && <Ligne libelle="Couleur" valeur={v.couleur} />}
            {!!v.marque && <Ligne libelle="Marque" valeur={v.marque} />}
            {!!v.taille && <Ligne libelle="Taille" valeur={v.taille} />}
            <Ligne libelle="Prix" valeur={montant(v.prixUnitaire)} derniere={!v.observations && !v.defauts} />
            {!!v.defauts && <Ligne libelle="Défauts constatés" valeur={v.defauts} derniere={!v.observations} />}
            {!!v.observations && <Ligne libelle="Observations" valeur={v.observations} derniere />}
          </Carte>
        </Section>

        {/* ------------------------------------------------ Commande */}
        <Section titre="Commande">
          <Carte onPress={peut('commandes.voir') ? () => router.push(`/commande/${v.commande.id}`) : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaces.m }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[textes.corps, { fontWeight: '700' }]}>{v.commande.client.nomComplet}</Text>
                <Text style={[textes.doux, textes.mono]}>{v.commande.numero}</Text>
                <Text style={textes.doux}>
                  {v.commande.agence.nom} · {v.commande._count.vetements} pièce{v.commande._count.vetements > 1 ? 's' : ''}
                </Text>
                <Text style={textes.doux}>Déposée le {date(v.commande.deposeLe)} · retrait prévu le {dateHeure(v.commande.retraitPrevuLe)}</Text>
              </View>
              {peut('commandes.voir') && <Ionicons name="chevron-forward" size={20} color={couleurs.texteTresDoux} />}
            </View>
            {!!v.commande.observations && (
              <Text style={[textes.doux, styles.observation]}>« {v.commande.observations} »</Text>
            )}
          </Carte>
        </Section>

        {/* ------------------------------------------------ Réclamations */}
        {v.reclamations.length > 0 && (
          <Section titre="Réclamations">
            <Carte style={{ gap: espaces.s }}>
              {v.reclamations.map((r) => (
                <View key={r.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={textes.corps}>Réclamation du {date(r.creeLe)}</Text>
                  <Etiquette texte={STATUTS_RECLAMATION[r.statut] ?? r.statut} couleur={couleurs.alerte} />
                </View>
              ))}
            </Carte>
          </Section>
        )}

        {/* ------------------------------------------------ Historique */}
        <Section titre="Historique">
          <Historique evenements={v.evenements} />
        </Section>
      </ScrollView>

      {/* ------------------------------------------------ Feuilles de saisie */}
      <FeuilleBas visible={feuille === 'bloquer'} titre="Bloquer le vêtement" sousTitre="Le motif est visible par toute l’équipe." onFermer={() => setFeuille(null)}>
        <View style={styles.puces}>
          {MOTIFS_BLOCAGE.map((m) => (
            <Pressable key={m} onPress={() => setCommentaire(m)} style={[styles.puce, commentaire === m && styles.puceActive]}>
              <Text style={[styles.puceTexte, commentaire === m && { color: '#FFFFFF' }]}>{m}</Text>
            </Pressable>
          ))}
        </View>
        <Champ libelle="Motif du blocage" value={commentaire} onChangeText={setCommentaire} placeholder="Décrivez le problème" maxLength={300} multiline />
        <Bouton titre="Bloquer" icone="hand-left" variante="danger" desactive={!commentaire.trim()} enCours={enCours === 'ON_HOLD'}
          onPress={() => changerStatut('ON_HOLD', commentaire)} />
      </FeuilleBas>

      <FeuilleBas visible={feuille === 'etape'} titre="Choisir une étape" sousTitre="Revenir en arrière demande une raison." onFermer={() => setFeuille(null)}>
        <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: espaces.s }}>
          {v.etapes.map((e, i) => {
            const actuelle = e === v.statut;
            const choisie = cible === e;
            return (
              <Pressable
                key={e}
                disabled={actuelle}
                onPress={() => setCible(e)}
                style={[styles.choixEtape, choisie && styles.choixEtapeActif, actuelle && { opacity: 0.45 }]}
                accessibilityRole="radio"
                accessibilityState={{ checked: choisie, disabled: actuelle }}
              >
                <BadgeStatut statut={e} />
                <Text style={[textes.doux, { marginLeft: 'auto' }]}>
                  {actuelle ? 'actuelle' : !bloque && i < indexActuel ? 'retour' : ''}
                </Text>
                <Ionicons name={choisie ? 'radio-button-on' : 'radio-button-off'} size={22} color={choisie ? couleurs.primaire : couleurs.texteTresDoux} />
              </Pressable>
            );
          })}
        </ScrollView>
        {cible && !bloque && v.etapes.indexOf(cible) < indexActuel && (
          <Champ libelle="Raison du retour" value={commentaire} onChangeText={setCommentaire} placeholder="ex. tache encore visible au contrôle" maxLength={300}
            style={{ marginTop: espaces.l }} />
        )}
        <Bouton
          titre={cible ? `Passer à « ${libelleStatut(cible)} »` : 'Choisissez une étape'}
          icone="checkmark"
          style={{ marginTop: espaces.l }}
          desactive={!cible || (!bloque && v.etapes.indexOf(cible) < indexActuel && !commentaire.trim())}
          enCours={!!cible && enCours === cible}
          onPress={() => cible && changerStatut(cible, commentaire)}
        />
      </FeuilleBas>

      <FeuilleBas visible={feuille === 'emplacement'} titre="Emplacement" sousTitre="Où se trouve le vêtement (rayon, casier, portant…)." onFermer={() => setFeuille(null)}>
        <Champ libelle="Emplacement" icone="location-outline" value={emplacement} onChangeText={setEmplacement} placeholder="ex. Portant B – casier 12" maxLength={60} autoFocus />
        <Bouton titre="Enregistrer" icone="checkmark" enCours={enCours === 'emplacement'} onPress={enregistrerEmplacement} />
      </FeuilleBas>

      <FeuilleBas visible={feuille === 'photo'} titre="Ajouter une photo" sousTitre="Datée et enregistrée à votre nom. Une photo ne peut pas être supprimée." onFermer={() => setFeuille(null)}>
        <View style={{ gap: espaces.m }}>
          <Bouton titre="Prendre une photo" icone="camera" onPress={() => ajouterPhoto('camera')} />
          <Bouton titre="Choisir dans la galerie" icone="images-outline" variante="secondaire" onPress={() => ajouterPhoto('galerie')} />
        </View>
      </FeuilleBas>

      <VisionneusePhoto id={photo} onFermer={() => setPhoto(null)} />
    </View>
  );
}

/** Photo privée : lue avec le jeton de connexion. */
function ImageProtegee({ id, style }: { id: number; style: object }) {
  return (
    <Image
      source={{ uri: `${lireAdresseServeur()}/photos/${id}`, headers: { Authorization: `Bearer ${lireJetonAcces()}` } }}
      style={[style, { backgroundColor: couleurs.bordure }]}
      resizeMode="cover"
    />
  );
}

function VisionneusePhoto({ id, onFermer }: { id: number | null; onFermer: () => void }) {
  const marges = useSafeAreaInsets();
  return (
    <Modal visible={id !== null} transparent animationType="fade" onRequestClose={onFermer} statusBarTranslucent>
      <View style={styles.visionneuse}>
        {id !== null && <ImageProtegee id={id} style={{ width: '100%', height: '80%', backgroundColor: 'transparent' }} />}
        <Pressable onPress={onFermer} style={[styles.fermerPhoto, { top: marges.top + espaces.m }]} accessibilityRole="button" accessibilityLabel="Fermer">
          <Ionicons name="close" size={26} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  contenu: { padding: espaces.l, paddingBottom: espaces.xxl * 2, width: '100%', maxWidth: 720, alignSelf: 'center' },
  statutHaut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaces.m },
  etiquettes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: espaces.m },
  blocage: {
    flexDirection: 'row', gap: espaces.m, backgroundColor: couleurs.dangerClair, borderRadius: rayons.petit,
    padding: espaces.m, marginTop: espaces.m, alignItems: 'flex-start',
  },
  emplacement: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.s, marginTop: espaces.m,
    paddingVertical: espaces.m, paddingHorizontal: espaces.m, backgroundColor: couleurs.fond, borderRadius: rayons.petit,
  },
  modifier: { color: couleurs.primaire, fontWeight: '600', fontSize: 14 },

  circuit: { paddingTop: espaces.xl, paddingBottom: espaces.xs },
  etape: { width: 76, alignItems: 'center' },
  trait: { position: 'absolute', top: 11, right: 38, width: 76, height: 3, backgroundColor: couleurs.bordure },
  point: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: couleurs.surface, borderWidth: 3, borderColor: couleurs.bordure,
    alignItems: 'center', justifyContent: 'center',
  },
  pointFait: { backgroundColor: couleurs.primaire, borderColor: couleurs.primaire },
  pointActuel: { borderColor: couleurs.primaire, backgroundColor: couleurs.primaireClair, transform: [{ scale: 1.15 }] },
  pointBloque: { borderColor: couleurs.danger, backgroundColor: couleurs.dangerClair, transform: [{ scale: 1.15 }] },
  pointCoeur: { width: 8, height: 8, borderRadius: 4, backgroundColor: couleurs.primaire },
  etapeTexte: { fontSize: 12, color: couleurs.texteDoux, textAlign: 'center', marginTop: 6 },

  vignette: { width: 110, height: 110, borderRadius: rayons.moyen },
  ajoutPhoto: {
    alignItems: 'center', justifyContent: 'center', gap: 4,
    borderWidth: 1.5, borderStyle: 'dashed', borderColor: couleurs.primaire, backgroundColor: couleurs.primaireClair,
  },
  ajoutPhotoTexte: { fontSize: 13, fontWeight: '600', color: couleurs.primaire, textAlign: 'center' },
  observation: { marginTop: espaces.m, fontStyle: 'italic' },

  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.s, marginBottom: espaces.l },
  puce: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: rayons.rond, backgroundColor: couleurs.fond, borderWidth: 1, borderColor: couleurs.bordure },
  puceActive: { backgroundColor: couleurs.danger, borderColor: couleurs.danger },
  puceTexte: { fontSize: 14, color: couleurs.texte, fontWeight: '500' },

  choixEtape: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, padding: espaces.m, borderRadius: rayons.moyen,
    borderWidth: 1.5, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  choixEtapeActif: { borderColor: couleurs.primaire, backgroundColor: couleurs.primaireClair },

  visionneuse: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center' },
  fermerPhoto: {
    position: 'absolute', right: espaces.l, width: 46, height: 46, borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center',
  },
});
