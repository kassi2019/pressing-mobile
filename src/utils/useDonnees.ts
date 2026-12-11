/**
 * =============================================================================
 * CHARGEMENT DES DONNÉES D'UN ÉCRAN
 * =============================================================================
 *     const { donnees, erreur, chargement, actualisation, actualiser, remplacer } =
 *       useDonnees(() => api.get<Atelier>('/atelier'), [filtre]);
 *
 * - charge à l'ouverture et à chaque retour sur l'écran (données à jour quand
 *   on revient d'une fiche) ;
 * - « actualiser » sert au geste « tirer vers le bas » ;
 * - les données déjà affichées restent visibles pendant un rechargement
 *   (pas de clignotement).
 * =============================================================================
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DependencyList } from 'react';
import { messageErreur } from '@/api/client';

export function useDonnees<T>(charger: () => Promise<T>, dependances: DependencyList = []) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(true);
  const [actualisation, setActualisation] = useState(false);
  const fonction = useRef(charger);
  useLayoutEffect(() => {
    fonction.current = charger;
  });
  const numero = useRef(0);

  /** Les données affichées restent visibles jusqu'à la réponse (pas de clignotement). */
  const lancer = useCallback(async () => {
    const n = ++numero.current;
    try {
      const resultat = await fonction.current();
      if (n !== numero.current) return; // une réponse plus récente est déjà arrivée
      setDonnees(resultat);
      setErreur('');
    } catch (e) {
      if (n !== numero.current) return;
      setErreur(messageErreur(e));
    } finally {
      if (n === numero.current) {
        setChargement(false);
        setActualisation(false);
      }
    }
  }, []);

  // Premier chargement et changement de filtre
  useEffect(() => {
    lancer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependances);

  // Retour sur l'écran : rechargement discret
  const premierFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (premierFocus.current) {
        premierFocus.current = false;
        return;
      }
      lancer();
    }, [lancer]),
  );

  return {
    donnees,
    erreur,
    chargement: chargement && donnees === null,
    actualisation,
    actualiser: () => {
      setActualisation(true);
      lancer();
    },
    recharger: () => lancer(),
    remplacer: setDonnees,
  };
}
