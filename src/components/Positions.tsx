import { Fragment, useState } from 'react';
import type { Compte, Devise, Position, Transaction } from '../types';
import type { TauxDate } from '../taux';
import type { InfoCours } from '../storage';
import { expliquerErreur, heureCours } from '../coursAuto';
import { avisEligibilitePea } from '../comptes';
import { detailPosition, prixPourPru, type DetailPosition, type LigneAchat, type LigneVente } from '../portfolio';
import { dollars, euros, nombre, pourcent, prixEuros, signe, texteTaux } from '../format';
import { ChoixLignes, dateLigne } from './ChoixLignes';
import { Simulateur, type LignePlan } from './Simulateur';
import { dividendeParAction } from '../simulateur';
import { texteOrdre } from './Ordres';
import type { Mouvement } from '../visite';
import type { Parametres } from '../frais';

interface Props {
  positions: Position[];
  transactions: Transaction[];
  comptes: Compte[];
  afficherCompte: boolean;
  onCours: (ticker: string, cours: number | null) => void;
  onModifier: (t: Transaction) => string | null;
  onDevise: (ticker: string, devise: Devise) => void;
  tauxActuel: TauxDate | null;
  erreurTaux: string | null;
  infosCours: Record<string, InfoCours>;
  coursActifs: boolean;
  etatCours: { enCours: boolean; message: string | null; erreurs: Record<string, string> };
  onMajCours: () => void;
  /** Supprime toutes les opérations d'une valeur sur un compte. */
  onSupprimerValeur: (compteId: string, ticker: string) => void;
  parametres: Parametres | undefined;
  tmi: number;
  plans: Record<string, LignePlan[]> | undefined;
  onPlan: (cle: string, lignes: LignePlan[]) => void;
  /** Ordres en cours (rappel sur la carte de l'action). */
  ordres?: Transaction[];
  /** Ce qui a bougé depuis la visite précédente. */
  depuisVisite?: Mouvement[];
}

type TriPositions = 'tableau' | 'nom' | 'code' | 'valeur';

/** Une ligne affichée sous une action : un achat, une vente, ou une opération à compléter. */
type Ligne =
  | { sorte: 'achat'; t: Transaction; a: LigneAchat }
  | { sorte: 'vente'; t: Transaction; v: LigneVente }
  | { sorte: 'incomplete'; t: Transaction };

const NB_COLONNES = 7;
const CLE_LIGNES = 'ma-bourse:lignes-ouvertes';

/**
 * Positions : pour chaque action, une ligne de résumé puis toutes ses lignes d'achat et de vente,
 * avec la plus-value au PRU (calcul des impôts) et par rapport à la ligne d'achat choisie.
 */
export function Positions({
  positions,
  transactions,
  comptes,
  afficherCompte,
  onCours,
  onModifier,
  onDevise,
  tauxActuel,
  erreurTaux,
  infosCours,
  coursActifs,
  etatCours,
  onMajCours,
  onSupprimerValeur,
  parametres,
  tmi,
  plans,
  onPlan,
  ordres,
  depuisVisite,
}: Props) {
  const valeurPortefeuille = positions.reduce((s, x) => s + (x.quantite > 0 ? (x.valeur ?? x.investi) : 0), 0);
  const compte = (id: string) => comptes.find((c) => c.id === id);
  const [voirSoldees, setVoirSoldees] = useState(true);
  const avecTableau = transactions.some((t) => t.ordre != null);
  const [triChoisi, setTri] = useState<TriPositions | null>(null);
  const tri = triChoisi ?? 'nom';
  const [enChoix, setEnChoix] = useState<string | null>(null);
  // Lignes d'achat et de vente dépliées, action par action (choix gardé sur l'appareil).
  const [ouvertes, setOuvertes] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(CLE_LIGNES) ?? '{}') as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  const basculer = (cle: string, ouvert: boolean) => {
    const n = { ...ouvertes, [cle]: !ouvert };
    setOuvertes(n);
    try {
      localStorage.setItem(CLE_LIGNES, JSON.stringify(n));
    } catch {
      /* stockage plein : le choix ne sera simplement pas gardé */
    }
  };

  const groupes = positions.map((p) => {
    const d = detailPosition(transactions, p.compteId, p.ticker);
    const propres = transactions.filter((t) => t.compteId === p.compteId && t.ticker === p.ticker);
    const premierOrdre = Math.min(...propres.map((t) => t.ordre ?? Infinity));
    return { p, d, premierOrdre, lignes: lignesDe(d, tri === 'tableau') };
  });
  const visibles = groupes
    .filter(({ p, d }) => voirSoldees || p.quantite > 0 || d.incompletes.length > 0)
    .sort((a, b) =>
      tri === 'tableau'
        ? a.premierOrdre - b.premierOrdre || a.p.ticker.localeCompare(b.p.ticker)
        : tri === 'nom'
          ? (a.p.nom || a.p.ticker).localeCompare(b.p.nom || b.p.ticker, 'fr', { sensitivity: 'base' })
          : tri === 'code'
            ? a.p.ticker.localeCompare(b.p.ticker)
            : (b.p.valeur ?? b.p.investi) - (a.p.valeur ?? a.p.investi),
    );

  if (positions.length === 0) {
    return (
      <section>
        <h2>Positions</h2>
        <p className="vide">Aucune action sur ce compte pour l’instant.</p>
      </section>
    );
  }

  return (
    <section>
      <div className="entete-section">
        <h2>Positions</h2>
        <label className="choix-tri">
          Trier
          <select value={tri} onChange={(e) => setTri(e.target.value as TriPositions)}>
            {avecTableau && <option value="tableau">comme mon tableau</option>}
            <option value="nom">par nom de la valeur (A → Z)</option>
            <option value="code">par code (A → Z)</option>
            <option value="valeur">par montant (le plus gros d’abord)</option>
          </select>
        </label>
        <label className="case">
          <input type="checkbox" checked={voirSoldees} onChange={(e) => setVoirSoldees(e.target.checked)} />
          Afficher les actions entièrement vendues
        </label>
      </div>
      {coursActifs && (
        <div className="maj-cours">
          <button onClick={onMajCours} disabled={etatCours.enCours}>
            {etatCours.enCours ? 'Mise à jour…' : 'Mettre à jour les cours'}
          </button>
          {etatCours.message && <span className="sous">{etatCours.message}</span>}
          {Object.keys(etatCours.erreurs).length > 0 && (
            <p className="erreur">
              Pas de cours pour :{' '}
              {Object.entries(etatCours.erreurs)
                .map(([code, e]) => `${code} (${expliquerErreur(e)})`)
                .join(', ')}
              . Vous pouvez taper ces cours à la main.
            </p>
          )}
        </div>
      )}
      {visibles.some(({ p }) => p.devise === 'USD') && (
        <p className="note taux-jour">
          {tauxActuel
            ? `Taux du jour : ${texteTaux(tauxActuel.taux)} (Banque centrale européenne, ${tauxActuel.date.split('-').reverse().join('/')}).`
            : 'Taux du jour : pas encore récupéré.'}
          {erreurTaux && ` ${erreurTaux}`}
        </p>
      )}
      <div className="table-scroll">
        <table className="table-positions">
          <thead>
            <tr>
              <th>Ligne</th>
              <th className="num">Quantité</th>
              <th className="num">Prix</th>
              <th className="num">Frais</th>
              <th className="num">Montant</th>
              <th className="num">+/− au PRU</th>
              <th className="num">+/− ligne choisie</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map(({ p, d, lignes }) => {
              const cle = `${p.compteId}|${p.ticker}`;
              // Vente sans ligne d'achat choisie alors qu'il y a eu plusieurs lignes d'achat : à compléter aussi.
              const sansChoix =
                d.achats.length > 1 ? d.ventes.filter((v) => v.parts.length === 0 && !v.aRevoir).length : 0;
              const aCompleter = d.incompletes.length + d.ventes.filter((v) => v.aRevoir).length + sansChoix;
              const ouvert = aCompleter > 0 || (ouvertes[cle] ?? false);
              return (
                <Fragment key={cle}>
                  <tr className="ligne-action">
                    <td colSpan={NB_COLONNES}>
                      <ResumeAction
                        p={p}
                        d={d}
                        compte={compte(p.compteId)}
                        afficherCompte={afficherCompte}
                        onCours={(c) => onCours(p.ticker, c)}
                        onDevise={(dv) => onDevise(p.ticker, dv)}
                        info={infosCours[p.ticker]}
                        taux={tauxActuel}
                        rendement={rendementDividende(transactions, p.compteId, p.ticker)}
                        ordres={ordres?.filter((o) => o.compteId === p.compteId && o.ticker === p.ticker)}
                        mouvement={depuisVisite?.find((m) => m.cle === cle)}
                        derniereVente={
                          p.quantite > 0
                            ? undefined
                            : transactions
                                .filter((t) => t.type === 'vente' && t.compteId === p.compteId && t.ticker === p.ticker)
                                .sort((a, b) => a.date.localeCompare(b.date))
                                .at(-1)
                        }
                        onSupprimer={() => {
                          const n = transactions.filter(
                            (t) => t.compteId === p.compteId && t.ticker === p.ticker,
                          ).length;
                          if (
                            confirm(
                              `Supprimer ${p.ticker}${p.nom ? ` (${p.nom})` : ''} et ses ${n} ligne${n > 1 ? 's' : ''} (achats, ventes, dividendes) ? Pensez à sauvegarder avant.`,
                            )
                          )
                            onSupprimerValeur(p.compteId, p.ticker);
                        }}
                      />
                      {p.quantite > 0 && d.achats.length > 0 && (
                        <RetrouverPrix p={p} d={d} transactions={transactions} onModifier={onModifier} />
                      )}
                      {p.quantite > 0 && (
                        <Simulateur
                          p={p}
                          compte={compte(p.compteId)}
                          transactions={transactions}
                          parametres={parametres}
                          tmi={tmi}
                          plan={plans?.[`${p.compteId}|${p.ticker}`]}
                          onPlan={(l) => onPlan(`${p.compteId}|${p.ticker}`, l)}
                          valeurPortefeuille={valeurPortefeuille}
                        />
                      )}
                    </td>
                  </tr>
                  {lignes.length > 0 && (
                    <tr className="ligne-bascule">
                      <td colSpan={NB_COLONNES}>
                        <button
                          className="bascule-lignes"
                          aria-expanded={ouvert}
                          disabled={aCompleter > 0}
                          onClick={() => basculer(cle, ouvert)}
                        >
                          <span className="fleche" aria-hidden="true">
                            {ouvert ? '▾' : '▸'}
                          </span>{' '}
                          Lignes d’achat et de vente ({lignes.length})
                          {aCompleter > 0 && <strong> · {aCompleter} à compléter</strong>}
                          {sansChoix > 0 && (
                            <span className="sous">
                              {' '}
                              (dont {sansChoix} vente{sansChoix > 1 ? 's' : ''} : choisir la ligne d’achat)
                            </span>
                          )}
                        </button>
                      </td>
                    </tr>
                  )}
                  {ouvert &&
                    lignes.map((l) => (
                      <Fragment key={l.t.id}>
                        <LigneOperation
                          l={l}
                          cours={p.coursActuel}
                          usd={p.devise === 'USD'}
                          coursDevise={p.coursDevise}
                          choixOuvert={enChoix === l.t.id}
                          onChoisir={() => setEnChoix(enChoix === l.t.id ? null : l.t.id)}
                        />
                        {l.sorte === 'vente' && enChoix === l.t.id && (
                          <tr className="ligne-choix">
                            <td colSpan={NB_COLONNES}>
                              <ChoixLignes
                                vente={l.v}
                                achats={d.achats}
                                onAnnuler={() => setEnChoix(null)}
                                onEnregistrer={(affectations) => {
                                  const err = onModifier({ ...l.t, affectations });
                                  if (!err) setEnChoix(null);
                                  return err;
                                }}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="sous note-positions">
        Plus-value = (prix de vente × quantité − frais de vente) − (prix d’achat × quantité + frais d’achat). « Au PRU »
        : calcul officiel des impôts sur un compte-titres (prix de revient moyen, frais compris). « Ligne choisie » :
        par rapport aux lignes d’achat que vous avez choisies pour la vente (bouton « Choisir les lignes »), pour vous
        repérer. Sur une ligne d’achat, c’est la plus-value latente des actions de cette ligne pas encore vendues, au
        cours actuel.
      </p>
    </section>
  );
}

/** Lignes d'une action : ordre du tableau d'origine, sinon ordre chronologique. */
function lignesDe(d: DetailPosition, ordreTableau: boolean): Ligne[] {
  const lignes: Ligne[] = [
    ...d.achats.map((a) => ({ sorte: 'achat' as const, t: a.t, a })),
    ...d.ventes.map((v) => ({ sorte: 'vente' as const, t: v.t, v })),
    ...d.incompletes.map((t) => ({ sorte: 'incomplete' as const, t })),
  ];
  return lignes.sort(
    (x, y) =>
      (ordreTableau ? (x.t.ordre ?? Infinity) - (y.t.ordre ?? Infinity) : 0) ||
      x.t.date.localeCompare(y.t.date) ||
      (x.t.type === 'achat' ? 0 : 1) - (y.t.type === 'achat' ? 0 : 1),
  );
}

function ResumeAction({
  p,
  d,
  compte,
  afficherCompte,
  onCours,
  onDevise,
  info,
  taux,
  rendement,
  ordres,
  derniereVente,
  onSupprimer,
  mouvement,
}: {
  mouvement?: Mouvement;
  derniereVente?: Transaction;
  ordres?: Transaction[];
  taux?: TauxDate | null;
  rendement?: { annee: string; brut: number; net: number } | null;
  onSupprimer: () => void;
  p: Position;
  d: DetailPosition;
  compte?: Compte;
  afficherCompte: boolean;
  onCours: (c: number | null) => void;
  onDevise: (d: Devise) => void;
  info?: InfoCours;
}) {
  const usd = p.devise === 'USD';
  const pvLignes = d.ventes.reduce((s, v) => s + (v.plusValueLignes ?? 0), 0);
  const ventesChoisies = d.ventes.filter((v) => v.plusValueLignes != null).length;
  return (
    <div className="resume-action">
      <div className="resume-action-titre">
        <strong>{p.ticker}</strong>
        {compte?.type === 'PEA' && avisEligibilitePea(p.isin).niveau === 'alerte' && (
          <span title="Cette valeur n’est en principe pas autorisée dans un PEA"> ⚠️</span>
        )}
        {p.nom && <span className="sous"> {p.nom}</span>}
        {afficherCompte && compte && <span className={`badge ${compte.type}`}>{compte.nom}</span>}
        {usd && taux && (
          <span className="taux-action" title="Taux de la Banque centrale européenne utilisé pour convertir">
            {texteTaux(taux.taux)} ({taux.date.split('-').reverse().join('/')})
          </span>
        )}
        <button
          className="lien supprimer-valeur"
          onClick={onSupprimer}
          title="Supprimer cette valeur et toutes ses lignes"
        >
          Supprimer
        </button>
      </div>
      {ordres && ordres.length > 0 && (
        <p className="rappel-ordre">Ordre en cours : {ordres.map(texteOrdre).join(' ; ')}</p>
      )}
      <div className="resume-action-chiffres">
        <span>
          <em>Détenues</em> {nombre(p.quantite)}
        </span>
        {p.quantite > 0 && (
          <span>
            <em>PRU</em> {prixEuros(p.pru)}
            {usd && <> = {p.pruDevise != null ? dollars(p.pruDevise) : '? $'}</>}
          </span>
        )}
        <label>
          <em>Cours{usd ? ' en $' : ''}</em>{' '}
          <ChampCours key={String(p.coursDevise)} valeur={p.coursDevise} onChange={onCours} />
          {usd && p.coursActuel != null && <> = {prixEuros(p.coursActuel)}</>}
          {p.coursDevise != null && (
            <span className="sous origine-cours">
              {' '}
              {info
                ? info.place === 'Google'
                  ? `Google ${info.heure ? heureCours(info.heure) : ''}, différé jusqu’à 20 min`
                  : `Yahoo ${info.heure ? heureCours(info.heure) : ''}${
                      /paris|xetra|ger|fra/i.test(info.place) ? ', différé 15 min' : ''
                    }`
                : 'tapé à la main'}
            </span>
          )}
        </label>
        <label>
          <em>Cotée en</em>{' '}
          <select className="choix-devise" value={p.devise} onChange={(e) => onDevise(e.target.value as Devise)}>
            <option value="EUR">€</option>
            <option value="USD">$</option>
          </select>
        </label>
        {p.quantite > 0 && (
          <span>
            <em>Valeur</em> {euros(p.valeur)}
          </span>
        )}
        {p.quantite > 0 && p.plusValueLatente != null && (
          <span className={signe(p.plusValueLatente)}>
            <em>Latente</em> {euros(p.plusValueLatente)} ({pourcent(p.plusValueLatentePct)})
          </span>
        )}
        {mouvement && mouvement.etat === 'gardee' && Math.abs(mouvement.ecart) >= 1 && (
          <span className={`depuis-visite-action ${signe(mouvement.ecart)}`}>
            <em>Depuis votre visite</em> {mouvement.ecart > 0 ? '+' : ''}
            {euros(mouvement.ecart)}
            {mouvement.coursPct != null && ` (cours ${pourcent(mouvement.coursPct)})`}
          </span>
        )}
        {usd && p.quantite > 0 && p.partAction != null && p.partDevise != null && (
          <>
            <span className={signe(p.partAction)}>
              <em>dont action</em> {euros(p.partAction)}
            </span>
            <span className={signe(p.partDevise)}>
              <em>dont dollar</em> {euros(p.partDevise)}
            </span>
          </>
        )}
        {d.ventes.length > 0 && (
          <span className={signe(p.plusValueRealisee)}>
            <em>Réalisée au PRU</em> {euros(p.plusValueRealisee)}
          </span>
        )}
        {ventesChoisies > 0 && (
          <span className={signe(pvLignes)}>
            <em>
              Réalisée lignes choisies
              {ventesChoisies < d.ventes.length ? ` (${ventesChoisies} vente(s) sur ${d.ventes.length})` : ''}
            </em>{' '}
            {euros(pvLignes)}
          </span>
        )}
        {p.dividendes !== 0 && (
          <span>
            <em>Dividendes</em> {euros(p.dividendes)}
          </span>
        )}
        {derniereVente && p.coursActuel != null && derniereVente.prix > 0 && (
          <span className={signe(p.coursActuel - derniereVente.prix)}>
            <em>Depuis votre dernière vente</em> ({derniereVente.date.split('-').reverse().join('/')} à{' '}
            {prixEuros(derniereVente.prix)}) {pourcent(p.coursActuel / derniereVente.prix - 1)}
          </span>
        )}
        {rendement && p.quantite > 0 && p.pru > 0 && (
          <span title="Dividendes par action de l’année ÷ prix d’achat (PRU) ou ÷ cours du jour. Le net est ce que vous avez réellement touché.">
            <em>Rendement {rendement.annee}</em> sur prix d’achat {taux1(rendement.brut / p.pru)} brut,{' '}
            {taux1(rendement.net / p.pru)} net
            {p.coursActuel
              ? ` · au cours ${taux1(rendement.brut / p.coursActuel)} brut, ${taux1(rendement.net / p.coursActuel)} net`
              : ''}
          </span>
        )}
      </div>
    </div>
  );
}

function LigneOperation({
  l,
  cours,
  usd,
  coursDevise,
  choixOuvert,
  onChoisir,
}: {
  l: Ligne;
  cours: number | null;
  /** Action cotée en dollars. */
  usd: boolean;
  /** Cours en dollars (pour une action cotée en dollars). */
  coursDevise: number | null;
  choixOuvert: boolean;
  onChoisir: () => void;
}) {
  const t = l.t;
  const prix = (
    <>
      {prixEuros(t.prix)}
      {usd && t.taux && (
        <div className="sous">
          {dollars(t.prix * t.taux)}
          <br />
          {texteTaux(t.taux)}
        </div>
      )}
    </>
  );
  const badge = (
    <>
      <span className={`badge ${t.type}`}>{t.type === 'achat' ? 'Achat' : 'Vente'}</span> {dateLigne(t)}
    </>
  );

  if (l.sorte === 'incomplete') {
    return (
      <tr className="incomplete">
        <td>{badge}</td>
        <td data-label="Quantité" className="num sous">
          à saisir
        </td>
        <td data-label="Prix" className="num">
          {prix}
        </td>
        <td data-label="Frais" className="num">
          —
        </td>
        <td data-label="Montant" className="num">
          —
        </td>
        <td data-label="+/− au PRU" className="num">
          —
        </td>
        <td data-label="+/− ligne choisie" className="num">
          —
        </td>
      </tr>
    );
  }

  if (l.sorte === 'achat') {
    const { coutUnitaire, vendues } = l.a;
    const restantes = Math.max(0, t.quantite - vendues);
    const latente = cours != null && restantes > 0 ? (cours - coutUnitaire) * restantes : null;
    return (
      <tr>
        <td>{badge}</td>
        <td data-label="Quantité" className="num">
          {nombre(t.quantite)}
          {vendues > 0 && (
            <div className="sous">{restantes > 0 ? `dont ${nombre(vendues)} vendues` : 'toutes vendues'}</div>
          )}
        </td>
        <td data-label="Prix" className="num">
          {prix}
        </td>
        <td data-label="Frais" className="num">
          {euros(t.frais)}
        </td>
        <td data-label="Montant" className="num">
          {euros(t.quantite * t.prix + t.frais)}
        </td>
        <td data-label="+/− au PRU" className="num">
          —
        </td>
        <td data-label="+/− ligne choisie" className={`num ${signe(latente)}`}>
          {latente != null && cours != null ? (
            <>
              {euros(latente)}
              <div className="sous">{pourcent(cours / coutUnitaire - 1)}</div>
              {usd && t.taux && coursDevise != null && (
                <div className="sous">en $ : {pourcent(coursDevise / (coutUnitaire * t.taux) - 1)}</div>
              )}
            </>
          ) : restantes === 0 ? (
            <span className="sous">vendue</span>
          ) : (
            '—'
          )}
        </td>
      </tr>
    );
  }

  const { net, pru, plusValuePru, plusValueLignes, aRevoir, parts } = l.v;
  return (
    <tr className="ligne-vente">
      <td>
        {badge}
        <div>
          <button className="lien" onClick={onChoisir} aria-expanded={choixOuvert}>
            {parts.length > 0 ? 'Changer les lignes' : 'Choisir les lignes'}
          </button>
        </div>
      </td>
      <td data-label="Quantité" className="num">
        {nombre(t.quantite)}
      </td>
      <td data-label="Prix" className="num">
        {prix}
      </td>
      <td data-label="Frais" className="num">
        {euros(t.frais)}
      </td>
      <td data-label="Montant" className="num">
        {euros(net)}
      </td>
      <td data-label="+/− au PRU" className={`num ${signe(plusValuePru)}`}>
        {euros(plusValuePru)}
        <div className="sous">PRU {euros(pru)}</div>
      </td>
      <td data-label="+/− ligne choisie" className={`num ${signe(plusValueLignes)}`}>
        {plusValueLignes != null ? euros(plusValueLignes) : <span className="sous">non choisie</span>}
        {parts.map((x) => (
          <div className="sous" key={x.achat.id}>
            {nombre(x.quantite)} du {dateLigne(x.achat)}
          </div>
        ))}
        {aRevoir && <div className="erreur">À revoir</div>}
      </td>
    </tr>
  );
}

function ChampCours({ valeur, onChange }: { valeur: number | null; onChange: (c: number | null) => void }) {
  const [texte, setTexte] = useState(valeur?.toString().replace('.', ',') ?? '');
  const valider = () => {
    const v = parseFloat(texte.replace(',', '.'));
    onChange(Number.isFinite(v) && v >= 0 ? v : null);
  };
  return (
    <input
      className="champ-cours"
      inputMode="decimal"
      placeholder="à saisir"
      value={texte}
      onChange={(e) => setTexte(e.target.value)}
      onBlur={valider}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      aria-label="Cours actuel"
    />
  );
}

/**
 * Retrouver le prix d'une ancienne ligne d'achat oubliée, à partir du PRU affiché par le courtier
 * pour les actions encore détenues.
 */
function RetrouverPrix({
  p,
  d,
  transactions,
  onModifier,
}: {
  p: Position;
  d: DetailPosition;
  transactions: Transaction[];
  onModifier: (t: Transaction) => string | null;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [achatId, setAchatId] = useState(d.achats[0]?.t.id ?? '');
  const [pruTexte, setPruTexte] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  if (!ouvert)
    return (
      <button className="lien retrouver-prix" onClick={() => setOuvert(true)}>
        Retrouver le prix d’anciennes actions (avec le PRU du courtier)
      </button>
    );
  const pru = parseFloat(pruTexte.replace(/\s/g, '').replace(',', '.'));
  const achat = d.achats.find((a) => a.t.id === achatId)?.t;
  const prix = achat && pru > 0 ? prixPourPru(transactions, p.compteId, p.ticker, achatId, pru) : null;
  return (
    <div className="retrouver-prix-panneau">
      <p className="sous">
        Votre courtier affiche le PRU (prix de revient unitaire) des {nombre(p.quantite)} actions que vous détenez.
        L’application en déduit le prix de la ligne d’achat dont vous avez perdu le prix. Les autres lignes doivent être
        justes.
      </p>
      <label>
        Ligne d’achat au prix inconnu
        <select value={achatId} onChange={(e) => setAchatId(e.target.value)}>
          {d.achats.map((a) => (
            <option key={a.t.id} value={a.t.id}>
              {dateLigne(a.t)} · {nombre(a.t.quantite)} × {prixEuros(a.t.prix)}
            </option>
          ))}
        </select>
      </label>
      <label>
        PRU affiché par le courtier (€)
        <input
          inputMode="decimal"
          value={pruTexte}
          onChange={(e) => setPruTexte(e.target.value)}
          placeholder="ex. 20,50"
        />
      </label>
      {pru > 0 && (
        <p className={prix == null ? 'erreur' : 'note'}>
          {prix == null
            ? 'Impossible : avec ce PRU, le prix de cette ligne serait négatif. Vérifiez le PRU et les autres lignes.'
            : `Prix de cette ligne : ${prixEuros(prix)} par action (frais de la ligne compris dans le PRU).`}
        </p>
      )}
      {message && <p className="erreur">{message}</p>}
      <div className="boutons">
        <button
          className="principal"
          disabled={prix == null || !achat}
          onClick={() => {
            if (prix == null || !achat) return;
            const err = onModifier({ ...achat, prix });
            if (err) setMessage(err);
            else {
              setOuvert(false);
              setPruTexte('');
              setMessage(null);
            }
          }}
        >
          Appliquer ce prix
        </button>
        <button onClick={() => setOuvert(false)}>Annuler</button>
      </div>
    </div>
  );
}

/** Dividendes par action de l'année en cours (ou de l'année passée s'il n'y en a pas encore). */
function rendementDividende(transactions: Transaction[], compteId: string, ticker: string) {
  const annee = String(new Date().getFullYear());
  for (const a of [annee, String(Number(annee) - 1)]) {
    const d = dividendeParAction(transactions, compteId, ticker, a);
    if (d.brut > 0) return { annee: a, ...d };
  }
  return null;
}

const taux1 = (x: number) =>
  `${(x * 100).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
