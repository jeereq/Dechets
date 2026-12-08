'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { g, texteErreurGestion, type LigneMenage, type Page } from '@/lib/gestion-api';
import { langueGestion, trad, tradf } from '@/lib/i18n-gestion';
import { ouvrirEnTantQue, type EspaceIncarne } from '@/lib/incarnation';
import { useCharge, type ContexteGestion } from './contexte';
import { Chargement, ModaleFormulaire, Onglets, Personne } from './Petits';

interface RoleIncarnable {
  id: string;
  nom: string;
  base: string;
  espace: 'gestion' | 'terrain';
  membres: Array<{ id: string; nom: string; photo: string | null; equipe: string | null }>;
}

type Cible = { roleId: string } | { personnelId: string } | { menageId: string };

const ESPACE: Record<'gestion' | 'terrain', string> = {
  get gestion() {
    return trad('Back-office');
  },
  get terrain() {
    return trad('Application de terrain');
  },
};

/**
 * « Se connecter en tant que » (administrateur) : voir l'application avec les droits d'un rôle,
 * comme une personne de l'équipe, ou comme un abonné. Un bandeau permet ensuite de revenir.
 */
export function ModaleEnTantQue({ ctx, onFermer }: { ctx: ContexteGestion; onFermer: () => void }) {
  const [onglet, setOnglet] = useState<'roles' | 'abonnes'>('roles');
  const { donnees: roles, erreur: erreurRoles, recharger } = useCharge<RoleIncarnable[]>('/incarner', ctx);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState<string | null>(null);

  async function entrer(cible: Cible, cle: string) {
    setErreur(null);
    setOccupe(cle);
    try {
      const r = await g<{ jeton: string; espace: EspaceIncarne }>('/incarner', { corps: cible });
      ouvrirEnTantQue(r.jeton, r.espace, langueGestion());
    } catch (e) {
      setErreur(texteErreurGestion(e));
      setOccupe(null);
    }
  }

  return (
    <ModaleFormulaire
      titre={trad('Se connecter en tant que…')}
      aide={trad('Voyez l’application exactement comme un rôle, une personne de l’équipe ou un abonné. Un bandeau en haut de l’écran vous ramène à votre compte. La connexion dure deux heures au plus.')}
      onFermer={onFermer}
      onEnvoyer={() => undefined}
      large
      sansPied
    >
      <Onglets
        etiquette={trad('Se connecter en tant que…')}
        onglets={[
          { id: 'roles', libelle: trad('Rôles et équipe') },
          { id: 'abonnes', libelle: trad('Abonnés') },
        ]}
        actif={onglet}
        onChange={setOnglet}
      />
      {erreur ? <p className="gs-vide gs-vide--erreur" role="alert">{erreur}</p> : null}

      {onglet === 'roles' ? (
        !roles ? (
          <Chargement erreur={erreurRoles} onReessayer={recharger} />
        ) : (
          <div className="et-roles">
            {roles.map((r) => (
              <section key={r.id} className="et-role">
                <header className="et-role__tete">
                  <div>
                    <h3>{trad(r.nom)}</h3>
                    <span className="gs-discret">{ESPACE[r.espace]}</span>
                  </div>
                  <button
                    type="button"
                    className="gs-bouton"
                    disabled={occupe !== null}
                    onClick={() => void entrer({ roleId: r.id }, r.id)}
                  >
                    {occupe === r.id ? trad('Ouverture…') : trad('Aperçu du rôle')}
                  </button>
                </header>
                {r.membres.length === 0 ? (
                  <p className="gs-discret">{trad('Personne n’a encore ce rôle : l’aperçu montre ses pages et ses droits.')}</p>
                ) : (
                  <ul className="et-membres">
                    {r.membres.map((m) => (
                      <li key={m.id}>
                        <Personne nom={m.nom} detail={m.equipe ?? undefined} photo={m.photo} />
                        <button
                          type="button"
                          className="gs-bouton gs-bouton--plein"
                          disabled={occupe !== null}
                          aria-label={tradf('Se connecter en tant que {0}', m.nom)}
                          onClick={() => void entrer({ personnelId: m.id }, m.id)}
                        >
                          {occupe === m.id ? trad('Ouverture…') : trad('Se connecter')}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )
      ) : (
        <ChoixAbonne occupe={occupe} onChoisir={(id) => void entrer({ menageId: id }, id)} />
      )}
    </ModaleFormulaire>
  );
}

function ChoixAbonne({ occupe, onChoisir }: { occupe: string | null; onChoisir: (id: string) => void }) {
  const [saisie, setSaisie] = useState('');
  const [recherche, setRecherche] = useState('');
  const [resultats, setResultats] = useState<LigneMenage[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    g<Page<LigneMenage>>(`/menages?taille=8${recherche ? `&q=${encodeURIComponent(recherche)}` : ''}`)
      .then((r) => actif && setResultats(r.elements))
      .catch((e) => actif && setErreur(texteErreurGestion(e)));
    return () => {
      actif = false;
    };
  }, [recherche]);

  function chercher(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    setResultats(null);
    setRecherche(saisie.trim());
  }

  return (
    <div className="et-abonnes">
      {/* Pas de <form> imbriqué dans celui de la fenêtre : Entrée lance la recherche. */}
      <div className="gs-filtres" role="search">
        <input
          className="gs-champ"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') chercher(e);
          }}
          placeholder={trad('Nom, n° d’abonné ou téléphone')}
          aria-label={trad('Chercher un abonné')}
        />
        <button type="button" className="gs-bouton gs-bouton--plein" onClick={chercher}>
          {trad('Chercher')}
        </button>
      </div>
      {erreur ? <p className="gs-vide gs-vide--erreur" role="alert">{erreur}</p> : null}
      {!resultats ? (
        <Chargement erreur={null} />
      ) : resultats.length === 0 ? (
        <p className="gs-discret">{trad('Aucun abonné ne correspond.')}</p>
      ) : (
        <ul className="et-membres">
          {resultats.map((m) => (
            <li key={m.id}>
              <Personne nom={m.nom} detail={`${m.code} · ${m.commune.nom}`} />
              <button
                type="button"
                className="gs-bouton gs-bouton--plein"
                disabled={occupe !== null}
                aria-label={tradf('Ouvrir l’espace de {0}', m.nom)}
                onClick={() => onChoisir(m.id)}
              >
                {occupe === m.id ? trad('Ouverture…') : trad('Ouvrir son espace')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
