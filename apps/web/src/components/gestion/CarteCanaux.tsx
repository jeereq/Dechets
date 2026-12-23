'use client';

import { useEffect, useState } from 'react';
import { g } from '@/lib/gestion-api';
import { trad, tradf } from '@/lib/i18n-gestion';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { Chargement } from './Petits';

type Canal = 'SMS' | 'WHATSAPP' | 'PUSH';
const CANAUX: Canal[] = ['SMS', 'WHATSAPP', 'PUSH'];

interface TypeMessage {
  id: string;
  public: 'abonnes' | 'equipes' | 'prospects';
  libelle: string;
  detail: string;
  permis: Canal[];
  defaut: Canal[];
}

interface EtatCanaux {
  globaux: Record<Canal, boolean>;
  choix: Record<string, Canal[]>;
  repliSms: boolean;
  types: TypeMessage[];
  branches: Record<Canal, boolean>;
  appareils: { abonnes: number; equipes: number };
}

const NOM: Record<Canal, string> = { SMS: trad('SMS'), WHATSAPP: trad('WhatsApp'), PUSH: trad('Notification push') };
const COURT: Record<Canal, string> = { SMS: trad('SMS'), WHATSAPP: trad('WhatsApp'), PUSH: trad('Push') };
const AIDE: Record<Canal, string> = {
  SMS: trad('Le message part sur le téléphone, même sans internet.'),
  WHATSAPP: trad('Le message arrive dans WhatsApp.'),
  PUSH: trad('Notification sur le téléphone, pour ceux qui l’ont activée dans leur espace ou l’application terrain. Gratuite.'),
};
const PUBLICS: Array<{ id: TypeMessage['public']; titre: string }> = [
  { id: 'abonnes', titre: trad('Messages aux abonnés') },
  { id: 'equipes', titre: trad('Messages aux équipes') },
  { id: 'prospects', titre: trad('Personnes sans compte') },
];

/**
 * Canaux de communication : la direction ouvre les canaux utilisés par la plateforme (un, deux ou les trois),
 * puis choisit pour chaque type de message par où il part.
 */
export function CarteCanaux({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<EtatCanaux>('/reglages/canaux', ctx);
  const { occupe, agir } = useAction(ctx);
  const [s, setS] = useState<Pick<EtatCanaux, 'globaux' | 'choix' | 'repliSms'> | null>(null);

  useEffect(() => {
    if (donnees) setS({ globaux: { ...donnees.globaux }, choix: structuredClone(donnees.choix), repliSms: donnees.repliSms });
  }, [donnees]);

  if (!donnees || !s) return <Chargement erreur={erreur} onReessayer={recharger} />;

  const modifie = JSON.stringify(s) !== JSON.stringify({ globaux: donnees.globaux, choix: donnees.choix, repliSms: donnees.repliSms });
  const aucunGlobal = !s.globaux.SMS && !s.globaux.WHATSAPP && !s.globaux.PUSH;
  const codesSansCanal = (s.choix.codes ?? []).length === 0;

  const basculer = (type: string, canal: Canal) =>
    setS((x) => {
      if (!x) return x;
      const liste = x.choix[type] ?? [];
      return { ...x, choix: { ...x.choix, [type]: liste.includes(canal) ? liste.filter((c) => c !== canal) : CANAUX.filter((c) => c === canal || liste.includes(c)) } };
    });
  const tousPour = (canal: Canal, oui: boolean) =>
    setS((x) => {
      if (!x) return x;
      const choix = { ...x.choix };
      for (const t of donnees.types) {
        if (!t.permis.includes(canal)) continue;
        const liste = choix[t.id] ?? [];
        choix[t.id] = oui ? CANAUX.filter((c) => c === canal || liste.includes(c)) : liste.filter((c) => c !== canal);
      }
      return { ...x, choix };
    });

  /** Ce qui partira vraiment pour ce type : son choix, moins les canaux coupés pour tous. */
  const resume = (t: TypeMessage) => {
    const effectifs = (s.choix[t.id] ?? []).filter((c) => s.globaux[c]);
    if (t.id === 'codes' && effectifs.length === 0) return trad('SMS (toujours, pour pouvoir se connecter)');
    return effectifs.length ? effectifs.map((c) => COURT[c]).join(' + ') : trad('Aucun envoi');
  };

  return (
    <form
      className="gs-panneau gs-theme gs-canaux"
      onSubmit={(e) => {
        e.preventDefault();
        void agir(() => g('/reglages/canaux', { methode: 'PUT', corps: s }), trad('Canaux de communication enregistrés.'), recharger);
      }}
    >
      <header className="gs-theme__tete">
        <h2>{trad('Canaux de communication')}</h2>
        <p className="gs-discret">{trad('Choisissez les canaux utilisés par BENIME (un, deux ou les trois), puis, pour chaque type de message, par où il part. Les abonnés gardent leur choix SMS / WhatsApp dans leur profil.')}</p>
      </header>

      <fieldset className="gs-theme__groupe">
        <legend>{trad('Canaux utilisés')}</legend>
        <div className="gs-canaux__globaux">
          {CANAUX.map((c) => (
            <label key={c} className={`gs-canal${s.globaux[c] ? ' gs-canal--actif' : ''}`}>
              <input type="checkbox" checked={s.globaux[c]} onChange={(e) => setS({ ...s, globaux: { ...s.globaux, [c]: e.target.checked } })} />
              <span>
                <strong>{NOM[c]}</strong>
                <span className="gs-discret">{AIDE[c]}</span>
                {!donnees.branches[c] ? <span className="gs-canal__note">{trad('Pas encore branché : les messages sont seulement notés, rien ne part.')}</span> : null}
                {c === 'PUSH' ? (
                  <span className="gs-discret">{tradf('Activées sur {0} téléphone(s) d’abonnés et {1} de l’équipe.', donnees.appareils.abonnes, donnees.appareils.equipes)}</span>
                ) : null}
              </span>
            </label>
          ))}
        </div>
        {aucunGlobal ? <p className="app-erreur">{trad('Gardez au moins un canal ouvert.')}</p> : null}
        <div className="gs-options gs-canaux__repli">
        <label className="gs-interrupteur">
          <input type="checkbox" checked={s.repliSms} onChange={(e) => setS({ ...s, repliSms: e.target.checked })} />
          <span>
            {trad('Si personne n’est joignable par les canaux choisis, envoyer quand même par SMS')}
            <span className="gs-discret">{trad('Par exemple un message prévu en push seulement, pour un abonné qui n’a pas activé les notifications. Ne s’applique pas aux actualités.')}</span>
          </span>
        </label>
        </div>
      </fieldset>

      {PUBLICS.map((pub) => {
        const types = donnees.types.filter((t) => t.public === pub.id);
        return (
          <fieldset key={pub.id} className="gs-theme__groupe">
            <legend>{pub.titre}</legend>
            <div className="gs-tableau-boite">
              <table className="gs-tableau gs-canaux__table">
                <thead>
                  <tr>
                    <th>{trad('Message')}</th>
                    {CANAUX.map((c) => (
                      <th key={c} className="gs-centre">
                        {COURT[c]}
                        {types.some((t) => t.permis.includes(c)) && s.globaux[c] ? (
                          <span className="gs-canaux__tous">
                            <button type="button" className="gs-lien" onClick={() => tousPour(c, true)}>{trad('tous')}</button>
                            {' · '}
                            <button type="button" className="gs-lien" onClick={() => tousPour(c, false)}>{trad('aucun')}</button>
                          </span>
                        ) : null}
                      </th>
                    ))}
                    <th>{trad('Part par')}</th>
                  </tr>
                </thead>
                <tbody>
                  {types.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{trad(t.libelle)}</strong>
                        <span className="gs-discret">{trad(t.detail)}</span>
                      </td>
                      {CANAUX.map((c) => {
                        const permis = t.permis.includes(c);
                        return (
                          <td key={c} className="gs-centre">
                            {permis ? (
                              <input
                                type="checkbox"
                                aria-label={tradf('{0} par {1}', trad(t.libelle), NOM[c])}
                                checked={(s.choix[t.id] ?? []).includes(c)}
                                disabled={!s.globaux[c]}
                                onChange={() => basculer(t.id, c)}
                              />
                            ) : (
                              <span className="gs-discret" title={trad('Pas possible pour ce message')}>—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="gs-canaux__resume">{resume(t)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>
        );
      })}
      {codesSansCanal ? <p className="app-erreur">{trad('Les codes de connexion ont besoin d’au moins un canal (SMS ou WhatsApp).')}</p> : null}

      <div className="gs-theme__pied">
        <button className="gs-bouton gs-bouton--plein" disabled={!modifie || occupe || aucunGlobal || codesSansCanal}>
          {trad('Enregistrer')}
        </button>
        {modifie ? (
          <button type="button" className="gs-bouton" onClick={() => setS({ globaux: { ...donnees.globaux }, choix: structuredClone(donnees.choix), repliSms: donnees.repliSms })}>
            {trad('Annuler les changements')}
          </button>
        ) : null}
      </div>
    </form>
  );
}
