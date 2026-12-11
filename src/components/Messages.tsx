/**
 * =============================================================================
 * MESSAGES (« toasts ») EN HAUT DE L'ÉCRAN
 * =============================================================================
 *     const message = useMessages();
 *     message.succes('CHE-0012 : statut mis à jour');
 *     message.erreur('Accès refusé');
 *
 * Mêmes couleurs et même logique que l'application web : texte blanc de 16 px
 * sur fond foncé, disparition automatique (succès 3,5 s, erreur 6 s), un
 * toucher ferme le message. Un seul message à la fois : le suivant attend.
 * Retour haptique (vibration légère) adapté au type de message.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { espaces, rayons } from '@/theme';
import type { NomIcone } from './ui';

type Type = 'succes' | 'erreur' | 'info' | 'avertissement';

const APPARENCE: Record<Type, { fond: string; icone: NomIcone; duree: number }> = {
  succes: { fond: '#15803D', icone: 'checkmark-circle', duree: 3500 },
  erreur: { fond: '#B91C1C', icone: 'alert-circle', duree: 6000 },
  info: { fond: '#0B5C8A', icone: 'information-circle', duree: 4000 },
  avertissement: { fond: '#B45309', icone: 'warning', duree: 5000 },
};

interface Message { id: number; type: Type; texte: string }

type Notifier = Record<Type, (texte: string) => void>;
const Contexte = createContext<Notifier | null>(null);

function vibrer(type: Type) {
  if (Platform.OS === 'web') return;
  const t = {
    succes: Haptics.NotificationFeedbackType.Success,
    erreur: Haptics.NotificationFeedbackType.Error,
    avertissement: Haptics.NotificationFeedbackType.Warning,
    info: null,
  }[type];
  if (t) Haptics.notificationAsync(t).catch(() => {});
}

export function MessagesProvider({ children }: { children: ReactNode }) {
  const [file, setFile] = useState<Message[]>([]);
  const compteur = useRef(0);
  const dernier = useRef({ texte: '', moment: 0 });

  const ajouter = useCallback((type: Type, texte: string) => {
    if (!texte) return;
    // Même message répété dans la seconde (double appui) : une seule fois
    const maintenant = Date.now();
    if (texte === dernier.current.texte && maintenant - dernier.current.moment < 1000) return;
    dernier.current = { texte, moment: maintenant };
    vibrer(type);
    setFile((f) => [...f, { id: ++compteur.current, type, texte }]);
  }, []);

  const valeur = useMemo<Notifier>(
    () => ({
      succes: (t) => ajouter('succes', t),
      erreur: (t) => ajouter('erreur', t),
      info: (t) => ajouter('info', t),
      avertissement: (t) => ajouter('avertissement', t),
    }),
    [ajouter],
  );

  const retirer = useCallback((id: number) => setFile((f) => f.filter((m) => m.id !== id)), []);

  return (
    <Contexte.Provider value={valeur}>
      {children}
      {file[0] && <Toast key={file[0].id} message={file[0]} onFin={() => retirer(file[0].id)} />}
    </Contexte.Provider>
  );
}

function Toast({ message, onFin }: { message: Message; onFin: () => void }) {
  const marges = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));
  const a = APPARENCE[message.type];
  const ferme = useRef(false);

  const fermer = useCallback(() => {
    if (ferme.current) return;
    ferme.current = true;
    Animated.timing(anim, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => onFin());
  }, [anim, onFin]);

  useEffect(() => {
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 6 }).start();
    const minuteur = setTimeout(fermer, a.duree);
    return () => clearTimeout(minuteur);
  }, [anim, fermer, a.duree]);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.conteneur,
        { top: marges.top + espaces.s },
        {
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }],
        },
      ]}
    >
      <Pressable
        onPress={fermer}
        style={[styles.toast, { backgroundColor: a.fond }]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityHint="Toucher pour fermer"
      >
        <Ionicons name={a.icone} size={24} color="#FFFFFF" />
        <Text style={styles.texte}>{message.texte}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function useMessages() {
  const v = useContext(Contexte);
  if (!v) throw new Error('useMessages doit être utilisé dans <MessagesProvider>');
  return v;
}

const styles = StyleSheet.create({
  conteneur: { position: 'absolute', left: espaces.l, right: espaces.l, alignItems: 'center', zIndex: 1000, elevation: 1000 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.m, width: '100%', maxWidth: 480,
    paddingVertical: 14, paddingHorizontal: espaces.l, borderRadius: rayons.moyen,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  texte: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', flex: 1, lineHeight: 21 },
});
