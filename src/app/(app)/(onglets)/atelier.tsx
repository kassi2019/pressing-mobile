/**
 * =============================================================================
 * E06 — ATELIER / PRODUCTION
 * =============================================================================
 * Une puce par étape (avec le nombre de vêtements), puis la liste des
 * vêtements de l'étape choisie : express d'abord, puis retrait le plus proche.
 * Chaque carte montre le temps passé à l'étape et, avec « production.modifier »,
 * un bouton pour passer directement à l'étape suivante.
 * Recherche par code vêtement ou numéro de commande ; filtre par agence.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, LayoutAnimation, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, messageErreur } from '@/api/client';
import type { Atelier, VetementAtelier } from '@/api/types';
import { EnTete } from '@/components/EnTete';
import { useMessages } from '@/components/Messages';
import { Carte, Chargement, EtatVide, Etiquette, MessageErreur, Touchable } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, rayons, teinteStatut, textes } from '@/theme';
import { actionEtape, depuis, enRetard, libelleStatut } from '@/utils/format';
import { useDonnees } from '@/utils/useDonnees';

export default function AtelierEcran() {
  const router = useRouter();
  const message = useMessages();
  const { utilisateur, peut } = useSession();
  const peutModifier = peut('production.modifier');
  const [recherche, setRecherche] = useState('');
  const [rechercheAppliquee, setRechercheAppliquee] = useState('');
  const [agenceId, setAgenceId] = useState<number | null>(null);
  const [colonne, setColonne] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<number | null>(null);
  const agences = utilisateur?.agences ?? [];

  const { donnees, erreur, chargement, actualisation, actualiser, recharger, remplacer } = useDonnees(() => {
    const params = new URLSearchParams();
    if (agenceId) params.set('agenceId', String(agenceId));
    if (rechercheAppliquee) params.set('recherche', rechercheAppliquee);
    const q = params.toString();
    return api.get<Atelier>(`/atelier${q ? `?${q}` : ''}`);
  }, [agenceId, rechercheAppliquee]);

  // Étape affichée : celle choisie, sinon la première qui contient des vêtements
  const active = useMemo(() => {
    if (!donnees) return null;
    if (colonne) return donnees.colonnes.find((c) => c.statut === colonne) ?? null;
    return donnees.colonnes.find((c) => c.total > 0) ?? donnees.colonnes[0];
  }, [donnees, colonne]);

  async function avancer(v: VetementAtelier) {
    const cible = v.statut === 'ON_HOLD' ? v.statutAvantBlocage : v.etapeSuivante;
    if (!cible || enCours) return;
    setEnCours(v.id);
    try {
      await api.post(`/vetements/${v.id}/statut`, { nouveauStatut: cible, source: 'MANUEL' });
      // Retrait doux de la carte, puis mise à jour des compteurs
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      if (donnees) {
        remplacer({
          colonnes: donnees.colonnes.map((c) => {
            if (c.statut === v.statut) return { ...c, total: c.total - 1, vetements: c.vetements.filter((x) => x.id !== v.id) };
            if (c.statut === cible) return { ...c, total: c.total + 1 };
            return c;
          }),
        });
      }
      message.succes(`${v.code} : ${libelleStatut(cible)}`);
      recharger();
    } catch (e) {
      message.erreur(messageErreur(e));
      recharger();
    } finally {
      setEnCours(null);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <EnTete titre="Atelier" sousTitre="Suivi des vêtements par étape" />

      <View style={styles.recherche}>
        <Ionicons name="search" size={20} color={couleurs.texteTresDoux} />
        <TextInput
          value={recherche}
          onChangeText={setRecherche}
          onSubmitEditing={() => setRechercheAppliquee(recherche.trim())}
          placeholder="Code vêtement ou n° de commande"
          placeholderTextColor={couleurs.texteTresDoux}
          returnKeyType="search"
          autoCapitalize="characters"
          autoCorrect={false}
          style={styles.rechercheSaisie}
          accessibilityLabel="Rechercher dans l'atelier"
        />
        {!!recherche && (
          <Pressable onPress={() => { setRecherche(''); setRechercheAppliquee(''); }} hitSlop={10} accessibilityLabel="Effacer la recherche">
            <Ionicons name="close-circle" size={20} color={couleurs.texteTresDoux} />
          </Pressable>
        )}
      </View>

      {agences.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ligneAgences} style={styles.barreFixe}>
          {[{ id: null as number | null, nom: 'Toutes' }, ...agences].map((a) => (
            <Pressable key={a.id ?? 0} onPress={() => setAgenceId(a.id)} style={[styles.agence, agenceId === a.id && styles.agenceActive]}>
              <Ionicons name="storefront-outline" size={14} color={agenceId === a.id ? couleurs.primaire : couleurs.texteDoux} />
              <Text style={[styles.agenceTexte, agenceId === a.id && { color: couleurs.primaire }]}>{a.nom}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {donnees && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.etapes} style={styles.barreFixe}>
          {donnees.colonnes.map((c) => {
            const choisie = active?.statut === c.statut;
            const t = teinteStatut(c.statut);
            return (
              <Touchable
                key={c.statut}
                onPress={() => setColonne(c.statut)}
                style={[styles.etape, choisie ? { backgroundColor: t.texte, borderColor: t.texte } : { opacity: c.total ? 1 : 0.55 }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: choisie }}
              >
                <Text style={[styles.etapeTexte, choisie && { color: '#FFFFFF' }]}>{libelleStatut(c.statut)}</Text>
                <View style={[styles.compteur, { backgroundColor: choisie ? 'rgba(255,255,255,0.25)' : t.fond }]}>
                  <Text style={[styles.compteurTexte, { color: choisie ? '#FFFFFF' : t.texte }]}>{c.total}</Text>
                </View>
              </Touchable>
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
          data={active?.vetements ?? []}
          keyExtractor={(v) => String(v.id)}
          contentContainerStyle={styles.liste}
          refreshControl={<RefreshControl refreshing={actualisation} onRefresh={actualiser} tintColor={couleurs.primaire} colors={[couleurs.primaire]} />}
          ItemSeparatorComponent={() => <View style={{ height: espaces.m }} />}
          ListEmptyComponent={
            <EtatVide
              icone={rechercheAppliquee ? 'search-outline' : 'checkmark-done-circle-outline'}
              titre={rechercheAppliquee ? 'Aucun résultat' : `Rien à l’étape « ${libelleStatut(active?.statut ?? '')} »`}
              texte={rechercheAppliquee ? `Aucun vêtement ne correspond à « ${rechercheAppliquee} ».` : 'Choisissez une autre étape ci-dessus.'}
            />
          }
          ListFooterComponent={
            active && active.total > active.vetements.length ? (
              <Text style={[textes.doux, { textAlign: 'center', marginTop: espaces.l }]}>
                {active.vetements.length} affichés sur {active.total}. Affinez avec la recherche.
              </Text>
            ) : undefined
          }
          renderItem={({ item }) => (
            <CarteVetement
              v={item}
              peutModifier={peutModifier}
              enCours={enCours === item.id}
              onOuvrir={() => router.push(`/vetement/${item.id}`)}
              onAvancer={() => avancer(item)}
            />
          )}
        />
      )}
    </View>
  );
}

function CarteVetement({ v, peutModifier, enCours, onOuvrir, onAvancer }: {
  v: VetementAtelier; peutModifier: boolean; enCours: boolean; onOuvrir: () => void; onAvancer: () => void;
}) {
  const bloque = v.statut === 'ON_HOLD';
  const cible = bloque ? v.statutAvantBlocage : v.etapeSuivante;
  const retard = enRetard(v.commande.retraitPrevuLe) && v.statut !== 'READY';
  return (
    <Carte style={styles.carte}>
      <Touchable onPress={onOuvrir} echelle={0.99} accessibilityRole="button" accessibilityLabel={`Ouvrir la fiche ${v.code}`}>
      <View style={styles.carteHaut}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.libelle} numberOfLines={1}>{v.libelle}</Text>
          <Text style={[textes.petit, textes.mono]}>{v.code}</Text>
        </View>
        <Text style={textes.petit}>{depuis(v.statutDepuis)}</Text>
      </View>

      <View style={styles.infos}>
        {!!v.prestation && <Info icone="sparkles-outline" texte={v.prestation.nom} />}
        {!!v.couleur && <Info icone="color-palette-outline" texte={v.couleur} />}
        {!!v.emplacement && <Info icone="location-outline" texte={v.emplacement} />}
      </View>

      {(v.commande.priorite === 'EXPRESS' || retard || bloque) && (
        <View style={styles.etiquettes}>
          {v.commande.priorite === 'EXPRESS' && <Etiquette texte="Express" icone="flash" />}
          {retard && <Etiquette texte="Retrait dépassé" icone="alarm-outline" couleur={couleurs.danger} fond={couleurs.dangerClair} />}
          {bloque && <Etiquette texte={v.motifBlocage || 'Bloqué'} icone="hand-left-outline" couleur={couleurs.danger} fond={couleurs.dangerClair} />}
        </View>
      )}
      </Touchable>

      {peutModifier && cible && (
        <Touchable
          onPress={onAvancer}
          disabled={enCours}
          style={[styles.avancer, bloque && { backgroundColor: couleurs.succesClair }, cible === 'READY' && { backgroundColor: couleurs.succesClair }]}
          accessibilityRole="button"
          accessibilityLabel={`${bloque ? 'Débloquer' : actionEtape(cible)} : ${v.code}`}
        >
          <Text style={[styles.avancerTexte, (bloque || cible === 'READY') && { color: couleurs.succes }]}>
            {enCours ? 'Enregistrement…' : bloque ? `Débloquer → ${libelleStatut(cible)}` : actionEtape(cible)}
          </Text>
          <Ionicons name="arrow-forward" size={18} color={bloque || cible === 'READY' ? couleurs.succes : couleurs.primaire} />
        </Touchable>
      )}
    </Carte>
  );
}

function Info({ icone, texte }: { icone: keyof typeof Ionicons.glyphMap; texte: string }) {
  return (
    <View style={styles.info}>
      <Ionicons name={icone} size={14} color={couleurs.texteDoux} />
      <Text style={textes.doux} numberOfLines={1}>{texte}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  barreFixe: { flexGrow: 0, flexShrink: 0 },
  recherche: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.s, marginHorizontal: espaces.l, paddingHorizontal: espaces.l,
    height: 50, backgroundColor: couleurs.surface, borderRadius: rayons.moyen, borderWidth: 1, borderColor: couleurs.bordure,
  },
  rechercheSaisie: { flex: 1, fontSize: 16, color: couleurs.texte, outlineStyle: 'none' } as never,
  ligneAgences: { gap: espaces.s, paddingHorizontal: espaces.l, paddingTop: espaces.m },
  agence: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: rayons.rond, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  agenceActive: { borderColor: couleurs.primaire, backgroundColor: couleurs.primaireClair },
  agenceTexte: { fontSize: 14, fontWeight: '600', color: couleurs.texteDoux },

  etapes: { gap: espaces.s, paddingHorizontal: espaces.l, paddingVertical: espaces.m },
  etape: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.s, paddingLeft: 14, paddingRight: 8, height: 40,
    borderRadius: rayons.rond, backgroundColor: couleurs.surface, borderWidth: 1, borderColor: couleurs.bordure,
  },
  etapeTexte: { fontSize: 14, fontWeight: '600', color: couleurs.texte },
  compteur: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  compteurTexte: { fontSize: 13, fontWeight: '700' },

  liste: { paddingHorizontal: espaces.l, paddingBottom: espaces.xxl, paddingTop: espaces.xs, width: '100%', maxWidth: 720, alignSelf: 'center' },
  carte: { padding: espaces.l },
  carteHaut: { flexDirection: 'row', alignItems: 'flex-start', gap: espaces.m },
  libelle: { fontSize: 17, fontWeight: '700', color: couleurs.texte },
  infos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.m, marginTop: espaces.s },
  info: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  etiquettes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: espaces.m },
  avancer: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: espaces.m,
    backgroundColor: couleurs.primaireClair, borderRadius: rayons.petit + 2, paddingHorizontal: espaces.l, height: 46,
  },
  avancerTexte: { fontSize: 15, fontWeight: '700', color: couleurs.primaire },
});
