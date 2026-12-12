/**
 * =============================================================================
 * LIAISON AVEC L'IMPRIMANTE — Android / iOS
 * =============================================================================
 * Wi-Fi / Ethernet : connexion directe au port 9100 de l'imprimante (mode RAW,
 *   standard des imprimantes ESC/POS réseau). Le téléphone doit être sur le
 *   même réseau que l'imprimante.
 * Bluetooth : Bluetooth basse consommation (BLE), disponible sur Android et
 *   iOS. Les données sont envoyées par petits morceaux sur la caractéristique
 *   d'écriture de l'imprimante.
 *
 * Ces deux liaisons utilisent du code natif : elles marchent dans
 * l'application compilée (EAS Build ou « expo run »), pas dans Expo Go.
 * Les bibliothèques sont chargées seulement au moment d'imprimer, pour que le
 * reste de l'application fonctionne aussi dans Expo Go.
 * =============================================================================
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import type { BleManager } from 'react-native-ble-plx';
import type { ConfigImprimante, DebitImpression } from './reglages';

export class ErreurImpression extends Error {}

export interface AppareilBluetooth {
  id: string;
  nom: string;
  signal: number | null;
}

/**
 * Présence réelle du code natif dans l'application : absent dans Expo Go, et
 * dans une application compilée avant l'ajout de ces bibliothèques.
 */
const wifiNatif = !!NativeModules.TcpSockets;
const bluetoothNatif = !!NativeModules.BlePlx;

export const impressionDirecteDisponible =
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && (wifiNatif || bluetoothNatif);

const MESSAGE_APPLICATION =
  'Expo Go ne sait pas parler à une imprimante. Il faut installer l’application compilée du pressing '
  + '(EAS Build ou « npx expo run:android »).';

function verifierApplication() {
  if (!impressionDirecteDisponible) {
    throw new ErreurImpression(MESSAGE_APPLICATION);
  }
}

const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms));

export async function envoyer(config: ConfigImprimante, octets: Uint8Array) {
  verifierApplication();
  if (config.connexion === 'WIFI') return envoyerWifi(config.hote, config.port, octets);
  return envoyerBluetooth(config.appareilId, octets, config.debit ?? 'NORMAL');
}

// =============================================================== Wi-Fi
async function envoyerWifi(hote: string, port: number, octets: Uint8Array) {
  if (!wifiNatif) throw new ErreurImpression(MESSAGE_APPLICATION);
  const { default: TcpSocket } = await import('react-native-tcp-socket');
  await new Promise<void>((ok, ko) => {
    let fini = false;
    let envoye = false;
    const terminer = (erreur?: Error) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      try { socket.destroy(); } catch { /* déjà fermée */ }
      if (erreur) ko(erreur);
      else ok();
    };
    const minuteur = setTimeout(
      () => terminer(envoye ? undefined : new ErreurImpression(`L’imprimante (${hote}) ne répond pas.`)),
      20000,
    );
    const socket = TcpSocket.createConnection({ host: hote, port, connectTimeout: 6000 }, () => {
      socket.write(octets, undefined, (erreur) => {
        if (erreur) return terminer(new ErreurImpression('L’envoi à l’imprimante a été interrompu.'));
        envoye = true;
        socket.end(); // fermeture propre : l'imprimante garde tout ce qu'elle a reçu
        setTimeout(() => terminer(), 1500); // filet si « close » n'arrive pas
      });
    });
    socket.on('close', () => terminer(envoye ? undefined : new ErreurImpression('L’imprimante a fermé la connexion.')));
    socket.on('error', () =>
      terminer(
        envoye
          ? undefined
          : new ErreurImpression(
            `Imprimante injoignable à ${hote}:${port}. Vérifiez qu’elle est allumée et que le téléphone est sur le même Wi-Fi.`,
          ),
      ),
    );
  });
}

// =============================================================== Bluetooth
let gestionnaire: BleManager | null = null;

async function bluetooth() {
  verifierApplication();
  if (!bluetoothNatif) throw new ErreurImpression(MESSAGE_APPLICATION);
  if (!gestionnaire) {
    const { BleManager: Gestionnaire } = await import('react-native-ble-plx');
    gestionnaire = new Gestionnaire();
  }
  return gestionnaire;
}

/** Android : « Appareils à proximité » (Android 12+) ou localisation (avant). */
async function autorisationsBluetooth() {
  if (Platform.OS !== 'android') return;
  const demandes = Number(Platform.Version) >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const reponses = await PermissionsAndroid.requestMultiple(demandes);
  if (!demandes.every((p) => reponses[p] === PermissionsAndroid.RESULTS.GRANTED)) {
    throw new ErreurImpression('Autorisez « Appareils à proximité » pour utiliser l’imprimante Bluetooth (réglages du téléphone).');
  }
}

/** Le Bluetooth est-il allumé et autorisé ? (l'état peut mettre un instant à être connu) */
async function bluetoothPret(m: BleManager) {
  let etat = await m.state();
  if (etat === 'Unknown' || etat === 'Resetting') {
    etat = await new Promise((ok) => {
      const minuteur = setTimeout(() => { abonnement.remove(); ok(etat); }, 3000);
      const abonnement = m.onStateChange((nouveau) => {
        if (nouveau === 'Unknown' || nouveau === 'Resetting') return;
        clearTimeout(minuteur);
        abonnement.remove();
        ok(nouveau);
      }, true);
    });
  }
  if (etat === 'PoweredOff') throw new ErreurImpression('Activez le Bluetooth du téléphone.');
  if (etat === 'Unauthorized') throw new ErreurImpression('Autorisez le Bluetooth pour cette application dans les réglages du téléphone.');
  if (etat === 'Unsupported') throw new ErreurImpression('Ce téléphone ne prend pas en charge le Bluetooth basse consommation.');
}

/**
 * Recherche les appareils Bluetooth proches pendant 12 secondes.
 * Renvoie la fonction qui arrête la recherche.
 */
export async function rechercherBluetooth(surAppareil: (a: AppareilBluetooth) => void, surFin: (erreur?: string) => void) {
  const m = await bluetooth();
  await autorisationsBluetooth();
  await bluetoothPret(m);
  const vus = new Set<string>();
  let arrete = false;
  const arreter = (erreur?: string) => {
    if (arrete) return;
    arrete = true;
    clearTimeout(minuteur);
    m.stopDeviceScan().catch(() => {});
    surFin(erreur);
  };
  const minuteur = setTimeout(() => arreter(), 12000);
  await m.startDeviceScan(null, { allowDuplicates: false }, (erreur, appareil) => {
    if (erreur) return arreter('La recherche Bluetooth a échoué. Vérifiez que le Bluetooth est activé.');
    const nom = appareil?.name || appareil?.localName;
    if (!appareil || !nom || vus.has(appareil.id)) return; // appareils sans nom : ce ne sont pas des imprimantes
    vus.add(appareil.id);
    surAppareil({ id: appareil.id, nom, signal: appareil.rssi });
  });
  return () => arreter();
}

/** Services d'écriture des puces Bluetooth les plus répandues sur les imprimantes thermiques. */
const SERVICES_CONNUS = [
  ['000018f0-0000-1000-8000-00805f9b34fb', '00002af1-0000-1000-8000-00805f9b34fb'],
  ['49535343-fe7d-4ae5-8fa9-9fafd205e455', '49535343-8841-43f4-a8d4-ecbe34729bb3'],
  ['e7810a71-73ae-499d-8c15-faa9aef0c3f2', 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'],
];

async function caracteristiqueEcriture(m: BleManager, id: string) {
  const ecrivables = [];
  for (const service of await m.servicesForDevice(id)) {
    for (const c of await m.characteristicsForDevice(id, service.uuid)) {
      if (c.isWritableWithResponse || c.isWritableWithoutResponse) ecrivables.push(c);
    }
  }
  const connue = ecrivables.find((c) =>
    SERVICES_CONNUS.some(([s, car]) => c.serviceUUID.toLowerCase() === s && c.uuid.toLowerCase() === car),
  );
  const choisie = connue ?? ecrivables[0];
  if (!choisie) throw new ErreurImpression('Cet appareil Bluetooth n’accepte pas d’impression. Choisissez l’imprimante dans la liste.');
  return choisie;
}

/**
 * Liaison gardée ouverte entre deux impressions : le ticket puis les étiquettes
 * partent sans refaire connexion + découverte des services (plusieurs secondes).
 * Elle est libérée après une minute sans impression, pour que l'imprimante
 * reste disponible pour un autre téléphone.
 */
interface Liaison {
  id: string;
  service: string;
  caracteristique: string;
  avecReponse: boolean;
  mtu: number;
}
let liaison: Liaison | null = null;
let minuteurInactivite: ReturnType<typeof setTimeout> | null = null;
const INACTIVITE_MS = 60000;

function oublierLiaison(m: BleManager, deconnecter: boolean) {
  const id = liaison?.id;
  liaison = null;
  if (minuteurInactivite) clearTimeout(minuteurInactivite);
  minuteurInactivite = null;
  if (deconnecter && id) m.cancelDeviceConnection(id).catch(() => {});
}

async function ouvrirLiaison(m: BleManager, id: string): Promise<Liaison> {
  if (liaison?.id === id && (await m.isDeviceConnected(id).catch(() => false))) return liaison;
  oublierLiaison(m, true);
  await m.stopDeviceScan().catch(() => {});
  let appareil;
  try {
    if (await m.isDeviceConnected(id)) await m.cancelDeviceConnection(id).catch(() => {});
    appareil = await m.connectToDevice(id, { timeout: 10000, ...(Platform.OS === 'android' ? { requestMTU: 185 } : {}) });
  } catch {
    throw new ErreurImpression('Imprimante Bluetooth injoignable. Vérifiez qu’elle est allumée, proche, et pas déjà reliée à un autre téléphone.');
  }
  try {
    await m.discoverAllServicesAndCharacteristicsForDevice(id);
    const c = await caracteristiqueEcriture(m, id);
    liaison = { id, service: c.serviceUUID, caracteristique: c.uuid, avecReponse: c.isWritableWithResponse, mtu: appareil.mtu || 23 };
  } catch (e) {
    m.cancelDeviceConnection(id).catch(() => {});
    throw e;
  }
  const abonnement = m.onDeviceDisconnected(id, () => {
    abonnement.remove();
    if (liaison?.id === id) oublierLiaison(m, false);
  });
  return liaison;
}

/**
 * Débit d'envoi. Les imprimantes Bluetooth ont une petite mémoire : si les
 * données arrivent plus vite qu'elles ne s'impriment, elle déborde et le
 * ticket sort avec des blocs de caractères parasites. On envoie donc par
 * petits morceaux, à un débit plafonné.
 *   NORMAL : morceaux de 100 octets, 4 Ko/s au plus (ticket ≈ 0,5 s)
 *   LENT   : morceaux de 20 octets, 1 Ko/s (imprimantes d'entrée de gamme)
 */
const DEBITS: Record<DebitImpression, { morceau: number; octetsParSeconde: number }> = {
  NORMAL: { morceau: 100, octetsParSeconde: 4000 },
  LENT: { morceau: 20, octetsParSeconde: 1000 },
};

async function ecrire(m: BleManager, l: Liaison, octets: Uint8Array, debit: DebitImpression) {
  const { morceau, octetsParSeconde } = DEBITS[debit];
  const taille = Math.max(20, Math.min(morceau, l.mtu - 3));
  const debut = Date.now();
  for (let i = 0; i < octets.length; i += taille) {
    const donnees = base64(octets.subarray(i, i + taille));
    if (l.avecReponse) await m.writeCharacteristicWithResponseForDevice(l.id, l.service, l.caracteristique, donnees);
    else await m.writeCharacteristicWithoutResponseForDevice(l.id, l.service, l.caracteristique, donnees);
    // En avance sur le débit autorisé : on attend que l'imprimante rattrape
    const envoyes = Math.min(octets.length, i + taille);
    const attente = (envoyes / octetsParSeconde) * 1000 - (Date.now() - debut);
    if (attente > 0) await pause(attente);
  }
}

async function envoyerBluetooth(id: string, octets: Uint8Array, debit: DebitImpression) {
  const m = await bluetooth();
  await autorisationsBluetooth();
  await bluetoothPret(m);
  if (minuteurInactivite) clearTimeout(minuteurInactivite);

  let l = await ouvrirLiaison(m, id);
  try {
    try {
      await ecrire(m, l, octets.subarray(0, 20), debit);
    } catch {
      // Liaison gardée devenue inutilisable (imprimante éteinte puis rallumée…) :
      // rien n'est sorti, on se reconnecte et on recommence depuis le début.
      oublierLiaison(m, true);
      l = await ouvrirLiaison(m, id);
      await ecrire(m, l, octets.subarray(0, 20), debit);
    }
    await ecrire(m, l, octets.subarray(20), debit);
  } catch (e) {
    oublierLiaison(m, true);
    if (e instanceof ErreurImpression) throw e;
    throw new ErreurImpression('La liaison Bluetooth a été coupée pendant l’envoi. Rapprochez le téléphone et réessayez.');
  }
  minuteurInactivite = setTimeout(() => oublierLiaison(m, true), INACTIVITE_MS);
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Octets → base64 (format attendu par la bibliothèque Bluetooth). */
function base64(o: Uint8Array) {
  let s = '';
  for (let i = 0; i < o.length; i += 3) {
    const n = (o[i] << 16) | ((o[i + 1] ?? 0) << 8) | (o[i + 2] ?? 0);
    s += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63];
    s += i + 1 < o.length ? ALPHABET[(n >> 6) & 63] : '=';
    s += i + 2 < o.length ? ALPHABET[n & 63] : '=';
  }
  return s;
}
