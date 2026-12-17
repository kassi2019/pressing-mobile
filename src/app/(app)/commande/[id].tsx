/**
 * =============================================================================
 * E04 — DÉTAIL D'UNE COMMANDE (consultation mobile)
 * =============================================================================
 * Client (téléphone masqué), statut, dates, avancement des vêtements (barre
 * « x / y prêts »), montants et paiements, historique de production.
 * Toucher un vêtement ouvre sa fiche. « Remettre au client » ouvre le
 * retrait (encaissement du solde compris).
 * Impression directe sur l'imprimante du téléphone (Wi-Fi ou Bluetooth) :
 * ticket de dépôt, reçus de paiement et de retrait (plus d'étiquettes par
 * vêtement). Commande créée au comptoir : une fois le ticket confirmé, retour
 * direct au formulaire de nouvelle commande.
 * WhatsApp (forfait avec notifications, droit notifications.envoyer) :
 * « Prévenir le client » (commande en cours, noté comme prévenu) et, juste
 * après un retrait, « Remercier sur WhatsApp » avec les points gagnés.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, messageErreur } from '@/api/client';
import type { DetailCommande } from '@/api/types';
import { EnTete } from '@/components/EnTete';
import { Historique } from '@/components/Historique';
import { useMessages } from '@/components/Messages';
import { useImpression } from '@/impression/useImpression';
import { useSession } from '@/session/SessionContext';
import { BadgeStatut, Bouton, Carte, Chargement, Etiquette, Ligne, MessageErreur, Section, Touchable } from '@/components/ui';
import { couleurs, espaces, rayons, textes } from '@/theme';
import { date, dateHeure, enRetard, LIBELLES_MOYEN, montant, nomPersonne, STATUTS_RECLAMATION } from '@/utils/format';
import { useDonnees } from '@/utils/useDonnees';
import { messageRemerciement, messageRetrait, ouvrirWhatsapp } from '@/utils/whatsapp';

export default function DetailCommandeEcran() {
  // nouvelle=1 : commande qui vient d'être créée sur le téléphone
  // retrait=1 : retour de l'écran de remise au client
  const { id, nouvelle, retrait } = useLocalSearchParams<{ id: string; nouvelle?: string; retrait?: string }>();
  const router = useRouter();
  const message = useMessages();
  const { peut, voitMenu, circuitSimple } = useSession();
  const { donnees: c, erreur, chargement, actualisation, actualiser, recharger } = useDonnees(
    () => api.get<DetailCommande>(`/commandes/${id}`),
    [id],
  );
  // Commande créée au comptoir : une fois le ticket confirmé, on repart sur un
  // formulaire vierge pour le client suivant.
  const impression = useImpression(id, (type) => {
    if (nouvelle === '1' && type === 'TICKET_DEPOT') { router.replace('/nouvelle-commande'); return; }
    recharger();
  });

  // Commande créée à l'instant : le ticket part tout de suite (une seule fois)
  const ticketLance = useRef(false);
  useEffect(() => {
    if (nouvelle !== '1' || !c || ticketLance.current) return;
    ticketLance.current = true;
    impression.lancer('TICKET_DEPOT');
  }, [nouvelle, c, impression]);

  if (chargement) return <><EnTete titre="Commande" retour /><Chargement /></>;
  if (!c) return <><EnTete titre="Commande" retour /><MessageErreur texte={erreur} onReessayer={actualiser} /></>;

  const actifs = c.vetements.filter((v) => v.statut !== 'CANCELLED');
  const prets = actifs.filter((v) => ['READY', 'DELIVERED'].includes(v.statut)).length;
  const progression = actifs.length ? prets / actifs.length : 0;
  const retard = enRetard(c.retraitPrevuLe) && ['RECEIVED', 'IN_PROGRESS'].includes(c.statut);
  const solde = Number(c.solde);
  // Remise possible : circuit simple = tout vêtement non remis ; complet = vêtements prêts
  const remettables = c.vetements.filter((v) => (circuitSimple ? !['DELIVERED', 'CANCELLED'].includes(v.statut) : v.statut === 'READY')).length;
  const peutRemettre = c.statut !== 'CANCELLED' && remettables > 0 && peut('retraits.confirmer') && voitMenu('retraits');
  const peutPrevenir = peut('notifications.envoyer') && !!c.client.telephone;
  const enCours = !['DELIVERED', 'CANCELLED'].includes(c.statut);
  const lignePoints = (c.pointsGagnes ?? 0) > 0 || (c.client.soldePoints ?? 0) > 0;
  const nbVetements = c.vetements.filter((v) => v.statut !== 'CANCELLED').length;

  /** Ouvre WhatsApp avec le message « commande prête » et note le client comme prévenu. */
  async function prevenir() {
    if (!c) return;
    const ok = await ouvrirWhatsapp(c.client.telephone, messageRetrait({ ...c, enRetard: retard, _count: { vetements: nbVetements } }, c.pressing));
    if (!ok) { message.erreur('Impossible d’ouvrir WhatsApp sur ce téléphone.'); return; }
    try {
      await api.post(`/notifications/commandes/${c.id}/prevenu`);
      recharger();
    } catch (e) {
      message.erreur(messageErreur(e));
    }
  }
  async function remercier() {
    if (!c) return;
    const ok = await ouvrirWhatsapp(c.client.telephone, messageRemerciement(c));
    if (!ok) message.erreur('Impossible d’ouvrir WhatsApp sur ce téléphone.');
  }

  return (
    <View style={{ flex: 1 }}>
      <EnTete titre={c.client.nomComplet} sousTitre={c.numero} retour />
      <ScrollView
        contentContainerStyle={styles.contenu}
        refreshControl={<RefreshControl refreshing={actualisation} onRefresh={actualiser} tintColor={couleurs.primaire} colors={[couleurs.primaire]} />}
      >
        {/* ------------------------------------------------ Résumé */}
        <Carte>
          <View style={styles.etiquettes}>
            <BadgeStatut statut={c.statut} grand />
            {c.priorite === 'EXPRESS' && <Etiquette texte="Express" icone="flash" />}
            {retard && <Etiquette texte="En retard" icone="alarm-outline" couleur={couleurs.danger} fond={couleurs.dangerClair} />}
          </View>

          <View style={styles.progression}>
            <View style={styles.progressionHaut}>
              <Text style={textes.corps}>
                <Text style={{ fontWeight: '800' }}>{prets}</Text> / {actifs.length} vêtement{actifs.length > 1 ? 's' : ''} prêt{prets > 1 ? 's' : ''}
              </Text>
              <Text style={[textes.doux, { fontWeight: '600' }]}>{Math.round(progression * 100)} %</Text>
            </View>
            <View style={styles.barre}>
              <View style={[styles.barreRemplie, { width: `${progression * 100}%`, backgroundColor: progression === 1 ? couleurs.succes : couleurs.primaire }]} />
            </View>
          </View>

          <View style={styles.dates}>
            <InfoDate icone="enter-outline" libelle="Déposée" valeur={dateHeure(c.deposeLe)} />
            <InfoDate icone="calendar-outline" libelle="Retrait prévu" valeur={dateHeure(c.retraitPrevuLe)} alerte={retard} />
          </View>
          <View style={styles.client}>
            <Ionicons name="person-circle-outline" size={20} color={couleurs.texteDoux} />
            <Text style={textes.doux}>{c.client.telephoneMasque} · agence {c.agence.nom}</Text>
          </View>
          {!!c.observations && <Text style={styles.observation}>« {c.observations} »</Text>}
        </Carte>

        {/* ------------------------------------------------ Remise au client */}
        {peutRemettre && (
          <Bouton
            titre={`Remettre au client (${remettables})${solde > 0 ? ` · ${montant(solde)} à payer` : ''}`}
            icone="bag-check-outline"
            onPress={() => router.push(`/retrait/${c.id}`)}
            style={{ marginTop: espaces.l }}
          />
        )}

        {/* ------------------------------------------------ WhatsApp */}
        {peutPrevenir && retrait === '1' && (
          <Bouton titre="Remercier sur WhatsApp" icone="logo-whatsapp" variante="succes" onPress={remercier} style={{ marginTop: espaces.m }} />
        )}
        {peutPrevenir && enCours && (
          <Bouton
            titre={c.clientPrevenuLe ? 'Prévenir à nouveau (WhatsApp)' : 'Prévenir le client (WhatsApp)'}
            icone="logo-whatsapp" variante="clair" onPress={prevenir} style={{ marginTop: espaces.m }}
          />
        )}
        {!!c.clientPrevenuLe && (
          <Text style={[textes.petit, { marginTop: espaces.s, textAlign: 'center' }]}>
            Client prévenu le {dateHeure(c.clientPrevenuLe)}{c.clientPrevenuPar ? ` par ${nomPersonne(c.clientPrevenuPar)}` : ''}
          </Text>
        )}

        {/* ------------------------------------------------ Impression */}
        <Section titre="Imprimer">
          <View style={styles.impressions}>
            <Bouton
              titre={c.impressions?.TICKET_DEPOT ? 'Ticket (duplicata)' : 'Ticket de dépôt'}
              icone="receipt-outline" variante="secondaire" petit style={{ flex: 1 }}
              desactive={impression.occupe} onPress={() => impression.lancer('TICKET_DEPOT')}
            />
          </View>
        </Section>

        {/* ------------------------------------------------ Vêtements */}
        <Section titre={`Vêtements (${c.vetements.length})`}>
          <Carte style={{ paddingVertical: espaces.xs }}>
            {c.vetements.map((v, i) => (
              <Touchable key={v.id} onPress={() => router.push(`/vetement/${v.id}`)} style={[styles.vetement, i > 0 && styles.bord]} echelle={0.99}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.vetementNom} numberOfLines={1}>{v.libelle}</Text>
                  <Text style={[textes.petit, textes.mono]}>
                    {v.code}{v.prestation ? <Text style={textes.petit}> · {v.prestation.nom}</Text> : null}
                  </Text>
                  <BadgeStatut statut={v.statut} />
                </View>
                <Ionicons name="chevron-forward" size={20} color={couleurs.texteTresDoux} />
              </Touchable>
            ))}
          </Carte>
        </Section>

        {/* ------------------------------------------------ Montants */}
        <Section titre="Paiement">
          <Carte style={{ paddingVertical: espaces.xs }}>
            {Number(c.montantRemise) > 0 && <Ligne libelle="Remise" valeur={`− ${montant(c.montantRemise)}`} />}
            {Number(c.montantPromotion) > 0 && <Ligne libelle={c.promotion?.nom ?? 'Promotion'} valeur={`− ${montant(c.montantPromotion)}`} />}
            {Number(c.montantPoints) > 0 && <Ligne libelle={`Points fidélité (${c.pointsUtilises})`} valeur={`− ${montant(c.montantPoints)}`} />}
            <Ligne libelle="Total" valeur={montant(c.montantTotal)} />
            <Ligne libelle="Déjà payé" valeur={montant(c.montantPaye)} />
            <Ligne
              libelle="Reste à payer"
              derniere={!c.paiements.length && !lignePoints}
              valeur={
                <Text style={[styles.solde, { color: solde > 0 ? couleurs.alerte : couleurs.succes }]}>
                  {solde > 0 ? montant(solde) : 'Soldé ✓'}
                </Text>
              }
            />
            {lignePoints && (
              <Ligne
                libelle="Points fidélité"
                derniere={!c.paiements.length}
                valeur={`${(c.pointsGagnes ?? 0) > 0 ? `+${c.pointsGagnes} · ` : ''}solde ${c.client.soldePoints ?? 0}`}
              />
            )}
            {c.paiements.map((p, i) => (
              <View key={p.id} style={[styles.paiement, i === c.paiements.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={[styles.paiementIcone, { backgroundColor: p.type === 'REMBOURSEMENT' ? couleurs.dangerClair : couleurs.succesClair }]}>
                  <Ionicons
                    name={p.type === 'REMBOURSEMENT' ? 'arrow-undo' : 'cash-outline'}
                    size={16}
                    color={p.type === 'REMBOURSEMENT' ? couleurs.danger : couleurs.succes}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[textes.corps, p.statut !== 'CONFIRME' && styles.annule]}>
                    {p.type === 'REMBOURSEMENT' ? 'Remboursement' : LIBELLES_MOYEN[p.moyen] ?? p.moyen}
                  </Text>
                  <Text style={textes.petit}>{dateHeure(p.payeLe)} · {nomPersonne(p.recuPar)}</Text>
                </View>
                <Text style={[textes.corps, { fontWeight: '600' }, p.statut !== 'CONFIRME' && styles.annule]}>
                  {p.type === 'REMBOURSEMENT' ? '−' : ''}{montant(p.montant)}
                </Text>
                {p.statut === 'CONFIRME' && (
                  <Touchable
                    onPress={() => impression.lancer('RECU_PAIEMENT', p.id)}
                    disabled={impression.occupe}
                    style={styles.imprimerRecu}
                    accessibilityRole="button"
                    accessibilityLabel="Imprimer le reçu de ce paiement"
                  >
                    <Ionicons name="print-outline" size={18} color={couleurs.primaire} />
                  </Touchable>
                )}
              </View>
            ))}
          </Carte>
        </Section>

        {/* ------------------------------------------------ Retraits */}
        {c.retraits?.length > 0 && (
          <Section titre="Retraits">
            <Carte style={{ paddingVertical: espaces.xs }}>
              {c.retraits.map((r, i) => (
                <View key={r.id} style={[styles.paiement, i === c.retraits.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={[styles.paiementIcone, { backgroundColor: couleurs.primaireClair }]}>
                    <Ionicons name="bag-check-outline" size={16} color={couleurs.primaire} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={textes.corps}>{r.vetements.length} pièce{r.vetements.length > 1 ? 's' : ''} remise{r.vetements.length > 1 ? 's' : ''}</Text>
                    <Text style={textes.petit}>{dateHeure(r.remisLe)}{r.retireePar ? ` · ${r.retireePar}` : ''}</Text>
                  </View>
                  <Touchable
                    onPress={() => impression.lancer('RECU_RETRAIT', r.id)}
                    disabled={impression.occupe}
                    style={styles.imprimerRecu}
                    accessibilityRole="button"
                    accessibilityLabel="Imprimer le reçu de ce retrait"
                  >
                    <Ionicons name="print-outline" size={18} color={couleurs.primaire} />
                  </Touchable>
                </View>
              ))}
            </Carte>
          </Section>
        )}

        {/* ------------------------------------------------ Réclamations */}
        {c.reclamations.length > 0 && (
          <Section titre="Réclamations">
            <Carte style={{ gap: espaces.s }}>
              {c.reclamations.map((r) => (
                <View key={r.id} style={styles.reclamation}>
                  <Text style={[textes.corps, { flex: 1 }]}>
                    {date(r.creeLe)}{r.vetement ? <Text style={[textes.doux, textes.mono]}> · {r.vetement.code}</Text> : null}
                  </Text>
                  <Etiquette texte={STATUTS_RECLAMATION[r.statut] ?? r.statut} />
                </View>
              ))}
            </Carte>
          </Section>
        )}

        <Section titre="Historique">
          <Historique evenements={c.evenements} avecCode />
        </Section>
      </ScrollView>
      {impression.feuille}

    </View>
  );
}

function InfoDate({ icone, libelle, valeur, alerte }: { icone: keyof typeof Ionicons.glyphMap; libelle: string; valeur: string; alerte?: boolean }) {
  return (
    <View style={[styles.date, alerte && { backgroundColor: couleurs.dangerClair }]}>
      <Ionicons name={icone} size={18} color={alerte ? couleurs.danger : couleurs.primaire} />
      <Text style={[textes.petit, alerte && { color: couleurs.danger }]}>{libelle}</Text>
      <Text style={[styles.dateValeur, alerte && { color: couleurs.danger }]}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  contenu: { padding: espaces.l, paddingBottom: espaces.xxl * 2, width: '100%', maxWidth: 720, alignSelf: 'center' },
  etiquettes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  progression: { marginTop: espaces.l },
  progressionHaut: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: espaces.s },
  barre: { height: 10, borderRadius: 5, backgroundColor: couleurs.fond, overflow: 'hidden' },
  barreRemplie: { height: '100%', borderRadius: 5 },
  dates: { flexDirection: 'row', gap: espaces.m, marginTop: espaces.l },
  date: { flex: 1, backgroundColor: couleurs.fond, borderRadius: rayons.petit + 2, padding: espaces.m, gap: 3 },
  dateValeur: { fontSize: 14, fontWeight: '600', color: couleurs.texte },
  client: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: espaces.l },
  observation: { ...textes.doux, fontStyle: 'italic', marginTop: espaces.m },

  vetement: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m },
  bord: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure },
  vetementNom: { fontSize: 16, fontWeight: '600', color: couleurs.texte },

  solde: { fontSize: 17, fontWeight: '800' },
  paiement: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: couleurs.bordure,
  },
  paiementIcone: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  annule: { textDecorationLine: 'line-through', color: couleurs.texteTresDoux },
  reclamation: { flexDirection: 'row', alignItems: 'center', gap: espaces.m },
  impressions: { flexDirection: 'row', gap: espaces.m },
  imprimerRecu: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: couleurs.primaireClair,
    alignItems: 'center', justifyContent: 'center', marginLeft: espaces.s,
  },
});
