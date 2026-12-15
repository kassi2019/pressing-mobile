/**
 * =============================================================================
 * CLIENT HTTP : communication avec l'API PRESSING SMART CI
 * =============================================================================
 * L'API répond toujours { success, data, message } (cahier §11.1).
 *     const vetement = await api.get<Vetement>('/vetements/12')     → data
 *     const { data, message } = await api.envoyer('POST', '/…', corps)
 *
 * Comportements automatiques :
 *   1. le jeton d'accès est ajouté à chaque requête ;
 *   2. jeton expiré (401) : UN SEUL renouvellement à la fois, partagé par
 *      toutes les requêtes en échec, puis la requête est rejouée. Important :
 *      l'API coupe toutes les sessions si un jeton de renouvellement est
 *      présenté deux fois (protection contre le vol de jeton) ;
 *   3. renouvellement impossible : la session est fermée (retour à la connexion).
 *
 * Adresse du serveur : celle saisie dans « Serveur » sur l'écran de connexion,
 * sinon EXPO_PUBLIC_API_URL, sinon le serveur en ligne (ADRESSE_PRODUCTION).
 * En développement, « Serveur » propose aussi l'ordinateur qui fait tourner
 * Expo (même Wi-Fi, port 3010).
 * =============================================================================
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { CLES, ecrire, lire } from '@/session/stockage';
import type { Session } from './types';

const DELAI_MS = 20000;
const DELAI_ENVOI_MS = 120000;

export class ErreurApi extends Error {
  constructor(
    message: string,
    public statut: number,
    public donnees?: unknown,
  ) {
    super(message);
  }
}

// ----------------------------------------------------------- Adresse serveur
let adresseServeur = '';

/** Adresse proposée par défaut (sans saisie de l'utilisateur). */
/** API en production (VPS, HTTPS). */
export const ADRESSE_PRODUCTION = 'https://pressing.easymanagement.tech/api';

export function adresseParDefaut() {
  const env = process.env.EXPO_PUBLIC_API_URL;
  return env ? env.replace(/\/+$/, '') : ADRESSE_PRODUCTION;
}

/** API de l'ordinateur de développement (celui qui fait tourner Expo), port 3010. */
export function adresseDeveloppement() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:3010/api`;
  // « 192.168.1.20:8081 » : adresse de l'ordinateur vue par le téléphone
  const hote = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${hote || 'localhost'}:3010/api`;
}

export async function chargerAdresseServeur() {
  adresseServeur = (await lire(CLES.adresseServeur)) || adresseParDefaut();
  return adresseServeur;
}

export const lireAdresseServeur = () => adresseServeur || adresseParDefaut();

/** « 192.168.1.20 » → « http://192.168.1.20:3010/api » ; vide = adresse par défaut. */
export async function changerAdresseServeur(saisie: string) {
  let a = saisie.trim().replace(/\/+$/, '');
  if (!a) {
    await ecrire(CLES.adresseServeur, null);
    adresseServeur = adresseParDefaut();
    return adresseServeur;
  }
  if (!/^https?:\/\//i.test(a)) a = `http://${a}`;
  if (!/:\d+/.test(a.replace(/^https?:\/\//i, '')) && !/^https:/i.test(a)) a = a.replace(/^(https?:\/\/[^/]+)/i, '$1:3010');
  if (!/\/api$/.test(a)) a = `${a}/api`;
  await ecrire(CLES.adresseServeur, a);
  adresseServeur = a;
  return a;
}

/** Le serveur répond-il à cette adresse ? (n'importe quelle réponse HTTP suffit) */
export async function testerServeur(adresse: string) {
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), 6000);
  try {
    const r = await fetch(`${adresse}/auth/renouveler`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: controle.signal,
    });
    return r.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(minuteur);
  }
}

// ----------------------------------------------------------- Jetons
let jetonAcces: string | null = null;
let jetonRenouvellement: string | null = null;
let surSessionRenouvelee: ((s: Session) => void) | null = null;
let surSessionPerdue: (() => void) | null = null;

/** Appelé par le contexte de session pour être prévenu des changements. */
export function brancherSession(options: { renouvelee: (s: Session) => void; perdue: () => void }) {
  surSessionRenouvelee = options.renouvelee;
  surSessionPerdue = options.perdue;
}

export async function memoriserJetons(acces: string | null, renouvellement: string | null) {
  jetonAcces = acces;
  jetonRenouvellement = renouvellement;
  await ecrire(CLES.jetonRenouvellement, renouvellement);
}

export async function jetonEnregistre() {
  jetonRenouvellement = await lire(CLES.jetonRenouvellement);
  return jetonRenouvellement;
}

export const lireJetonAcces = () => jetonAcces;

// ----------------------------------------------------------- Fin de période d'essai
/** Le backend renvoie 401 + code ESSAI_EXPIRE quand l'essai du pressing est terminé. */
export const estEssaiExpire = (e: unknown): e is ErreurApi =>
  e instanceof ErreurApi && (e.donnees as { code?: string } | undefined)?.code === 'ESSAI_EXPIRE';

/** Motif de la dernière déconnexion forcée, affiché une fois sur l'écran de connexion. */
let motifDeconnexion = '';
export function noterMotifDeconnexion(e: unknown) {
  motifDeconnexion = estEssaiExpire(e) ? e.message : '';
}
export function lireMotifDeconnexion() {
  const m = motifDeconnexion;
  motifDeconnexion = '';
  return m;
}

let renouvellementEnCours: Promise<Session> | null = null;

/** Échange le jeton de renouvellement contre une nouvelle session (une seule fois à la fois). */
export function renouveler(): Promise<Session> {
  if (!renouvellementEnCours) {
    renouvellementEnCours = (async () => {
      if (!jetonRenouvellement) throw new ErreurApi('Session expirée, veuillez vous reconnecter.', 401);
      const session = await appeler<Session>('POST', '/auth/renouveler', { jetonRenouvellement }, false);
      await memoriserJetons(session.jetonAcces, session.jetonRenouvellement);
      surSessionRenouvelee?.(session);
      return session;
    })().finally(() => {
      renouvellementEnCours = null;
    });
  }
  return renouvellementEnCours;
}

// ----------------------------------------------------------- Requêtes
interface Reponse<T> {
  success: boolean;
  data: T;
  message?: string | string[];
  statusCode?: number;
}

const texteMessage = (m: string | string[] | undefined) => (Array.isArray(m) ? m[0] : m);

async function brut<T>(methode: string, chemin: string, corps?: unknown, entetes: Record<string, string> = {}): Promise<{ data: T; message?: string }> {
  const formulaire = corps instanceof FormData;
  const controle = new AbortController();
  // Une photo peut mettre du temps à partir sur un réseau mobile
  const minuteur = setTimeout(() => controle.abort(), formulaire ? DELAI_ENVOI_MS : DELAI_MS);
  let reponse: Response;
  try {
    reponse = await fetch(`${lireAdresseServeur()}${chemin}`, {
      method: methode,
      headers: {
        Accept: 'application/json',
        // Formulaire : l'en-tête multipart (avec sa délimitation) est posé par fetch
        ...(corps !== undefined && !formulaire ? { 'Content-Type': 'application/json' } : {}),
        ...(jetonAcces ? { Authorization: `Bearer ${jetonAcces}` } : {}),
        ...entetes,
      },
      body: formulaire ? corps : corps !== undefined ? JSON.stringify(corps) : undefined,
      signal: controle.signal,
    });
  } catch {
    throw new ErreurApi('Le serveur ne répond pas. Vérifiez le Wi-Fi ou l’adresse du serveur.', 0);
  } finally {
    clearTimeout(minuteur);
  }
  let json: Reponse<T> | null = null;
  try {
    json = (await reponse.json()) as Reponse<T>;
  } catch {
    json = null;
  }
  if (!reponse.ok || !json?.success) {
    throw new ErreurApi(texteMessage(json?.message) || `Erreur ${reponse.status}`, reponse.status, json?.data);
  }
  return { data: json.data, message: texteMessage(json.message) };
}

async function appeler<T>(methode: string, chemin: string, corps?: unknown, avecRenouvellement = true) {
  try {
    return (await brut<T>(methode, chemin, corps)).data;
  } catch (e) {
    if (!(e instanceof ErreurApi) || e.statut !== 401 || !avecRenouvellement) throw e;
  }
  await renouvelerOuDeconnecter();
  return (await brut<T>(methode, chemin, corps)).data;
}

async function renouvelerOuDeconnecter() {
  try {
    await renouveler();
  } catch (e) {
    // Pas de réseau : on garde la session pour réessayer plus tard
    if (e instanceof ErreurApi && e.statut === 0) throw e;
    await memoriserJetons(null, null);
    noterMotifDeconnexion(e);
    surSessionPerdue?.();
    throw new ErreurApi(estEssaiExpire(e) ? e.message : 'Votre session a expiré. Reconnectez-vous.', 401);
  }
}

export const api = {
  get: <T>(chemin: string) => appeler<T>('GET', chemin),
  post: <T>(chemin: string, corps?: unknown) => appeler<T>('POST', chemin, corps ?? {}),
  patch: <T>(chemin: string, corps?: unknown) => appeler<T>('PATCH', chemin, corps ?? {}),
  /** Comme post/patch, mais renvoie aussi le message de l'API (« Statut mis à jour »…). */
  async envoyer<T>(methode: 'POST' | 'PATCH' | 'DELETE', chemin: string, corps?: unknown, entetes?: Record<string, string>) {
    try {
      return await brut<T>(methode, chemin, corps ?? {}, entetes);
    } catch (e) {
      if (!(e instanceof ErreurApi) || e.statut !== 401) throw e;
    }
    await renouvelerOuDeconnecter();
    return brut<T>(methode, chemin, corps ?? {}, entetes);
  },
  /**
   * Envoie une photo déjà compressée (champ « photo » d'un formulaire multipart).
   * Le formulaire est reconstruit à chaque essai : il ne peut pas être relu.
   */
  async envoyerPhoto<T>(chemin: string, photo: { uri: string; nom: string; type: string }, champs: Record<string, string> = {}) {
    const formulaire = async () => {
      const f = new FormData();
      if (Platform.OS === 'web') {
        f.append('photo', await (await fetch(photo.uri)).blob(), photo.nom);
      } else {
        // React Native lit le fichier local à partir de son adresse
        f.append('photo', { uri: photo.uri, name: photo.nom, type: photo.type } as unknown as Blob);
      }
      for (const [cle, valeur] of Object.entries(champs)) if (valeur) f.append(cle, valeur);
      return f;
    };
    try {
      return await brut<T>('POST', chemin, await formulaire());
    } catch (e) {
      if (!(e instanceof ErreurApi) || e.statut !== 401) throw e;
    }
    await renouvelerOuDeconnecter();
    return brut<T>('POST', chemin, await formulaire());
  },
  /**
   * Image protégée (ex. photo de profil) lue avec le jeton de connexion,
   * renvoyée en « data:image/…;base64 » affichable par <Image>.
   */
  async image(chemin: string): Promise<string> {
    const lire = async () => {
      const r = await fetch(`${lireAdresseServeur()}${chemin}`, {
        headers: jetonAcces ? { Authorization: `Bearer ${jetonAcces}` } : {},
      });
      if (!r.ok) throw new ErreurApi(`Erreur ${r.status}`, r.status);
      const blob = await r.blob();
      return new Promise<string>((ok, ko) => {
        const lecteur = new FileReader();
        lecteur.onload = () => ok(String(lecteur.result));
        lecteur.onerror = () => ko(new ErreurApi('Image illisible', 0));
        lecteur.readAsDataURL(blob);
      });
    };
    try {
      return await lire();
    } catch (e) {
      if (!(e instanceof ErreurApi) || e.statut !== 401) throw e;
    }
    await renouvelerOuDeconnecter();
    return lire();
  },
  /** Connexion : sans jeton ni renouvellement. */
  connexion: (matricule: string, motDePasse: string) =>
    brut<Session>('POST', '/auth/connexion', { matricule, motDePasse }).then((r) => r.data),
};

/** Message lisible pour n'importe quelle erreur. */
export function messageErreur(e: unknown) {
  if (e instanceof ErreurApi) return e.message;
  return 'Une erreur inattendue est survenue.';
}

/**
 * Clé d'idempotence (en-tête Idempotency-Key) : la même tant que l'opération
 * n'a pas abouti, pour qu'un double appui ou une coupure réseau ne crée
 * jamais deux fois la même commande ou le même paiement.
 */
export function nouvelleCle() {
  const hasard = () => Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${hasard()}${hasard()}`;
}
