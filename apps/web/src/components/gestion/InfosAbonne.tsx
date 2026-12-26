'use client';

import { canalOuvert, useCanaux } from '@/lib/canaux';
import { useEffect, useState } from 'react';
import type { CommunePublique } from '@benime/shared';
import { getCommunes } from '@/lib/api';
import { g, type DetailMenage } from '@/lib/gestion-api';
import { trad, tradf } from '@/lib/i18n-gestion';
import { Section } from './ChampsFormulaire';
import { useAction, type ContexteGestion } from './contexte';
import { Confirmer, ModaleFormulaire } from './Petits';

/** Modifier les coordonnées d'un abonné : nom, téléphone, adresse, langue et alertes. */
export function ModaleInfosAbonne({ ctx, m, onFermer, onFini }: { ctx: ContexteGestion; m: DetailMenage; onFermer: () => void; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const [communes, setCommunes] = useState<CommunePublique[]>([]);
  const canaux = useCanaux();
  const [s, setS] = useState({
    nom: m.nom,
    telephone: m.telephone,
    communeSlug: m.commune.slug,
    quartier: m.quartier ?? '',
    avenue: m.avenue,
    parcelle: m.parcelle,
    repere: m.repere ?? '',
    langue: m.langue,
    alerteSms: m.alerteSms,
    alerteWa: m.alerteWa,
  });
  const maj = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    void getCommunes().then(setCommunes);
  }, []);

  const telChange = s.telephone.replace(/\D/g, '') !== m.telephone.replace(/\D/g, '');

  return (
    <ModaleFormulaire
      titre={tradf('Modifier les informations de {0}', m.nom)}
      aide={trad('Nom, téléphone, adresse, langue et alertes. L’abonnement (formule, prix, jours) se modifie à part.')}
      libelle={trad('Enregistrer')}
      large
      occupe={occupe}
      onFermer={onFermer}
      onEnvoyer={() =>
        void agir(
          () =>
            g(`/menages/${m.id}`, {
              methode: 'PATCH',
              corps: {
                nom: s.nom,
                ...(telChange ? { telephone: s.telephone } : {}),
                communeSlug: s.communeSlug,
                quartier: s.quartier.trim() || null,
                avenue: s.avenue,
                parcelle: s.parcelle,
                repere: s.repere.trim() || null,
                langue: s.langue,
                alerteSms: s.alerteSms,
                alerteWa: s.alerteWa,
              },
            }),
          trad('Informations enregistrées.'),
          onFini,
        )
      }
    >
      <Section titre={trad('Identité et adresse')}>
        <div className="gs-modale__deux">
          <label>
            {trad('Nom de l’abonné')}
            <input className="gs-champ" value={s.nom} onChange={(e) => maj('nom', e.target.value)} required minLength={2} maxLength={120} autoFocus />
          </label>
          <label>
            {trad('Téléphone')}
            <input className="gs-champ" type="tel" value={s.telephone} onChange={(e) => maj('telephone', e.target.value)} required minLength={9} />
          </label>
          <label>
            {trad('Commune')}
            <select className="gs-champ" value={s.communeSlug} onChange={(e) => maj('communeSlug', e.target.value)} required>
              {communes.length === 0 ? <option value={m.commune.slug}>{m.commune.nom}</option> : null}
              {communes.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.nom}
                </option>
              ))}
            </select>
          </label>
          <label>
            {trad('Quartier')}
            <input className="gs-champ" value={s.quartier} onChange={(e) => maj('quartier', e.target.value)} maxLength={80} />
          </label>
          <label>
            {trad('Avenue')}
            <input className="gs-champ" value={s.avenue} onChange={(e) => maj('avenue', e.target.value)} required minLength={2} maxLength={120} />
          </label>
          <label>
            {trad('Numéro de parcelle')}
            <input className="gs-champ" value={s.parcelle} onChange={(e) => maj('parcelle', e.target.value)} required maxLength={40} />
          </label>
          <label>
            {trad('Repère (facultatif)')}
            <input className="gs-champ" value={s.repere} onChange={(e) => maj('repere', e.target.value)} maxLength={200} />
          </label>
        </div>
        {telChange ? <p className="gs-modale__note">{trad('Nouveau numéro : l’abonné se connectera désormais avec ce numéro (son mot de passe est conservé).')}</p> : null}
      </Section>

      <Section titre={trad('Langue et alertes')}>
        <div className="gs-modale__deux">
          <label>
            {trad('Langue des messages')}
            <select className="gs-champ" value={s.langue} onChange={(e) => maj('langue', e.target.value as 'FR' | 'EN')}>
              <option value="FR">{trad('Français')}</option>
              <option value="EN">{trad('English')}</option>
            </select>
          </label>
          {/* Seuls les canaux ouverts par la direction (Réglages › Messages) sont proposés. */}
          {canalOuvert(canaux, 'SMS') || canalOuvert(canaux, 'WHATSAPP') ? (
            <fieldset className="gs-cases">
              <legend>{trad('Alertes')}</legend>
              {canalOuvert(canaux, 'SMS') ? (
                <label>
                  <input type="checkbox" checked={s.alerteSms} onChange={(e) => maj('alerteSms', e.target.checked)} />
                  SMS
                </label>
              ) : null}
              {canalOuvert(canaux, 'WHATSAPP') ? (
                <label>
                  <input type="checkbox" checked={s.alerteWa} onChange={(e) => maj('alerteWa', e.target.checked)} />
                  {trad('WhatsApp')}
                </label>
              ) : null}
            </fieldset>
          ) : null}
        </div>
      </Section>
    </ModaleFormulaire>
  );
}

/**
 * Supprimer un abonné : possible tant qu'il n'a ni paiement, ni passage, ni demande.
 * Sinon on propose de le résilier (son historique reste).
 */
export function SupprimerAbonne({ ctx, m, onSupprime, onResilie }: { ctx: ContexteGestion; m: DetailMenage; onSupprime: () => void; onResilie: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const historique = m.paiements.length + m.passages.length + m.demandes.length > 0;
  if (historique) {
    return m.statut === 'RESILIE' ? null : (
      <Confirmer
        libelle={trad('Résilier')}
        question={trad('Cet abonné a un historique (paiements, passages ou demandes) : il ne peut pas être supprimé. Le résilier arrête le service et garde son historique. Continuer ?')}
        occupe={occupe}
        onConfirme={() => void agir(() => g(`/menages/${m.id}`, { methode: 'PATCH', corps: { statut: 'RESILIE' } }), trad('Abonnement résilié.'), onResilie)}
      />
    );
  }
  return (
    <Confirmer
      libelle={trad('Supprimer l’abonné')}
      question={tradf('Supprimer définitivement {0} ({1}) ? Son compte et ses informations seront effacés.', m.nom, m.code)}
      occupe={occupe}
      onConfirme={() => void agir(() => g(`/menages/${m.id}`, { methode: 'DELETE' }), tradf('{0} a été supprimé.', m.nom), onSupprime)}
    />
  );
}
