'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { chercher, politesse, type Fiche } from '@/lib/assistant/moteur';

type Langue = 'fr' | 'en';

interface Message {
  de: 'moi' | 'assistant';
  texte: string[];
  action?: Fiche['action'];
  suggestions?: Fiche[];
}

const TEXTES = {
  fr: {
    ouvrir: 'Une question ?',
    fermer: 'Fermer l’assistant',
    placeholder: 'Posez votre question…',
    envoyer: 'Envoyer',
    pasTrouve: 'Je n’ai pas trouvé de réponse précise. Essayez avec d’autres mots, ou choisissez un sujet :',
    sujets: 'Sujets fréquents',
    effacer: 'Recommencer',
  },
  en: {
    ouvrir: 'Any question?',
    fermer: 'Close the assistant',
    placeholder: 'Ask your question…',
    envoyer: 'Send',
    pasTrouve: 'I could not find a precise answer. Try other words, or pick a topic:',
    sujets: 'Frequent topics',
    effacer: 'Start over',
  },
} as const;

/**
 * Assistant de la plateforme : une bulle en bas à droite qui répond aux questions sur les
 * fonctionnalités, à partir des fiches fournies (déjà filtrées pour la personne connectée).
 * `onAction` reçoit la cible d'un bouton de réponse (page à ouvrir, visite guidée…).
 */
export function Assistant({
  fiches,
  langue = 'fr',
  titre,
  accueil,
  suggestions,
  onAction,
  completer,
  variante,
}: {
  fiches: Fiche[];
  langue?: Langue;
  titre: string;
  accueil: string;
  /** Identifiants des fiches proposées au départ (les premières sinon). */
  suggestions?: string[];
  onAction?: (cible: string) => void;
  /** Ajoute des lignes à une réponse (ex. prix lus en direct). */
  completer?: (fiche: Fiche) => Promise<string[]>;
  /** « app » : au-dessus des onglets du bas sur téléphone. */
  variante?: 'app';
}) {
  const t = TEXTES[langue];
  const id = useId();
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState('');
  const [monte, setMonte] = useState(false);
  const depart = (suggestions ? suggestions.map((s) => fiches.find((f) => f.id === s)).filter((f): f is Fiche => Boolean(f)) : fiches).slice(0, 5);
  const premier: Message = { de: 'assistant', texte: [accueil], suggestions: depart };
  const [messages, setMessages] = useState<Message[]>([premier]);
  const fil = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);

  useEffect(() => setMonte(true), []);

  // Montre le début de la dernière réponse, avec la question juste au-dessus : une longue réponse se lit d'en haut.
  useEffect(() => {
    const f = fil.current;
    if (!f) return;
    const bulles = f.querySelectorAll<HTMLElement>('.ast-message');
    const derniere = bulles[bulles.length - 1];
    const avant = bulles[bulles.length - 2];
    if (!derniere) return;
    const haut = avant && avant.classList.contains('ast-message--moi') ? avant.offsetTop : derniere.offsetTop;
    f.scrollTo({ top: Math.max(0, haut - 12), behavior: 'smooth' });
  }, [messages, ouvert]);

  useEffect(() => {
    if (ouvert) champ.current?.focus();
  }, [ouvert]);

  function fermer() {
    setOuvert(false);
    bouton.current?.focus();
  }

  async function repondre(fiche: Fiche, question?: string) {
    const suite = chercher(fiche.titre, fiches).proches;
    const ajout = completer ? await completer(fiche).catch(() => []) : [];
    setMessages((m) => [
      ...m,
      ...(question ? [] : [{ de: 'moi' as const, texte: [fiche.titre] }]),
      { de: 'assistant', texte: [...fiche.reponse, ...ajout], action: fiche.action, suggestions: suite.filter((f) => f.id !== fiche.id).slice(0, 3) },
    ]);
  }

  function envoyer(e: FormEvent) {
    e.preventDefault();
    const question = saisie.trim();
    if (!question) return;
    setSaisie('');
    setMessages((m) => [...m, { de: 'moi', texte: [question] }]);
    const poli = politesse(question, langue);
    if (poli) {
      setMessages((m) => [...m, { de: 'assistant', texte: [poli], suggestions: depart.slice(0, 3) }]);
      return;
    }
    const r = chercher(question, fiches);
    if (r.fiche) void repondre(r.fiche, question);
    else setMessages((m) => [...m, { de: 'assistant', texte: [t.pasTrouve], suggestions: (r.proches.length ? r.proches : depart).slice(0, 4) }]);
  }

  if (!monte) return null;

  return createPortal(
    <div className={`ast${variante ? ` ast--${variante}` : ''}`}>
      {ouvert ? (
        <section
          className="ast-fenetre"
          role="dialog"
          aria-labelledby={`${id}-titre`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') fermer();
          }}
        >
          <header className="ast-tete">
            <span className="ast-tete__pastille" aria-hidden="true">
              <IconeBulle />
            </span>
            <div>
              <h2 id={`${id}-titre`}>{titre}</h2>
              <button type="button" className="ast-effacer" onClick={() => setMessages([premier])}>
                {t.effacer}
              </button>
            </div>
            <button type="button" className="ast-fermer" onClick={fermer} aria-label={t.fermer}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </header>

          <div className="ast-fil" ref={fil} aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`ast-message ast-message--${m.de}`}>
                <div className="ast-bulle">
                  <Texte lignes={m.texte} />
                  {m.action && onAction ? (
                    <button type="button" className="ast-action" onClick={() => onAction(m.action!.cible)}>
                      {m.action.libelle}
                      <span aria-hidden="true">→</span>
                    </button>
                  ) : null}
                </div>
                {m.suggestions?.length && i === messages.length - 1 ? (
                  <div className="ast-suggestions" aria-label={t.sujets}>
                    {m.suggestions.map((f) => (
                      <button key={f.id} type="button" className="ast-suggestion" onClick={() => void repondre(f)}>
                        {f.titre}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          <form className="ast-saisie" onSubmit={envoyer}>
            <input
              ref={champ}
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              maxLength={200}
            />
            <button type="submit" aria-label={t.envoyer} disabled={!saisie.trim()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          </form>
        </section>
      ) : null}

      <button
        ref={bouton}
        type="button"
        className={`ast-bouton${ouvert ? ' ast-bouton--ouvert' : ''}`}
        onClick={() => (ouvert ? fermer() : setOuvert(true))}
        aria-expanded={ouvert}
        aria-label={ouvert ? t.fermer : t.ouvrir}
        data-visite="assistant"
      >
        <IconeBulle />
        <span className="ast-bouton__texte">{t.ouvrir}</span>
      </button>
    </div>,
    document.body,
  );
}

function IconeBulle() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      <path d="M9 11h.01M12 11h.01M15 11h.01" strokeWidth="2.6" />
    </svg>
  );
}

/** Paragraphes ; les lignes qui commencent par « • » forment une liste. */
function Texte({ lignes }: { lignes: string[] }) {
  const blocs: Array<{ liste: boolean; lignes: string[] }> = [];
  for (const l of lignes) {
    const liste = l.startsWith('• ');
    const dernier = blocs[blocs.length - 1];
    if (liste && dernier?.liste) dernier.lignes.push(l.slice(2));
    else blocs.push({ liste, lignes: [liste ? l.slice(2) : l] });
  }
  return (
    <>
      {blocs.map((b, i) =>
        b.liste ? (
          <ul key={i}>
            {b.lignes.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b.lignes[0]}</p>
        ),
      )}
    </>
  );
}
