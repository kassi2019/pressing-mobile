/**
 * =============================================================================
 * FEUILLE QUI MONTE DU BAS DE L'ÉCRAN (saisie courte : motif, commentaire…)
 * =============================================================================
 *     <FeuilleBas visible={ouvert} titre="Bloquer le vêtement" onFermer={…}>
 *       …champs et boutons…
 *     </FeuilleBas>
 * Le fond s'assombrit en fondu. Toucher le fond NE ferme PAS la feuille (évite
 * de perdre une saisie) : fermeture par la croix ou le bouton retour d'Android.
 * Le clavier ne cache pas les champs (KeyboardAvoidingView).
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated, Dimensions, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { couleurs, espaces, rayons, textes } from '@/theme';

export function FeuilleBas({ visible, titre, sousTitre, onFermer, children }: {
  visible: boolean;
  titre: string;
  sousTitre?: string;
  onFermer: () => void;
  children: ReactNode;
}) {
  const marges = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));
  // La fenêtre reste montée pendant l'animation de fermeture
  const [monte, setMonte] = useState(visible);
  if (visible && !monte) setMonte(true);

  useEffect(() => {
    if (visible) {
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 3 }).start();
    } else {
      Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMonte(false));
    }
  }, [visible, anim]);

  const hauteur = Dimensions.get('window').height;

  return (
    <Modal visible={monte} transparent animationType="none" onRequestClose={onFermer} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.voile, { opacity: anim }]}>
        {/* Bloque les touchers derrière la feuille, sans la fermer */}
        <Pressable style={StyleSheet.absoluteFill} accessible={false} />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.bas} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.feuille,
            { paddingBottom: marges.bottom + espaces.l },
            { transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [hauteur * 0.6, 0] }) }] },
          ]}
        >
          <View style={styles.poignee} />
          <View style={styles.entete}>
            <View style={{ flex: 1 }}>
              <Text style={textes.sousTitre}>{titre}</Text>
              {!!sousTitre && <Text style={[textes.doux, { marginTop: 2 }]}>{sousTitre}</Text>}
            </View>
            <Pressable onPress={onFermer} hitSlop={12} style={styles.fermer} accessibilityRole="button" accessibilityLabel="Fermer">
              <Ionicons name="close" size={22} color={couleurs.texteDoux} />
            </Pressable>
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  voile: { backgroundColor: 'rgba(15,23,42,0.45)' },
  bas: { flex: 1, justifyContent: 'flex-end' },
  feuille: {
    backgroundColor: couleurs.surface, borderTopLeftRadius: rayons.grand + 4, borderTopRightRadius: rayons.grand + 4,
    paddingHorizontal: espaces.xl, paddingTop: espaces.s, maxHeight: '88%', width: '100%', maxWidth: 640, alignSelf: 'center',
  },
  poignee: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: couleurs.bordure, marginBottom: espaces.m },
  entete: { flexDirection: 'row', alignItems: 'flex-start', gap: espaces.m, marginBottom: espaces.l },
  fermer: { width: 36, height: 36, borderRadius: 18, backgroundColor: couleurs.fond, alignItems: 'center', justifyContent: 'center' },
});
