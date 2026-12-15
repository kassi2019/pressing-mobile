/**
 * =============================================================================
 * PHOTOS : prise de vue et compression avant l'envoi (cahier §5.5)
 * =============================================================================
 *     const photo = await prendrePhoto('camera');   // null si annulé
 *     if (photo) await api.envoyerPhoto(`/vetements/${id}/photos`, photo);
 *
 * Comme sur le web : la photo est réduite à 1600 px au plus grand côté, en
 * JPEG qualité 0,8 (≈ 200 à 400 Ko), assez pour un constat et rapide sur un
 * réseau mobile. Le serveur date chaque photo et note son auteur.
 * =============================================================================
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

const COTE_MAX = 1600;
const QUALITE = 0.8;

export interface PhotoPrete {
  uri: string;
  nom: string;
  type: 'image/jpeg';
}

export class ErreurPhoto extends Error {}

/**
 * Ouvre l'appareil photo ou la galerie, puis compresse l'image choisie.
 * coteMax : plus grand côté en pixels (512 suffit pour une photo de profil).
 */
export async function prendrePhoto(source: 'camera' | 'galerie', coteMax = COTE_MAX): Promise<PhotoPrete | null> {
  if (source === 'camera' && Platform.OS !== 'web') {
    const droit = await ImagePicker.requestCameraPermissionsAsync();
    if (!droit.granted) {
      throw new ErreurPhoto(
        droit.canAskAgain
          ? 'Autorisez la caméra pour prendre la photo.'
          : 'La caméra est refusée. Autorisez-la dans les réglages du téléphone.',
      );
    }
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const resultat = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (resultat.canceled || !resultat.assets?.length) return null;
  return compresser(resultat.assets[0], coteMax);
}

async function compresser(image: ImagePicker.ImagePickerAsset, coteMax: number): Promise<PhotoPrete> {
  const nom = `${(image.fileName || 'photo').replace(/\.[^.]+$/, '')}.jpg`;
  try {
    const contexte = ImageManipulator.manipulate(image.uri);
    const { width, height } = image;
    // Dimensions inconnues (0) : on réduit par la largeur, sans agrandir une petite image
    if (!width || !height || Math.max(width, height) > coteMax) {
      contexte.resize(width >= height ? { width: coteMax, height: null } : { width: null, height: coteMax });
    }
    const rendu = await contexte.renderAsync();
    const fichier = await rendu.saveAsync({ format: SaveFormat.JPEG, compress: QUALITE });
    return { uri: fichier.uri, nom, type: 'image/jpeg' };
  } catch {
    throw new ErreurPhoto('Impossible de préparer cette photo. Essayez-en une autre.');
  }
}
