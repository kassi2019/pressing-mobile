/**
 * =============================================================================
 * E03 — NOUVELLE COMMANDE (réception sur le téléphone)
 * =============================================================================
 * Trois étapes, comme au comptoir :
 *   1. Client : recherche par téléphone ou nom, ou création rapide ;
 *   2. Vêtements : type → prestation (prix en vigueur), quantité, détails ;
 *   3. Dépôt : agence, express, date de retrait, suppléments, remise,
 *      promotion et points de fidélité (forfait PREMIUM), avance.
 * « Valider » enregistre la commande puis ouvre son détail, qui lance
 * l'impression du ticket puis propose les étiquettes. Les photos prises
 * pendant la saisie partent ensuite, chacune sur son vêtement.
 * Le serveur recalcule tous les montants. La clé d'idempotence reste la même
 * tant que l'enregistrement n'a pas abouti : un double appui ou une coupure
 * réseau ne crée jamais deux commandes.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, messageErreur, nouvelleCle } from '@/api/client';
import type { Catalogue, ClientListe, PromotionApplicable, ReglesFidelite } from '@/api/types';
import { EnTete } from '@/components/EnTete';
import { FeuilleBas } from '@/components/FeuilleBas';
import { useMessages } from '@/components/Messages';
import { Avatar, Bouton, Carte, Chargement, MessageErreur } from '@/components/ui';
import {
  jourPropose as calculerJour, jourVersIso, montants as calculerMontants, nbPieces, photosParRang, type Ligne,
} from '@/reception/calculs';
import { EtapeClient } from '@/reception/EtapeClient';
import { EtapeDepot, versNombre, type Depot } from '@/reception/EtapeDepot';
import { EtapeVetements } from '@/reception/EtapeVetements';
import { Reductions } from '@/reception/Reductions';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, ombre, rayons, textes } from '@/theme';
import { montant, telephone } from '@/utils/format';
import { useDonnees } from '@/utils/useDonnees';

const ETAPES = ['Client', 'Vêtements', 'Dépôt'];

/** Réponse de POST /commandes : le dossier complet de la commande créée. */
interface CommandeCreee {
  id: number;
  numero: string;
  vetements: { id: number; code: string }[];
}

export default function NouvelleCommande() {
  const router = useRouter();
  const message = useMessages();
  const marges = useSafeAreaInsets();
  const { utilisateur, peut } = useSession();
  const agences = utilisateur?.agences ?? [];
  const peutEncaisser = peut('caisse.encaisser');

  const { donnees: catalogue, erreur: erreurCatalogue, chargement, actualiser } = useDonnees(() => api.get<Catalogue>('/catalogue'));

  // Promotions et fidélité : seulement si le forfait les inclut (null = pas de restriction)
  const forfaitPromos = !utilisateur?.fonctionnalites || utilisateur.fonctionnalites.includes('PROMOTIONS_FIDELITE');
  const [fidelite, setFidelite] = useState<ReglesFidelite | null>(null);
  useEffect(() => {
    if (!forfaitPromos) return;
    api.get<ReglesFidelite>('/fidelite').then(setFidelite).catch(() => setFidelite(null));
  }, [forfaitPromos]);

  const [etape, setEtape] = useState(0);
  const [client, setClient] = useState<ClientListe | null>(null);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [observations, setObservations] = useState('');
  const [depot, setDepot] = useState<Depot>({
    agenceId: agences[0]?.id ?? null, priorite: 'NORMAL', jourRetrait: '', jourModifie: false, supplementIds: [],
    remise: '', motifRemise: '', avance: '', moyen: 'ESPECES', reference: '', montantRecu: '',
  });
  const [enCours, setEnCours] = useState(false);
  const [abandon, setAbandon] = useState(false);
  const cle = useRef(nouvelleCle());
  const defilement = useRef<ScrollViewInstance>(null);

  const changer = (modif: Partial<Depot>) => setDepot((d) => ({ ...d, ...modif }));
  // Montant après suppléments et remise : base des promotions et des points
  const { base } = calculerMontants(catalogue, lignes, depot.supplementIds, versNombre(depot.remise), 0);

  // --- Promotions (le serveur recalcule et contrôle à la validation) ---
  const [promotions, setPromotions] = useState<PromotionApplicable[] | null>([]);
  const [promotionId, setPromotionId] = useState<number | null>(null);
  const choisieAMain = useRef(false);
  const [code, setCode] = useState('');
  const [codeApplique, setCodeApplique] = useState('');
  const signatureLignes = lignes.map((l) => `${l.typeVetementId}:${l.prestationId}:${l.quantite}:${l.prixUnitaire}`).join('|');
  // Sans agence, sans vêtement ou à 0 F : aucune promotion (rien à demander au serveur)
  const promosPossibles = forfaitPromos && !!depot.agenceId && lignes.length > 0 && base > 0;
  useEffect(() => {
    if (!promosPossibles) return;
    let annule = false;
    const minuteur = setTimeout(async () => {
      let liste: PromotionApplicable[] = [];
      try {
        liste = await api.post<PromotionApplicable[]>('/promotions/applicables', {
          agenceId: depot.agenceId,
          clientId: client?.id,
          base,
          code: codeApplique || undefined,
          lignes: lignes.map((l) => ({ typeVetementId: l.typeVetementId, prestationId: l.prestationId, montant: (l.prixUnitaire ?? 0) * (l.quantite || 0) })),
        });
      } catch {
        liste = [];
      }
      if (annule) return;
      setPromotions(liste);
      // La plus avantageuse est proposée, sauf si l'employé a choisi lui-même
      setPromotionId((actuelle) => {
        if (choisieAMain.current && (actuelle === null || liste.some((p) => p.id === actuelle))) return actuelle;
        choisieAMain.current = false;
        return liste[0]?.id ?? null;
      });
    }, 400);
    return () => { annule = true; clearTimeout(minuteur); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promosPossibles, depot.agenceId, client?.id, base, signatureLignes, codeApplique]);
  const promotionsAffichees = promosPossibles ? promotions : [];
  function appliquerCode() {
    const saisi = code.trim().toUpperCase();
    if (saisi === codeApplique) return;
    setPromotions(null); // « Recherche des promotions… » jusqu'à la réponse
    setCodeApplique(saisi);
  }
  const promotion = promotionsAffichees?.find((p) => p.id === promotionId) ?? null;
  const montantPromotion = promotion?.montant ?? 0;
  const codeRefuse = !!codeApplique && promotionsAffichees !== null && !promotionsAffichees.some((p) => p.code === codeApplique);

  // --- Points de fidélité (cumulables avec la promotion) ---
  const [points, setPoints] = useState('');
  const valeurPoint = Number(fidelite?.fideliteValeurPoint || 0);
  const seuil = fidelite?.fideliteSeuilPoints ?? 0;
  const soldePoints = client?.soldePoints ?? 0;
  const pointsMax = fidelite?.disponible && valeurPoint > 0 && soldePoints >= seuil
    ? Math.min(soldePoints, Math.floor(Math.max(0, base - montantPromotion) / valeurPoint))
    : 0;
  const pointsUtilises = Math.min(versNombre(points), pointsMax);
  const montantPoints = Math.round(pointsUtilises * valeurPoint * 100) / 100;

  const montants = calculerMontants(catalogue, lignes, depot.supplementIds, versNombre(depot.remise), versNombre(depot.avance), {
    promotion: montantPromotion, points: montantPoints,
  });
  const pieces = nbPieces(lignes);

  // Date de retrait proposée : suit les délais tant qu'elle n'a pas été choisie à la main
  const jourPropose = calculerJour(catalogue, depot.priorite, lignes);
  const jourRetrait = depot.jourModifie ? depot.jourRetrait : jourPropose;

  // Bouton retour d'Android : étape précédente, et confirmation avant d'abandonner
  const saisieEnCours = !!client || lignes.length > 0;
  useEffect(() => {
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
      if (etape > 0) { allerA(etape - 1); return true; }
      if (saisieEnCours) { setAbandon(true); return true; }
      return false;
    });
    return () => abonnement.remove();
  });

  function allerA(n: number) {
    setEtape(n);
    defilement.current?.scrollTo({ y: 0, animated: false });
  }

  function choisirClient(c: ClientListe) {
    if (c.id !== client?.id) setPoints(''); // les points sont ceux du client
    setClient(c);
    allerA(1);
  }

  /** Ce qui manque pour passer à la suite (ou pour valider). */
  const manqueVetements = !lignes.length
    ? 'Ajoutez au moins un vêtement'
    : lignes.some((l) => l.libre && (!l.libelle.trim() || l.prixUnitaire === null))
      ? 'Complétez le nom et le prix de l’article hors catalogue'
      : '';
  const manqueDepot = !client
    ? 'Choisissez le client'
    : !depot.agenceId
    ? 'Choisissez l’agence'
    : versNombre(depot.remise) > 0 && !depot.motifRemise.trim()
      ? 'Indiquez le motif de la remise'
      : versNombre(points) > 0 && versNombre(points) < seuil
        ? `Les points s’utilisent à partir de ${seuil}`
      : versNombre(points) > pointsMax
        ? `Au plus ${pointsMax} points pour cette commande`
      : versNombre(depot.avance) > montants.total
        ? 'L’avance dépasse le total'
        : depot.moyen === 'ESPECES' && versNombre(depot.montantRecu) > 0 && versNombre(depot.montantRecu) < versNombre(depot.avance)
          ? 'Le montant reçu ne couvre pas l’avance'
          : '';

  async function valider() {
    if (!client || manqueVetements || manqueDepot || enCours) return;
    setEnCours(true);
    const avance = peutEncaisser ? versNombre(depot.avance) : 0;
    const corps = {
      agenceId: depot.agenceId,
      clientId: client.id,
      priorite: depot.priorite,
      retraitPrevuLe: depot.jourModifie ? jourVersIso(jourRetrait) : undefined,
      observations: observations.trim() || undefined,
      articles: lignes.map((l) => ({
        ...(l.libre
          ? { libelle: l.libelle.trim(), prixUnitaire: l.prixUnitaire ?? 0 }
          : { typeVetementId: l.typeVetementId, prestationId: l.prestationId, variante: l.variante || undefined }),
        quantite: l.quantite,
        couleur: l.couleur.trim() || undefined,
        marque: l.marque.trim() || undefined,
        taille: l.taille.trim() || undefined,
        defauts: l.defauts.trim() || undefined,
        observations: l.observations.trim() || undefined,
      })),
      supplementIds: depot.supplementIds,
      remise: versNombre(depot.remise),
      motifRemise: depot.motifRemise.trim() || undefined,
      promotionId: promotion?.id,
      codePromo: promotion?.code || undefined,
      pointsUtilises: pointsUtilises > 0 ? pointsUtilises : undefined,
      avance: avance > 0
        ? {
          montant: avance,
          moyen: depot.moyen,
          reference: depot.moyen !== 'ESPECES' ? depot.reference.trim() || undefined : undefined,
          montantRecu: depot.moyen === 'ESPECES' && versNombre(depot.montantRecu) > 0 ? versNombre(depot.montantRecu) : undefined,
        }
        : undefined,
    };
    try {
      const r = await api.envoyer<CommandeCreee>('POST', '/commandes', corps, { 'Idempotency-Key': cle.current });
      message.succes(r.message || `Commande ${r.data.numero} créée`);
      cle.current = nouvelleCle();
      const photos = photosParRang(lignes);
      // Le détail de la commande lance l'impression du ticket ; les photos partent en même temps
      router.replace(`/commande/${r.data.id}?nouvelle=1`);
      if (photos.length) envoyerPhotos(r.data, photos);
    } catch (e) {
      // Sans réponse, la commande a peut-être été créée : on garde la même clé,
      // un nouvel essai renverra la même commande au lieu d'en créer une autre.
      message.erreur(messageErreur(e));
      setEnCours(false);
    }
  }

  /**
   * Envoie les photos de la saisie, chacune sur son vêtement (rang dans la
   * commande, d'après le numéro du code : -01, -02…). Continue même si l'écran
   * est quitté ; le résultat s'affiche en message.
   */
  async function envoyerPhotos(commande: CommandeCreee, photos: ReturnType<typeof photosParRang>) {
    const rang = (code: string) => Number(code.slice(code.lastIndexOf('-') + 1));
    const vetements = [...commande.vetements].sort((a, b) => rang(a.code) - rang(b.code));
    let echecs = 0;
    for (const { rang: r, photo } of photos) {
      const v = vetements[r];
      try {
        if (!v) throw new Error('Vêtement introuvable');
        await api.envoyerPhoto(`/vetements/${v.id}/photos`, photo, { type: 'RECEPTION' });
      } catch {
        echecs += 1;
      }
    }
    if (echecs) {
      message.avertissement(
        `${echecs} photo${echecs > 1 ? 's' : ''} sur ${photos.length} n’${echecs > 1 ? 'ont' : 'a'} pas pu être envoyée${echecs > 1 ? 's' : ''}. `
        + `Ajoutez-la${echecs > 1 ? 's' : ''} depuis la fiche du vêtement (commande ${commande.numero}).`,
      );
    } else {
      message.info(`${photos.length} photo${photos.length > 1 ? 's' : ''} de constat enregistrée${photos.length > 1 ? 's' : ''}.`);
    }
  }

  if (chargement) return <><EnTete titre="Nouvelle commande" retour /><Chargement texte="Chargement du catalogue…" /></>;
  if (!catalogue) return <><EnTete titre="Nouvelle commande" retour /><MessageErreur texte={erreurCatalogue} onReessayer={actualiser} /></>;

  const bloquant = etape === 1 ? manqueVetements : etape === 2 ? manqueDepot : '';

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <EnTete
        titre="Nouvelle commande"
        sousTitre={`Étape ${etape + 1} sur 3 · ${ETAPES[etape]}`}
        droite={
          <Pressable
            onPress={() => (saisieEnCours ? setAbandon(true) : router.back())}
            hitSlop={10}
            style={styles.fermer}
            accessibilityRole="button"
            accessibilityLabel="Abandonner la commande"
          >
            <Ionicons name="close" size={24} color={couleurs.texte} />
          </Pressable>
        }
      />

      {/* ------------------------------------------------ Progression */}
      <View style={styles.progression}>
        {ETAPES.map((nom, i) => {
          // Les vêtements peuvent être saisis avant le client ; il est exigé pour valider
          const accessible = i < 2 || !manqueVetements;
          return (
            <Pressable key={nom} onPress={() => accessible && allerA(i)} disabled={!accessible} style={styles.etape}
              accessibilityRole="tab" accessibilityState={{ selected: i === etape, disabled: !accessible }}>
              <View style={[styles.barre, i <= etape && { backgroundColor: couleurs.primaire }]} />
              <Text style={[styles.etapeTexte, i === etape && { color: couleurs.primaire, fontWeight: '700' }]}>{nom}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView ref={defilement} contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
        {/* Client choisi : rappelé en haut des étapes suivantes */}
        {etape > 0 && client && (
          <Carte style={styles.clientChoisi} onPress={() => allerA(0)}>
            <Avatar texte={client.nomComplet.slice(0, 1).toUpperCase()} taille={38} />
            <View style={{ flex: 1 }}>
              <Text style={[textes.corps, { fontWeight: '700' }]} numberOfLines={1}>{client.nomComplet}</Text>
              <Text style={textes.petit}>{telephone(client.telephone)}</Text>
            </View>
            <Text style={styles.changer}>Changer</Text>
          </Carte>
        )}
        {etape > 0 && !client && (
          <Carte style={[styles.clientChoisi, styles.sansClient]} onPress={() => allerA(0)}>
            <Ionicons name="person-add-outline" size={24} color={couleurs.alerte} />
            <Text style={[textes.corps, { flex: 1, fontWeight: '600' }]}>Client pas encore choisi</Text>
            <Text style={styles.changer}>Choisir</Text>
          </Carte>
        )}

        {etape === 0 && (
          <>
            <EtapeClient onChoisir={choisirClient} />
            <Bouton titre="Saisir d’abord les vêtements" icone="shirt-outline" variante="fantome" onPress={() => allerA(1)} style={{ marginTop: espaces.xl }} />
          </>
        )}
        {etape === 1 && (
          <EtapeVetements
            catalogue={catalogue} lignes={lignes} setLignes={setLignes} peutArticleLibre={peut('commandes.article_libre')}
            observations={observations} setObservations={setObservations}
          />
        )}
        {etape === 2 && (
          <EtapeDepot
            catalogue={catalogue} depot={depot} changer={changer} agences={agences} peutEncaisser={peutEncaisser}
            montants={montants} pieces={pieces} jourPropose={jourPropose} jourRetrait={jourRetrait}
            lignesReduction={[
              { libelle: promotion?.nom ?? 'Promotion', montant: montantPromotion },
              { libelle: `${pointsUtilises} points fidélité`, montant: montantPoints },
            ]}
            reductions={forfaitPromos && lignes.length > 0 ? (
              <Reductions
                promotions={promotionsAffichees} promotionId={promotionId}
                onChoisirPromotion={(pid) => { choisieAMain.current = true; setPromotionId(pid); }}
                code={code} setCode={setCode} onAppliquerCode={appliquerCode} codeRefuse={codeRefuse}
                fidelite={!!fidelite?.disponible && !!client} soldePoints={soldePoints}
                points={points} setPoints={setPoints} pointsMax={pointsMax} valeurPoint={valeurPoint} seuil={seuil}
              />
            ) : undefined}
          />
        )}
      </ScrollView>

      {/* ------------------------------------------------ Barre du bas : total et suite */}
      {etape > 0 && (
        <View style={[styles.bas, { paddingBottom: Math.max(marges.bottom, espaces.m) }]}>
          <View style={{ flex: 1 }}>
            <Text style={textes.petit}>{pieces} pièce{pieces > 1 ? 's' : ''}{bloquant ? ` · ${bloquant}` : ''}</Text>
            <Text style={styles.totalBas}>{montant(montants.total)}</Text>
          </View>
          {etape === 1 ? (
            <Bouton titre="Suivant" icone="arrow-forward" desactive={!!manqueVetements} onPress={() => allerA(2)} style={{ minWidth: 150 }} />
          ) : (
            <Bouton titre="Valider" icone="print-outline" variante="succes" desactive={!!manqueDepot} enCours={enCours} onPress={valider} style={{ minWidth: 150 }} />
          )}
        </View>
      )}

      <FeuilleBas visible={abandon} titre="Abandonner cette commande ?" sousTitre="Le client et les vêtements saisis seront effacés." onFermer={() => setAbandon(false)}>
        <View style={{ flexDirection: 'row', gap: espaces.m }}>
          <Bouton titre="Continuer" variante="secondaire" onPress={() => setAbandon(false)} style={{ flex: 1 }} />
          <Bouton titre="Abandonner" variante="danger" icone="trash-outline" onPress={() => { setAbandon(false); router.back(); }} style={{ flex: 1 }} />
        </View>
      </FeuilleBas>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fermer: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: couleurs.fond },
  progression: { flexDirection: 'row', gap: espaces.s, paddingHorizontal: espaces.l, paddingBottom: espaces.m, backgroundColor: couleurs.surface },
  etape: { flex: 1, gap: 6 },
  barre: { height: 4, borderRadius: 2, backgroundColor: couleurs.bordure },
  etapeTexte: { fontSize: 13, color: couleurs.texteDoux, textAlign: 'center' },
  contenu: { padding: espaces.l, paddingBottom: espaces.xxl * 2, width: '100%', maxWidth: 720, alignSelf: 'center' },
  clientChoisi: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, marginBottom: espaces.l, paddingVertical: espaces.m },
  changer: { color: couleurs.primaire, fontWeight: '600' },
  sansClient: { backgroundColor: couleurs.alerteClair },
  bas: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingHorizontal: espaces.l, paddingTop: espaces.m,
    backgroundColor: couleurs.surface, borderTopLeftRadius: rayons.grand, borderTopRightRadius: rayons.grand, ...ombre,
  },
  totalBas: { fontSize: 22, fontWeight: '800', color: couleurs.texte },
});
