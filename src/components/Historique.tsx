/**
 * Frise chronologique des événements de production (RG-011) : qui, quand,
 * quelle étape, par scan ou à la main, et le commentaire éventuel.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { EvenementProduction } from '@/api/types';
import { couleurs, espaces, teinteStatut, textes } from '@/theme';
import { dateHeure, libelleStatut, nomPersonne } from '@/utils/format';
import { Carte, EtatVide } from './ui';

const LIMITE = 8;

export function Historique({ evenements, avecCode }: { evenements: EvenementProduction[]; avecCode?: boolean }) {
  const [tout, setTout] = useState(false);
  if (!evenements.length) {
    return <Carte><EtatVide icone="time-outline" titre="Aucun événement" texte="Les scans et changements d’étape apparaîtront ici." /></Carte>;
  }
  const visibles = tout ? evenements : evenements.slice(0, LIMITE);
  return (
    <Carte>
      {visibles.map((e, i) => {
        const simpleScan = e.ancienStatut === e.nouveauStatut;
        const t = teinteStatut(e.nouveauStatut);
        const derniere = i === visibles.length - 1;
        return (
          <View key={e.id} style={styles.evenement}>
            <View style={styles.colonne}>
              <View style={[styles.point, { backgroundColor: simpleScan ? couleurs.fond : t.fond, borderColor: simpleScan ? couleurs.bordure : t.texte }]}>
                <Ionicons
                  name={simpleScan ? 'scan-outline' : e.nouveauStatut === 'ON_HOLD' ? 'hand-left' : 'checkmark'}
                  size={12}
                  color={simpleScan ? couleurs.texteDoux : t.texte}
                />
              </View>
              {!derniere && <View style={styles.trait} />}
            </View>
            <View style={[styles.corps, !derniere && { paddingBottom: espaces.l }]}>
              <Text style={styles.titre}>
                {avecCode && e.vetement ? <Text style={textes.mono}>{e.vetement.code} · </Text> : null}
                {simpleScan ? 'Scanné' : libelleStatut(e.nouveauStatut)}
                {!simpleScan && e.ancienStatut ? <Text style={textes.doux}>  (depuis {libelleStatut(e.ancienStatut).toLowerCase()})</Text> : null}
              </Text>
              <Text style={textes.petit}>
                {dateHeure(e.survenuLe)} · {nomPersonne(e.utilisateur) || 'Système'}
                {e.source === 'SCAN' && !simpleScan ? ' · par scan' : ''}
              </Text>
              {!!e.commentaire && !simpleScan && <Text style={styles.commentaire}>{e.commentaire}</Text>}
            </View>
          </View>
        );
      })}
      {evenements.length > LIMITE && (
        <Pressable onPress={() => setTout((x) => !x)} style={styles.plus} accessibilityRole="button">
          <Text style={styles.plusTexte}>{tout ? 'Afficher moins' : `Voir les ${evenements.length - LIMITE} plus anciens`}</Text>
        </Pressable>
      )}
    </Carte>
  );
}

const styles = StyleSheet.create({
  evenement: { flexDirection: 'row', gap: espaces.m },
  colonne: { alignItems: 'center', width: 24 },
  point: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  trait: { flex: 1, width: 2, backgroundColor: couleurs.bordure, marginVertical: 2 },
  corps: { flex: 1, gap: 2 },
  titre: { fontSize: 15, fontWeight: '600', color: couleurs.texte },
  commentaire: {
    fontSize: 14, color: couleurs.texte, backgroundColor: couleurs.fond, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 6, marginTop: 4, alignSelf: 'flex-start',
  },
  plus: { alignSelf: 'center', paddingTop: espaces.m },
  plusTexte: { color: couleurs.primaire, fontWeight: '600', fontSize: 15 },
});
