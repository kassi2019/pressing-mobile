/**
 * =============================================================================
 * RÉCEPTION — ÉTAPE 1 : LE CLIENT
 * =============================================================================
 * Recherche par téléphone ou par nom (dès 3 caractères). Client inconnu :
 * création rapide (nom + téléphone). Même téléphone déjà enregistré (doublon
 * probable, cahier §5.3) : on propose d'utiliser la fiche existante.
 * Case « Accepte les offres WhatsApp » : consentement du client pour recevoir
 * les promotions (partage depuis le web).
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ErreurApi, messageErreur } from '@/api/client';
import type { ClientListe } from '@/api/types';
import { FeuilleBas } from '@/components/FeuilleBas';
import { useMessages } from '@/components/Messages';
import { Avatar, Bouton, Carte, Champ, Etiquette } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, rayons, textes } from '@/theme';
import { montant, telephone } from '@/utils/format';

const estTelephone = (t: string) => /^[\d\s+().-]+$/.test(t);

export function EtapeClient({ onChoisir }: { onChoisir: (c: ClientListe) => void }) {
  const { peut } = useSession();
  const message = useMessages();
  const [recherche, setRecherche] = useState('');
  /** Dernière réponse reçue, avec le texte recherché */
  const [reponse, setReponse] = useState<{ texte: string; clients: ClientListe[] } | null>(null);
  const [enRecherche, setEnRecherche] = useState(false);
  const [creation, setCreation] = useState(0); // 0 = fermée ; sinon numéro d'ouverture
  const numero = useRef(0);
  const texte = recherche.trim();

  // Recherche 300 ms après la dernière frappe ; seule la réponse la plus récente compte
  useEffect(() => {
    if (texte.length < 3) return;
    const n = ++numero.current;
    const minuteur = setTimeout(async () => {
      setEnRecherche(true);
      try {
        const r = await api.get<ClientListe[]>(`/clients?recherche=${encodeURIComponent(texte)}`);
        if (n === numero.current) setReponse({ texte, clients: r });
      } catch (e) {
        if (n === numero.current) message.erreur(messageErreur(e));
      } finally {
        if (n === numero.current) setEnRecherche(false);
      }
    }, 300);
    return () => clearTimeout(minuteur);
  }, [texte, message]);

  // Résultats affichés seulement s'ils correspondent au texte saisi
  const resultats = texte.length >= 3 && reponse ? reponse.clients : [];
  const faite = reponse?.texte === texte;

  return (
    <View>
      <View style={styles.recherche}>
        <Ionicons name="search" size={20} color={couleurs.texteTresDoux} />
        <TextInput
          value={recherche}
          onChangeText={setRecherche}
          placeholder="Téléphone ou nom du client"
          placeholderTextColor={couleurs.texteTresDoux}
          style={styles.saisie}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => resultats[0] && onChoisir(resultats[0])}
          accessibilityLabel="Rechercher un client"
        />
        {enRecherche && texte.length >= 3 && <ActivityIndicator color={couleurs.primaire} />}
      </View>

      {peut('clients.gerer') && (
        <Bouton titre="Nouveau client" icone="person-add-outline" variante="clair" onPress={() => setCreation((n) => n + 1)} style={{ marginTop: espaces.m }} />
      )}

      <View style={{ marginTop: espaces.l, gap: espaces.s }}>
        {resultats.map((c) => (
          <Carte key={c.id} onPress={() => onChoisir(c)} style={styles.client}>
            <Avatar texte={c.nomComplet.slice(0, 1).toUpperCase()} taille={42} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[textes.corps, { fontWeight: '700' }]} numberOfLines={1}>{c.nomComplet}</Text>
              <Text style={textes.doux}>{telephone(c.telephone)} · {c.nbCommandes ?? 0} commande{(c.nbCommandes ?? 0) > 1 ? 's' : ''}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {!!c.soldeDu && c.soldeDu > 0 && <Etiquette texte={`Reste dû ${montant(c.soldeDu)}`} />}
                {!!c.soldePoints && c.soldePoints > 0 && (
                  <Etiquette texte={`${c.soldePoints} points`} icone="gift-outline" couleur={couleurs.primaire} fond={couleurs.primaireClair} />
                )}
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color={couleurs.texteTresDoux} />
          </Carte>
        ))}
        {faite && !resultats.length && (
          <Text style={[textes.doux, { textAlign: 'center', marginTop: espaces.l }]}>
            Aucun client trouvé{peut('clients.gerer') ? ' : créez sa fiche.' : '.'}
          </Text>
        )}
        {texte.length > 0 && texte.length < 3 && (
          <Text style={[textes.petit, { textAlign: 'center' }]}>Saisissez au moins 3 caractères.</Text>
        )}
      </View>

      <FeuilleClient
        key={creation}
        visible={creation > 0}
        telephoneInitial={estTelephone(texte) ? texte : ''}
        nomInitial={estTelephone(texte) ? '' : texte}
        onFermer={() => setCreation(0)}
        onEnregistre={(c) => { setCreation(0); onChoisir(c); }}
      />
    </View>
  );
}

/** Création rapide d'un client (nom + téléphone, adresse facultative). */
function FeuilleClient({ visible, telephoneInitial, nomInitial, onFermer, onEnregistre }: {
  visible: boolean; telephoneInitial: string; nomInitial: string;
  onFermer: () => void; onEnregistre: (c: ClientListe) => void;
}) {
  // Pré-rempli avec la recherche ; formulaire neuf à chaque ouverture (clé du composant)
  const [nom, setNom] = useState(nomInitial);
  const [tel, setTel] = useState(telephoneInitial);
  const [adresse, setAdresse] = useState('');
  const [offres, setOffres] = useState(false);
  const [doublon, setDoublon] = useState<ClientListe | null>(null);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  // Client créé : la feuille reste ouverte sur la réussite ; c'est l'utilisateur
  // qui la ferme, et le client est alors choisi pour la commande.
  const [cree, setCree] = useState<ClientListe | null>(null);
  const fermer = () => (cree ? onEnregistre(cree) : onFermer());

  async function enregistrer(ignorerDoublon = false) {
    setErreur('');
    if (!nom.trim() || !tel.trim()) { setErreur('Le nom et le téléphone sont obligatoires.'); return; }
    setEnCours(true);
    try {
      const r = await api.envoyer<ClientListe>('POST', '/clients', {
        nomComplet: nom.trim(), telephone: tel.trim(), adresse: adresse.trim() || undefined,
        accepteOffresWhatsapp: offres,
        ...(ignorerDoublon ? { ignorerDoublon: true } : {}),
      });
      setDoublon(null);
      setCree(r.data);
    } catch (e) {
      const existant = e instanceof ErreurApi && e.statut === 409 ? (e.donnees as { doublon?: ClientListe } | undefined)?.doublon : undefined;
      if (existant) setDoublon(existant);
      else setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <FeuilleBas visible={visible} titre={cree ? 'Client créé' : doublon ? 'Numéro déjà enregistré' : 'Nouveau client'} onFermer={fermer}>
      {cree ? (
        <View style={{ gap: espaces.m }}>
          <View style={styles.reussite}>
            <Ionicons name="checkmark-circle" size={48} color={couleurs.succes} />
            <Text style={[textes.corps, { fontWeight: '700', textAlign: 'center' }]}>{cree.nomComplet}</Text>
            <Text style={textes.doux}>{telephone(cree.telephone)}</Text>
          </View>
          <Bouton titre="Fermer et continuer la commande" icone="arrow-forward" onPress={fermer} />
        </View>
      ) : doublon ? (
        <View style={{ gap: espaces.m }}>
          <View style={styles.doublon}>
            <Text style={[textes.corps, { fontWeight: '700' }]}>{doublon.nomComplet}</Text>
            <Text style={textes.doux}>{telephone(doublon.telephone)}</Text>
          </View>
          <Bouton titre="Utiliser cette fiche" icone="checkmark" onPress={() => onEnregistre(doublon)} />
          <Bouton titre="Créer un autre client" variante="secondaire" enCours={enCours} onPress={() => enregistrer(true)} />
          <Bouton titre="Corriger le numéro" variante="fantome" onPress={() => setDoublon(null)} />
        </View>
      ) : (
        <View>
          <Champ libelle="Nom complet *" icone="person-outline" value={nom} onChangeText={setNom} placeholder="Jean Kouadio" maxLength={160} autoCapitalize="words" />
          <Champ libelle="Téléphone *" icone="call-outline" value={tel} onChangeText={setTel} placeholder="07 07 12 34 56" maxLength={30} keyboardType="phone-pad" />
          <Champ libelle="Adresse (facultatif)" icone="location-outline" value={adresse} onChangeText={setAdresse} placeholder="Quartier, repère…" maxLength={300} />
          <Pressable onPress={() => setOffres((x) => !x)} style={styles.consentement} accessibilityRole="checkbox" accessibilityState={{ checked: offres }}>
            <Ionicons name={offres ? 'checkbox' : 'square-outline'} size={24} color={offres ? couleurs.primaire : couleurs.texteTresDoux} />
            <View style={{ flex: 1 }}>
              <Text style={textes.corps}>Accepte les offres WhatsApp</Text>
              <Text style={textes.petit}>Le client a donné son accord pour recevoir les promotions.</Text>
            </View>
          </Pressable>
          {!!erreur && <Text style={styles.erreur}>{erreur}</Text>}
          <Bouton titre="Enregistrer le client" icone="checkmark" enCours={enCours} onPress={() => enregistrer()} />
        </View>
      )}
    </FeuilleBas>
  );
}

const styles = StyleSheet.create({
  recherche: {
    flexDirection: 'row', alignItems: 'center', gap: espaces.s, backgroundColor: couleurs.surface,
    borderRadius: rayons.moyen, borderWidth: 1.5, borderColor: couleurs.bordure, paddingHorizontal: espaces.l, height: 54,
  },
  saisie: { flex: 1, fontSize: 17, color: couleurs.texte, height: '100%' },
  client: { flexDirection: 'row', alignItems: 'center', gap: espaces.m },
  doublon: { backgroundColor: couleurs.alerteClair, borderRadius: rayons.petit, padding: espaces.m, gap: 2 },
  reussite: { alignItems: 'center', gap: 4, paddingVertical: espaces.m },
  consentement: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, marginBottom: espaces.l },
  erreur: { color: couleurs.danger, fontWeight: '600', marginBottom: espaces.m },
});
