/**
 * =============================================================================
 * COMPOSANTS D'INTERFACE COMMUNS
 * =============================================================================
 * Bouton, Carte, Badge, Champ, Chargement, EtatVide, Ligne, Section, Avatar.
 * Tous les éléments touchables réagissent à l'appui (léger enfoncement), pour
 * une sensation douce et un retour immédiat.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, Animated, Pressable, StyleSheet, Text, TextInput, View,
  type PressableProps, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle,
} from 'react-native';
import { couleurs, espaces, ombre, rayons, teinteStatut, textes } from '@/theme';
import { libelleStatut } from '@/utils/format';

export type NomIcone = ComponentProps<typeof Ionicons>['name'];

// ------------------------------------------------------------------ Appui doux
const PressableAnime = Animated.createAnimatedComponent(Pressable);

/**
 * Zone touchable qui s'enfonce légèrement à l'appui.
 * Le style (largeur en %, flex: 1…) s'applique à la zone d'appui elle-même :
 * placé sur une vue intérieure, il serait calculé par rapport à une zone sans
 * taille, et les tuiles ou boutons côte à côte seraient écrasés.
 */
export function Touchable({
  style, children, echelle = 0.97, ...reste
}: PressableProps & { style?: StyleProp<ViewStyle>; children: ReactNode; echelle?: number }) {
  const [valeur] = useState(() => new Animated.Value(1));
  const animer = (vers: number) =>
    Animated.spring(valeur, { toValue: vers, useNativeDriver: true, speed: 40, bounciness: 4 }).start();
  return (
    <PressableAnime
      {...reste}
      onPressIn={(e) => { animer(echelle); reste.onPressIn?.(e); }}
      onPressOut={(e) => { animer(1); reste.onPressOut?.(e); }}
      style={[style, { transform: [{ scale: valeur }] }]}
    >
      {children}
    </PressableAnime>
  );
}

// ------------------------------------------------------------------ Bouton
type Variante = 'primaire' | 'secondaire' | 'succes' | 'danger' | 'fantome' | 'clair' | 'surSombre';

const VARIANTES: Record<Variante, { fond: string; texte: string; bordure?: string }> = {
  primaire: { fond: couleurs.primaire, texte: '#FFFFFF' },
  succes: { fond: couleurs.succes, texte: '#FFFFFF' },
  danger: { fond: couleurs.danger, texte: '#FFFFFF' },
  secondaire: { fond: couleurs.surface, texte: couleurs.texte, bordure: couleurs.bordure },
  clair: { fond: couleurs.primaireClair, texte: couleurs.primaire },
  fantome: { fond: 'transparent', texte: couleurs.primaire },
  /** Sur fond sombre (scanner) */
  surSombre: { fond: 'transparent', texte: '#FFFFFF' },
};

export function Bouton({
  titre, onPress, variante = 'primaire', icone, enCours, desactive, petit, style,
}: {
  titre: string;
  onPress?: () => void;
  variante?: Variante;
  icone?: NomIcone;
  enCours?: boolean;
  desactive?: boolean;
  petit?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const v = VARIANTES[variante];
  const inactif = desactive || enCours;
  return (
    <Touchable
      onPress={onPress}
      disabled={inactif}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactif, busy: !!enCours }}
      style={[
        styles.bouton,
        petit && styles.boutonPetit,
        { backgroundColor: v.fond, borderColor: v.bordure ?? v.fond, opacity: desactive ? 0.5 : 1 },
        style,
      ]}
    >
      {enCours ? (
        <ActivityIndicator color={v.texte} />
      ) : (
        <>
          {icone && <Ionicons name={icone} size={petit ? 18 : 20} color={v.texte} />}
          <Text style={[styles.boutonTexte, petit && { fontSize: 15 }, { color: v.texte }]} numberOfLines={1}>
            {titre}
          </Text>
        </>
      )}
    </Touchable>
  );
}

// ------------------------------------------------------------------ Carte
export function Carte({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Touchable onPress={onPress} style={[styles.carte, style]} accessibilityRole="button">
        {children}
      </Touchable>
    );
  }
  return <View style={[styles.carte, style]}>{children}</View>;
}

// ------------------------------------------------------------------ Badges
export function BadgeStatut({ statut, grand }: { statut: string; grand?: boolean }) {
  const t = teinteStatut(statut);
  return (
    <View style={[styles.badge, grand && styles.badgeGrand, { backgroundColor: t.fond }]}>
      <View style={[styles.pastille, { backgroundColor: t.texte }]} />
      <Text style={[styles.badgeTexte, grand && { fontSize: 15 }, { color: t.texte }]}>{libelleStatut(statut)}</Text>
    </View>
  );
}

export function Etiquette({ texte, couleur = couleurs.alerte, fond = couleurs.alerteClair, icone }: {
  texte: string; couleur?: string; fond?: string; icone?: NomIcone;
}) {
  return (
    <View style={[styles.badge, { backgroundColor: fond }]}>
      {icone && <Ionicons name={icone} size={13} color={couleur} />}
      <Text style={[styles.badgeTexte, { color: couleur }]}>{texte}</Text>
    </View>
  );
}

// ------------------------------------------------------------------ Champ de saisie
export function Champ({
  libelle, icone, motDePasse, erreur, style, ref, ...reste
}: TextInputProps & {
  libelle: string; icone?: NomIcone; motDePasse?: boolean; erreur?: string; style?: StyleProp<ViewStyle>; ref?: Ref<TextInputInstance>;
}) {
  const [focus, setFocus] = useState(false);
  const [visible, setVisible] = useState(false);
  return (
    <View style={[{ marginBottom: espaces.l }, style]}>
      <Text style={styles.libelle}>{libelle}</Text>
      <View style={[styles.champ, focus && styles.champFocus, !!erreur && { borderColor: couleurs.danger }]}>
        {icone && <Ionicons name={icone} size={20} color={focus ? couleurs.primaire : couleurs.texteTresDoux} />}
        <TextInput
          {...reste}
          ref={ref}
          style={styles.saisie}
          placeholderTextColor={couleurs.texteTresDoux}
          secureTextEntry={motDePasse && !visible}
          onFocus={(e) => { setFocus(true); reste.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); reste.onBlur?.(e); }}
          accessibilityLabel={libelle}
        />
        {motDePasse && (
          <Pressable
            onPress={() => setVisible((x) => !x)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          >
            <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={couleurs.texteDoux} />
          </Pressable>
        )}
      </View>
      {!!erreur && <Text style={styles.erreurChamp}>{erreur}</Text>}
    </View>
  );
}

// ------------------------------------------------------------------ États
export function Chargement({ texte = 'Chargement…' }: { texte?: string }) {
  return (
    <View style={styles.centre}>
      <ActivityIndicator size="large" color={couleurs.primaire} />
      <Text style={[textes.doux, { marginTop: espaces.m }]}>{texte}</Text>
    </View>
  );
}

export function EtatVide({
  icone = 'file-tray-outline', titre, texte, action,
}: { icone?: NomIcone; titre: string; texte?: string; action?: ReactNode }) {
  return (
    <View style={styles.vide}>
      <View style={styles.videIcone}>
        <Ionicons name={icone} size={34} color={couleurs.primaire} />
      </View>
      <Text style={[textes.sousTitre, { textAlign: 'center' }]}>{titre}</Text>
      {!!texte && <Text style={[textes.doux, { textAlign: 'center', marginTop: espaces.xs }]}>{texte}</Text>}
      {action && <View style={{ marginTop: espaces.l, alignSelf: 'stretch' }}>{action}</View>}
    </View>
  );
}

export function MessageErreur({ texte, onReessayer }: { texte: string; onReessayer?: () => void }) {
  return (
    <EtatVide
      icone="cloud-offline-outline"
      titre="Impossible de charger"
      texte={texte}
      action={onReessayer ? <Bouton titre="Réessayer" icone="refresh" variante="clair" onPress={onReessayer} /> : undefined}
    />
  );
}

// ------------------------------------------------------------------ Mise en page
export function Section({ titre, droite, children, style }: {
  titre: string; droite?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginTop: espaces.xl }, style]}>
      <View style={styles.sectionEntete}>
        <Text style={styles.sectionTitre}>{titre}</Text>
        {droite}
      </View>
      {children}
    </View>
  );
}

/** Ligne « libellé ……… valeur » dans une carte. */
export function Ligne({ libelle, valeur, fort, derniere }: { libelle: string; valeur: ReactNode; fort?: boolean; derniere?: boolean }) {
  return (
    <View style={[styles.ligne, !derniere && styles.ligneSeparee]}>
      <Text style={textes.doux}>{libelle}</Text>
      {typeof valeur === 'string' || typeof valeur === 'number' ? (
        <Text style={[textes.corps, { fontWeight: fort ? '700' : '500', flexShrink: 1, textAlign: 'right' }]}>{valeur}</Text>
      ) : (
        valeur
      )}
    </View>
  );
}

export function Avatar({ texte, taille = 44, clair }: { texte: string; taille?: number; clair?: boolean }) {
  return (
    <View
      style={{
        width: taille, height: taille, borderRadius: taille / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: clair ? 'rgba(255,255,255,0.2)' : couleurs.primaireClair,
      }}
    >
      <Text style={{ color: clair ? '#FFFFFF' : couleurs.primaire, fontWeight: '700', fontSize: taille * 0.38 }}>{texte}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  bouton: {
    minHeight: 54, borderRadius: rayons.moyen, paddingHorizontal: espaces.xl, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaces.s,
  },
  boutonPetit: { minHeight: 42, paddingHorizontal: espaces.l, borderRadius: rayons.petit + 2 },
  boutonTexte: { fontSize: 17, fontWeight: '600' },

  carte: {
    backgroundColor: couleurs.surface, borderRadius: rayons.grand - 4, padding: espaces.l,
    borderWidth: StyleSheet.hairlineWidth, borderColor: couleurs.bordure, ...ombre,
  },

  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: rayons.rond,
  },
  badgeGrand: { paddingHorizontal: 14, paddingVertical: 7 },
  badgeTexte: { fontSize: 13, fontWeight: '600' },
  pastille: { width: 7, height: 7, borderRadius: 4 },

  libelle: { fontSize: 14, fontWeight: '600', color: couleurs.texte, marginBottom: 6 },
  champ: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.s, minHeight: 54, paddingHorizontal: espaces.l,
    backgroundColor: couleurs.fond, borderRadius: rayons.moyen, borderWidth: 1.5, borderColor: 'transparent',
  },
  champFocus: { borderColor: couleurs.primaire, backgroundColor: couleurs.surface },
  saisie: { flex: 1, fontSize: 17, color: couleurs.texte, paddingVertical: 12, outlineStyle: 'none' } as never,
  erreurChamp: { color: couleurs.danger, fontSize: 13, marginTop: 4 },

  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: espaces.xl },
  vide: { alignItems: 'center', paddingVertical: espaces.xxl, paddingHorizontal: espaces.xl },
  videIcone: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: couleurs.primaireClair,
    alignItems: 'center', justifyContent: 'center', marginBottom: espaces.l,
  },

  sectionEntete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: espaces.m },
  sectionTitre: { fontSize: 13, fontWeight: '700', color: couleurs.texteDoux, textTransform: 'uppercase', letterSpacing: 0.8 },

  ligne: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espaces.l, paddingVertical: 11 },
  ligneSeparee: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: couleurs.bordure },
});
