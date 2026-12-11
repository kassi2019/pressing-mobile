/**
 * =============================================================================
 * CHANGER SON MOT DE PASSE
 * =============================================================================
 * Obligatoire à la première connexion (mot de passe provisoire donné par le
 * gérant) : l'application reste sur cet écran tant qu'il n'est pas changé.
 * Règle (identique à l'API) : 8 caractères minimum, au moins une lettre et
 * un chiffre, différent de l'ancien.
 * =============================================================================
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, messageErreur } from '@/api/client';
import { EnTete } from '@/components/EnTete';
import { useMessages } from '@/components/Messages';
import { Bouton, Carte, Champ } from '@/components/ui';
import { useSession } from '@/session/SessionContext';
import { couleurs, espaces, rayons, textes } from '@/theme';

export default function MotDePasse() {
  const { utilisateur, actualiser, deconnecter } = useSession();
  const router = useRouter();
  const message = useMessages();
  const provisoire = !!utilisateur?.doitChangerMdp;
  const [ancien, setAncien] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);

  const regles = [
    { ok: nouveau.length >= 8, texte: '8 caractères minimum' },
    { ok: /[A-Za-z]/.test(nouveau), texte: 'Au moins une lettre' },
    { ok: /\d/.test(nouveau), texte: 'Au moins un chiffre' },
    { ok: !!nouveau && nouveau === confirmation, texte: 'Les deux saisies sont identiques' },
  ];
  const valide = !!ancien && regles.every((r) => r.ok);

  async function enregistrer() {
    if (!valide || enCours) return;
    setErreur('');
    setEnCours(true);
    try {
      const r = await api.envoyer<null>('POST', '/auth/mot-de-passe', { ancienMotDePasse: ancien, nouveauMotDePasse: nouveau });
      await actualiser();
      message.succes(r.message || 'Mot de passe modifié');
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <EnTete titre="Mot de passe" sousTitre={provisoire ? 'Première connexion' : undefined} retour={!provisoire} />
      <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
        {provisoire && (
          <View style={styles.info}>
            <Ionicons name="shield-checkmark-outline" size={22} color={couleurs.primaire} />
            <Text style={[textes.corps, { flex: 1, lineHeight: 22 }]}>
              Votre mot de passe est provisoire. Choisissez un mot de passe personnel pour continuer.
            </Text>
          </View>
        )}
        <Carte>
          {!!erreur && <Text style={styles.erreur}>{erreur}</Text>}
          <Champ libelle={provisoire ? 'Mot de passe provisoire' : 'Mot de passe actuel'} icone="lock-closed-outline" motDePasse
            value={ancien} onChangeText={setAncien} autoCapitalize="none" autoComplete="current-password" />
          <Champ libelle="Nouveau mot de passe" icone="key-outline" motDePasse value={nouveau} onChangeText={setNouveau}
            autoCapitalize="none" autoComplete="new-password" />
          <Champ libelle="Confirmer le nouveau mot de passe" icone="key-outline" motDePasse value={confirmation} onChangeText={setConfirmation}
            autoCapitalize="none" autoComplete="new-password" returnKeyType="go" onSubmitEditing={enregistrer} />

          <View style={styles.regles}>
            {regles.map((r) => (
              <View key={r.texte} style={styles.regle}>
                <Ionicons name={r.ok ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={r.ok ? couleurs.succes : couleurs.texteTresDoux} />
                <Text style={[textes.doux, r.ok && { color: couleurs.succes }]}>{r.texte}</Text>
              </View>
            ))}
          </View>

          <Bouton titre="Enregistrer" icone="checkmark" onPress={enregistrer} enCours={enCours} desactive={!valide} />
        </Carte>
        {provisoire && <Bouton titre="Se déconnecter" variante="fantome" onPress={deconnecter} style={{ marginTop: espaces.l }} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  contenu: { padding: espaces.l, paddingBottom: espaces.xxl, width: '100%', maxWidth: 560, alignSelf: 'center' },
  info: {
    flexDirection: 'row', gap: espaces.m, alignItems: 'flex-start', backgroundColor: couleurs.primaireClair,
    borderRadius: rayons.moyen, padding: espaces.l, marginBottom: espaces.l,
  },
  erreur: {
    color: couleurs.danger, backgroundColor: couleurs.dangerClair, padding: espaces.m, borderRadius: rayons.petit,
    marginBottom: espaces.l, fontWeight: '500', fontSize: 15,
  },
  regles: { gap: 6, marginBottom: espaces.l, marginTop: -espaces.s },
  regle: { flexDirection: 'row', alignItems: 'center', gap: espaces.s },
});
