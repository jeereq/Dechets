'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SqueletteListe } from '@/components/Squelette';
import { terrain, texteErreurTerrain } from '@/lib/terrain-api';
import { positionDuTelephone } from '@/lib/geo';
import { IconeApp } from '../espace/IconesApp';
import { Etat } from '../gestion/Petits';
import { heureCourte, type ContexteTerrain } from './contexte';

interface Inscription {
  id: string;
  code: string;
  nom: string;
  telephone: string;
  avenue: string;
  parcelle: string;
  quartier: string | null;
  statut: 'A_VALIDER' | 'ACTIF' | 'SUSPENDU' | 'RESILIE';
  creeLe: string;
  commune: { nom: string };
}

interface DonneesInscription {
  elements: Inscription[];
  communes: Array<{ slug: string; nom: string }>;
  tarifs: Array<{ id: string; nomFr: string }>;
  communeEquipe: string | null;
}

const ETAT: Record<Inscription['statut'], string> = { A_VALIDER: 'À valider', ACTIF: 'Validé', SUSPENDU: 'Suspendu', RESILIE: 'Résilié' };

const VIDE = { nom: '', telephone: '', quartier: '', avenue: '', parcelle: '', repere: '', tarifId: '' };

/** « 0812 345 678 », « 812345678 » ou « +243 812… » donnent « +243812345678 ». */
function telephoneComplet(saisie: string) {
  const chiffres = saisie.replace(/\D/g, '');
  if (chiffres.startsWith('243')) return `+${chiffres}`;
  if (chiffres.startsWith('0')) return `+243${chiffres.slice(1)}`;
  return `+243${chiffres}`;
}

/**
 * Agent commercial sur le terrain : il inscrit un nouvel abonné devant chez lui (avec la position
 * du téléphone), puis le bureau valide le compte. Ses inscriptions des 30 derniers jours sont listées.
 */
export function VueInscrire({ ctx }: { ctx: ContexteTerrain }) {
  const [donnees, setDonnees] = useState<DonneesInscription | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [f, setF] = useState(VIDE);
  const [commune, setCommune] = useState('');
  const [position, setPosition] = useState<{ latitude: number; longitude: number; precision: number } | null>(null);
  const [gps, setGps] = useState<'attente' | 'cherche' | 'ok' | 'erreur'>('attente');
  const [messageGps, setMessageGps] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [faite, setFaite] = useState<{ code: string; nom: string } | null>(null);

  const charger = useCallback(() => {
    terrain<DonneesInscription>('/inscriptions')
      .then((d) => {
        setDonnees(d);
        setCommune((c) => c || d.communeEquipe || d.communes[0]?.slug || '');
      })
      .catch((e) => setErreur(texteErreurTerrain(e)));
  }, []);
  useEffect(charger, [charger]);

  async function prendrePosition() {
    setGps('cherche');
    try {
      const p = await positionDuTelephone({
        indisponible: 'Ce téléphone ne donne pas sa position.',
        refuse: 'La position est refusée : autorisez-la dans les réglages du navigateur.',
        delai: 'La position met trop de temps à venir. Sortez à découvert et réessayez.',
      });
      setPosition(p);
      setGps('ok');
      setMessageGps(`Position prise (± ${Math.round(p.precision)} m).`);
    } catch (e) {
      setGps('erreur');
      setMessageGps((e as Error).message);
    }
  }

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setOccupe(true);
    try {
      const r = await terrain<{ code: string; nom: string }>('/inscriptions', {
        corps: {
          nom: f.nom.trim(),
          telephone: telephoneComplet(f.telephone),
          communeSlug: commune,
          quartier: f.quartier.trim() || undefined,
          avenue: f.avenue.trim(),
          parcelle: f.parcelle.trim(),
          repere: f.repere.trim() || undefined,
          tarifId: f.tarifId || undefined,
          position: position && position.precision <= 150 ? { latitude: position.latitude, longitude: position.longitude, precision: position.precision } : undefined,
        },
      });
      setFaite(r);
      setF(VIDE);
      setPosition(null);
      setGps('attente');
      setMessageGps('');
      ctx.annoncer(`${r.nom} est inscrit (${r.code}). Le bureau va valider le compte.`, true);
      charger();
    } catch (err) {
      ctx.annoncer(texteErreurTerrain(err));
    } finally {
      setOccupe(false);
    }
  }

  if (!donnees) {
    return <div className="app-page">{erreur ? <p className="app-erreur" role="alert">{erreur}</p> : <SqueletteListe n={4} />}</div>;
  }

  const champ = (cle: keyof typeof VIDE) => ({
    value: f[cle],
    onChange: (e: { target: { value: string } }) => setF({ ...f, [cle]: e.target.value }),
  });

  return (
    <div className="app-page tr-inscrire">
      <h1 className="app-page__titre app-page__titre--ordi">Inscrire</h1>
      <section className="app-carte">
        <h2 className="app-titre">Inscrire un abonné</h2>
        <p className="discret">Devant chez la personne : remplissez ses coordonnées et prenez la position. Le bureau valide ensuite le compte et fixe le prix.</p>
        {faite ? (
          <p className="app-info" role="status">
            Dernière inscription : <strong>{faite.nom}</strong> ({faite.code}), à valider par le bureau.
          </p>
        ) : null}
        <form className="tr-inscrire__form" onSubmit={envoyer}>
          <label className="champ">
            <span>Nom de l’abonné</span>
            <input required minLength={2} maxLength={120} autoComplete="off" {...champ('nom')} />
          </label>
          <label className="champ">
            <span>Téléphone</span>
            <input required inputMode="tel" placeholder="0812 345 678" {...champ('telephone')} />
          </label>
          <label className="champ">
            <span>Commune</span>
            <select required value={commune} onChange={(e) => setCommune(e.target.value)}>
              {donnees.communes.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.nom}
                </option>
              ))}
            </select>
          </label>
          <label className="champ">
            <span>Quartier</span>
            <input maxLength={80} {...champ('quartier')} />
          </label>
          <label className="champ">
            <span>Avenue</span>
            <input required minLength={2} maxLength={120} {...champ('avenue')} />
          </label>
          <label className="champ">
            <span>N° de parcelle</span>
            <input required maxLength={20} inputMode="numeric" {...champ('parcelle')} />
          </label>
          <label className="champ tr-inscrire__large">
            <span>Repère (facultatif)</span>
            <input maxLength={200} placeholder="Près de l’église, portail bleu…" {...champ('repere')} />
          </label>
          {donnees.tarifs.length ? (
            <label className="champ tr-inscrire__large">
              <span>Type d’abonné</span>
              <select {...champ('tarifId')}>
                <option value="">À préciser par le bureau</option>
                {donnees.tarifs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nomFr}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="tr-inscrire__gps tr-inscrire__large">
            <button type="button" className="bouton bouton--secondaire" onClick={() => void prendrePosition()} disabled={gps === 'cherche'}>
              <IconeApp nom="accueil" taille={20} />
              {gps === 'cherche' ? 'Recherche de la position…' : position ? 'Reprendre la position' : 'Prendre la position de l’entrée'}
            </button>
            {messageGps ? (
              <p className={gps === 'erreur' || (position && position.precision > 150) ? 'app-erreur' : 'discret'} role="status">
                {messageGps}
                {position && position.precision > 150 ? ' C’est trop imprécis : elle ne sera pas enregistrée.' : ''}
              </p>
            ) : (
              <p className="discret">Facultatif, mais l’équipe trouvera la maison plus vite.</p>
            )}
          </div>
          <button className="bouton bouton--principal tr-inscrire__large" disabled={occupe || !ctx.enLigne}>
            {occupe ? 'Envoi…' : ctx.enLigne ? 'Inscrire cet abonné' : 'Pas de réseau : réessayez plus tard'}
          </button>
        </form>
      </section>

      <section className="app-carte">
        <h2 className="app-titre">Mes inscriptions (30 jours)</h2>
        {donnees.elements.length === 0 ? (
          <p className="discret">Aucune inscription pour l’instant.</p>
        ) : (
          <ul className="app-liste">
            {donnees.elements.map((m) => (
              <li key={m.id} className="tr-inscription">
                <div>
                  <strong>{m.nom}</strong>
                  <span className="discret">
                    {m.code} · {m.avenue}, n° {m.parcelle} · {m.commune.nom}
                  </span>
                  <span className="discret">
                    {new Date(m.creeLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à {heureCourte(m.creeLe)}
                  </span>
                </div>
                <Etat statut={m.statut === 'A_VALIDER' ? 'RECUE' : m.statut === 'ACTIF' ? 'VALIDE' : 'ANNULEE'} libelle={ETAT[m.statut]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
