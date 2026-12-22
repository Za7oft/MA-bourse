import { useEffect, useState, type FormEvent } from 'react';
import { estOperationTitre, type Compte, type Devise, type Transaction, type TransactionType } from '../types';
import { avisEligibilitePea, isinValide, normaliserIsin } from '../comptes';
import { calculerFrais, placeDuCode, PLACES, TAUX_TTF_DEFAUT, tarifPour, type Parametres, type Place } from '../frais';
import { dollars, euros, prixEuros, texteTaux } from '../format';
import { chercherActions, type ResultatRecherche } from '../coursAuto';
import { brutEtRetenues } from '../portfolio';
import { ChampsDividende } from './ChampsDividende';
import type { FiscaliteDividende } from '../types';

/** Pour une action en dollars : ce que l'on recopie de l'avis d'opéré. */
type SaisieDollar = 'euros' | 'montant' | 'taux';

export interface TitreConnu {
  ticker: string;
  nom: string;
  isin?: string;
  place?: Place;
  ttf?: boolean;
}

interface Props {
  comptes: Compte[];
  compteParDefaut: string;
  onAjout: (t: Transaction) => string | null; // renvoie un message d'erreur éventuel
  titresConnus: TitreConnu[];
  parametres?: Parametres;
  deviseDe: (ticker: string) => Devise;
  /** Adresse du relais des cours, pour chercher une action par son nom ou son ISIN. */
  relais?: string;
  /** Enregistrer un achat ou une vente comme ordre en cours (pas encore exécuté). */
  onOrdre?: (t: Transaction) => void;
  /** Ordre exécuté à enregistrer : le formulaire se remplit avec (cle change à chaque demande). */
  aRemplir?: { ordre: Transaction; cle: number } | null;
  /** L'opération tirée d'un ordre est enregistrée : quantité réellement exécutée. */
  onExecute?: (ordreId: string, quantite: number) => void;
}

const TYPES: { id: TransactionType; libelle: string }[] = [
  { id: 'achat', libelle: 'Achat' },
  { id: 'vente', libelle: 'Vente' },
  { id: 'dividende', libelle: 'Dividende' },
  { id: 'versement', libelle: 'Versement' },
  { id: 'retrait', libelle: 'Retrait' },
  { id: 'frais_compte', libelle: 'Frais de compte' },
];

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));

export function FormulaireTransaction({
  comptes,
  compteParDefaut,
  onAjout,
  titresConnus,
  parametres,
  deviseDe,
  relais,
  onOrdre,
  aRemplir,
  onExecute,
}: Props) {
  const [type, setType] = useState<TransactionType>('achat');
  const [compteId, setCompteId] = useState(compteParDefaut);
  const [date, setDate] = useState(aujourdhui);
  const [ticker, setTicker] = useState('');
  const [isin, setIsin] = useState('');
  const [nom, setNom] = useState('');
  const [quantite, setQuantite] = useState('');
  const [prix, setPrix] = useState('');
  const [frais, setFrais] = useState('');
  // Dividende : montant net reçu (le brut va dans « prix »).
  const [montantNet, setMontantNet] = useState('');
  const [fiscalite, setFiscalite] = useState<FiscaliteDividende>('abattement');
  const [etranger, setEtranger] = useState('');
  // Tant que les frais n'ont pas été tapés à la main, ils sont calculés d'après le tarif par défaut.
  const [fraisTouches, setFraisTouches] = useState(false);
  const [placeChoisie, setPlace] = useState<Place | null>(null);
  const [ttfChoisie, setTtf] = useState<boolean | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [resultats, setResultats] = useState<ResultatRecherche[] | null>(null);
  const [etatRecherche, setEtatRecherche] = useState<string | null>(null);
  const [saisieDollar, setSaisieDollar] = useState<SaisieDollar>('euros');
  const [prixDollar, setPrixDollar] = useState('');
  const [montantEuros, setMontantEuros] = useState('');
  const [tauxSaisi, setTauxSaisi] = useState('');

  // Ordre exécuté : le formulaire reprend l'ordre, à la date du jour (à corriger avec l'avis d'opéré).
  const [ordreSuivi, setOrdreSuivi] = useState<Transaction | null>(null);
  useEffect(() => {
    if (!aRemplir) return;
    const o = aRemplir.ordre;
    setOrdreSuivi(o);
    setType(o.type);
    setCompteId(o.compteId);
    setDate(aujourdhui());
    setTicker(o.ticker);
    setNom(o.nom ?? '');
    setIsin(o.isin ?? '');
    setQuantite(String(o.quantite).replace('.', ','));
    setPrix(String(Math.round(o.prix * 10000) / 10000).replace('.', ','));
    setSaisieDollar('euros');
    setFrais('');
    setFraisTouches(false);
    setPlace(o.place ?? null);
    setTtf(o.ttf ?? null);
    setErreur(null);
  }, [aRemplir]);

  // Quand on choisit un compte en haut de l'écran, le formulaire le suit.
  useEffect(() => {
    setCompteId(compteParDefaut);
    setErreur(null);
  }, [compteParDefaut]);

  const compte = comptes.find((c) => c.id === compteId) ?? comptes[0];
  const titre = estOperationTitre({ type });
  const isinSaisi = normaliserIsin(isin);
  const isinIncorrect = isinSaisi !== '' && !isinValide(isinSaisi);
  const avisPea = compte?.type === 'PEA' && type === 'achat' ? avisEligibilitePea(isinSaisi || undefined) : null;

  const connu = titresConnus.find((k) => k.ticker === ticker.trim().toUpperCase());
  const place = placeChoisie ?? connu?.place ?? placeDuCode(ticker, isinSaisi || undefined);
  const ttf = type === 'achat' && (ttfChoisie ?? connu?.ttf ?? false);
  const ordre = type === 'achat' || type === 'vente';
  const tauxTTF = parametres?.tauxTTF ?? TAUX_TTF_DEFAUT;
  const enDollars = ordre && (deviseDe(ticker.trim().toUpperCase()) === 'USD' || place === 'usa');
  const mode: SaisieDollar = enDollars ? saisieDollar : 'euros';
  const q0 = num(quantite);
  // Montant sur lequel se calculent les frais (en euros).
  const baseFrais =
    mode === 'montant' ? num(montantEuros) : mode === 'taux' ? (q0 * num(prixDollar)) / num(tauxSaisi) : q0 * num(prix);
  const detailFrais = ordre
    ? calculerFrais(baseFrais, tarifPour(parametres, compte, place), { achat: type === 'achat', ttf, tauxTTF })
    : null;
  const fraisAffiches =
    ordre && !fraisTouches
      ? detailFrais && detailFrais.total > 0
        ? String(detailFrais.total).replace('.', ',')
        : ''
      : frais;
  const f0 = fraisAffiches.trim() === '' ? 0 : num(fraisAffiches);
  // Prix par action en euros, et taux de change (dollars pour 1 €), selon ce qui a été recopié.
  const prixEuro =
    mode === 'euros'
      ? num(prix)
      : mode === 'taux'
        ? num(prixDollar) / num(tauxSaisi)
        : (num(montantEuros) + (type === 'achat' ? -f0 : f0)) / q0;
  const tauxOperation = mode === 'taux' ? num(tauxSaisi) : mode === 'montant' ? num(prixDollar) / prixEuro : undefined;

  // Dividende : brut et prélèvements, d'après le brut, le net, ou les deux.
  const dividende =
    type === 'dividende' && compte
      ? brutEtRetenues(
          prix.trim() ? num(prix) : null,
          montantNet.trim() ? num(montantNet) : null,
          compte.type,
          fiscalite,
          compte.type === 'CTO' && fiscalite !== 'non_impose' && etranger.trim() ? num(etranger) : 0,
        )
      : null;

  const choisirTicker = (v: string) => {
    setTicker(v);
    const k = titresConnus.find((x) => x.ticker === v.trim().toUpperCase());
    if (k?.isin && !isin) setIsin(k.isin);
  };

  const chercher = async () => {
    const q = recherche.trim();
    if (!relais || !q) return;
    setEtatRecherche('Recherche…');
    setResultats(null);
    try {
      const r = await chercherActions(relais, q);
      setResultats(r);
      setEtatRecherche(r.length === 0 ? 'Aucune action trouvée.' : null);
    } catch (e) {
      setEtatRecherche((e as Error).message);
    }
  };

  const choisirResultat = (r: ResultatRecherche) => {
    setTicker(r.code);
    if (r.nom) setNom(r.nom);
    const isinTape = normaliserIsin(recherche);
    if (isinValide(isinTape)) setIsin(isinTape);
    setPlace(null);
    setResultats(null);
    setRecherche('');
  };

  const soumettre = (e: FormEvent | null, commeOrdre = false) => {
    e?.preventDefault();
    if (!compte) return setErreur('Créez d’abord un compte.');
    const t = ticker.trim().toUpperCase();
    const q = type === 'achat' || type === 'vente' ? num(quantite) : 0;
    if (type === 'dividende' && !dividende)
      return setErreur('Tapez le montant brut ou le montant net (le net ne peut pas dépasser le brut).');
    const p = ordre ? prixEuro : dividende ? dividende.brut : num(prix);
    const f = dividende ? dividende.retenues : !titre || fraisAffiches.trim() === '' ? 0 : num(fraisAffiches);
    if (mode !== 'euros' && !(tauxOperation != null && tauxOperation > 0 && Number.isFinite(tauxOperation)))
      return setErreur(
        'Vérifiez le prix en dollars et le ' + (mode === 'taux' ? 'taux de change.' : 'montant en euros.'),
      );
    if (titre && !t) return setErreur('Indiquez le code de l’action (ex. AI.PA).');
    if ((type === 'achat' || type === 'vente') && !(q > 0)) return setErreur('La quantité doit être positive.');
    if (!(p >= 0) || !Number.isFinite(p))
      return setErreur(type === 'achat' || type === 'vente' ? 'Prix invalide.' : 'Montant invalide.');
    if (!(f >= 0)) return setErreur('Frais invalides.');
    if (titre && isinIncorrect)
      return setErreur('Ce code ISIN contient une erreur : vérifiez-le sur votre avis d’opéré (12 caractères).');
    if (avisPea?.niveau === 'alerte' && !confirm(`${avisPea.message}\n\nL’ajouter quand même à « ${compte.nom} » ?`))
      return;

    const operation: Transaction = {
      id: crypto.randomUUID(),
      compteId: compte.id,
      date,
      type,
      ticker: titre ? t : '',
      nom: nom.trim() || (titre ? (titresConnus.find((k) => k.ticker === t)?.nom ?? '') : ''),
      isin: titre && isinSaisi ? isinSaisi : undefined,
      quantite: q,
      prix: p,
      frais: f,
      ...(ordre ? { place, ...(type === 'achat' ? { ttf } : {}) } : {}),
      // Sans taux (prix tapé en euros), l'application ira chercher celui de la Banque centrale européenne.
      ...(mode !== 'euros' ? { taux: tauxOperation } : {}),
      ...(dividende && compte.type === 'CTO'
        ? {
            ...(fiscalite !== 'abattement' ? { fiscalite } : {}),
            ...(fiscalite !== 'non_impose' && num(etranger) > 0 ? { retenueEtrangere: num(etranger) } : {}),
          }
        : {}),
    };
    let msg: string | null = null;
    if (commeOrdre && onOrdre) onOrdre(operation);
    else {
      msg = onAjout(operation);
      if (!msg && ordreSuivi && onExecute) onExecute(ordreSuivi.id, q);
    }
    setErreur(msg);
    if (!msg) {
      setOrdreSuivi(null);
      setQuantite('');
      setPrix('');
      setPrixDollar('');
      setMontantEuros('');
      setFrais('');
      setMontantNet('');
      setEtranger('');
      setFiscalite('abattement');
      setFraisTouches(false);
      setPlace(null);
      setTtf(null);
      if (!titre) setNom('');
    }
  };

  if (comptes.length === 0) return null;

  return (
    <section>
      <h2>Nouvelle opération</h2>
      <form className="formulaire" onSubmit={soumettre}>
        <div className="types" role="radiogroup" aria-label="Type d'opération">
          {TYPES.map((k) => (
            <button
              type="button"
              key={k.id}
              role="radio"
              aria-checked={type === k.id}
              className={type === k.id ? 'actif' : ''}
              onClick={() => setType(k.id)}
            >
              {k.libelle}
            </button>
          ))}
        </div>
        <label>
          Compte
          <select value={compte?.id} onChange={(e) => setCompteId(e.target.value)}>
            {comptes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom} ({c.type})
              </option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        {titre && relais && (
          <div className="recherche-action">
            <label>
              Chercher une action <span className="sous">(nom ou code ISIN)</span>
              <input
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void chercher();
                  }
                }}
                placeholder="ex. Air Liquide, FR0000120073"
                enterKeyHint="search"
              />
            </label>
            <button type="button" onClick={chercher}>
              Chercher
            </button>
            {etatRecherche && <p className="sous">{etatRecherche}</p>}
            {resultats && resultats.length > 0 && (
              <ul className="resultats-recherche">
                {resultats.map((r) => (
                  <li key={r.code}>
                    <button type="button" onClick={() => choisirResultat(r)}>
                      <strong>{r.code}</strong> {r.nom} <span className="sous">· {r.place}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {titre && (
          <>
            <label>
              Code de l’action
              <input
                list="tickers"
                value={ticker}
                onChange={(e) => choisirTicker(e.target.value)}
                placeholder="ex. AI.PA"
              />
              <datalist id="tickers">
                {titresConnus.map((k) => (
                  <option key={k.ticker} value={k.ticker}>
                    {k.nom}
                  </option>
                ))}
              </datalist>
            </label>
            <label>
              Code ISIN <span className="sous">(facultatif)</span>
              <input
                value={isin}
                onChange={(e) => setIsin(e.target.value)}
                placeholder="ex. FR0000120073"
                autoCapitalize="characters"
                aria-invalid={isinIncorrect}
              />
            </label>
          </>
        )}
        <label>
          {titre ? (
            <>
              Nom <span className="sous">(facultatif)</span>
            </>
          ) : (
            <>
              Description <span className="sous">(facultatif)</span>
            </>
          )}
          <input
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder={titre ? 'ex. Air Liquide' : type === 'frais_compte' ? 'ex. droits de garde 2026' : ''}
          />
        </label>
        {(type === 'achat' || type === 'vente') && (
          <label>
            Quantité
            <input inputMode="decimal" value={quantite} onChange={(e) => setQuantite(e.target.value)} />
          </label>
        )}
        {enDollars && (
          <fieldset className="saisie-dollar">
            <legend>Action en dollars : que voyez-vous sur votre avis d’opéré ?</legend>
            {(
              [
                ['euros', 'Seulement le prix en euros (taux officiel du jour retrouvé tout seul)'],
                ['montant', `Le prix en dollars et le montant ${type === 'achat' ? 'débité' : 'crédité'} en euros`],
                ['taux', 'Le prix en dollars et le taux de change'],
              ] as [SaisieDollar, string][]
            ).map(([id, libelle]) => (
              <label key={id} className="case">
                <input type="radio" name="saisie-dollar" checked={mode === id} onChange={() => setSaisieDollar(id)} />
                {libelle}
              </label>
            ))}
          </fieldset>
        )}
        {mode === 'euros' ? (
          <label>
            {type === 'achat' || type === 'vente'
              ? 'Prix unitaire (€)'
              : type === 'dividende'
                ? 'Montant brut, avant impôts (€)'
                : 'Montant (€)'}
            <input inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} />
          </label>
        ) : (
          <label>
            Prix unitaire ($)
            <input inputMode="decimal" value={prixDollar} onChange={(e) => setPrixDollar(e.target.value)} />
          </label>
        )}
        {mode === 'montant' && (
          <label>
            Montant total {type === 'achat' ? 'débité' : 'crédité'} (€, frais compris)
            <input inputMode="decimal" value={montantEuros} onChange={(e) => setMontantEuros(e.target.value)} />
          </label>
        )}
        {mode === 'taux' && (
          <label>
            Taux de change (combien de $ pour 1 €)
            <input
              inputMode="decimal"
              value={tauxSaisi}
              onChange={(e) => setTauxSaisi(e.target.value)}
              placeholder="ex. 1,15"
            />
          </label>
        )}
        {mode !== 'euros' && prixEuro > 0 && Number.isFinite(prixEuro) && tauxOperation && (
          <p className="note">
            Soit {prixEuros(prixEuro)} par action ({dollars(num(prixDollar))}, {texteTaux(tauxOperation)}).
          </p>
        )}
        {ordre && (
          <label>
            Place de cotation
            <select value={place} onChange={(e) => setPlace(e.target.value as Place)}>
              {PLACES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.libelle}
                </option>
              ))}
            </select>
          </label>
        )}
        {type === 'achat' && (
          <label className="case">
            <input type="checkbox" checked={ttf} onChange={(e) => setTtf(e.target.checked)} />
            Soumis à la taxe sur les transactions financières ({String(tauxTTF).replace('.', ',')} %)
          </label>
        )}
        {type === 'dividende' && (
          <>
            {compte?.type === 'CTO' && (
              <ChampsDividende
                fiscalite={fiscalite}
                onFiscalite={setFiscalite}
                etranger={etranger}
                onEtranger={setEtranger}
              />
            )}
            <label>
              Montant net reçu, après impôts (€)
              <input inputMode="decimal" value={montantNet} onChange={(e) => setMontantNet(e.target.value)} />
            </label>
            <p className="note">
              Remplissez le brut, le net, ou les deux.{' '}
              {dividende
                ? `Brut ${euros(dividende.brut)}, impôts et prélèvements ${euros(dividende.retenues)}, net ${euros(
                    dividende.brut - dividende.retenues,
                  )}` +
                  (prix.trim() && montantNet.trim()
                    ? '.'
                    : compte?.type === 'CTO' && fiscalite === 'non_impose'
                      ? ' (rien n’est prélevé).'
                      : compte?.type === 'CTO'
                        ? ' (31,4 % prélevés à la source sur un compte-titres : 12,8 % d’impôt + 18,6 % de prélèvements sociaux).'
                        : ' (rien n’est prélevé dans un PEA).')
                : ''}
            </p>
          </>
        )}
        {titre && type !== 'dividende' && (
          <label>
            Frais (€)
            <input
              inputMode="decimal"
              value={fraisAffiches}
              onChange={(e) => {
                setFrais(e.target.value);
                setFraisTouches(true);
              }}
            />
          </label>
        )}
        {ordre && detailFrais && detailFrais.total > 0 && (
          <p className="note">
            {fraisTouches ? 'Frais par défaut : ' : 'Frais calculés : '}
            {euros(detailFrais.courtage)} de courtage
            {detailFrais.change > 0 && <>, {euros(detailFrais.change)} de change</>}
            {detailFrais.ttf > 0 && <>, {euros(detailFrais.ttf)} de taxe</>}.{' '}
            {fraisTouches ? (
              <button
                type="button"
                className="lien"
                onClick={() => {
                  setFraisTouches(false);
                  setFrais('');
                }}
              >
                Reprendre ce calcul
              </button>
            ) : (
              'Corrigez-les avec ceux de votre avis d’opéré si besoin.'
            )}
          </p>
        )}
        {isinIncorrect && (
          <p className="erreur">Ce code ISIN ne semble pas correct (12 caractères, ex. FR0000120073).</p>
        )}
        {avisPea && avisPea.niveau !== 'ok' && (
          <p className={avisPea.niveau === 'alerte' ? 'alerte-pea' : 'note'}>
            {avisPea.niveau === 'alerte' ? '⚠️ ' : ''}
            {avisPea.message}
          </p>
        )}
        {ordreSuivi && (
          <p className="note">
            Ordre exécuté ({ordreSuivi.type === 'achat' ? 'achat' : 'vente'} de {ordreSuivi.quantite}{' '}
            {ordreSuivi.ticker}) : mettez la <strong>date</strong>, le <strong>prix</strong> et les{' '}
            <strong>frais</strong> de l’avis d’opéré. Si une partie seulement est passée, mettez la quantité exécutée :
            le reste restera en ordre.{' '}
            <button type="button" className="lien" onClick={() => setOrdreSuivi(null)}>
              Ce n’est pas un ordre
            </button>
          </p>
        )}
        <button type="submit" className="principal">
          {ordreSuivi ? 'Enregistrer l’opération exécutée' : 'Ajouter'}
        </button>
        {ordre && onOrdre && !ordreSuivi && (
          <button type="button" onClick={() => soumettre(null, true)}>
            Ordre en cours (pas encore exécuté)
          </button>
        )}
        {erreur && (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        )}
      </form>
    </section>
  );
}
