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
 * Pressing réglé « imprimante A4 » (par l'administrateur) : ticket et reçus
 * passent par le service d'impression du téléphone (expo-print), sur une
 * demi-feuille A4 (voir recuA4.ts). S'il reste une demi-feuille dans l'agence,
 * on propose de l'utiliser. Les étiquettes restent sur l'imprimante thermique.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Print from 'expo-print';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api, messageErreur } from '@/api/client';
import { FeuilleBas } from '@/components/FeuilleBas';
import { useMessages } from '@/components/Messages';
import { Bouton } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, textes } from '@/theme';
import { construireDocument, type DemandeImpression, type TypeDocument } from './documents';
import { lireImprimante, descriptionImprimante } from './reglages';
import { envoyer, ErreurImpression } from './transport';
import { htmlRecuA4, nombreRecus, resteDemiFeuille, TAILLE_PAGE, type Support } from './recuA4';

const NOMS: Record<TypeDocument, string> = {
  TICKET_DEPOT: 'Le ticket',
  ETIQUETTE_VETEMENT: 'Les étiquettes',
  RECU_PAIEMENT: 'Le reçu',
  RECU_RETRAIT: 'Le reçu',
};

/** Imprimante A4 : papier utilisé et nombre de reçus (demi-feuilles) */
type InfosA4 = { support: Support; recus: number };

type Etat =
  | { etape: 'repos' }
  | { etape: 'envoi'; type: TypeDocument; referenceId?: number; imprimante: string }
  | { etape: 'choix-support'; type: TypeDocument; referenceId?: number; demande: DemandeImpression }
  | { etape: 'confirmation'; type: TypeDocument; referenceId?: number; impressionId: number; duplicata: number | null; a4?: InfosA4 }
  | { etape: 'echec'; type: TypeDocument; referenceId?: number; message: string }
  | { etape: 'sans-imprimante' };

export function useImpression(commandeId: number | string, surImprime?: (type: TypeDocument) => void) {
  const router = useRouter();
  const message = useMessages();
  const { imprimanteA4 } = useSession();
  const [etat, setEtat] = useState<Etat>({ etape: 'repos' });
  const [enCours, setEnCours] = useState(false);

  async function lancer(type: TypeDocument, referenceId?: number) {
    if (imprimanteA4 && type !== 'ETIQUETTE_VETEMENT') return lancerA4(type, referenceId);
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

  // ------------------------------------------------------------ Imprimante A4
  async function lancerA4(type: TypeDocument, referenceId?: number) {
    setEtat({ etape: 'envoi', type, referenceId, imprimante: 'Imprimante A4 (service d’impression du téléphone)' });
    let demande: DemandeImpression;
    try {
      demande = await api.post<DemandeImpression>(`/commandes/${commandeId}/impressions`, { typeDocument: type, referenceId });
    } catch (e) {
      setEtat({ etape: 'repos' });
      message.erreur(messageErreur(e));
      return;
    }
    // Demi-feuille restante dans l'agence et reçu sur une seule moitié : on demande
    if (demande.commande.agence.demiFeuilleDisponible && nombreRecus(type, demande, referenceId) === 1) {
      setEtat({ etape: 'choix-support', type, referenceId, demande });
      return;
    }
    await imprimerA4(type, referenceId, demande, 'A4');
  }

  async function imprimerA4(type: TypeDocument, referenceId: number | undefined, demande: DemandeImpression, support: Support) {
    setEtat({ etape: 'envoi', type, referenceId, imprimante: support === 'A5' ? 'Demi-feuille (A5)' : 'Feuille A4' });
    try {
      const html = await htmlRecuA4(type, demande, referenceId, support);
      await Print.printAsync({ html, ...TAILLE_PAGE[support] });
      setEtat({
        etape: 'confirmation', type, referenceId, impressionId: demande.impression.id,
        duplicata: demande.impression.duplicata ? demande.impression.numeroCopie : null,
        a4: { support, recus: nombreRecus(type, demande, referenceId) },
      });
    } catch (e) {
      const texte = e instanceof Error && e.message ? e.message : 'L’impression a été annulée ou a échoué.';
      api.patch(`/impressions/${demande.impression.id}`, { statut: 'ECHEC', messageErreur: texte.slice(0, 500) }).catch(() => {});
      setEtat({ etape: 'echec', type, referenceId, message: texte });
    }
  }

  async function confirmer(sortie: boolean) {
    if (etat.etape !== 'confirmation') return;
    setEnCours(true);
    try {
      // Imprimante A4 : la moitié du bas reste-t-elle libre pour le client suivant ?
      const demiFeuilleRestante = sortie && etat.a4 ? etat.a4.support === 'A4' && resteDemiFeuille(etat.a4.recus) : undefined;
      await api.patch(`/impressions/${etat.impressionId}`, { statut: sortie ? 'IMPRIME' : 'ECHEC', ...(demiFeuilleRestante !== undefined && { demiFeuilleRestante }) });
      if (sortie) {
        setEtat({ etape: 'repos' });
        message.succes(demiFeuilleRestante ? `${NOMS[etat.type]} : imprimé. Gardez la moitié du bas pour le prochain reçu.` : `${NOMS[etat.type]} : impression confirmée`);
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

      <FeuilleBas visible={etat.etape === 'choix-support'} titre="Sur quel papier imprimer ?" sousTitre="Une demi-feuille reste du reçu précédent de cette agence." onFermer={() => {}}>
        <View style={{ gap: espaces.m }}>
          <Bouton titre="Demi-feuille restante (A5)" icone="document-outline"
            onPress={() => etat.etape === 'choix-support' && imprimerA4(etat.type, etat.referenceId, etat.demande, 'A5')} />
          <Bouton titre="Feuille A4 neuve" icone="documents-outline" variante="secondaire"
            onPress={() => etat.etape === 'choix-support' && imprimerA4(etat.type, etat.referenceId, etat.demande, 'A4')} />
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
