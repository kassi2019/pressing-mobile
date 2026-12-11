/**
 * =============================================================================
 * CALENDRIER : choix d'un jour, mois par mois
 * =============================================================================
 *     <Calendrier valeur="2026-12-24" min="2026-12-11" onChoisir={(j) => …} />
 * Jours au format « AAAA-MM-JJ » (heure d'Abidjan = UTC). Semaine du lundi au
 * dimanche ; les jours avant « min » ne sont pas sélectionnables.
 * Écrit sans bibliothèque native : il fonctionne partout, y compris Expo Go.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { couleurs, espaces, rayons } from '@/theme';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const ENTETES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
/** Navigation possible jusqu'à 12 mois après le mois de « min » */
const MOIS_MAX = 12;

const deuxChiffres = (n: number) => String(n).padStart(2, '0');
const versJour = (annee: number, mois: number, jour: number) => `${annee}-${deuxChiffres(mois + 1)}-${deuxChiffres(jour)}`;

export function Calendrier({ valeur, min, onChoisir }: { valeur: string; min: string; onChoisir: (jour: string) => void }) {
  const depart = valeur >= min ? valeur : min;
  const [affiche, setAffiche] = useState({ annee: Number(depart.slice(0, 4)), mois: Number(depart.slice(5, 7)) - 1 });
  const minAnnee = Number(min.slice(0, 4));
  const minMois = Number(min.slice(5, 7)) - 1;
  const ecart = (affiche.annee - minAnnee) * 12 + (affiche.mois - minMois);

  function decaler(n: number) {
    setAffiche(({ annee, mois }) => {
      const total = annee * 12 + mois + n;
      return { annee: Math.floor(total / 12), mois: total % 12 };
    });
  }

  // Cases du mois : décalage pour commencer un lundi, puis les jours
  const premier = new Date(Date.UTC(affiche.annee, affiche.mois, 1)).getUTCDay(); // 0 = dimanche
  const vides = (premier + 6) % 7;
  const nbJours = new Date(Date.UTC(affiche.annee, affiche.mois + 1, 0)).getUTCDate();
  const cases: (number | null)[] = [...Array(vides).fill(null), ...Array.from({ length: nbJours }, (_, i) => i + 1)];
  while (cases.length % 7) cases.push(null);

  return (
    <View>
      <View style={styles.entete}>
        <Fleche icone="chevron-back" libelle="Mois précédent" desactive={ecart <= 0} onPress={() => decaler(-1)} />
        <Text style={styles.mois}>{MOIS[affiche.mois]} {affiche.annee}</Text>
        <Fleche icone="chevron-forward" libelle="Mois suivant" desactive={ecart >= MOIS_MAX} onPress={() => decaler(1)} />
      </View>
      <View style={styles.grille}>
        {ENTETES.map((e, i) => <Text key={i} style={styles.jourSemaine}>{e}</Text>)}
        {cases.map((j, i) => {
          if (j === null) return <View key={`v${i}`} style={styles.case} />;
          const jour = versJour(affiche.annee, affiche.mois, j);
          const passe = jour < min;
          const choisi = jour === valeur;
          return (
            <Pressable
              key={jour}
              disabled={passe}
              onPress={() => onChoisir(jour)}
              style={styles.case}
              accessibilityRole="button"
              accessibilityLabel={`${j} ${MOIS[affiche.mois]}`}
              accessibilityState={{ selected: choisi, disabled: passe }}
            >
              <View style={[styles.rond, choisi && styles.rondChoisi, jour === min && !choisi && styles.rondAujourdhui]}>
                <Text style={[styles.numero, passe && { color: couleurs.texteTresDoux }, choisi && { color: '#FFFFFF', fontWeight: '800' }]}>{j}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Fleche({ icone, libelle, desactive, onPress }: {
  icone: 'chevron-back' | 'chevron-forward'; libelle: string; desactive: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      hitSlop={8}
      style={({ pressed }) => [styles.fleche, pressed && { backgroundColor: couleurs.primaireClair }, desactive && { opacity: 0.3 }]}
      accessibilityRole="button"
      accessibilityLabel={libelle}
    >
      <Ionicons name={icone} size={22} color={couleurs.primaire} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: espaces.m },
  mois: { fontSize: 17, fontWeight: '700', color: couleurs.texte, textTransform: 'capitalize' },
  fleche: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: couleurs.fond },
  grille: { flexDirection: 'row', flexWrap: 'wrap' },
  jourSemaine: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 13, fontWeight: '700', color: couleurs.texteDoux, marginBottom: espaces.s },
  case: { width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' },
  rond: { width: 40, height: 40, borderRadius: rayons.rond, alignItems: 'center', justifyContent: 'center' },
  rondChoisi: { backgroundColor: couleurs.primaire },
  rondAujourdhui: { borderWidth: 1.5, borderColor: couleurs.primaire },
  numero: { fontSize: 16, color: couleurs.texte, fontWeight: '500' },
});
