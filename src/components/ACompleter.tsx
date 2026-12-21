import { useState, type KeyboardEvent } from 'react';
import { aCompleter, trierOperations, type Tri, type Transaction } from '../types';
import { euros } from '../format';
import { LIBELLES_TYPE } from './ModifierOperation';
import { ChoixTri } from './ChoixTri';

interface Props {
  transactions: Transaction[];
  /** Enregistre un lot d'opérations ; renvoie les erreurs, par identifiant d'opération. */
  onEnregistrer: (ts: Transaction[]) => Record<string, string>;
  /** Frais calculés d'après les tarifs par défaut, quand le tableau d'origine ne les donne pas. */
  fraisParDefaut?: (t: Transaction, quantite: number) => number;
}

interface Saisie {
  quantite: string;
  frais: string;
  fraisTouches: boolean;
}

const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));
const arrondi = (x: number) => Math.round(x * 100) / 100;
const texte = (x: number) => (x ? String(x).replace('.', ',') : '');
const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Liste des achats et ventes dont la quantité reste à saisir (par exemple après un import).
 * Chaque ligne est enregistrée dès qu'on la quitte ; les lignes restent à leur place, cochées une fois faites.
 */
export function ACompleter({ transactions, onEnregistrer, fraisParDefaut }: Props) {
  const incompletes = transactions.filter(aCompleter);
  const avecTableau = transactions.some((t) => aCompleter(t) && t.ordre != null);
  const [triChoisi, setTri] = useState<Tri | null>(null);
  const tri = triChoisi ?? (avecTableau ? 'tableau' : 'action');
  // Lignes affichées, figées à l'ouverture : une ligne complétée reste à sa place.
  const [ids, setIds] = useState<string[] | null>(null);
  const [saisies, setSaisies] = useState<Record<string, Saisie>>({});
  const [erreurs, setErreurs] = useState<Record<string, string>>({});

  if (ids == null && incompletes.length === 0) return null;

  const parId = new Map(transactions.map((t) => [t.id, t]));
  const ouvrir = () => setIds(trierOperations(incompletes, tri).map((t) => t.id));
  const changerTri = (nouveau: Tri) => {
    setTri(nouveau);
    if (ids) {
      const liste = ids.map((id) => parId.get(id)).filter((t): t is Transaction => !!t);
      setIds(trierOperations(liste, nouveau).map((t) => t.id));
    }
  };

  const saisie = (t: Transaction): Saisie =>
    saisies[t.id] ?? { quantite: texte(t.quantite), frais: texte(t.frais), fraisTouches: t.frais > 0 && t.quantite > 0 };

  const changer = (t: Transaction, champ: 'quantite' | 'frais', valeur: string) => {
    const s = { ...saisie(t) };
    if (champ === 'quantite') {
      s.quantite = valeur;
      const q = num(valeur);
      if (!s.fraisTouches) {
        const f = !(q > 0) ? null : t.fraisUnitaire != null ? arrondi(q * t.fraisUnitaire) : fraisParDefaut?.(t, q) ?? null;
        s.frais = f != null ? texte(f) : '';
      }
    } else {
      s.frais = valeur;
      s.fraisTouches = true;
    }
    setSaisies({ ...saisies, [t.id]: s });
  };

  /** Enregistre toutes les lignes saisies et pas encore enregistrées (dont celles refusées plus tôt). */
  const enregistrer = () => {
    const modifs: Transaction[] = [];
    const nouvellesErreurs: Record<string, string> = {};
    for (const [id, s] of Object.entries(saisies)) {
      const t = parId.get(id);
      if (!t) continue;
      const q = num(s.quantite);
      const f = s.frais.trim() === '' ? 0 : num(s.frais);
      if (s.quantite.trim() === '') continue;
      if (!(q > 0)) {
        nouvellesErreurs[id] = 'Quantité invalide.';
        continue;
      }
      if (!(f >= 0)) {
        nouvellesErreurs[id] = 'Frais invalides.';
        continue;
      }
      if (q !== t.quantite || f !== t.frais) modifs.push({ ...t, quantite: q, frais: f });
    }
    setErreurs({ ...nouvellesErreurs, ...(modifs.length ? onEnregistrer(modifs) : {}) });
  };

  const suivant = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const champs = [...document.querySelectorAll<HTMLInputElement>('.ligne-saisie input[data-quantite]')];
    const i = champs.indexOf(e.currentTarget);
    if (i >= 0 && champs[i + 1]) champs[i + 1].focus();
    else e.currentTarget.blur();
  };

  const liste = (ids ?? []).map((id) => parId.get(id)).filter((t): t is Transaction => !!t);
  const restantes = liste.filter(aCompleter).length;

  return (
    <section className="a-completer">
      <div className="entete-section">
        <h2>À compléter</h2>
        {incompletes.length > 0 && <span className="badge-compte">{incompletes.length}</span>}
      </div>
      <p className="sous">
        Ces opérations n’ont pas encore de quantité : elles ne comptent pas dans les calculs. Tapez la quantité de chaque
        ligne puis passez à la suivante (touche « Suivant » ou « OK » du clavier) : c’est enregistré tout seul. Les frais
        sont proposés d’après vos prix avec et sans frais. Une vente n’est acceptée qu’une fois les achats de la même
        action complétés.
      </p>
      {ids ? (
        <>
          <ChoixTri tri={tri} onChange={changerTri} avecTableau={avecTableau} />
          <ol className="lignes-saisie">
            {liste.map((t) => {
              const s = saisie(t);
              const faite = t.quantite > 0 && !erreurs[t.id] && (s.quantite === '' || num(s.quantite) === t.quantite);
              return (
                <li key={t.id} className={`ligne-saisie ${faite ? 'faite' : ''} ${erreurs[t.id] ? 'refusee' : ''}`}>
                  <span className="etat" aria-label={faite ? 'Enregistrée' : 'À saisir'}>
                    {faite ? '✓' : ''}
                  </span>
                  <div className="infos">
                    <span className={`badge ${t.type}`}>{LIBELLES_TYPE[t.type]}</span> <strong>{t.ticker}</strong>
                    <div className="sous">
                      {t.dateApprox ? `≈ ${t.dateApprox}` : dateFr(t.date)} · {euros(t.prix)}
                    </div>
                  </div>
                  <label>
                    Quantité
                    <input
                      data-quantite
                      inputMode="decimal"
                      enterKeyHint="next"
                      value={s.quantite}
                      onChange={(e) => changer(t, 'quantite', e.target.value)}
                      onBlur={enregistrer}
                      onKeyDown={suivant}
                    />
                  </label>
                  <label>
                    Frais (€)
                    <input
                      inputMode="decimal"
                      value={s.frais}
                      onChange={(e) => changer(t, 'frais', e.target.value)}
                      onBlur={enregistrer}
                    />
                  </label>
                  {erreurs[t.id] && (
                    <p className="erreur" role="alert">
                      {erreurs[t.id]} La quantité tapée est gardée : elle sera enregistrée dès que possible.
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="sous">
            {restantes === 0 ? 'Tout est complété ✓' : `Encore ${restantes} ligne${restantes > 1 ? 's' : ''} à compléter.`}
          </p>
          <button
            onClick={() => {
              setIds(null);
              setSaisies({});
              setErreurs({});
            }}
          >
            Replier la liste
          </button>
        </>
      ) : (
        <button className="principal" onClick={ouvrir}>
          Compléter les {incompletes.length} opérations
        </button>
      )}
    </section>
  );
}
