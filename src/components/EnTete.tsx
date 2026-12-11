/**
 * En-tête des écrans : bouton retour rond (si l'écran a été ouvert depuis un
 * autre), titre, sous-titre et action à droite. Respecte l'encoche du téléphone.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { couleurs, espaces, textes } from '@/theme';

export function EnTete({ titre, sousTitre, retour, droite }: {
  titre: string;
  sousTitre?: string;
  retour?: boolean;
  droite?: ReactNode;
}) {
  const marges = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[styles.entete, { paddingTop: marges.top + espaces.s }]}>
      {retour && (
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={({ pressed }) => [styles.retour, pressed && { backgroundColor: couleurs.bordure }]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={24} color={couleurs.texte} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <Text style={retour ? textes.sousTitre : textes.titre} numberOfLines={1}>{titre}</Text>
        {!!sousTitre && <Text style={[textes.doux, { marginTop: 2 }]} numberOfLines={1}>{sousTitre}</Text>}
      </View>
      {droite}
    </View>
  );
}

const styles = StyleSheet.create({
  entete: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m,
    paddingHorizontal: espaces.l, paddingBottom: espaces.m, backgroundColor: couleurs.fond,
  },
  retour: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: couleurs.surface,
    alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: couleurs.bordure,
  },
});
