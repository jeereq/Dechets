'use client';

import { canalOuvert, useCanaux } from '@/lib/canaux';
import { useEffect, useState } from 'react';
import type { CommunePublique } from '@benime/shared';
import { getCommunes } from '@/lib/api';
import { g, type EquipeGestion } from '@/lib/gestion-api';
import { useDevises } from './ChampMontant';
import { abonnementVide, ChampsAbonnement, corpsAbonnement, erreurAbonnement, JOURS_LONGS, useGrille, type SaisieAbonnement } from './ChampsAbonnement';
import { Section } from './ChampsFormulaire';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { ModaleFormulaire } from './Petits';
import { trad, tradf } from '@/lib/i18n-gestion';

/** Une équipe et ses jours : « Équipe 1 · mardi, samedi ». */
const libelleEquipe = (e: EquipeGestion) => `${e.nom}${e.jours.length ? ` · ${e.jours.map((j) => JOURS_LONGS[j - 1]).join(', ')}` : ''}`;

/**
 * Inscription d'un abonné par l'équipe (au bureau ou chez lui). Le compte est actif tout de suite et
 * l'abonné reçoit un SMS de bienvenue avec son numéro. L'équipe de passage n'est choisie que par un chef.
 */
export function FormulaireAbonne({ ctx, onFermer, onCree }: { ctx: ContexteGestion; onFermer: () => void; onCree: (code: string) => void }) {
  const { occupe, agir } = useAction(ctx);
  const { devises } = useDevises(ctx);
  const grille = useGrille();
  const { donnees: equipes } = useCharge<EquipeGestion[]>(ctx.peut('abonnes.gerer') ? '/equipes' : null, ctx);
  const [communes, setCommunes] = useState<CommunePublique[]>([]);
  const canaux = useCanaux();
  const [s, setS] = useState({ nom: '', telephone: '', communeSlug: '', quartier: '', avenue: '', parcelle: '', repere: '', equipeId: '', langue: 'FR', alerteSms: true, alerteWa: true });
  const [abo, setAbo] = useState<SaisieAbonnement>(abonnementVide());
  const maj = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    void getCommunes().then(setCommunes);
  }, []);

  const commune = communes.find((c) => c.slug === s.communeSlug);
  const ouvertes = communes.filter((c) => c.statut === 'OUVERTE');
  const autres = communes.filter((c) => c.statut !== 'OUVERTE');
  const incoherence = erreurAbonnement(abo);

  function choisirEquipe(id: string) {
    maj('equipeId', id);
    // Sans jours choisis, ceux de l'équipe sont proposés.
    const e = (equipes ?? []).find((x) => x.id === id);
    if (e && abo.formule === 'MENSUELLE' && abo.jours.length === 0 && e.jours.length) {
      setAbo({ ...abo, jours: [...e.jours].sort(), evacuations: String(e.jours.length) });
    }
  }

  return (
    <ModaleFormulaire
      titre={trad('Ajouter un abonné')}
      aide={trad('Le compte est actif tout de suite. L’abonné reçoit un SMS de bienvenue avec son numéro et peut se connecter avec son téléphone.')}
      libelle={trad('Enregistrer l’abonné')}
      large
      occupe={occupe}
      desactive={Boolean(incoherence)}
      onFermer={onFermer}
      onEnvoyer={() => {
        let code = '';
        void agir(
          async () => {
            const r = await g<{ code: string }>('/menages', {
              corps: {
                nom: s.nom,
                telephone: s.telephone,
                communeSlug: s.communeSlug,
                quartier: s.quartier || null,
                avenue: s.avenue,
                parcelle: s.parcelle,
                repere: s.repere || null,
                ...corpsAbonnement(abo),
                equipeId: s.equipeId || null,
                langue: s.langue,
                alerteSms: s.alerteSms,
                alerteWa: s.alerteWa,
              },
            });
            code = r.code;
            return r;
          },
          '',
          () => {
            ctx.annoncer(tradf('{0} est inscrit : abonné n° {1}. Un SMS de bienvenue lui est envoyé.', s.nom, code), true);
            onCree(code);
          },
        );
      }}
    >
      <Section titre={trad('Identité et adresse')}>
        <div className="gs-modale__deux">
          <label>
            {trad('Nom de l’abonné')}
            <input className="gs-champ" value={s.nom} onChange={(e) => maj('nom', e.target.value)} required minLength={2} maxLength={120} placeholder={trad('Famille Kasongo, Restaurant Le Palmier…')} autoFocus />
          </label>
          <label>
            {trad('Téléphone')}
            <input className="gs-champ" type="tel" value={s.telephone} onChange={(e) => maj('telephone', e.target.value)} required minLength={9} placeholder="081 234 5678" />
          </label>
          <label>
            {trad('Commune')}
            <select className="gs-champ" value={s.communeSlug} onChange={(e) => maj('communeSlug', e.target.value)} required>
              <option value="">{trad('Choisir…')}</option>
              <optgroup label={trad('Desservies')}>
                {ouvertes.map((c) => <option key={c.slug} value={c.slug}>{c.nom}</option>)}
              </optgroup>
              <optgroup label={trad('Pas encore desservies')}>
                {autres.map((c) => <option key={c.slug} value={c.slug}>{c.nom}</option>)}
              </optgroup>
            </select>
          </label>
          <label>
            {trad('Quartier')}
            <input className="gs-champ" value={s.quartier} onChange={(e) => maj('quartier', e.target.value)} maxLength={80} placeholder={trad('Bon Marché')} />
          </label>
          <label>
            {trad('Avenue')}
            <input className="gs-champ" value={s.avenue} onChange={(e) => maj('avenue', e.target.value)} required minLength={2} maxLength={120} placeholder={trad('Avenue de la Paix')} />
          </label>
          <label>
            {trad('Numéro de parcelle')}
            <input className="gs-champ" value={s.parcelle} onChange={(e) => maj('parcelle', e.target.value)} required maxLength={40} placeholder="12" />
          </label>
          <label>
            {trad('Repère (facultatif)')}
            <input className="gs-champ" value={s.repere} onChange={(e) => maj('repere', e.target.value)} maxLength={200} placeholder={trad('En face de la pharmacie')} />
          </label>
        </div>
        {commune && commune.statut !== 'OUVERTE' ? (
          <p className="gs-modale__note">
            {commune.nom} {trad('n’est pas encore desservie : le compte sera créé, et l’abonné sera prévenu à l’ouverture du service.')}
          </p>
        ) : null}
      </Section>

      <Section titre={trad('Abonnement')}>
        <ChampsAbonnement s={abo} onChange={setAbo} devises={devises} grille={grille} />
        <div className="gs-modale__deux">
          {ctx.peut('abonnes.gerer') ? (
            <label>
              {trad('Équipe de passage')}
              <select className="gs-champ" value={s.equipeId} onChange={(e) => choisirEquipe(e.target.value)}>
                <option value="">{trad('À choisir plus tard')}</option>
                {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{libelleEquipe(e)}</option>)}
              </select>
            </label>
          ) : null}
          <label>
            {trad('Langue des messages')}
            <select className="gs-champ" value={s.langue} onChange={(e) => maj('langue', e.target.value)}>
              <option value="FR">{trad('Français')}</option>
              <option value="EN">{trad('English')}</option>
            </select>
          </label>
        </div>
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
        {incoherence ? <p className="gs-modale__note">{incoherence}</p> : null}
      </Section>
    </ModaleFormulaire>
  );
}
