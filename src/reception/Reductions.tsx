/**
 * =============================================================================
 * RÉCEPTION — PROMOTION ET POINTS DE FIDÉLITÉ (étape 3, forfait PREMIUM)
 * =============================================================================
 * - Promotions applicables, la plus avantageuse cochée d'office (une au plus) ;
 *   « Sans promotion » pour ne pas l'appliquer. Code promo : il fait apparaître
 *   la promotion qui le demande.
 * - Points de fidélité du client, cumulables avec la promotion, à partir du
 *   seuil du pressing ; « Max » utilise le plus possible.
 * Le serveur recalcule et contrôle tout à l'enregistrement.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PromotionApplicable } from '@/api/types';
import { Bouton, Carte, Champ, Section } from '@/components/ui';
import { couleurs, espaces, textes } from '@/theme';
import { montant } from '@/utils/format';
import { libelleReduction } from '@/utils/whatsapp';

export function Reductions({
  promotions, promotionId, onChoisirPromotion, code, setCode, onAppliquerCode, codeRefuse,
  fidelite, soldePoints, points, setPoints, pointsMax, valeurPoint, seuil,
}: {
  promotions: PromotionApplicable[] | null;
  promotionId: number | null;
  onChoisirPromotion: (id: number | null) => void;
  code: string;
  setCode: (t: string) => void;
  onAppliquerCode: () => void;
  codeRefuse: boolean;
  /** Programme de fidélité utilisable (activé et inclus dans le forfait) */
  fidelite: boolean;
  soldePoints: number;
  points: string;
  setPoints: (t: string) => void;
  pointsMax: number;
  valeurPoint: number;
  seuil: number;
}) {
  const n = Number(points) || 0;
  const erreurPoints = n > 0 && n < seuil ? `Les points s’utilisent à partir de ${seuil}.` : n > pointsMax ? `Au plus ${pointsMax} points pour cette commande.` : '';
  const utilisables = fidelite && soldePoints > 0 && soldePoints >= seuil && valeurPoint > 0;
  return (
    <>
      <Section titre="Promotion">
        <Carte style={{ paddingVertical: espaces.xs }}>
          {promotions === null ? (
            <Text style={[textes.doux, styles.vide]}>Recherche des promotions…</Text>
          ) : promotions.length ? (
            <>
              {promotions.map((p, i) => (
                <Option key={p.id} actif={promotionId === p.id} onPress={() => onChoisirPromotion(p.id)} bord={i > 0}
                  titre={p.nom} detail={`${libelleReduction(p)}${p.code ? ` · code ${p.code}` : ''}`} valeur={`− ${montant(p.montant)}`} />
              ))}
              <Option actif={!promotionId} onPress={() => onChoisirPromotion(null)} bord titre="Sans promotion" />
            </>
          ) : (
            <Text style={[textes.doux, styles.vide]}>Aucune promotion applicable.</Text>
          )}
        </Carte>
        <View style={styles.code}>
          <Champ libelle="Code promo" value={code} onChangeText={(t) => setCode(t.toUpperCase())} maxLength={30}
            autoCapitalize="characters" autoCorrect={false} placeholder="Ex. NOEL" style={{ flex: 1, marginBottom: 0 }}
            returnKeyType="done" onSubmitEditing={onAppliquerCode} />
          <Bouton titre="Appliquer" variante="secondaire" desactive={!code.trim()} onPress={onAppliquerCode} style={styles.appliquer} />
        </View>
        {codeRefuse && <Text style={styles.erreur}>Code inconnu ou non valable pour cette commande.</Text>}
      </Section>

      {fidelite && soldePoints > 0 && (
        <Section titre="Points de fidélité">
          {utilisables ? (
            <Carte>
              <Text style={textes.doux}>Solde : {soldePoints} points · 1 point = {montant(valeurPoint)}</Text>
              <View style={[styles.code, { marginTop: espaces.m }]}>
                <Champ libelle="Points utilisés" value={points} onChangeText={(t) => setPoints(t.replace(/\D/g, ''))}
                  keyboardType="number-pad" placeholder="0" style={{ flex: 1, marginBottom: 0 }} />
                <Bouton titre={`Max (${pointsMax})`} variante="secondaire" desactive={!pointsMax} onPress={() => setPoints(String(pointsMax))} style={styles.appliquer} />
              </View>
              {!!erreurPoints && <Text style={styles.erreur}>{erreurPoints}</Text>}
              {n > 0 && !erreurPoints && <Text style={[textes.petit, { marginTop: espaces.s }]}>Réduction : − {montant(n * valeurPoint)}</Text>}
            </Carte>
          ) : (
            <Text style={textes.doux}>{soldePoints} points : utilisables à partir de {seuil}.</Text>
          )}
        </Section>
      )}
    </>
  );
}

function Option({ actif, onPress, titre, detail, valeur, bord }: {
  actif: boolean; onPress: () => void; titre: string; detail?: string; valeur?: string; bord?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.option, bord && styles.bord]} accessibilityRole="radio" accessibilityState={{ checked: actif }}>
      <Ionicons name={actif ? 'radio-button-on' : 'radio-button-off'} size={22} color={actif ? couleurs.primaire : couleurs.texteTresDoux} />
      <View style={{ flex: 1 }}>
        <Text style={[textes.corps, !valeur && { color: couleurs.texteDoux }]}>{titre}</Text>
        {!!detail && <Text style={textes.petit}>{detail}</Text>}
      </View>
      {!!valeur && <Text style={[textes.corps, { fontWeight: '700', color: couleurs.succes }]}>{valeur}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  vide: { paddingVertical: espaces.m },
  option: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, paddingVertical: espaces.m },
  bord: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure },
  code: { flexDirection: 'row', alignItems: 'flex-end', gap: espaces.s, marginTop: espaces.m },
  appliquer: { height: 54, paddingHorizontal: espaces.l },
  erreur: { color: couleurs.danger, fontWeight: '600', marginTop: espaces.s },
});
