/**
 * =============================================================================
 * RÉCEPTION — ÉTAPE 2 : LES VÊTEMENTS
 * =============================================================================
 * Toucher un type (Chemise, Pantalon…) ouvre ses prestations avec le prix en
 * vigueur ; chaque toucher sur une prestation ajoute une pièce.
 * Chaque ligne : quantité (− / +), détails (couleur, marque, taille, défauts
 * visibles, observations, photos de constat), retrait.
 * Photos : prises au dépôt devant le client (cahier §4.5), gardées sur le
 * téléphone et envoyées sur le bon vêtement juste après l'enregistrement. Hors catalogue : nom et prix saisis
 * (permission « commandes.article_libre »).
 * Une quantité de 3 crée 3 vêtements, chacun avec son étiquette QR.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Catalogue } from '@/api/types';
import { FeuilleBas } from '@/components/FeuilleBas';
import { useMessages } from '@/components/Messages';
import { Bouton, Carte, Champ, EtatVide, Touchable } from '@/components/ui';
import { couleurs, espaces, rayons, textes } from '@/theme';
import { montant } from '@/utils/format';
import { ErreurPhoto, prendrePhoto } from '@/utils/photos';
import { aDesDetails, avecQuantite, MAX_PHOTOS_PIECE, QUANTITE_MAX, resumeDetails, type Ligne } from './calculs';

let compteur = 0;

const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms));

export function EtapeVetements({ catalogue, lignes, setLignes, peutArticleLibre, observations, setObservations }: {
  catalogue: Catalogue;
  lignes: Ligne[];
  setLignes: Dispatch<SetStateAction<Ligne[]>>;
  peutArticleLibre: boolean;
  observations: string;
  setObservations: (t: string) => void;
}) {
  const [typeId, setTypeId] = useState<number | null>(null);
  const [ajoutes, setAjoutes] = useState(0);
  const [edition, setEdition] = useState<number | null>(null); // clé de la ligne
  const [piece, setPiece] = useState(1); // pièce photographiée (ligne de plusieurs pièces)
  const [photoEnCours, setPhotoEnCours] = useState(false);
  const message = useMessages();

  const prestations = useMemo(() => new Map(catalogue.prestations.map((p) => [p.id, p])), [catalogue]);
  const typesVendus = useMemo(() => {
    const avecTarif = new Set(catalogue.tarifs.map((t) => t.typeVetementId));
    return catalogue.types.filter((t) => avecTarif.has(t.id));
  }, [catalogue]);
  const type = catalogue.types.find((t) => t.id === typeId) ?? null;
  const offres = type
    ? catalogue.tarifs
      .filter((t) => t.typeVetementId === type.id && prestations.has(t.prestationId))
      .map((t) => ({ ...t, prestation: prestations.get(t.prestationId)! }))
    : [];

  function ouvrirType(id: number) {
    setTypeId(id);
    setAjoutes(0);
  }

  /** Ajoute une pièce ; une ligne identique sans détails est simplement augmentée. */
  function ajouter(o: (typeof offres)[number]) {
    if (!type) return;
    setAjoutes((n) => n + 1);
    setLignes((ls) => {
      const i = ls.findIndex((l) => !l.libre && l.typeVetementId === type.id && l.prestationId === o.prestationId
        && (l.variante ?? null) === (o.variante ?? null) && !aDesDetails(l));
      if (i >= 0) return ls.map((l, j) => (j === i ? avecQuantite(l, Math.min(QUANTITE_MAX, l.quantite + 1)) : l));
      return [...ls, {
        cle: ++compteur, libre: false, typeVetementId: type.id, prestationId: o.prestationId, variante: o.variante ?? null,
        libelle: `${type.nom} — ${o.prestation.nom}${o.variante ? ` (${o.variante})` : ''}`,
        prixUnitaire: Number(o.prix), dureeHeures: o.prestation.dureeDefautHeures, quantite: 1,
        couleur: '', marque: '', taille: '', defauts: '', observations: '', photos: [],
      }];
    });
  }

  function ajouterLibre() {
    const cle = ++compteur;
    setLignes((ls) => [...ls, {
      cle, libre: true, typeVetementId: null, prestationId: null, variante: null, libelle: '', prixUnitaire: null,
      dureeHeures: null, quantite: 1, couleur: '', marque: '', taille: '', defauts: '', observations: '', photos: [],
    }]);
    setEdition(cle);
  }

  const changer = (cle: number, modif: Partial<Ligne>) => setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, ...modif } : l)));
  const changerQuantite = (cle: number, quantite: number) =>
    setLignes((ls) => ls.map((l) => (l.cle === cle ? avecQuantite(l, quantite) : l)));

  function ouvrirDetails(cle: number) {
    setPiece(1);
    setEdition(cle);
  }

  /**
   * La feuille se ferme pendant la prise de vue (iOS n'ouvre pas l'appareil
   * photo par-dessus une fenêtre), puis se rouvre sur la même ligne.
   */
  async function ajouterPhoto(cle: number, source: 'camera' | 'galerie') {
    setEdition(null);
    setPhotoEnCours(true);
    await pause(350);
    try {
      const photo = await prendrePhoto(source);
      if (photo) {
        setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, photos: [...l.photos, { cle: ++compteur, piece, photo }] } : l)));
      }
    } catch (e) {
      message.erreur(e instanceof ErreurPhoto ? e.message : 'Impossible d’ouvrir l’appareil photo.');
    } finally {
      setPhotoEnCours(false);
      setEdition(cle);
    }
  }

  const retirerPhoto = (cle: number, clePhoto: number) =>
    setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, photos: l.photos.filter((p) => p.cle !== clePhoto) } : l)));
  const retirer = (cle: number) => setLignes((ls) => ls.filter((l) => l.cle !== cle));
  const ligneEditee = lignes.find((l) => l.cle === edition) ?? null;

  return (
    <View>
      {/* ------------------------------------------------ Types */}
      {typesVendus.length === 0 ? (
        <EtatVide icone="pricetags-outline" titre="Aucun tarif" texte="Complétez le catalogue sur l’application web (Catalogue et tarifs)." />
      ) : (
        <View style={styles.tuiles}>
          {typesVendus.map((t) => {
            const n = lignes.filter((l) => l.typeVetementId === t.id).reduce((s, l) => s + l.quantite, 0);
            return (
              <Touchable key={t.id} onPress={() => ouvrirType(t.id)} style={[styles.tuile, n > 0 && styles.tuileActive]} echelle={0.95}>
                <Text style={[styles.tuileTexte, n > 0 && { color: couleurs.primaire }]} numberOfLines={2}>{t.nom}</Text>
                {n > 0 && <View style={styles.compteur}><Text style={styles.compteurTexte}>{n}</Text></View>}
              </Touchable>
            );
          })}
          {peutArticleLibre && (
            <Touchable onPress={ajouterLibre} style={[styles.tuile, styles.tuileLibre]} echelle={0.95}>
              <Ionicons name="add" size={20} color={couleurs.primaire} />
              <Text style={[styles.tuileTexte, { color: couleurs.primaire }]}>Hors catalogue</Text>
            </Touchable>
          )}
        </View>
      )}

      {/* ------------------------------------------------ Lignes */}
      {lignes.length > 0 && (
        <Carte style={{ marginTop: espaces.l, paddingVertical: espaces.xs }}>
          {lignes.map((l, i) => (
            <View key={l.cle} style={[styles.ligne, i > 0 && styles.bord]}>
              <Pressable onPress={() => ouvrirDetails(l.cle)} style={{ flex: 1, gap: 2 }} accessibilityRole="button" accessibilityLabel={`Détails de ${l.libelle || 'l’article'}`}>
                <Text style={[textes.corps, { fontWeight: '600' }, !l.libelle && { color: couleurs.danger }]} numberOfLines={2}>
                  {l.libelle || 'Article à compléter'}
                </Text>
                <Text style={textes.petit}>
                  {l.prixUnitaire === null ? 'Prix à saisir' : `${montant(l.prixUnitaire)} × ${l.quantite} = ${montant(l.prixUnitaire * l.quantite)}`}
                </Text>
                {aDesDetails(l) ? (
                  <Text style={[textes.petit, { color: couleurs.primaire }]} numberOfLines={1}>{resumeDetails(l)}</Text>
                ) : (
                  <Text style={[textes.petit, { color: couleurs.primaire }]}>+ photo, couleur, défauts…</Text>
                )}
              </Pressable>
              <View style={styles.quantite}>
                <BoutonRond icone={l.quantite <= 1 ? 'trash-outline' : 'remove'} danger={l.quantite <= 1}
                  libelle={l.quantite <= 1 ? 'Retirer' : 'Une pièce de moins'}
                  onPress={() => (l.quantite <= 1 ? retirer(l.cle) : changerQuantite(l.cle, l.quantite - 1))} />
                <Text style={styles.quantiteTexte}>{l.quantite}</Text>
                <BoutonRond icone="add" libelle="Une pièce de plus" desactive={l.quantite >= QUANTITE_MAX}
                  onPress={() => changerQuantite(l.cle, Math.min(QUANTITE_MAX, l.quantite + 1))} />
              </View>
            </View>
          ))}
        </Carte>
      )}

      <Champ
        libelle="Observations sur la commande" icone="chatbox-ellipses-outline" value={observations} onChangeText={setObservations}
        placeholder="Ex. client pressé, appeler avant" maxLength={500} style={{ marginTop: espaces.l }}
      />

      {/* ------------------------------------------------ Prestations du type choisi */}
      <FeuilleBas
        visible={!!type}
        titre={type?.nom ?? ''}
        sousTitre={ajoutes ? `${ajoutes} pièce${ajoutes > 1 ? 's' : ''} ajoutée${ajoutes > 1 ? 's' : ''} · touchez encore pour en ajouter` : 'Un toucher = une pièce'}
        onFermer={() => setTypeId(null)}
      >
        <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: espaces.s }}>
          {offres.map((o) => (
            <Touchable key={o.id} onPress={() => ajouter(o)} style={styles.offre} echelle={0.98}>
              <Text style={[textes.corps, { flex: 1, fontWeight: '600' }]}>
                {o.prestation.nom}{o.variante ? <Text style={textes.doux}> ({o.variante})</Text> : null}
              </Text>
              <Text style={styles.prix}>{montant(o.prix)}</Text>
              <Ionicons name="add-circle" size={26} color={couleurs.primaire} />
            </Touchable>
          ))}
        </ScrollView>
        <Bouton titre="Terminé" icone="checkmark" onPress={() => setTypeId(null)} style={{ marginTop: espaces.l }} />
      </FeuilleBas>

      {/* ------------------------------------------------ Détails d'une ligne */}
      <FeuilleBas
        visible={!!ligneEditee}
        titre={ligneEditee?.libre ? 'Article hors catalogue' : 'Détails'}
        sousTitre={ligneEditee && ligneEditee.quantite > 1 ? `Couleur, marque… s’appliquent aux ${ligneEditee.quantite} pièces de la ligne.` : ligneEditee?.libelle}
        onFermer={() => setEdition(null)}
      >
        {ligneEditee && (
          <ScrollView style={{ maxHeight: 520 }} keyboardShouldPersistTaps="handled">
            <PhotosLigne
              ligne={ligneEditee}
              piece={Math.min(piece, ligneEditee.quantite)}
              choisirPiece={setPiece}
              enCours={photoEnCours}
              ajouter={(source) => ajouterPhoto(ligneEditee.cle, source)}
              retirer={(clePhoto) => retirerPhoto(ligneEditee.cle, clePhoto)}
            />
            {ligneEditee.libre && (
              <>
                <Champ libelle="Nom de l’article *" value={ligneEditee.libelle} onChangeText={(t) => changer(ligneEditee.cle, { libelle: t })}
                  placeholder="ex. Tapis 2 m" maxLength={150} />
                <Champ libelle="Prix unitaire (F) *" keyboardType="number-pad"
                  value={ligneEditee.prixUnitaire === null ? '' : String(ligneEditee.prixUnitaire)}
                  onChangeText={(t) => changer(ligneEditee.cle, { prixUnitaire: t.trim() === '' ? null : Math.max(0, Number(t.replace(/\D/g, ''))) })} />
              </>
            )}
            <View style={{ flexDirection: 'row', gap: espaces.m }}>
              <Champ libelle="Couleur" value={ligneEditee.couleur} onChangeText={(t) => changer(ligneEditee.cle, { couleur: t })} maxLength={60} style={{ flex: 1 }} />
              <Champ libelle="Taille" value={ligneEditee.taille} onChangeText={(t) => changer(ligneEditee.cle, { taille: t })} maxLength={30} style={{ flex: 1 }} />
            </View>
            <Champ libelle="Marque" value={ligneEditee.marque} onChangeText={(t) => changer(ligneEditee.cle, { marque: t })} maxLength={80} />
            <Champ libelle="Défauts visibles" value={ligneEditee.defauts} onChangeText={(t) => changer(ligneEditee.cle, { defauts: t })}
              placeholder="Tache, bouton manquant…" maxLength={500} />
            <Champ libelle="Observations" value={ligneEditee.observations} onChangeText={(t) => changer(ligneEditee.cle, { observations: t })} maxLength={500} />
            <View style={{ flexDirection: 'row', gap: espaces.m }}>
              <Bouton titre="Retirer" icone="trash-outline" variante="secondaire" style={{ flex: 1 }}
                onPress={() => { retirer(ligneEditee.cle); setEdition(null); }} />
              <Bouton titre="OK" icone="checkmark" style={{ flex: 1.4 }} onPress={() => setEdition(null)} />
            </View>
          </ScrollView>
        )}
      </FeuilleBas>
    </View>
  );
}

/** Photos de constat d'une ligne : choix de la pièce, vignettes, ajout. */
function PhotosLigne({ ligne, piece, choisirPiece, enCours, ajouter, retirer }: {
  ligne: Ligne; piece: number; choisirPiece: (n: number) => void; enCours: boolean;
  ajouter: (source: 'camera' | 'galerie') => void; retirer: (clePhoto: number) => void;
}) {
  const dePiece = ligne.photos.filter((p) => p.piece === piece);
  const plein = dePiece.length >= MAX_PHOTOS_PIECE;
  return (
    <View style={styles.photos}>
      <Text style={styles.photosTitre}>Photos de constat (taches, défauts)</Text>
      {ligne.quantite > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaces.s, marginBottom: espaces.m }}>
          {Array.from({ length: ligne.quantite }, (_, i) => i + 1).map((n) => {
            const nb = ligne.photos.filter((p) => p.piece === n).length;
            const actif = n === piece;
            return (
              <Pressable key={n} onPress={() => choisirPiece(n)} style={[styles.piece, actif && styles.pieceActive]}
                accessibilityRole="radio" accessibilityState={{ checked: actif }} accessibilityLabel={`Pièce ${n}, ${nb} photo(s)`}>
                <Text style={[styles.pieceTexte, actif && { color: '#FFFFFF' }]}>Pièce {n}{nb ? ` · ${nb}` : ''}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {dePiece.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaces.s, marginBottom: espaces.m }}>
          {dePiece.map((p) => (
            <View key={p.cle}>
              <Image source={{ uri: p.photo.uri }} style={styles.vignette} />
              <Pressable onPress={() => retirer(p.cle)} hitSlop={8} style={styles.retirerPhoto} accessibilityRole="button" accessibilityLabel="Retirer cette photo">
                <Ionicons name="close" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
      <View style={{ flexDirection: 'row', gap: espaces.m }}>
        <Bouton titre="Photo" icone="camera" variante="clair" petit style={{ flex: 1 }} enCours={enCours} desactive={plein} onPress={() => ajouter('camera')} />
        <Bouton titre="Galerie" icone="images-outline" variante="secondaire" petit style={{ flex: 1 }} desactive={enCours || plein} onPress={() => ajouter('galerie')} />
      </View>
      <Text style={[textes.petit, { marginTop: espaces.s }]}>
        {plein ? `${MAX_PHOTOS_PIECE} photos au maximum par pièce.` : 'Envoyées sur le vêtement après l’enregistrement de la commande.'}
      </Text>
    </View>
  );
}

function BoutonRond({ icone, libelle, onPress, desactive, danger }: {
  icone: keyof typeof Ionicons.glyphMap; libelle: string; onPress: () => void; desactive?: boolean; danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      hitSlop={6}
      style={({ pressed }) => [styles.rond, pressed && { backgroundColor: couleurs.primaireClair }, desactive && { opacity: 0.4 }]}
      accessibilityRole="button"
      accessibilityLabel={libelle}
    >
      <Ionicons name={icone} size={20} color={danger ? couleurs.danger : couleurs.primaire} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tuiles: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.s },
  tuile: {
    width: '31.5%', minHeight: 64, borderRadius: rayons.moyen, borderWidth: 1.5, borderColor: couleurs.bordure,
    backgroundColor: couleurs.surface, alignItems: 'center', justifyContent: 'center', padding: espaces.s,
  },
  tuileActive: { borderColor: couleurs.primaire, backgroundColor: couleurs.primaireClair },
  tuileLibre: { borderStyle: 'dashed', borderColor: couleurs.primaire },
  tuileTexte: { fontSize: 14, fontWeight: '600', color: couleurs.texte, textAlign: 'center' },
  compteur: {
    position: 'absolute', top: 4, right: 4, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5,
    backgroundColor: couleurs.primaire, alignItems: 'center', justifyContent: 'center',
  },
  compteurTexte: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m },
  bord: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure },
  quantite: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  quantiteTexte: { minWidth: 24, textAlign: 'center', fontSize: 17, fontWeight: '800', color: couleurs.texte },
  rond: {
    width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: couleurs.bordure,
    alignItems: 'center', justifyContent: 'center', backgroundColor: couleurs.surface,
  },
  offre: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, padding: espaces.m,
    borderRadius: rayons.moyen, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  prix: { fontSize: 16, fontWeight: '800', color: couleurs.texte },
  photos: { backgroundColor: couleurs.fond, borderRadius: rayons.moyen, padding: espaces.m, marginBottom: espaces.l },
  photosTitre: { fontSize: 14, fontWeight: '700', color: couleurs.texte, marginBottom: espaces.s },
  piece: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: rayons.rond,
    borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  pieceActive: { backgroundColor: couleurs.primaire, borderColor: couleurs.primaire },
  pieceTexte: { fontSize: 13, fontWeight: '600', color: couleurs.texte },
  vignette: { width: 76, height: 76, borderRadius: rayons.petit, backgroundColor: couleurs.bordure },
  retirerPhoto: {
    position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center',
  },
});
