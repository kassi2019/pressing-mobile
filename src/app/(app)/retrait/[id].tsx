/**
 * =============================================================================
 * E09 — RETRAIT / REMISE AU CLIENT (sur le téléphone)
 * =============================================================================
 * Ouvert depuis le détail d'une commande (bouton « Remettre au client »),
 * après un scan du ticket ou une recherche par numéro.
 *   1. Vêtements à remettre, cochés par défaut :
 *        circuit SIMPLE  : tout vêtement ni remis ni annulé ;
 *        circuit COMPLET : les vêtements prêts uniquement.
 *      Remise partielle seulement si le pressing l'autorise.
 *   2. Reste à payer : encaissement (espèces avec monnaie à rendre, Mobile
 *      Money, carte…) ou remise à crédit autorisée (droit retraits.credit,
 *      motif obligatoire).
 *   3. Personne qui récupère, si ce n'est pas le client.
 * POST /commandes/:id/retrait — même règles que le web, revérifiées par le
 * serveur. La clé d'idempotence évite une double remise (double appui,
 * coupure réseau). Ensuite : retour au détail de la commande. Aucun reçu
 * n'est imprimé d'office (seul le ticket de dépôt l'est) ; le reçu de
 * retrait reste imprimable depuis le détail, section « Retraits ».
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, messageErreur, nouvelleCle } from '@/api/client';
import type { DetailCommande } from '@/api/types';
import { EnTete } from '@/components/EnTete';
import { useMessages } from '@/components/Messages';
import { BadgeStatut, Bouton, Carte, Champ, Chargement, Ligne, MessageErreur, Section, Touchable } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, rayons, textes } from '@/theme';
import { LIBELLES_MOYEN, montant } from '@/utils/format';
import { useDonnees } from '@/utils/useDonnees';

type Vetement = DetailCommande['vetements'][number];

const MOYENS = ['ESPECES', 'MOBILE_MONEY', 'CARTE', 'AUTRE'] as const;

/** « 12 500 » ou « 12,5 » → nombre (NaN si vide ou invalide) */
const lireNombre = (t: string) => (t.trim() ? Number(t.replace(/\s/g, '').replace(',', '.')) : NaN);
const arrondir = (n: number) => Math.round(n * 100) / 100;

export default function RetraitEcran() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const message = useMessages();
  const { peut, circuitSimple } = useSession();
  const { donnees: c, erreur, chargement, actualiser, recharger } = useDonnees(
    () => api.get<DetailCommande>(`/commandes/${id}`),
    [id],
  );

  const remettable = (v: Vetement) => (circuitSimple ? !['DELIVERED', 'CANCELLED'].includes(v.statut) : v.statut === 'READY');

  const [choisis, setChoisis] = useState<number[]>([]);
  const [encaisser, setEncaisser] = useState(true);
  const [moyen, setMoyen] = useState<(typeof MOYENS)[number]>('ESPECES');
  const [montantSaisi, setMontantSaisi] = useState('');
  const [recu, setRecu] = useState('');
  const [reference, setReference] = useState('');
  const [credit, setCredit] = useState(false);
  const [motifCredit, setMotifCredit] = useState('');
  const [retireePar, setRetireePar] = useState('');
  const [enCours, setEnCours] = useState(false);
  const cle = useRef(nouvelleCle());

  // Commande chargée (ou rechargée) : tout est coché, le solde est proposé
  const initialise = useRef<number | null>(null);
  useEffect(() => {
    if (!c || initialise.current === c.id) return;
    initialise.current = c.id;
    setChoisis(c.vetements.filter(remettable).map((v) => v.id));
    setMontantSaisi(String(Number(c.solde)));
    setEncaisser(peut('caisse.encaisser'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c]);

  if (chargement) return <><EnTete titre="Remise au client" retour /><Chargement /></>;
  if (!c) return <><EnTete titre="Remise au client" retour /><MessageErreur texte={erreur} onReessayer={actualiser} /></>;

  const prets = c.vetements.filter(remettable);
  const restants = c.vetements.filter((v) => !choisis.includes(v.id) && !['DELIVERED', 'CANCELLED'].includes(v.statut));
  const partiel = choisis.length > 0 && restants.length > 0;
  const partielInterdit = partiel && c.pressing?.retraitPartielAutorise === false;
  const solde = Number(c.solde);
  const montantEncaisse = solde > 0 && encaisser && !credit ? lireNombre(montantSaisi) || 0 : 0;
  const soldeApres = arrondir(solde - montantEncaisse);
  const somme = lireNombre(recu);
  const monnaie = moyen === 'ESPECES' && somme > montantEncaisse ? arrondir(somme - montantEncaisse) : 0;

  let blocage = '';
  if (!choisis.length) blocage = 'Cochez les vêtements remis au client.';
  else if (partielInterdit) blocage = 'Le retrait partiel est désactivé : tous les vêtements doivent être remis ensemble.';
  else if (montantEncaisse < 0 || montantEncaisse > solde) blocage = 'Le montant dépasse le reste à payer.';
  else if (moyen === 'ESPECES' && montantEncaisse > 0 && recu.trim() && !(somme >= montantEncaisse)) blocage = 'La somme reçue ne couvre pas le paiement.';
  else if (soldeApres > 0) {
    if (!peut('retraits.credit')) blocage = `Il reste ${montant(soldeApres)} à payer : encaissez le solde avant la remise.`;
    else if (!credit) blocage = `Il reste ${montant(soldeApres)} à payer : encaissez le solde ou autorisez une remise à crédit.`;
    else if (!motifCredit.trim()) blocage = "Indiquez le motif de l'autorisation.";
  }

  const basculer = (vid: number) => setChoisis((l) => (l.includes(vid) ? l.filter((x) => x !== vid) : [...l, vid]));

  function demanderConfirmation() {
    if (blocage || enCours || !c) return;
    const qui = retireePar.trim() || c.client.nomComplet;
    const lignes = [`${choisis.length} vêtement(s) remis à ${qui}.`];
    if (montantEncaisse > 0) lignes.push(`Encaissement : ${montant(montantEncaisse)} (${LIBELLES_MOYEN[moyen]}).`);
    if (monnaie > 0) lignes.push(`Monnaie à rendre : ${montant(monnaie)}.`);
    if (soldeApres > 0) lignes.push(`Reste dû : ${montant(soldeApres)} (crédit autorisé).`);
    Alert.alert('Confirmer la remise ?', lignes.join('\n'), [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Confirmer', onPress: confirmer },
    ]);
  }

  async function confirmer() {
    if (!c) return;
    setEnCours(true);
    try {
      const corps = {
        vetementIds: choisis,
        retireePar: retireePar.trim() || undefined,
        paiement: montantEncaisse > 0 ? {
          montant: montantEncaisse,
          moyen,
          reference: moyen !== 'ESPECES' ? reference.trim() || undefined : undefined,
          montantRecu: moyen === 'ESPECES' && somme > 0 ? somme : undefined,
        } : undefined,
        motifCredit: soldeApres > 0 ? motifCredit.trim() : undefined,
      };
      const r = await api.envoyer<{ retraitId: number }>('POST', `/commandes/${c.id}/retrait`, corps, { 'Idempotency-Key': cle.current });
      cle.current = nouvelleCle();
      message.succes(r.message || 'Vêtements remis au client');
      // retrait=1 : le détail propose « Remercier sur WhatsApp »
      router.replace(`/commande/${c.id}?retrait=1`);
    } catch (e) {
      message.erreur(messageErreur(e));
      // Solde ou vêtements changés entre-temps : on recharge
      if ((e as { statut?: number }).statut === 409) { initialise.current = null; recharger(); }
    } finally {
      setEnCours(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <EnTete titre="Remise au client" sousTitre={c.numero} retour />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <Carte>
            <Text style={textes.sousTitre}>{c.client.nomComplet}</Text>
            <Text style={textes.doux}>{c.client.telephoneMasque} · agence {c.agence.nom}</Text>
          </Carte>

          {c.statut === 'CANCELLED' ? (
            <Text style={styles.erreur}>Commande annulée : aucun retrait possible.</Text>
          ) : !prets.length ? (
            <Text style={styles.info}>
              {c.statut === 'DELIVERED'
                ? 'Tous les vêtements ont déjà été remis.'
                : 'Aucun vêtement prêt pour le moment : seuls les vêtements prêts à l’atelier peuvent être remis.'}
            </Text>
          ) : (
            <>
              {/* ------------------------------------------------ Vêtements */}
              <Section
                titre={`Vêtements (${choisis.length} / ${prets.length})`}
                droite={
                  <Touchable onPress={() => setChoisis(choisis.length === prets.length ? [] : prets.map((v) => v.id))} accessibilityRole="button">
                    <Text style={styles.lien}>{choisis.length === prets.length ? 'Tout décocher' : 'Tout cocher'}</Text>
                  </Touchable>
                }
              >
                <Carte style={{ paddingVertical: espaces.xs }}>
                  {c.vetements.map((v, i) => {
                    const ok = remettable(v);
                    const coche = choisis.includes(v.id);
                    return (
                      <Touchable
                        key={v.id}
                        onPress={ok ? () => basculer(v.id) : undefined}
                        disabled={!ok}
                        style={[styles.vetement, i > 0 && styles.bord, !ok && { opacity: 0.45 }]}
                        echelle={0.99}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: coche, disabled: !ok }}
                      >
                        <Ionicons name={coche ? 'checkbox' : 'square-outline'} size={26} color={ok ? couleurs.primaire : couleurs.texteTresDoux} />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={styles.vetementNom} numberOfLines={1}>{v.libelle}</Text>
                          <Text style={[textes.petit, textes.mono]}>{v.code}</Text>
                        </View>
                        <BadgeStatut statut={v.statut} />
                      </Touchable>
                    );
                  })}
                </Carte>
                {partiel && !partielInterdit && (
                  <Text style={styles.info}>Retrait partiel : {restants.length} vêtement(s) resteront au pressing pour un prochain retrait.</Text>
                )}
              </Section>

              {/* ------------------------------------------------ Paiement */}
              <Section titre="Paiement">
                <Carte style={{ paddingVertical: espaces.xs }}>
                  <Ligne libelle="Total" valeur={montant(c.montantTotal)} />
                  <Ligne libelle="Déjà payé" valeur={montant(c.montantPaye)} />
                  <Ligne
                    libelle="Reste à payer"
                    derniere
                    valeur={<Text style={[styles.solde, { color: solde > 0 ? couleurs.alerte : couleurs.succes }]}>{solde > 0 ? montant(solde) : 'Soldé ✓'}</Text>}
                  />
                </Carte>

                {solde > 0 && peut('caisse.encaisser') && !credit && (
                  <Carte style={{ marginTop: espaces.m }}>
                    <Case libelle="Encaisser maintenant" coche={encaisser} onPress={() => setEncaisser((x) => !x)} />
                    {encaisser && (
                      <>
                        <View style={styles.moyens}>
                          {MOYENS.map((m) => (
                            <Touchable
                              key={m}
                              onPress={() => setMoyen(m)}
                              style={[styles.moyen, moyen === m && styles.moyenActif]}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: moyen === m }}
                            >
                              <Text style={[styles.moyenTexte, moyen === m && { color: couleurs.primaire }]}>{LIBELLES_MOYEN[m]}</Text>
                            </Touchable>
                          ))}
                        </View>
                        <Champ libelle="Montant encaissé" icone="cash-outline" value={montantSaisi} onChangeText={setMontantSaisi} keyboardType="decimal-pad" />
                        {moyen === 'ESPECES' ? (
                          <Champ libelle="Somme reçue du client (facultatif)" icone="wallet-outline" value={recu} onChangeText={setRecu} keyboardType="decimal-pad" placeholder="Pour calculer la monnaie" />
                        ) : (
                          <Champ libelle="Référence de la transaction" icone="document-text-outline" value={reference} onChangeText={setReference} autoCapitalize="characters" maxLength={100} />
                        )}
                        {monnaie > 0 && <Text style={styles.monnaie}>Monnaie à rendre : {montant(monnaie)}</Text>}
                      </>
                    )}
                  </Carte>
                )}

                {soldeApres > 0 && peut('retraits.credit') && (
                  <Carte style={{ marginTop: espaces.m }}>
                    <Case libelle="Autoriser la remise à crédit" coche={credit} onPress={() => setCredit((x) => !x)} />
                    {credit && (
                      <Champ libelle="Motif de l'autorisation *" icone="create-outline" value={motifCredit} onChangeText={setMotifCredit} maxLength={300} placeholder="Ex. client fidèle, paiera demain" />
                    )}
                  </Carte>
                )}
              </Section>

              {/* ------------------------------------------------ Qui récupère */}
              <Section titre="Personne qui récupère">
                <Champ
                  libelle="Si ce n'est pas le client"
                  icone="person-outline"
                  value={retireePar}
                  onChangeText={setRetireePar}
                  maxLength={160}
                  placeholder={c.client.nomComplet}
                />
              </Section>

              {!!blocage && <Text style={styles.erreur}>{blocage}</Text>}
              <Bouton titre="Confirmer la remise" icone="bag-check-outline" onPress={demanderConfirmation} desactive={!!blocage} enCours={enCours} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Case({ libelle, coche, onPress }: { libelle: string; coche: boolean; onPress: () => void }) {
  return (
    <Touchable onPress={onPress} style={styles.case} accessibilityRole="checkbox" accessibilityState={{ checked: coche }} echelle={0.99}>
      <Ionicons name={coche ? 'checkbox' : 'square-outline'} size={24} color={couleurs.primaire} />
      <Text style={textes.corps}>{libelle}</Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  contenu: { padding: espaces.l, paddingBottom: espaces.xxl * 2, gap: espaces.m, width: '100%', maxWidth: 720, alignSelf: 'center' },
  vetement: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m },
  bord: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure },
  vetementNom: { fontSize: 16, fontWeight: '600', color: couleurs.texte },
  lien: { color: couleurs.primaire, fontWeight: '600' },
  solde: { fontSize: 17, fontWeight: '800' },
  case: { flexDirection: 'row', alignItems: 'center', gap: espaces.s, paddingVertical: espaces.s, marginBottom: espaces.s },
  moyens: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.s, marginBottom: espaces.l },
  moyen: {
    paddingVertical: espaces.s, paddingHorizontal: espaces.m, borderRadius: rayons.petit,
    borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  moyenActif: { borderColor: couleurs.primaire, backgroundColor: couleurs.primaireClair },
  moyenTexte: { fontWeight: '600', color: couleurs.texte },
  monnaie: { fontSize: 16, fontWeight: '700', color: couleurs.succes },
  info: { ...textes.doux, marginTop: espaces.s },
  erreur: { color: couleurs.danger, fontWeight: '600' },
});
