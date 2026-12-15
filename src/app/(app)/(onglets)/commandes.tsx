/**
 * =============================================================================
 * COMMANDES — recherche et suivi
 * =============================================================================
 * Recherche par numéro, nom ou téléphone du client, ou code d'un vêtement.
 * Filtres rapides : en cours, prêtes à retirer, en retard, solde dû.
 * La liste se complète en descendant (pages de l'API).
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, messageErreur } from '@/api/client';
import type { ElementCommande, PageCommandes } from '@/api/types';
import { EnTete } from '@/components/EnTete';
import { useMessages } from '@/components/Messages';
import { useSession } from '@/session/SessionContext';
import { BadgeStatut, Carte, Chargement, EtatVide, Etiquette, MessageErreur } from '@/components/ui';
import { couleurs, espaces, rayons, textes } from '@/theme';
import { date, enRetard, montant } from '@/utils/format';
import { useDonnees } from '@/utils/useDonnees';

const FILTRES = [
  { code: 'EN_COURS', libelle: 'En cours' },
  { code: 'A_RETIRER', libelle: 'Prêtes à retirer' },
  { code: 'EN_RETARD', libelle: 'En retard' },
  { code: 'SOLDE_DU', libelle: 'Solde dû' },
  { code: '', libelle: 'Toutes' },
];

export default function Commandes() {
  const router = useRouter();
  const message = useMessages();
  const { peut, voitMenu, circuitSimple } = useSession();
  // Recherche transmise par la saisie d'un code (accueil, scanner)
  const params = useLocalSearchParams<{ recherche?: string }>();
  const [saisie, setSaisie] = useState(params.recherche ?? '');
  const [recherche, setRecherche] = useState(params.recherche ?? '');
  // Nouvelle recherche reçue alors que l'onglet est déjà ouvert : appliquée au rendu
  const [rechercheRecue, setRechercheRecue] = useState(params.recherche);
  if (params.recherche !== rechercheRecue) {
    setRechercheRecue(params.recherche);
    if (params.recherche) { setSaisie(params.recherche); setRecherche(params.recherche); }
  }
  // Circuit simple : pas de vêtements « prêts », le filtre ne servirait à rien
  const filtres = FILTRES.filter((f) => !(circuitSimple && f.code === 'A_RETIRER'));
  const [filtre, setFiltre] = useState('EN_COURS');
  const [suite, setSuite] = useState<{ page: number; elements: ElementCommande[] } | null>(null);
  const [chargementSuite, setChargementSuite] = useState(false);

  const requete = (page: number) => {
    const p = new URLSearchParams({ page: String(page) });
    if (recherche) p.set('recherche', recherche);
    if (filtre && !recherche) p.set('statut', filtre);
    return api.get<PageCommandes>(`/commandes?${p.toString()}`);
  };

  const { donnees, erreur, chargement, actualisation, actualiser } = useDonnees(async () => {
    const r = await requete(1);
    setSuite(null);
    return r;
  }, [recherche, filtre]);

  const elements = [...(donnees?.elements ?? []), ...(suite?.elements ?? [])];
  const pageCourante = suite?.page ?? 1;
  const reste = donnees ? donnees.total - elements.length : 0;

  async function chargerSuite() {
    if (!donnees || reste <= 0 || chargementSuite) return;
    setChargementSuite(true);
    try {
      const r = await requete(pageCourante + 1);
      setSuite((s) => ({ page: pageCourante + 1, elements: [...(s?.elements ?? []), ...r.elements] }));
    } catch (e) {
      message.erreur(messageErreur(e));
    } finally {
      setChargementSuite(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <EnTete
        titre="Commandes"
        sousTitre={donnees ? `${donnees.total} commande${donnees.total > 1 ? 's' : ''}` : ' '}
        droite={peut('commandes.creer') && voitMenu('reception') ? (
          <Pressable
            onPress={() => router.push('/nouvelle-commande')}
            style={({ pressed }) => [styles.ajouter, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel="Nouvelle commande"
          >
            <Ionicons name="add" size={22} color="#FFFFFF" />
            <Text style={styles.ajouterTexte}>Nouvelle</Text>
          </Pressable>
        ) : undefined}
      />

      <View style={styles.recherche}>
        <Ionicons name="search" size={20} color={couleurs.texteTresDoux} />
        <TextInput
          value={saisie}
          onChangeText={setSaisie}
          onSubmitEditing={() => setRecherche(saisie.trim())}
          placeholder="N°, client, téléphone, code vêtement"
          placeholderTextColor={couleurs.texteTresDoux}
          returnKeyType="search"
          autoCorrect={false}
          style={styles.saisie}
          accessibilityLabel="Rechercher une commande"
        />
        {!!saisie && (
          <Pressable onPress={() => { setSaisie(''); setRecherche(''); }} hitSlop={10} accessibilityLabel="Effacer la recherche">
            <Ionicons name="close-circle" size={20} color={couleurs.texteTresDoux} />
          </Pressable>
        )}
      </View>

      {!recherche && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtres} style={styles.barreFixe}>
          {filtres.map((f) => {
            const actif = filtre === f.code;
            return (
              <Pressable key={f.code} onPress={() => setFiltre(f.code)} style={[styles.filtre, actif && styles.filtreActif]}
                accessibilityRole="tab" accessibilityState={{ selected: actif }}>
                <Text style={[styles.filtreTexte, actif && { color: '#FFFFFF' }]}>{f.libelle}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {chargement ? (
        <Chargement />
      ) : !donnees ? (
        <MessageErreur texte={erreur} onReessayer={actualiser} />
      ) : (
        <FlatList
          data={elements}
          keyExtractor={(c) => String(c.id)}
          contentContainerStyle={styles.liste}
          ItemSeparatorComponent={() => <View style={{ height: espaces.m }} />}
          refreshControl={<RefreshControl refreshing={actualisation} onRefresh={actualiser} tintColor={couleurs.primaire} colors={[couleurs.primaire]} />}
          onEndReached={chargerSuite}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EtatVide
              icone={recherche ? 'search-outline' : 'receipt-outline'}
              titre={recherche ? 'Aucune commande trouvée' : 'Aucune commande'}
              texte={recherche ? `Rien ne correspond à « ${recherche} ».` : 'Aucune commande pour ce filtre.'}
            />
          }
          ListFooterComponent={chargementSuite ? <ActivityIndicator color={couleurs.primaire} style={{ marginTop: espaces.l }} /> : undefined}
          renderItem={({ item: c }) => {
            const retard = enRetard(c.retraitPrevuLe) && ['RECEIVED', 'IN_PROGRESS'].includes(c.statut);
            const solde = Number(c.solde);
            return (
              <Carte onPress={() => router.push(`/commande/${c.id}`)}>
                <View style={styles.haut}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.client} numberOfLines={1}>{c.client.nomComplet}</Text>
                    <Text style={[textes.petit, textes.mono]}>{c.numero}</Text>
                  </View>
                  <Text style={styles.montant}>{montant(c.montantTotal)}</Text>
                </View>
                <View style={styles.etiquettes}>
                  <BadgeStatut statut={c.statut} />
                  {c.priorite === 'EXPRESS' && <Etiquette texte="Express" icone="flash" />}
                  {retard && <Etiquette texte="En retard" icone="alarm-outline" couleur={couleurs.danger} fond={couleurs.dangerClair} />}
                  {solde > 0 && c.statut !== 'CANCELLED' && <Etiquette texte={`Reste ${montant(solde)}`} icone="wallet-outline" />}
                </View>
                <View style={styles.bas}>
                  <Text style={textes.doux}>
                    {c._count.vetements} pièce{c._count.vetements > 1 ? 's' : ''}
                    {c.vetementsPrets > 0 ? ` · ${c.vetementsPrets} prête${c.vetementsPrets > 1 ? 's' : ''}` : ''}
                  </Text>
                  <Text style={textes.doux}>Retrait {date(c.retraitPrevuLe)}</Text>
                </View>
              </Carte>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ajouter: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, height: 40,
    borderRadius: rayons.rond, backgroundColor: couleurs.succes,
  },
  ajouterTexte: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  barreFixe: { flexGrow: 0, flexShrink: 0 },
  recherche: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.s, marginHorizontal: espaces.l, paddingHorizontal: espaces.l,
    height: 50, backgroundColor: couleurs.surface, borderRadius: rayons.moyen, borderWidth: 1, borderColor: couleurs.bordure,
  },
  saisie: { flex: 1, fontSize: 16, color: couleurs.texte, outlineStyle: 'none' } as never,
  filtres: { gap: espaces.s, paddingHorizontal: espaces.l, paddingVertical: espaces.m },
  filtre: {
    paddingHorizontal: 14, height: 38, justifyContent: 'center', borderRadius: rayons.rond,
    backgroundColor: couleurs.surface, borderWidth: 1, borderColor: couleurs.bordure,
  },
  filtreActif: { backgroundColor: couleurs.primaire, borderColor: couleurs.primaire },
  filtreTexte: { fontSize: 14, fontWeight: '600', color: couleurs.texte },
  liste: { paddingHorizontal: espaces.l, paddingBottom: espaces.xxl, paddingTop: espaces.xs, width: '100%', maxWidth: 720, alignSelf: 'center' },
  haut: { flexDirection: 'row', alignItems: 'flex-start', gap: espaces.m },
  client: { fontSize: 17, fontWeight: '700', color: couleurs.texte },
  montant: { fontSize: 16, fontWeight: '700', color: couleurs.texte },
  etiquettes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: espaces.m },
  bas: {
    flexDirection: 'row', justifyContent: 'space-between', marginTop: espaces.m, paddingTop: espaces.m,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure,
  },
});
