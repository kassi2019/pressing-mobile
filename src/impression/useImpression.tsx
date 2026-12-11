/**
 * =============================================================================
 * IMPRIMER UN DOCUMENT D'UNE COMMANDE
 * =============================================================================
 *     const impression = useImpression(commandeId);
 *     <Bouton onPress={() => impression.lancer('TICKET_DEPOT')} … />
 *     {impression.feuille}
 *
 * Même règle que sur le web (cahier §12.3) :
 *   1. le serveur enregistre la demande (original ou DUPLICATA) ;
 *   2. le document part vers l'imprimante (Wi-Fi ou Bluetooth) ;
 *   3. on demande si le document est bien sorti : il n'est compté « imprimé »
 *      qu'après confirmation. Échec d'envoi ou « Non » : noté ÉCHEC, on relance.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api, messageErreur } from '@/api/client';
import { FeuilleBas } from '@/components/FeuilleBas';
import { useMessages } from '@/components/Messages';
import { Bouton } from '@/components/ui';
import { couleurs, espaces, textes } from '@/theme';
import { construireDocument, type DemandeImpression, type TypeDocument } from './documents';
import { lireImprimante, descriptionImprimante } from './reglages';
import { envoyer, ErreurImpression } from './transport';

const NOMS: Record<TypeDocument, string> = {
  TICKET_DEPOT: 'Le ticket',
  ETIQUETTE_VETEMENT: 'Les étiquettes',
  RECU_PAIEMENT: 'Le reçu',
  RECU_RETRAIT: 'Le reçu',
};

type Etat =
  | { etape: 'repos' }
  | { etape: 'envoi'; type: TypeDocument; referenceId?: number; imprimante: string }
  | { etape: 'confirmation'; type: TypeDocument; referenceId?: number; impressionId: number; duplicata: number | null }
  | { etape: 'echec'; type: TypeDocument; referenceId?: number; message: string }
  | { etape: 'sans-imprimante' };

export function useImpression(commandeId: number | string, surImprime?: (type: TypeDocument) => void) {
  const router = useRouter();
  const message = useMessages();
  const [etat, setEtat] = useState<Etat>({ etape: 'repos' });
  const [enCours, setEnCours] = useState(false);

  async function lancer(type: TypeDocument, referenceId?: number) {
    const config = await lireImprimante();
    if (!config) {
      setEtat({ etape: 'sans-imprimante' });
      return;
    }
    setEtat({ etape: 'envoi', type, referenceId, imprimante: descriptionImprimante(config) });
    let demande: DemandeImpression;
    try {
      demande = await api.post<DemandeImpression>(`/commandes/${commandeId}/impressions`, { typeDocument: type, referenceId });
    } catch (e) {
      // Refus du serveur (ex. duplicata sans autorisation) : rien n'a été enregistré
      setEtat({ etape: 'repos' });
      message.erreur(messageErreur(e));
      return;
    }
    try {
      await envoyer(config, construireDocument(type, demande, config, referenceId));
      setEtat({
        etape: 'confirmation', type, referenceId, impressionId: demande.impression.id,
        duplicata: demande.impression.duplicata ? demande.impression.numeroCopie : null,
      });
    } catch (e) {
      const texte = e instanceof ErreurImpression ? e.message : 'L’envoi à l’imprimante a échoué.';
      api.patch(`/impressions/${demande.impression.id}`, { statut: 'ECHEC', messageErreur: texte }).catch(() => {});
      setEtat({ etape: 'echec', type, referenceId, message: texte });
    }
  }

  async function confirmer(sortie: boolean) {
    if (etat.etape !== 'confirmation') return;
    setEnCours(true);
    try {
      await api.patch(`/impressions/${etat.impressionId}`, { statut: sortie ? 'IMPRIME' : 'ECHEC' });
      if (sortie) {
        setEtat({ etape: 'repos' });
        message.succes(`${NOMS[etat.type]} : impression confirmée`);
        surImprime?.(etat.type);
      } else {
        await lancer(etat.type, etat.referenceId);
      }
    } catch (e) {
      message.erreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  }

  const fermer = () => setEtat({ etape: 'repos' });
  const etiquettes = etat.etape !== 'repos' && etat.etape !== 'sans-imprimante' && etat.type === 'ETIQUETTE_VETEMENT';

  const feuille = (
    <>
      <FeuilleBas visible={etat.etape === 'envoi'} titre="Impression en cours…" sousTitre={etat.etape === 'envoi' ? etat.imprimante : undefined} onFermer={() => {}}>
        <View style={{ alignItems: 'center', paddingVertical: espaces.l }}>
          <Ionicons name="print-outline" size={42} color={couleurs.primaire} />
          <Text style={[textes.doux, { marginTop: espaces.s }]}>Envoi à l’imprimante…</Text>
        </View>
      </FeuilleBas>

      <FeuilleBas
        visible={etat.etape === 'confirmation'}
        titre={`${etiquettes ? 'Les étiquettes sont-elles bien sorties' : etat.etape === 'confirmation' && etat.type === 'TICKET_DEPOT' ? 'Le ticket est-il bien sorti' : 'Le reçu est-il bien sorti'} ?`}
        sousTitre={`Vérifiez l’imprimante avant de confirmer.${etat.etape === 'confirmation' && etat.duplicata ? ` (Duplicata n° ${etat.duplicata})` : ''}`}
        onFermer={() => {}}
      >
        <View style={{ gap: espaces.m }}>
          <Bouton titre="Oui, c’est imprimé" icone="checkmark" variante="succes" enCours={enCours} onPress={() => confirmer(true)} />
          <Bouton titre="Non, relancer" icone="refresh" variante="secondaire" desactive={enCours} onPress={() => confirmer(false)} />
        </View>
      </FeuilleBas>

      <FeuilleBas visible={etat.etape === 'echec'} titre="Impression impossible" onFermer={fermer}>
        <Text style={[textes.corps, { marginBottom: espaces.l }]}>{etat.etape === 'echec' ? etat.message : ''}</Text>
        <View style={{ gap: espaces.m }}>
          <Bouton titre="Réessayer" icone="refresh" onPress={() => etat.etape === 'echec' && lancer(etat.type, etat.referenceId)} />
          <Bouton titre="Réglages de l’imprimante" icone="settings-outline" variante="secondaire" onPress={() => { fermer(); router.push('/imprimante'); }} />
        </View>
      </FeuilleBas>

      <FeuilleBas visible={etat.etape === 'sans-imprimante'} titre="Aucune imprimante" sousTitre="Reliez ce téléphone à l’imprimante (Wi-Fi ou Bluetooth) une seule fois." onFermer={fermer}>
        <Bouton titre="Choisir l’imprimante" icone="print-outline" onPress={() => { fermer(); router.push('/imprimante'); }} />
      </FeuilleBas>
    </>
  );

  return { lancer, feuille, occupe: etat.etape === 'envoi' };
}
