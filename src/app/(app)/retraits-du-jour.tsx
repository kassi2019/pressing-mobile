/**
 * =============================================================================
 * RETRAITS DU JOUR : PRÉVENIR LES CLIENTS SUR WHATSAPP (comme sur le web)
 * =============================================================================
 * Commandes dont le retrait est prévu aujourd'hui (et, en option, celles en
 * retard), ni remises ni annulées. Cochées d'office, sauf les clients déjà
 * prévenus et, en circuit complet, les commandes sans vêtement prêt : le
 * gérant décoche celles qui ne sont pas prêtes.
 * « Prévenir les clients cochés » : une feuille présente les clients un par
 * un ; « Ouvrir WhatsApp » ouvre le message déjà écrit (l'employé appuie sur
 * Envoyer), le client est noté comme prévenu, puis on revient au suivant.
 * Étape 1 gratuite : WhatsApp exige un appui par message.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, messageErreur } from '@/api/client';
import type { CommandeARetirer, RetraitsDuJour } from '@/api/types';
import { EnTete } from '@/components/EnTete';
import { FeuilleBas } from '@/components/FeuilleBas';
import { useMessages } from '@/components/Messages';
import { BadgeStatut, Bouton, Carte, Chargement, Etiquette, EtatVide, MessageErreur, Touchable } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, ombre, rayons, textes } from '@/theme';
import { date, dateHeure, montant, nomPersonne, telephone } from '@/utils/format';
import { useDonnees } from '@/utils/useDonnees';
import { messageRetrait, ouvrirWhatsapp } from '@/utils/whatsapp';

export default function RetraitsDuJourEcran() {
  const router = useRouter();
  const message = useMessages();
  const marges = useSafeAreaInsets();
  const { utilisateur, circuitSimple } = useSession();
  const agences = utilisateur?.agences ?? [];
  const [agenceId, setAgenceId] = useState<number | null>(null);
  const [avecRetards, setAvecRetards] = useState(false);

  const { donnees, erreur, chargement, actualisation, actualiser, remplacer } = useDonnees(
    () => api.get<RetraitsDuJour>(`/notifications/retraits?${[avecRetards && 'enRetard=1', agenceId && `agenceId=${agenceId}`].filter(Boolean).join('&')}`),
    [agenceId, avecRetards],
  );
  const commandes = donnees?.commandes ?? [];

  // Cases cochées : une commande nouvelle dans la liste reçoit son état par
  // défaut ; celles déjà vues gardent le choix du gérant.
  const [coches, setCoches] = useState<Set<number>>(new Set());
  const vues = useRef(new Set<number>());
  useEffect(() => {
    if (!donnees) return;
    setCoches((actuelles) => {
      const s = new Set([...actuelles].filter((id) => donnees.commandes.some((c) => c.id === id)));
      for (const c of donnees.commandes) {
        if (vues.current.has(c.id)) continue;
        vues.current.add(c.id);
        if (!c.clientPrevenuLe && !!c.client.telephone && (circuitSimple || c.vetementsPrets > 0)) s.add(c.id);
      }
      return s;
    });
  }, [donnees, circuitSimple]);

  const basculer = (id: number) => setCoches((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const aPrevenir = commandes.filter((c) => coches.has(c.id) && !!c.client.telephone);
  const toutCoche = commandes.length > 0 && commandes.every((c) => coches.has(c.id));

  /** Ouvre WhatsApp et note le client comme prévenu. */
  async function prevenir(c: CommandeARetirer) {
    if (!donnees || !c.client.telephone) return false;
    const ok = await ouvrirWhatsapp(c.client.telephone, messageRetrait(c, donnees.pressing));
    if (!ok) { message.erreur('Impossible d’ouvrir WhatsApp sur ce téléphone.'); return false; }
    try {
      const r = await api.post<{ clientPrevenuLe: string; clientPrevenuPar: CommandeARetirer['clientPrevenuPar'] }>(`/notifications/commandes/${c.id}/prevenu`);
      remplacer((d) => d && {
        ...d,
        commandes: d.commandes.map((x) => (x.id === c.id ? { ...x, clientPrevenuLe: r.clientPrevenuLe, clientPrevenuPar: r.clientPrevenuPar } : x)),
      });
      setCoches((s) => { const n = new Set(s); n.delete(c.id); return n; });
    } catch (e) {
      message.erreur(messageErreur(e));
    }
    return true;
  }

  // --- Envoi en série : un client à la fois ---
  const [serie, setSerie] = useState<CommandeARetirer[] | null>(null);
  const [rang, setRang] = useState(0);
  const courant = serie?.[rang];
  const suivant = () => {
    if (!serie) return;
    if (rang + 1 >= serie.length) {
      message.succes(`${serie.length} client${serie.length > 1 ? 's' : ''} traité${serie.length > 1 ? 's' : ''}.`);
      setSerie(null);
    } else setRang(rang + 1);
  };

  if (chargement) return <><EnTete titre="Retraits du jour" retour /><Chargement /></>;
  if (!donnees) return <><EnTete titre="Retraits du jour" retour /><MessageErreur texte={erreur} onReessayer={actualiser} /></>;

  return (
    <View style={{ flex: 1 }}>
      <EnTete titre="Retraits du jour" sousTitre={`${commandes.length} commande${commandes.length > 1 ? 's' : ''} · ${date(donnees.jour)}`} retour />
      <ScrollView
        contentContainerStyle={styles.contenu}
        refreshControl={<RefreshControl refreshing={actualisation} onRefresh={actualiser} tintColor={couleurs.primaire} colors={[couleurs.primaire]} />}
      >
        {/* ------------------------------------------------ Filtres */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.puces}>
          <Puce texte="Avec les retards" icone={avecRetards ? 'checkbox' : 'square-outline'} actif={avecRetards} onPress={() => setAvecRetards((x) => !x)} />
          {agences.length > 1 && [{ id: null as number | null, nom: 'Toutes les agences' }, ...agences].map((a) => (
            <Puce key={a.id ?? 0} texte={a.nom} actif={agenceId === a.id} onPress={() => setAgenceId(a.id)} />
          ))}
        </ScrollView>

        <Text style={[textes.doux, { marginBottom: espaces.m }]}>
          Décochez les commandes qui ne sont pas prêtes, puis prévenez les clients : WhatsApp s’ouvre avec le message déjà écrit.
        </Text>

        {!commandes.length ? (
          <EtatVide icone="calendar-outline" titre="Aucun retrait prévu" texte={avecRetards ? 'Aucune commande à retirer aujourd’hui ni en retard.' : 'Aucune commande à retirer aujourd’hui.'} />
        ) : (
          <>
            <Touchable onPress={() => setCoches(toutCoche ? new Set() : new Set(commandes.filter((c) => c.client.telephone).map((c) => c.id)))} style={styles.toutCocher} accessibilityRole="button">
              <Text style={styles.lien}>{toutCoche ? 'Tout décocher' : 'Tout cocher'}</Text>
            </Touchable>
            <Carte style={{ paddingVertical: espaces.xs }}>
              {commandes.map((c, i) => {
                const coche = coches.has(c.id);
                return (
                  <View key={c.id} style={[styles.ligne, i > 0 && styles.bord]}>
                    <Pressable onPress={() => basculer(c.id)} disabled={!c.client.telephone} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: coche }}>
                      <Ionicons name={coche ? 'checkbox' : 'square-outline'} size={26} color={c.client.telephone ? couleurs.primaire : couleurs.texteTresDoux} />
                    </Pressable>
                    <Touchable onPress={() => router.push(`/commande/${c.id}`)} style={{ flex: 1, gap: 3 }} echelle={0.99}>
                      <Text style={styles.nom} numberOfLines={1}>{c.client.nomComplet}</Text>
                      <Text style={[textes.petit, textes.mono]}>{c.numero}</Text>
                      <Text style={textes.petit}>
                        {telephone(c.client.telephone) || 'Pas de téléphone'} · {c._count.vetements} vêt.{!circuitSimple ? ` (${c.vetementsPrets} prêt${c.vetementsPrets > 1 ? 's' : ''})` : ''}
                        {Number(c.solde) > 0 ? ` · reste ${montant(c.solde)}` : ''}
                      </Text>
                      <View style={styles.etiquettes}>
                        <BadgeStatut statut={c.statut} />
                        {c.enRetard && <Etiquette texte={`Prévu le ${date(c.retraitPrevuLe)}`} icone="alarm-outline" couleur={couleurs.danger} fond={couleurs.dangerClair} />}
                        {!!c.clientPrevenuLe && (
                          <Etiquette texte={`Prévenu ${dateHeure(c.clientPrevenuLe)}${c.clientPrevenuPar ? ` · ${nomPersonne(c.clientPrevenuPar)}` : ''}`}
                            icone="checkmark-done" couleur={couleurs.succes} fond={couleurs.succesClair} />
                        )}
                      </View>
                    </Touchable>
                    {!!c.client.telephone && (
                      <Touchable onPress={() => prevenir(c)} style={styles.whatsapp} accessibilityRole="button" accessibilityLabel={`Prévenir ${c.client.nomComplet} sur WhatsApp`}>
                        <Ionicons name="logo-whatsapp" size={22} color="#FFFFFF" />
                      </Touchable>
                    )}
                  </View>
                );
              })}
            </Carte>
          </>
        )}
      </ScrollView>

      {commandes.length > 0 && (
        <View style={[styles.bas, { paddingBottom: Math.max(marges.bottom, espaces.m) }]}>
          <Bouton
            titre={`Prévenir les clients cochés (${aPrevenir.length})`}
            icone="logo-whatsapp" variante="succes" desactive={!aPrevenir.length}
            onPress={() => { setRang(0); setSerie(aPrevenir); }}
          />
        </View>
      )}

      <FeuilleBas
        visible={!!courant}
        titre={courant ? `Client ${rang + 1} sur ${serie?.length}` : ''}
        sousTitre="Appuyez sur « Envoyer » dans WhatsApp, puis revenez ici."
        onFermer={() => setSerie(null)}
      >
        {courant && (
          <View style={{ gap: espaces.m }}>
            <View style={styles.client}>
              <Text style={[textes.corps, { fontWeight: '700' }]}>{courant.client.nomComplet}</Text>
              <Text style={textes.doux}>{telephone(courant.client.telephone)} · {courant.numero}</Text>
            </View>
            <Bouton titre="Ouvrir WhatsApp" icone="logo-whatsapp" variante="succes" onPress={async () => { if (await prevenir(courant)) suivant(); }} />
            <View style={{ flexDirection: 'row', gap: espaces.m }}>
              <Bouton titre="Passer" variante="secondaire" icone="play-skip-forward-outline" onPress={suivant} style={{ flex: 1 }} />
              <Bouton titre="Arrêter" variante="fantome" onPress={() => setSerie(null)} style={{ flex: 1 }} />
            </View>
          </View>
        )}
      </FeuilleBas>
    </View>
  );
}

function Puce({ texte, actif, onPress, icone }: { texte: string; actif: boolean; onPress: () => void; icone?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Pressable onPress={onPress} style={[styles.puce, actif && styles.puceActive]} accessibilityRole="button" accessibilityState={{ selected: actif }}>
      {icone && <Ionicons name={icone} size={16} color={actif ? '#FFFFFF' : couleurs.texteDoux} />}
      <Text style={[styles.puceTexte, actif && { color: '#FFFFFF' }]}>{texte}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contenu: { padding: espaces.l, paddingBottom: espaces.xxl * 3, width: '100%', maxWidth: 720, alignSelf: 'center' },
  puces: { gap: espaces.s, paddingBottom: espaces.m },
  puce: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: rayons.rond,
    borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  puceActive: { backgroundColor: couleurs.primaire, borderColor: couleurs.primaire },
  puceTexte: { fontSize: 14, fontWeight: '600', color: couleurs.texte },
  toutCocher: { alignSelf: 'flex-end', marginBottom: espaces.s },
  lien: { color: couleurs.primaire, fontWeight: '600' },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m },
  bord: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure },
  nom: { fontSize: 16, fontWeight: '600', color: couleurs.texte },
  etiquettes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  whatsapp: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#25D366', alignItems: 'center', justifyContent: 'center' },
  client: { backgroundColor: couleurs.fond, borderRadius: rayons.petit, padding: espaces.m, gap: 2 },
  bas: {
    position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: espaces.l, paddingTop: espaces.m,
    backgroundColor: couleurs.surface, borderTopLeftRadius: rayons.grand, borderTopRightRadius: rayons.grand, ...ombre,
  },
});
