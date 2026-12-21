import { useState } from 'react';
import { euros, nombre } from '../format';
import { calculerFrais, placeDuCode, tarifPour, type Parametres } from '../frais';
import type { Compte, Transaction } from '../types';

const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));

interface LigneLue {
  ligne: string;
  t?: Transaction;
  erreur?: string;
}

/**
 * Lit des opérations collées, une par ligne : sens (A ou V) ; date (JJ/MM/AAAA) ; quantité ; code ; prix ; frais (facultatif).
 * Séparateur « ; » ou tabulation. Sans frais, ils sont calculés avec les frais par défaut du compte.
 */
export function lireOperations(texte: string, compte: Compte, parametres: Parametres | undefined): LigneLue[] {
  return texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .map((ligne, i): LigneLue => {
      const c = ligne.split(/;|\t/).map((x) => x.trim());
      if (c.length < 5) return { ligne, erreur: 'il faut : A ou V ; date ; quantité ; code ; prix' };
      const sens = c[0].toUpperCase();
      const type = sens.startsWith('A') ? 'achat' : sens.startsWith('V') ? 'vente' : null;
      if (!type) return { ligne, erreur: 'le début doit être A (achat) ou V (vente)' };
      const d = c[1].match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (!d) return { ligne, erreur: 'date à écrire JJ/MM/AAAA' };
      const date = `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`;
      const quantite = num(c[2]);
      const ticker = c[3].toUpperCase();
      const prix = num(c[4]);
      if (!(quantite > 0) || !(prix > 0) || !ticker) return { ligne, erreur: 'quantité, code ou prix illisible' };
      const place = placeDuCode(ticker);
      const fraisTapes = c[5] ? num(c[5]) : NaN;
      const frais = Number.isFinite(fraisTapes)
        ? fraisTapes
        : calculerFrais(quantite * prix, tarifPour(parametres, compte, place), {
            achat: type === 'achat',
            ttf: false,
            tauxTTF: 0,
          }).total;
      return {
        ligne,
        t: {
          id: crypto.randomUUID(),
          compteId: compte.id,
          date,
          type,
          ticker,
          nom: '',
          quantite,
          prix,
          frais,
          place,
          ordre: Date.now() + i,
        },
      };
    });
}

/** Ajouter d'un coup plusieurs achats et ventes, collés depuis un texte. */
export function CollerOperations({
  comptes,
  compteParDefaut,
  parametres,
  onAjout,
}: {
  comptes: Compte[];
  compteParDefaut: string;
  parametres: Parametres | undefined;
  onAjout: (ts: Transaction[]) => string | null;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState('');
  const [compteId, setCompteId] = useState(compteParDefaut);
  const [message, setMessage] = useState('');
  const compte = comptes.find((c) => c.id === compteId) ?? comptes[0];
  const lues = compte ? lireOperations(texte, compte, parametres) : [];
  const bonnes = lues.filter((l) => l.t).map((l) => l.t!);
  const erreurs = lues.filter((l) => l.erreur);

  return (
    <section>
      <div className="entete-section">
        <h2>Coller des opérations</h2>
        <button onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}>
          {ouvert ? 'Replier' : 'Ouvrir'}
        </button>
      </div>
      {ouvert && (
        <>
          <p className="sous">
            Pour ajouter plusieurs achats et ventes d’un coup. Une opération par ligne :{' '}
            <code>A ; 21/11/2019 ; 119 ; FDJU.PA ; 17,73</code> (A = achat, V = vente ; date ; quantité ; code ; prix).
            Un 6e élément facultatif donne les frais ; sinon ils sont calculés avec vos frais par défaut. Rien n’est
            envoyé nulle part.
          </p>
          <label>
            Compte
            <select value={compteId} onChange={(e) => setCompteId(e.target.value)}>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom} ({c.type})
                </option>
              ))}
            </select>
          </label>
          <textarea
            rows={8}
            value={texte}
            onChange={(e) => {
              setTexte(e.target.value);
              setMessage('');
            }}
            placeholder="A ; 21/11/2019 ; 119 ; FDJU.PA ; 17,73"
            style={{ width: '100%', fontFamily: 'monospace' }}
          />
          {lues.length > 0 && (
            <div className="table-scroll">
              <table className="table-simu">
                <thead>
                  <tr>
                    <th>Opération</th>
                    <th>Date</th>
                    <th>Code</th>
                    <th className="num">Quantité</th>
                    <th className="num">Prix</th>
                    <th className="num">Frais</th>
                  </tr>
                </thead>
                <tbody>
                  {lues.map((l, i) =>
                    l.t ? (
                      <tr key={i}>
                        <td>{l.t.type === 'achat' ? 'Achat' : 'Vente'}</td>
                        <td>{l.t.date.split('-').reverse().join('/')}</td>
                        <td>{l.t.ticker}</td>
                        <td className="num">{nombre(l.t.quantite)}</td>
                        <td className="num">{euros(l.t.prix)}</td>
                        <td className="num">{euros(l.t.frais)}</td>
                      </tr>
                    ) : (
                      <tr key={i}>
                        <td colSpan={6} className="neg">
                          Ligne {i + 1} non comprise ({l.erreur}) : {l.ligne}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          )}
          {bonnes.length > 0 && (
            <button
              type="button"
              disabled={erreurs.length > 0}
              onClick={() => {
                const err = onAjout(bonnes);
                if (err) setMessage(`Rien n’a été ajouté : ${err}`);
                else {
                  setMessage(`${bonnes.length} opérations ajoutées au compte ${compte.nom}.`);
                  setTexte('');
                }
              }}
            >
              Ajouter ces {bonnes.length} opérations au compte {compte.nom}
            </button>
          )}
          {erreurs.length > 0 && <p className="neg">Corrigez les lignes en rouge avant d’ajouter.</p>}
          {message && <p>{message}</p>}
        </>
      )}
    </section>
  );
}
