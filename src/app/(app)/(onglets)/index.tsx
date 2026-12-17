/**
 * =============================================================================
 * E02 — ACCUEIL (tableau de bord mobile)
 * =============================================================================
 * - bandeau de bienvenue (pressing, agence) ;
 * - grand bouton « Scanner » et saisie manuelle d'un code vêtement ;
 * - « Retraits du jour » (droit notifications.envoyer) : nombre de clients à
 *   prévenir aujourd'hui sur WhatsApp, même à 0 ;
 * - avec « tableau_de_bord.voir » : chiffres du jour, vêtements bloqués et
 *   commandes urgentes (express ou retrait dépassé).
 * Tirer vers le bas pour actualiser (chiffres et profil : droits, circuit).
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, messageErreur } from '@/api/client';
import type { TableauDeBord } from '@/api/types';
import { AvatarUtilisateur } from '@/components/AvatarUtilisateur';
import { useMessages } from '@/components/Messages';
import { BadgeStatut, Carte, Champ, Etiquette, Section, Touchable, type NomIcone } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, ombre, rayons, textes } from '@/theme';
import { date, depuis, enRetard, montant } from '@/utils/format';
import { useDonnees } from '@/utils/useDonnees';
import { chercherCode } from '@/utils/rechercheCode';

function salutation() {
  const h = new Date().getUTCHours(); // Abidjan = UTC
  return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
}

export default function Accueil() {
  const { utilisateur, peut, voitMenu, circuitSimple, actualiser: actualiserProfil } = useSession();
  const router = useRouter();
  const message = useMessages();
  const marges = useSafeAreaInsets();
  const [agenceId, setAgenceId] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [recherche, setRecherche] = useState(false);

  const voitTableau = peut('tableau_de_bord.voir') && voitMenu('tableau-de-bord');
  const peutScanner = (peut('production.voir') || peut('commandes.voir')) && (circuitSimple || voitMenu('scanner'));
  const agences = utilisateur?.agences ?? [];
  const voitRetraitsDuJour = peut('notifications.envoyer') && voitMenu('retraits-du-jour');
  // Relu à chaque retour sur l'accueil (après avoir prévenu des clients)
  const { donnees: compteur, actualiser: actualiserCompteur } = useDonnees<{ aPrevenir: number } | null>(
    () => (voitRetraitsDuJour
      ? api.get<{ aPrevenir: number }>(`/notifications/retraits/compteur${agenceId ? `?agenceId=${agenceId}` : ''}`)
      : Promise.resolve(null)),
    [agenceId, voitRetraitsDuJour],
  );

  const { donnees, erreur, actualisation, actualiser } = useDonnees<TableauDeBord | null>(
    () => (voitTableau ? api.get<TableauDeBord>(`/tableau-de-bord${agenceId ? `?agenceId=${agenceId}` : ''}`) : Promise.resolve(null)),
    [agenceId, voitTableau],
  );

  /**
   * Saisie manuelle : code vêtement (MAR26-000125-01) → fiche du vêtement ;
   * numéro de commande (PSC-MAR-2026-000125 ou 125) → détail de la commande.
   */
  async function ouvrirCode() {
    const texte = code.trim().toUpperCase();
    if (!texte || recherche) return;
    setRecherche(true);
    try {
      const r = await chercherCode(texte);
      setCode('');
      if (r.type === 'vetement') router.push(`/vetement/${r.id}`);
      else if (r.type === 'commande') router.push(`/commande/${r.id}`);
      else router.push({ pathname: '/commandes', params: { recherche: r.recherche } });
    } catch (e) {
      message.erreur(messageErreur(e));
    } finally {
      setRecherche(false);
    }
  }

  const c = donnees?.cartes;

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: espaces.xxl }}
        refreshControl={<RefreshControl refreshing={actualisation} onRefresh={() => { actualiserProfil().catch(() => {}); actualiser(); actualiserCompteur(); }} tintColor={couleurs.primaire} colors={[couleurs.primaire]} />}
        keyboardShouldPersistTaps="handled"
      >
        {/* ------------------------------------------------ Bandeau */}
        <LinearGradient colors={[couleurs.primaire, couleurs.primaireFonce]} style={[styles.bandeau, { paddingTop: marges.top + espaces.l }]}>
          <View style={styles.deco} />
          <View style={styles.bandeauHaut}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bonjour}>{salutation()},</Text>
              <Text style={styles.nom} numberOfLines={1}>{utilisateur?.prenoms || utilisateur?.nom}</Text>
              <View style={styles.pressing}>
                <Ionicons name="storefront-outline" size={14} color="rgba(255,255,255,0.85)" />
                <Text style={styles.pressingTexte} numberOfLines={1}>{utilisateur?.pressing?.nom}</Text>
              </View>
            </View>
            <Touchable onPress={() => router.push('/profil')} accessibilityRole="button" accessibilityLabel="Mon profil">
              <AvatarUtilisateur utilisateur={utilisateur} taille={48} clair />
            </Touchable>
          </View>

          {agences.length > 1 && voitTableau && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.agences}>
              {[{ id: null as number | null, nom: 'Toutes les agences' }, ...agences].map((a) => {
                const actif = agenceId === a.id;
                return (
                  <Touchable
                    key={a.id ?? 0}
                    onPress={() => setAgenceId(a.id)}
                    style={[styles.puce, actif && styles.puceActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: actif }}
                  >
                    <Text style={[styles.puceTexte, actif && { color: couleurs.primaire }]}>{a.nom}</Text>
                  </Touchable>
                );
              })}
            </ScrollView>
          )}
        </LinearGradient>

        <View style={styles.contenu}>
          {/* ------------------------------------------------ Nouvelle commande */}
          {peut('commandes.creer') && voitMenu('reception') && (
            <Touchable onPress={() => router.push('/nouvelle-commande')} style={styles.nouvelle} accessibilityRole="button">
              <View style={styles.nouvelleIcone}>
                <Ionicons name="add" size={30} color={couleurs.primaire} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.nouvelleTitre}>Nouvelle commande</Text>
                <Text style={styles.nouvelleTexte}>Réception des vêtements d’un client</Text>
              </View>
              <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
            </Touchable>
          )}

          {/* ------------------------------------------------ Retraits du jour (WhatsApp) */}
          {voitRetraitsDuJour && (
            <Carte style={styles.retraits} onPress={() => router.push('/retraits-du-jour')}>
              <View style={styles.retraitsIcone}>
                <Ionicons name="logo-whatsapp" size={26} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[textes.sousTitre, { fontSize: 17 }]}>Retraits du jour</Text>
                <Text style={textes.doux}>Prévenir les clients sur WhatsApp</Text>
              </View>
              {compteur && (
                <View style={[styles.compteur, !compteur.aPrevenir && styles.compteurVide]}
                  accessibilityLabel={compteur.aPrevenir ? `${compteur.aPrevenir} client(s) à prévenir aujourd’hui` : 'Aucun client à prévenir aujourd’hui'}>
                  <Text style={[styles.compteurTexte, !compteur.aPrevenir && { color: couleurs.texteDoux }]}>
                    {compteur.aPrevenir > 99 ? '99+' : compteur.aPrevenir}
                  </Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={22} color={couleurs.texteTresDoux} />
            </Carte>
          )}

          {/* ------------------------------------------------ Scanner */}
          {peutScanner && (
            <Carte style={styles.carteScan}>
              <Touchable onPress={() => router.push('/scanner')} style={styles.scan} accessibilityRole="button" accessibilityLabel="Scanner un QR Code">
                <View style={styles.scanIcone}>
                  <Ionicons name="scan" size={30} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[textes.sousTitre, { fontSize: 17 }]}>Scanner un QR Code</Text>
                  <Text style={textes.doux}>Ticket de commande ou étiquette de vêtement</Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color={couleurs.texteTresDoux} />
              </Touchable>
              <View style={styles.separateur} />
              <View style={styles.saisieCode}>
                <Champ
                  libelle="Ou saisir un n° de commande ou un code vêtement"
                  icone="pricetag-outline"
                  value={code}
                  onChangeText={(t) => setCode(t.toUpperCase())}
                  placeholder="ex. 125 ou MAR26-000125-01"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="search"
                  onSubmitEditing={ouvrirCode}
                  style={{ flex: 1, marginBottom: 0 }}
                />
                <Touchable
                  onPress={ouvrirCode}
                  disabled={!code.trim() || recherche}
                  style={[styles.ok, (!code.trim() || recherche) && { opacity: 0.45 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Ouvrir la fiche"
                >
                  <Ionicons name="arrow-forward" size={22} color="#FFFFFF" />
                </Touchable>
              </View>
            </Carte>
          )}

          {/* ------------------------------------------------ Chiffres du jour */}
          {voitTableau && (
            <Section titre="Aujourd’hui">
              {!!erreur && !donnees && <Text style={[textes.doux, { color: couleurs.danger }]}>{erreur}</Text>}
              <View style={styles.grille}>
                <Tuile icone="bag-handle-outline" teinte="#4F46E5" libelle={circuitSimple ? 'Dépôts du jour' : 'Commandes du jour'} valeur={c?.commandesDuJour} />
                {circuitSimple ? (
                  <Tuile icone="checkmark-done-outline" teinte={couleurs.succes} libelle="En attente de retrait" valeur={c?.commandesEnAttente} />
                ) : (
                  <>
                    <Tuile icone="sync-outline" teinte={couleurs.primaire} libelle="En production" valeur={c?.vetementsEnProduction} suffixe="pièces" />
                    <Tuile icone="checkmark-done-outline" teinte={couleurs.succes} libelle="Prêtes à retirer" valeur={c?.commandesPretes} />
                  </>
                )}
                <Tuile
                  icone="time-outline"
                  teinte={c?.commandesEnRetard ? couleurs.danger : couleurs.texteDoux}
                  libelle="En retard"
                  valeur={c?.commandesEnRetard}
                />
              </View>
              {c && (
                <Carte style={styles.encaisse}>
                  <View style={[styles.tuileIcone, { backgroundColor: couleurs.accentClair }]}>
                    <Ionicons name="wallet-outline" size={22} color={couleurs.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={textes.doux}>Encaissé aujourd’hui</Text>
                    <Text style={styles.encaisseMontant}>{montant(c.totalEncaisse)}</Text>
                  </View>
                </Carte>
              )}
            </Section>
          )}

          {/* ------------------------------------------------ Vêtements bloqués */}
          {!!donnees?.vetementsBloques.length && (
            <Section titre="Vêtements bloqués" droite={<Etiquette texte={String(donnees.vetementsBloques.length)} couleur={couleurs.danger} fond={couleurs.dangerClair} />}>
              <Carte style={{ paddingVertical: espaces.xs }}>
                {donnees.vetementsBloques.map((v, i) => (
                  <Touchable key={v.id} onPress={() => router.push(`/vetement/${v.id}`)} style={[styles.ligne, i > 0 && styles.ligneBord]} echelle={0.99}>
                    <View style={[styles.pastilleIcone, { backgroundColor: couleurs.dangerClair }]}>
                      <Ionicons name="hand-left-outline" size={18} color={couleurs.danger} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ligneTitre} numberOfLines={1}>{v.libelle}</Text>
                      <Text style={textes.doux} numberOfLines={1}>{v.motifBlocage || 'Motif non précisé'}</Text>
                      <Text style={[textes.petit, textes.mono]}>{v.code} · {depuis(v.modifieLe)}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={couleurs.texteTresDoux} />
                  </Touchable>
                ))}
              </Carte>
            </Section>
          )}

          {/* ------------------------------------------------ Commandes urgentes */}
          {!!donnees?.commandesUrgentes.length && (
            <Section titre="Urgentes ou en retard">
              <Carte style={{ paddingVertical: espaces.xs }}>
                {donnees.commandesUrgentes.map((cmd, i) => {
                  const retard = enRetard(cmd.retraitPrevuLe) && ['RECEIVED', 'IN_PROGRESS'].includes(cmd.statut);
                  return (
                    <Touchable
                      key={cmd.id}
                      onPress={peut('commandes.voir') ? () => router.push(`/commande/${cmd.id}`) : undefined}
                      style={[styles.ligne, i > 0 && styles.ligneBord]}
                      echelle={0.99}
                    >
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={styles.ligneTitre} numberOfLines={1}>{cmd.client.nomComplet}</Text>
                        <Text style={[textes.petit, textes.mono]}>{cmd.numero}</Text>
                        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                          <BadgeStatut statut={cmd.statut} />
                          {cmd.priorite === 'EXPRESS' && <Etiquette texte="Express" icone="flash" />}
                          {retard && <Etiquette texte={`Prévu le ${date(cmd.retraitPrevuLe)}`} icone="alarm-outline" couleur={couleurs.danger} fond={couleurs.dangerClair} />}
                        </View>
                      </View>
                      {peut('commandes.voir') && <Ionicons name="chevron-forward" size={20} color={couleurs.texteTresDoux} />}
                    </Touchable>
                  );
                })}
              </Carte>
            </Section>
          )}

          {voitTableau && donnees && !donnees.vetementsBloques.length && !donnees.commandesUrgentes.length && (
            <View style={styles.serein}>
              <Ionicons name="sparkles-outline" size={22} color={couleurs.accent} />
              <Text style={[textes.doux, { flex: 1 }]}>Aucun vêtement bloqué et aucune commande urgente. Belle journée !</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Tuile({ icone, teinte, libelle, valeur, suffixe }: {
  icone: NomIcone; teinte: string; libelle: string; valeur?: number; suffixe?: string;
}) {
  return (
    <View style={styles.tuile}>
      <View style={[styles.tuileIcone, { backgroundColor: `${teinte}1A` }]}>
        <Ionicons name={icone} size={22} color={teinte} />
      </View>
      <Text style={styles.tuileValeur}>
        {valeur ?? '–'}
        {!!suffixe && valeur !== undefined && <Text style={textes.doux}> {suffixe}</Text>}
      </Text>
      <Text style={textes.doux} numberOfLines={1}>{libelle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nouvelle: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, padding: espaces.l, marginBottom: espaces.l,
    borderRadius: rayons.grand, backgroundColor: couleurs.succes,
    shadowColor: couleurs.succes, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  nouvelleIcone: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  nouvelleTitre: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  nouvelleTexte: { color: 'rgba(255,255,255,0.85)', fontSize: 14, marginTop: 2 },
  bandeau: { paddingHorizontal: espaces.xl, paddingBottom: 64, overflow: 'hidden' },
  deco: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.06)', top: -70, right: -60 },
  bandeauHaut: { flexDirection: 'row', alignItems: 'center', gap: espaces.l },
  bonjour: { color: 'rgba(255,255,255,0.85)', fontSize: 16 },
  nom: { color: '#FFFFFF', fontSize: 26, fontWeight: '800', letterSpacing: -0.3 },
  pressing: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  pressingTexte: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  agences: { gap: espaces.s, paddingTop: espaces.l },
  puce: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: rayons.rond, backgroundColor: 'rgba(255,255,255,0.16)' },
  puceActive: { backgroundColor: '#FFFFFF' },
  puceTexte: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },

  contenu: { paddingHorizontal: espaces.l, marginTop: -44, width: '100%', maxWidth: 720, alignSelf: 'center' },
  carteScan: { padding: 0, overflow: 'hidden' },
  retraits: { flexDirection: 'row', alignItems: 'center', gap: espaces.l, marginBottom: espaces.l },
  retraitsIcone: { width: 56, height: 56, borderRadius: 18, backgroundColor: '#25D366', alignItems: 'center', justifyContent: 'center' },
  compteur: {
    minWidth: 30, height: 30, paddingHorizontal: 8, borderRadius: 15, backgroundColor: couleurs.danger,
    alignItems: 'center', justifyContent: 'center',
  },
  compteurVide: { backgroundColor: couleurs.fond, borderWidth: 1, borderColor: couleurs.bordure },
  compteurTexte: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  scan: { flexDirection: 'row', alignItems: 'center', gap: espaces.l, padding: espaces.l },
  scanIcone: {
    width: 56, height: 56, borderRadius: 18, backgroundColor: couleurs.primaire, alignItems: 'center', justifyContent: 'center',
  },
  separateur: { height: StyleSheet.hairlineWidth, backgroundColor: couleurs.bordure, marginHorizontal: espaces.l },
  saisieCode: { flexDirection: 'row', alignItems: 'flex-end', gap: espaces.s, padding: espaces.l },
  ok: { width: 54, height: 54, borderRadius: rayons.moyen, backgroundColor: couleurs.primaire, alignItems: 'center', justifyContent: 'center' },

  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.m },
  tuile: {
    flexGrow: 1, flexBasis: '45%', backgroundColor: couleurs.surface, borderRadius: rayons.grand - 4, padding: espaces.l,
    borderWidth: StyleSheet.hairlineWidth, borderColor: couleurs.bordure, ...ombre,
  },
  tuileIcone: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: espaces.m },
  tuileValeur: { fontSize: 28, fontWeight: '800', color: couleurs.texte, letterSpacing: -0.5 },
  encaisse: { flexDirection: 'row', alignItems: 'center', gap: espaces.l, marginTop: espaces.m },
  encaisseMontant: { fontSize: 22, fontWeight: '800', color: couleurs.texte, marginTop: 2 },

  ligne: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m },
  ligneBord: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure },
  ligneTitre: { fontSize: 16, fontWeight: '600', color: couleurs.texte },
  pastilleIcone: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  serein: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, marginTop: espaces.xl, padding: espaces.l,
    backgroundColor: couleurs.accentClair, borderRadius: rayons.moyen,
  },
});
