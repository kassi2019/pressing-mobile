/**
 * =============================================================================
 * SESSION DE L'UTILISATEUR
 * =============================================================================
 *     const { utilisateur, peut, connecter, deconnecter } = useSession();
 *     if (peut('production.modifier')) …
 *     if (circuitSimple) …   // pressing en circuit SIMPLE : dépôt → retrait, sans atelier
 *     if (voitMenu('atelier')) …  // menus affectés par le gérant (web : Utilisateurs)
 *
 * Au démarrage : si un jeton de renouvellement est enregistré, la session est
 * rouverte sans redemander le mot de passe (7 jours, comme sur le web).
 * Sans réseau au démarrage, on ne déconnecte pas : un bouton « Réessayer »
 * est proposé.
 *
 * Le profil (droits, agences, circuit du pressing) est relu quand
 * l'application revient au premier plan : un changement fait sur le web
 * (ex. circuit SIMPLE / COMPLET) s'applique sans redémarrer.
 * =============================================================================
 */
import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  api, brancherSession, chargerAdresseServeur, ErreurApi, jetonEnregistre, memoriserJetons, messageErreur, noterMotifDeconnexion, renouveler,
} from '@/api/client';
import type { Utilisateur } from '@/api/types';
import { CLES, ecrire } from './stockage';

type Etat = 'demarrage' | 'hors-ligne' | 'pret';

interface ValeurSession {
  etat: Etat;
  erreurDemarrage: string;
  utilisateur: Utilisateur | null;
  peut: (code: string) => boolean;
  /**
   * Menu visible ? Si le gérant a choisi les menus de l'utilisateur (écran
   * Utilisateurs du web), seuls ceux-là s'affichent ; sinon tout ce que les
   * droits permettent. Codes : 'tableau-de-bord', 'reception', 'commandes',
   * 'atelier', 'scanner', 'retraits'… (config/menu.js du web).
   */
  voitMenu: (code: string) => boolean;
  /** Met à jour le profil affiché (réponse de l'API après une modification) */
  majUtilisateur: (u: Utilisateur) => void;
  /** Pressing en circuit SIMPLE (dépôt → retrait) : pas d'atelier */
  circuitSimple: boolean;
  /** Imprimante des reçus du pressing réglée sur A4 (choix de l'administrateur) */
  imprimanteA4: boolean;
  connecter: (matricule: string, motDePasse: string) => Promise<void>;
  deconnecter: () => Promise<void>;
  actualiser: () => Promise<void>;
  reessayer: () => Promise<void>;
}

const Contexte = createContext<ValeurSession | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<Etat>('demarrage');
  const [erreurDemarrage, setErreurDemarrage] = useState('');
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(null);
  const demarre = useRef(false);

  useEffect(() => {
    brancherSession({
      renouvelee: (s) => setUtilisateur(s.utilisateur),
      perdue: () => setUtilisateur(null),
    });
  }, []);

  const ouvrir = useCallback(async () => {
    setEtat('demarrage');
    setErreurDemarrage('');
    await chargerAdresseServeur();
    if (!(await jetonEnregistre())) {
      setEtat('pret');
      return;
    }
    try {
      await renouveler(); // met à jour l'utilisateur via « renouvelee »
      setEtat('pret');
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 0) {
        setErreurDemarrage(messageErreur(e));
        setEtat('hors-ligne');
        return;
      }
      await memoriserJetons(null, null);
      noterMotifDeconnexion(e); // ex. période d'essai terminée : message sur l'écran de connexion
      setUtilisateur(null);
      setEtat('pret');
    }
  }, []);

  // Une seule ouverture (le mode développement monte parfois deux fois les composants)
  useEffect(() => {
    if (demarre.current) return;
    demarre.current = true;
    ouvrir();
  }, [ouvrir]);

  const connecter = useCallback(async (matricule: string, motDePasse: string) => {
    const session = await api.connexion(matricule.trim().toUpperCase(), motDePasse);
    await memoriserJetons(session.jetonAcces, session.jetonRenouvellement);
    if (!session.utilisateur.pressing) {
      // Administrateur de la plateforme : l'application mobile sert au personnel d'un pressing
      try {
        await api.post('/auth/deconnexion', { jetonRenouvellement: session.jetonRenouvellement });
      } catch {
        // sans importance : le jeton expirera
      }
      await memoriserJetons(null, null);
      throw new ErreurApi("L'application mobile est réservée au personnel des pressings. Utilisez l'application web.", 403);
    }
    await ecrire(CLES.dernierMatricule, session.utilisateur.matricule);
    setUtilisateur(session.utilisateur);
  }, []);

  // Retour au premier plan : profil relu (droits, circuit du pressing)
  const connecte = !!utilisateur;
  useEffect(() => {
    if (!connecte) return;
    const abonnement = AppState.addEventListener('change', (etatApp) => {
      if (etatApp !== 'active') return;
      api.get<Utilisateur>('/auth/moi').then(setUtilisateur).catch(() => {
        // hors ligne : on garde le profil connu
      });
    });
    return () => abonnement.remove();
  }, [connecte]);

  const deconnecter = useCallback(async () => {
    const jeton = await jetonEnregistre();
    try {
      await api.post('/auth/deconnexion', { jetonRenouvellement: jeton ?? undefined });
    } catch {
      // Même sans réseau, on ferme la session sur le téléphone
    }
    await memoriserJetons(null, null);
    setUtilisateur(null);
  }, []);

  const actualiser = useCallback(async () => {
    setUtilisateur(await api.get<Utilisateur>('/auth/moi'));
  }, []);

  const valeur = useMemo<ValeurSession>(
    () => ({
      etat,
      erreurDemarrage,
      utilisateur,
      peut: (code) => !!utilisateur?.permissions.includes(code),
      voitMenu: (code) => !Array.isArray(utilisateur?.menus) || utilisateur.menus.includes(code),
      majUtilisateur: setUtilisateur,
      circuitSimple: utilisateur?.pressing?.modeCircuit === 'SIMPLE',
      imprimanteA4: utilisateur?.pressing?.typeImprimante === 'A4',
      connecter,
      deconnecter,
      actualiser,
      reessayer: ouvrir,
    }),
    [etat, erreurDemarrage, utilisateur, connecter, deconnecter, actualiser, ouvrir],
  );

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useSession() {
  const v = useContext(Contexte);
  if (!v) throw new Error('useSession doit être utilisé dans <SessionProvider>');
  return v;
}
