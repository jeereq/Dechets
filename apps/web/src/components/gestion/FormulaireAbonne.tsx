'use client';

import { useEffect, useState } from 'react';
import type { CommunePublique } from '@benime/shared';
import { getCommunes } from '@/lib/api';
import { g, type EquipeGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { ModaleFormulaire } from './Petits';

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** Une équipe et ses jours : « Équipe 1 · mardi, samedi ». */
const libelleEquipe = (e: EquipeGestion) => `${e.nom}${e.jours.length ? ` · ${e.jours.map((j) => JOURS[j - 1]).join(', ')}` : ''}`;

function ListeEquipes({ ctx, valeur, onChange }: { ctx: ContexteGestion; valeur: string; onChange: (v: string) => void }) {
  const { donnees } = useCharge<EquipeGestion[]>('/equipes', ctx);
  return (
    <label>
      Équipe de passage
      <select className="gs-champ" value={valeur} onChange={(e) => onChange(e.target.value)}>
        <option value="">À choisir plus tard</option>
        {(donnees ?? []).map((e) => (
          <option key={e.id} value={e.id}>{libelleEquipe(e)}</option>
        ))}
      </select>
    </label>
  );
}

/**
 * Inscription d'un abonné par l'équipe (au bureau ou chez lui). Le compte est actif tout de suite et
 * l'abonné reçoit un SMS de bienvenue avec son numéro. L'équipe de passage n'est choisie que par un chef.
 */
export function FormulaireAbonne({ ctx, onFermer, onCree }: { ctx: ContexteGestion; onFermer: () => void; onCree: (code: string) => void }) {
  const { occupe, agir } = useAction(ctx);
  const [communes, setCommunes] = useState<CommunePublique[]>([]);
  const [s, setS] = useState({
    nom: '',
    telephone: '',
    communeSlug: '',
    avenue: '',
    parcelle: '',
    repere: '',
    formule: 'MENSUELLE',
    equipeId: '',
    langue: 'FR',
    alerteSms: true,
    alerteWa: true,
  });
  const maj = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    void getCommunes().then(setCommunes);
  }, []);

  const commune = communes.find((c) => c.slug === s.communeSlug);
  const ouvertes = communes.filter((c) => c.statut === 'OUVERTE');
  const autres = communes.filter((c) => c.statut !== 'OUVERTE');

  return (
    <ModaleFormulaire
      titre="Ajouter un abonné"
      aide="Le compte est actif tout de suite. L’abonné reçoit un SMS de bienvenue avec son numéro et peut se connecter avec son téléphone."
      libelle="Enregistrer l’abonné"
      large
      occupe={occupe}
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
                avenue: s.avenue,
                parcelle: s.parcelle,
                repere: s.repere || null,
                formule: s.formule,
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
            ctx.annoncer(`${s.nom} est inscrit : abonné n° ${code}. Un SMS de bienvenue lui est envoyé.`, true);
            onCree(code);
          },
        );
      }}
    >
      <h3 className="gs-modale__section">Identité et adresse</h3>
      <div className="gs-modale__deux">
        <label>
          Nom du ménage
          <input className="gs-champ" value={s.nom} onChange={(e) => maj('nom', e.target.value)} required minLength={2} maxLength={120} placeholder="Ménage Kasongo" autoFocus />
        </label>
        <label>
          Téléphone
          <input className="gs-champ" type="tel" value={s.telephone} onChange={(e) => maj('telephone', e.target.value)} required minLength={9} placeholder="081 234 5678" />
        </label>
        <label>
          Commune
          <select className="gs-champ" value={s.communeSlug} onChange={(e) => maj('communeSlug', e.target.value)} required>
            <option value="">Choisir…</option>
            <optgroup label="Desservies">
              {ouvertes.map((c) => <option key={c.slug} value={c.slug}>{c.nom}</option>)}
            </optgroup>
            <optgroup label="Pas encore desservies">
              {autres.map((c) => <option key={c.slug} value={c.slug}>{c.nom}</option>)}
            </optgroup>
          </select>
        </label>
        <label>
          Avenue
          <input className="gs-champ" value={s.avenue} onChange={(e) => maj('avenue', e.target.value)} required minLength={2} maxLength={120} placeholder="Avenue de la Paix" />
        </label>
        <label>
          Numéro de parcelle
          <input className="gs-champ" value={s.parcelle} onChange={(e) => maj('parcelle', e.target.value)} required maxLength={40} placeholder="12" />
        </label>
        <label>
          Repère (facultatif)
          <input className="gs-champ" value={s.repere} onChange={(e) => maj('repere', e.target.value)} maxLength={200} placeholder="En face de la pharmacie" />
        </label>
      </div>
      {commune && commune.statut !== 'OUVERTE' ? (
        <p className="gs-modale__note">
          {commune.nom} n’est pas encore desservie : le compte sera créé, et l’abonné sera prévenu à l’ouverture du service.
        </p>
      ) : null}

      <h3 className="gs-modale__section">Abonnement</h3>
      <div className="gs-modale__deux">
        <label>
          Formule
          <select className="gs-champ" value={s.formule} onChange={(e) => maj('formule', e.target.value)}>
            <option value="MENSUELLE">Mensuelle</option>
            <option value="PAR_PASSAGE">Par passage</option>
          </select>
        </label>
        {ctx.estChef ? <ListeEquipes ctx={ctx} valeur={s.equipeId} onChange={(v) => maj('equipeId', v)} /> : null}
        <label>
          Langue des messages
          <select className="gs-champ" value={s.langue} onChange={(e) => maj('langue', e.target.value)}>
            <option value="FR">Français</option>
            <option value="EN">English</option>
          </select>
        </label>
      </div>
      <fieldset className="gs-cases">
        <legend>Alertes</legend>
        <label>
          <input type="checkbox" checked={s.alerteSms} onChange={(e) => maj('alerteSms', e.target.checked)} />
          SMS
        </label>
        <label>
          <input type="checkbox" checked={s.alerteWa} onChange={(e) => maj('alerteWa', e.target.checked)} />
          WhatsApp
        </label>
      </fieldset>
    </ModaleFormulaire>
  );
}
