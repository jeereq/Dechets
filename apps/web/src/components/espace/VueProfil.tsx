'use client';

import { InstallerApp } from '@/components/InstallerApp';
import { useState } from 'react';
import { FormulaireMotDePasse } from '@/components/auth/FormulaireMotDePasse';
import { textesMenage } from '@/components/auth/textes';
import { canalOuvert, useCanaux } from '@/lib/canaux';
import { CartePush } from '@/components/push/CartePush';
import { appeler, garderJeton, type Formule, type Menage } from '@/lib/espace-api';
import { formaterPrix } from '@/lib/format';
import { estSessionExpiree, texteErreur, type Contexte } from './contexte';
import { IconeApp } from './IconesApp';
import { remplir } from './utilitaires';
import { positionDuTelephone } from '@/lib/geo';
import { ErreurEnvoi, IMAGE_MAX, TYPES_IMAGE, envoyerVersCloudinary, type SignatureEnvoi } from '@/lib/envoi-image';
import { imageOptimisee } from '@/lib/images';

export function VueProfil({ ctx, onSortie }: { ctx: Contexte; onSortie: () => void }) {
  const { t, menage } = ctx;
  const [nom, setNom] = useState(menage.nom);
  const [repere, setRepere] = useState(menage.repere ?? '');
  const [langue, setLangue] = useState(menage.langue);
  const [alerteSms, setAlerteSms] = useState(menage.alerteSms);
  const [alerteWa, setAlerteWa] = useState(menage.alerteWa);
  const canaux = useCanaux();
  const [formule, setFormule] = useState<Formule>(menage.formule);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  async function enregistrer(event: React.FormEvent) {
    event.preventDefault();
    setOccupe(true);
    setMessage(null);
    try {
      const maj = await appeler<Menage>('/moi', {
        methode: 'PATCH',
        corps: { nom, repere: repere.trim() || null, langue, alerteSms, alerteWa, formule },
      });
      ctx.majMenage(maj);
      setMessage({ ok: true, texte: t.profil.enregistre });
    } catch (e) {
      if (estSessionExpiree(e)) ctx.expirer();
      else setMessage({ ok: false, texte: texteErreur(e, t) });
    } finally {
      setOccupe(false);
    }
  }

  function sortir() {
    garderJeton(null);
    onSortie();
  }

  const nomsJours = t.profil.nomsJours as readonly string[];
  const jours = listeLisible((menage.joursPassage ?? []).map((j) => nomsJours[j - 1]).filter(Boolean), ctx.locale === 'en' ? 'and' : 'et');

  return (
    <div className="app-page">
      <button className="app-retour" onClick={() => ctx.aller('accueil')}>
        <IconeApp nom="retour" />
        {t.onglets.accueil}
      </button>
      <h1 className="app-page__titre">{t.profil.titre}</h1>

      <section className="app-carte">
        <div className="app-profil-tete">
          <PhotoMoi ctx={ctx} />
          <div>
            <h2 className="app-profil-tete__nom">{menage.nom}</h2>
            <p className="app-profil-tete__code">{remplir(t.profil.abonne, { code: menage.code })}</p>
          </div>
        </div>
        <dl className="app-recap">
          <div>
            <dt>{t.profil.telephone}</dt>
            <dd>{menage.telephone}</dd>
          </div>
          <div>
            <dt>{t.profil.adresse}</dt>
            <dd>
              {menage.avenue}, {menage.parcelle} · {menage.commune.nom}
            </dd>
          </div>
          <div>
            <dt>{t.profil.formule}</dt>
            <dd>
              {menage.formule === 'MENSUELLE' ? t.inscription.mensuelle : t.inscription.parPassage}
              <span className="app-recap__plus">{jours ? remplir(t.profil.joursAide, { jours }) : t.profil.joursAucun}</span>
            </dd>
          </div>
        </dl>
      </section>

      <PositionMoi ctx={ctx} />
      <InstallerApp langue={ctx.locale} nomApp="My BENIME" />

      <CartePush appel={appeler} textes={t.profil.push} cible="abonnes" />

      <form className="app-carte app-formulaire" onSubmit={enregistrer}>
        <div className="champ">
          <label htmlFor="pr-nom">{t.profil.nom}</label>
          <input id="pr-nom" value={nom} onChange={(e) => setNom(e.target.value)} required minLength={2} />
        </div>
        <div className="champ">
          <label htmlFor="pr-repere">{t.profil.repere}</label>
          <input id="pr-repere" value={repere} onChange={(e) => setRepere(e.target.value)} />
        </div>

        <fieldset className="app-choix">
          <legend>{t.profil.langue}</legend>
          <div className="app-segment">
            {(['FR', 'EN'] as const).map((l) => (
              <label key={l} className={`app-segment__option${langue === l ? ' app-segment__option--actif' : ''}`}>
                <input type="radio" name="langue" checked={langue === l} onChange={() => setLangue(l)} />
                {l === 'FR' ? 'Français' : 'English'}
              </label>
            ))}
          </div>
        </fieldset>

        {/* Seuls les canaux ouverts par la direction (Réglages › Messages) sont proposés. */}
        {canalOuvert(canaux, 'SMS') || canalOuvert(canaux, 'WHATSAPP') ? (
          <fieldset className="app-choix">
            <legend>{t.profil.alertes}</legend>
            {canalOuvert(canaux, 'SMS') ? (
              <label className="app-interrupteur">
                <input type="checkbox" checked={alerteSms} onChange={(e) => setAlerteSms(e.target.checked)} />
                <span>{t.profil.sms}</span>
              </label>
            ) : null}
            {canalOuvert(canaux, 'WHATSAPP') ? (
              <label className="app-interrupteur">
                <input type="checkbox" checked={alerteWa} onChange={(e) => setAlerteWa(e.target.checked)} />
                <span>{t.profil.whatsapp}</span>
              </label>
            ) : null}
          </fieldset>
        ) : null}

        <fieldset className="app-choix">
          <legend>{t.profil.formule}</legend>
          <div className="app-segment">
            {(
              [
                ['MENSUELLE', t.inscription.mensuelle],
                ['PAR_PASSAGE', t.inscription.parPassage],
              ] as const
            ).map(([valeur, titre]) => (
              <label
                key={valeur}
                className={`app-segment__option${formule === valeur ? ' app-segment__option--actif' : ''}`}
              >
                <input type="radio" name="formule" checked={formule === valeur} onChange={() => setFormule(valeur)} />
                {titre}
              </label>
            ))}
          </div>
          <span className="champ__aide">
            {jours ? `${remplir(t.profil.joursAide, { jours })} ` : ''}
            {formule === 'MENSUELLE'
              ? remplir(t.inscription.mensuelleTexte, { prix: formaterPrix(ctx.prix.mensuel, ctx.prix.deviseMensuel) })
              : remplir(t.inscription.parPassageTexte, { prix: formaterPrix(ctx.prix.passage) })}
          </span>
        </fieldset>

        {message ? (
          <p className={message.ok ? 'app-succes' : 'app-erreur'} role={message.ok ? 'status' : 'alert'}>
            {message.texte}
          </p>
        ) : null}

        <button className="bouton bouton--principal bouton--grand" disabled={occupe}>
          {occupe ? t.profil.envoi : t.profil.enregistrer}
        </button>
      </form>

      <section className="app-carte">
        <h2 className="app-titre">{textesMenage(ctx.locale).compte.titre}</h2>
        <FormulaireMotDePasse
          textes={textesMenage(ctx.locale)}
          defini={menage.motDePasseDefini ?? false}
          texteErreur={(e) => texteErreur(e, t)}
          envoyer={async (corps) => {
            try {
              await appeler('/auth/mot-de-passe', { methode: 'PUT', corps });
            } catch (e) {
              if (estSessionExpiree(e)) ctx.expirer();
              throw e;
            }
          }}
        />
      </section>

      <section className="app-carte">
        <h2 className="app-titre">{t.profil.aide}</h2>
        <a className="bouton bouton--secondaire" href={`tel:${ctx.telService.replace(/[^+\d]/g, '')}`}>
          <IconeApp nom="telephone" taille={20} />
          {t.profil.appeler} · {ctx.telService}
        </a>
      </section>

      {ctx.lancerVisite ? (
        <button className="bouton bouton--secondaire bouton--grand" onClick={ctx.lancerVisite}>
          {ctx.locale === 'en' ? 'Replay the guided tour' : 'Revoir la visite guidée'}
        </button>
      ) : null}
      <button className="bouton bouton--danger-contour bouton--grand" onClick={sortir}>
        {t.profil.deconnexion}
      </button>
    </div>
  );
}

/** L'abonné enregistre la position de son entrée avec le GPS de son téléphone. */
function PositionMoi({ ctx }: { ctx: Contexte }) {
  const { t, menage, locale } = ctx;
  const [etat, setEtat] = useState<{ ok: boolean; texte: string } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const pos = menage.position;
  async function enregistrer() {
    setOccupe(true);
    setEtat(null);
    try {
      const p = await positionDuTelephone({
        indisponible: t.profil.positionIndisponible,
        refuse: t.profil.positionRefusee,
        delai: t.profil.positionDelai,
      });
      if (p.precision > 150) {
        setEtat({ ok: false, texte: remplir(t.profil.positionImprecise, { m: String(Math.round(p.precision)) }) });
        return;
      }
      const maj = await appeler<Menage>('/moi/position', { methode: 'PUT', corps: { latitude: p.latitude, longitude: p.longitude, precision: p.precision } });
      ctx.majMenage(maj);
      setEtat({ ok: true, texte: t.profil.positionOk });
    } catch (e) {
      if (estSessionExpiree(e)) ctx.expirer();
      else setEtat({ ok: false, texte: e instanceof Error && !(e as { statut?: number }).statut ? e.message : texteErreur(e, t) });
    } finally {
      setOccupe(false);
    }
  }
  return (
    <section className="app-carte">
      <h2 className="app-titre">{t.profil.positionTitre}</h2>
      <p className="discret">
        {pos?.le
          ? remplir(t.profil.positionConnue, { date: new Date(pos.le).toLocaleDateString(locale === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) })
          : t.profil.positionAide}
      </p>
      <button type="button" className="bouton bouton--secondaire" onClick={() => void enregistrer()} disabled={occupe}>
        <IconeApp nom="accueil" taille={20} />
        {occupe ? t.profil.positionCherche : pos ? t.profil.positionMaj : t.profil.positionBouton}
      </button>
      {etat ? (
        <p className={etat.ok ? 'app-info' : 'app-erreur'} role={etat.ok ? 'status' : 'alert'}>
          {etat.texte}
        </p>
      ) : null}
    </section>
  );
}

/** « lundi, mercredi et vendredi » */
function listeLisible(elements: string[], et: string): string {
  if (elements.length <= 1) return elements[0] ?? '';
  return `${elements.slice(0, -1).join(', ')} ${et} ${elements[elements.length - 1]}`;
}

/** Photo de profil : choisie sur le téléphone ou l'ordinateur, envoyée directement à Cloudinary. */
function PhotoMoi({ ctx }: { ctx: Contexte }) {
  const { t, menage } = ctx;
  const p = t.profil.photo;
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  async function enregistrer(photo: string) {
    const maj = await appeler<Menage>('/moi', { methode: 'PATCH', corps: { photo } });
    ctx.majMenage(maj);
  }

  async function choisir(event: React.ChangeEvent<HTMLInputElement>) {
    const fichier = event.target.files?.[0];
    event.target.value = '';
    if (!fichier) return;
    if (!TYPES_IMAGE.includes(fichier.type)) return setMessage({ ok: false, texte: p.type });
    if (fichier.size > IMAGE_MAX) return setMessage({ ok: false, texte: p.taille });
    setOccupe(true);
    setMessage(null);
    try {
      const signature = await appeler<SignatureEnvoi>('/moi/photo/signature', { methode: 'POST', corps: {} });
      await enregistrer(await envoyerVersCloudinary(fichier, signature));
      setMessage({ ok: true, texte: p.enregistree });
    } catch (e) {
      if (estSessionExpiree(e)) ctx.expirer();
      else if (e instanceof ErreurEnvoi) setMessage({ ok: false, texte: e.cause === 'reseau' ? p.reseau : p.echec });
      else setMessage({ ok: false, texte: texteErreur(e, t) });
    } finally {
      setOccupe(false);
    }
  }

  async function retirer() {
    setOccupe(true);
    setMessage(null);
    try {
      await enregistrer('');
      setMessage({ ok: true, texte: p.retiree });
    } catch (e) {
      if (estSessionExpiree(e)) ctx.expirer();
      else setMessage({ ok: false, texte: texteErreur(e, t) });
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="app-photo">
      <label className={`app-photo__image${occupe ? ' app-photo__image--envoi' : ''}`} htmlFor="pr-photo" title={menage.photo ? p.changer : p.choisir}>
        {menage.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageOptimisee(menage.photo, 192, 192)} alt="" width={72} height={72} />
        ) : (
          <span aria-hidden="true">{menage.nom.trim().charAt(0).toUpperCase()}</span>
        )}
        <span className="app-photo__pastille" aria-hidden="true">
          <IconeApp nom="photo" />
        </span>
      </label>
      <input id="pr-photo" className="sr-only" type="file" accept={TYPES_IMAGE.join(',')} onChange={choisir} disabled={occupe} />
      <div className="app-photo__actions">
        <label htmlFor="pr-photo" className="app-lien">
          {occupe ? p.envoi : menage.photo ? p.changer : p.choisir}
        </label>
        {menage.photo && !occupe ? (
          <button type="button" className="app-lien app-lien--discret" onClick={() => void retirer()}>
            {p.retirer}
          </button>
        ) : null}
      </div>
      {message ? (
        <p className={message.ok ? 'app-succes' : 'app-erreur'} role={message.ok ? 'status' : 'alert'}>
          {message.texte}
        </p>
      ) : null}
    </div>
  );
}
