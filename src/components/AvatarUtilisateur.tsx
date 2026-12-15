/**
 * =============================================================================
 * AVATAR D'UN UTILISATEUR : sa photo de profil, sinon ses initiales
 * =============================================================================
 *     <AvatarUtilisateur utilisateur={utilisateur} taille={48} clair />
 *
 * La photo est protégée (lue avec le jeton de connexion, GET /profil/photo/:id).
 * Elle est téléchargée une fois puis gardée en mémoire tant que photoVersion
 * ne change pas (nouvelle photo = nouvelle version).
 * =============================================================================
 */
import { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { api } from '@/api/client';
import { Avatar } from '@/components/ui';
import { initiales } from '@/utils/format';

/** « id-version » → image (data URI), partagé entre tous les avatars */
const cache = new Map<string, Promise<string>>();

interface Props {
  utilisateur: { id: number; nom?: string | null; prenoms?: string | null; aPhoto?: boolean; photoVersion?: number | null } | null | undefined;
  taille?: number;
  clair?: boolean;
}

export function AvatarUtilisateur({ utilisateur, taille = 44, clair }: Props) {
  // Image chargée, avec la clé à laquelle elle correspond
  const [charge, setCharge] = useState({ cle: '', uri: '' });
  const id = utilisateur?.id;
  const cle = id && utilisateur?.aPhoto ? `${id}-${utilisateur.photoVersion ?? 0}` : '';
  const uri = cle && charge.cle === cle ? charge.uri : '';

  useEffect(() => {
    if (!cle || !id) return;
    let actif = true;
    if (!cache.has(cle)) {
      // Échec (réseau…) : retiré du cache pour réessayer au prochain affichage
      cache.set(cle, api.image(`/profil/photo/${id}`).catch(() => { cache.delete(cle); return ''; }));
    }
    cache.get(cle)!.then((u) => { if (actif) setCharge({ cle, uri: u }); });
    return () => { actif = false; };
  }, [cle, id]);

  if (!uri) return <Avatar texte={initiales(utilisateur)} taille={taille} clair={clair} />;
  return (
    <Image
      source={{ uri }}
      style={{ width: taille, height: taille, borderRadius: taille / 2, borderWidth: clair ? 2 : 0, borderColor: 'rgba(255,255,255,0.6)' }}
      accessibilityIgnoresInvertColors
    />
  );
}
