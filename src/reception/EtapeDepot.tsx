/**
 * =============================================================================
 * RÉCEPTION — ÉTAPE 3 : DÉPÔT ET PAIEMENT
 * =============================================================================
 * Agence, priorité (l'express coche le supplément « urgence »), date de
 * retrait (proposée selon les délais ; un toucher pour les 3 prochaines semaines,
 * « Autre date » ouvre le calendrier), suppléments,
 * remise avec motif, promotion et points de fidélité (forfait PREMIUM), avance (si l'utilisateur peut encaisser) avec monnaie à
 * rendre, puis le récapitulatif.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Catalogue } from '@/api/types';
import { Calendrier } from '@/components/Calendrier';
import { FeuilleBas } from '@/components/FeuilleBas';
import { Carte, Champ, Ligne as LigneMontant, Section } from '@/components/ui';
import { couleurs, espaces, rayons, textes } from '@/theme';
import { LIBELLES_MOYEN, montant } from '@/utils/format';
import { jour, libelleJour } from './calculs';

export interface Depot {
  agenceId: number | null;
  priorite: 'NORMAL' | 'EXPRESS';
  /** Jour choisi à la main (sinon : jour proposé) */
  jourRetrait: string;
  jourModifie: boolean;
  supplementIds: number[];
  remise: string;
  motifRemise: string;
  avance: string;
  moyen: string;
  reference: string;
  montantRecu: string;
}

type Montants = { sousTotal: number; supplements: { id: number; nom: string; montant: number }[]; total: number; reste: number };

/** Saisie d'un montant : chiffres seulement. */
export const versNombre = (t: string) => Number(t.replace(/\D/g, '')) || 0;

export function EtapeDepot({
  catalogue, depot, changer, agences, peutEncaisser, montants, pieces, jourPropose, jourRetrait, reductions, lignesReduction = [],
}: {
  catalogue: Catalogue;
  depot: Depot;
  changer: (modif: Partial<Depot>) => void;
  agences: { id: number; nom: string }[];
  peutEncaisser: boolean;
  montants: Montants;
  pieces: number;
  jourPropose: string;
  jourRetrait: string;
  /** Bloc promotion / points (forfait PREMIUM), affiché après la remise */
  reductions?: ReactNode;
  /** Lignes du récapitulatif : promotion, points */
  lignesReduction?: { libelle: string; montant: number }[];
}) {
  // Les 3 prochaines semaines, à partir d'aujourd'hui (fixées à l'ouverture)
  const [jours] = useState(() => Array.from({ length: 21 }, (_, i) => jour(Date.now() + i * 86_400_000)));
  const remise = versNombre(depot.remise);
  const avance = versNombre(depot.avance);
  const recu = versNombre(depot.montantRecu);
  const monnaie = recu - avance;
  const choixJours = jours.includes(jourRetrait) ? jours : [...jours, jourRetrait];
  const [calendrier, setCalendrier] = useState(false);
  const choisirJour = (j: string) => changer({ jourRetrait: j, jourModifie: j !== jourPropose });
  const supplementUrgence = catalogue.supplements.find((s) => /urgen|express/i.test(s.nom));

  function choisirPriorite(priorite: Depot['priorite']) {
    let ids = depot.supplementIds;
    // Express : le supplément « urgence » est coché automatiquement (décochable)
    if (supplementUrgence) {
      if (priorite === 'EXPRESS' && !ids.includes(supplementUrgence.id)) ids = [...ids, supplementUrgence.id];
      if (priorite === 'NORMAL') ids = ids.filter((id) => id !== supplementUrgence.id);
    }
    changer({ priorite, supplementIds: ids });
  }

  const basculer = (id: number) =>
    changer({ supplementIds: depot.supplementIds.includes(id) ? depot.supplementIds.filter((x) => x !== id) : [...depot.supplementIds, id] });

  return (
    <View>
      {agences.length > 1 && (
        <Section titre="Agence">
          <View style={styles.puces}>
            {agences.map((a) => (
              <Puce key={a.id} texte={a.nom} actif={depot.agenceId === a.id} onPress={() => changer({ agenceId: a.id })} />
            ))}
          </View>
        </Section>
      )}

      <Section titre="Priorité">
        <View style={{ flexDirection: 'row', gap: espaces.m }}>
          <Choix icone="time-outline" titre="Normale" actif={depot.priorite === 'NORMAL'} onPress={() => choisirPriorite('NORMAL')} />
          <Choix icone="flash" titre="Express" actif={depot.priorite === 'EXPRESS'} onPress={() => choisirPriorite('EXPRESS')} express />
        </View>
      </Section>

      <Section titre="Retrait prévu">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaces.s }}>
          {choixJours.map((j) => {
            const { semaine, date } = libelleJour(j);
            const actif = jourRetrait === j;
            return (
              <Pressable
                key={j}
                onPress={() => choisirJour(j)}
                style={[styles.jour, actif && styles.jourActif]}
                accessibilityRole="radio"
                accessibilityState={{ checked: actif }}
                accessibilityLabel={`${semaine} ${date}`}
              >
                <Text style={[styles.jourSemaine, actif && { color: '#FFFFFF' }]}>{semaine}</Text>
                <Text style={[styles.jourDate, actif && { color: '#FFFFFF' }]}>{date}</Text>
                {j === jourPropose && <Text style={[styles.jourPropose, actif && { color: '#FFFFFF' }]}>proposé</Text>}
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setCalendrier(true)}
            style={[styles.jour, styles.autreDate]}
            accessibilityRole="button"
            accessibilityLabel="Choisir une autre date dans le calendrier"
          >
            <Ionicons name="calendar-outline" size={22} color={couleurs.primaire} />
            <Text style={[styles.jourPropose, { fontSize: 12 }]}>Autre date</Text>
          </Pressable>
        </ScrollView>
      </Section>

      <FeuilleBas visible={calendrier} titre="Date de retrait" sousTitre={`Proposée : ${libelleJour(jourPropose).semaine} ${libelleJour(jourPropose).date}`} onFermer={() => setCalendrier(false)}>
        <Calendrier valeur={jourRetrait} min={jours[0]} onChoisir={(j) => { choisirJour(j); setCalendrier(false); }} />
      </FeuilleBas>

      {catalogue.supplements.length > 0 && (
        <Section titre="Suppléments">
          <Carte style={{ paddingVertical: espaces.xs }}>
            {catalogue.supplements.map((s, i) => {
              const coche = depot.supplementIds.includes(s.id);
              return (
                <Pressable
                  key={s.id}
                  onPress={() => basculer(s.id)}
                  style={[styles.supplement, i > 0 && styles.bord]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: coche }}
                >
                  <Ionicons name={coche ? 'checkbox' : 'square-outline'} size={24} color={coche ? couleurs.primaire : couleurs.texteTresDoux} />
                  <Text style={[textes.corps, { flex: 1 }]}>{s.nom}</Text>
                  <Text style={textes.doux}>{s.type === 'POURCENTAGE' ? `${Number(s.valeur)} %` : montant(s.valeur)}</Text>
                </Pressable>
              );
            })}
          </Carte>
        </Section>
      )}

      <Section titre="Remise">
        <View style={{ flexDirection: 'row', gap: espaces.m }}>
          <Champ libelle="Montant (F)" value={depot.remise} onChangeText={(t) => changer({ remise: t.replace(/\D/g, '') })}
            keyboardType="number-pad" placeholder="0" style={{ flex: 1, marginBottom: 0 }} />
          {remise > 0 && (
            <Champ libelle="Motif *" value={depot.motifRemise} onChangeText={(t) => changer({ motifRemise: t })}
              placeholder="Client fidèle…" maxLength={300} style={{ flex: 1.6, marginBottom: 0 }} />
          )}
        </View>
      </Section>

      {reductions}

      {/* ------------------------------------------------ Avance */}
      <Section titre="Avance">
        {peutEncaisser ? (
          <Carte>
            <View style={styles.puces}>
              {Object.entries(LIBELLES_MOYEN).map(([code, libelle]) => (
                <Puce key={code} texte={libelle} actif={depot.moyen === code}
                  onPress={() => changer({ moyen: code, ...(code !== 'ESPECES' ? { montantRecu: '' } : {}) })} />
              ))}
            </View>
            <Champ libelle="Avance reçue (F)" value={depot.avance} onChangeText={(t) => changer({ avance: t.replace(/\D/g, '') })}
              keyboardType="number-pad" placeholder="0" style={{ marginTop: espaces.m }}
              erreur={avance > montants.total ? `L’avance dépasse le total (${montant(montants.total)})` : undefined} />
            {montants.total > 0 && avance !== montants.total && (
              <Pressable onPress={() => changer({ avance: String(Math.round(montants.total)) })} style={{ marginTop: -espaces.s, marginBottom: espaces.m }}>
                <Text style={styles.lien}>Le client paie tout ({montant(montants.total)})</Text>
              </Pressable>
            )}
            {avance > 0 && depot.moyen === 'ESPECES' && (
              <>
                <Champ libelle="Montant reçu du client (facultatif)" value={depot.montantRecu}
                  onChangeText={(t) => changer({ montantRecu: t.replace(/\D/g, '') })} keyboardType="number-pad" />
                {recu > 0 && (
                  <View style={[styles.monnaie, monnaie < 0 && { backgroundColor: couleurs.dangerClair }]}>
                    <Text style={[textes.corps, { color: monnaie < 0 ? couleurs.danger : couleurs.succes, fontWeight: '700' }]}>
                      {monnaie >= 0 ? `Monnaie à rendre : ${montant(monnaie)}` : `Il manque ${montant(-monnaie)}`}
                    </Text>
                  </View>
                )}
              </>
            )}
            {avance > 0 && depot.moyen !== 'ESPECES' && (
              <Champ libelle="Référence de la transaction (conseillée)" value={depot.reference}
                onChangeText={(t) => changer({ reference: t })} maxLength={100}
                placeholder={depot.moyen === 'MOBILE_MONEY' ? 'Identifiant reçu par SMS' : ''} autoCapitalize="characters" />
            )}
          </Carte>
        ) : (
          <Text style={textes.doux}>L’encaissement se fera à la caisse.</Text>
        )}
      </Section>

      {/* ------------------------------------------------ Récapitulatif */}
      <Section titre="Récapitulatif">
        <Carte style={{ paddingVertical: espaces.xs }}>
          <LigneMontant libelle={`${pieces} pièce${pieces > 1 ? 's' : ''}`} valeur={montant(montants.sousTotal)} />
          {montants.supplements.map((s) => <LigneMontant key={s.id} libelle={s.nom} valeur={`+ ${montant(s.montant)}`} />)}
          {remise > 0 && <LigneMontant libelle="Remise" valeur={`− ${montant(remise)}`} />}
          {lignesReduction.filter((l) => l.montant > 0).map((l) => <LigneMontant key={l.libelle} libelle={l.libelle} valeur={`− ${montant(l.montant)}`} />)}
          <LigneMontant libelle="Total" valeur={<Text style={styles.total}>{montant(montants.total)}</Text>} />
          {avance > 0 && <LigneMontant libelle={`Avance · ${LIBELLES_MOYEN[depot.moyen] ?? depot.moyen}`} valeur={montant(avance)} />}
          <LigneMontant
            libelle="Reste à payer"
            derniere
            valeur={<Text style={[styles.total, { color: montants.reste > 0 ? couleurs.alerte : couleurs.succes }]}>{montant(Math.max(0, montants.reste))}</Text>}
          />
        </Carte>
      </Section>
    </View>
  );
}

function Puce({ texte, actif, onPress }: { texte: string; actif: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.puce, actif && styles.puceActive]} accessibilityRole="radio" accessibilityState={{ checked: actif }}>
      <Text style={[styles.puceTexte, actif && { color: '#FFFFFF' }]}>{texte}</Text>
    </Pressable>
  );
}

function Choix({ icone, titre, actif, onPress, express }: {
  icone: keyof typeof Ionicons.glyphMap; titre: string; actif: boolean; onPress: () => void; express?: boolean;
}) {
  const teinte = express ? couleurs.alerte : couleurs.primaire;
  return (
    <Pressable
      onPress={onPress}
      style={[styles.choix, actif && { borderColor: teinte, backgroundColor: express ? couleurs.alerteClair : couleurs.primaireClair }]}
      accessibilityRole="radio"
      accessibilityState={{ checked: actif }}
    >
      <Ionicons name={icone} size={22} color={actif ? teinte : couleurs.texteDoux} />
      <Text style={[styles.choixTexte, actif && { color: teinte }]}>{titre}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.s },
  puce: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: rayons.rond,
    borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  puceActive: { backgroundColor: couleurs.primaire, borderColor: couleurs.primaire },
  puceTexte: { fontSize: 14, fontWeight: '600', color: couleurs.texte },
  choix: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaces.s, height: 54,
    borderRadius: rayons.moyen, borderWidth: 1.5, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  choixTexte: { fontSize: 16, fontWeight: '700', color: couleurs.texte },
  jour: {
    width: 66, paddingVertical: espaces.m, alignItems: 'center', borderRadius: rayons.moyen,
    borderWidth: 1.5, borderColor: couleurs.bordure, backgroundColor: couleurs.surface,
  },
  jourActif: { backgroundColor: couleurs.primaire, borderColor: couleurs.primaire },
  jourSemaine: { fontSize: 13, color: couleurs.texteDoux, fontWeight: '600' },
  jourDate: { fontSize: 16, color: couleurs.texte, fontWeight: '800', marginTop: 2 },
  autreDate: { borderStyle: 'dashed', borderColor: couleurs.primaire, justifyContent: 'center', gap: 2, width: 80 },
  jourPropose: { fontSize: 10, color: couleurs.primaire, fontWeight: '700', marginTop: 2 },
  supplement: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m },
  bord: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure },
  lien: { color: couleurs.primaire, fontWeight: '600', textDecorationLine: 'underline' },
  monnaie: { backgroundColor: couleurs.succesClair, borderRadius: rayons.petit, padding: espaces.m, marginTop: -espaces.s },
  total: { fontSize: 17, fontWeight: '800', color: couleurs.texte },
});
