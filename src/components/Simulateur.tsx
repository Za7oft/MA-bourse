import { useState } from 'react';
import { dollars, euros, nombre, pourcent, texteTaux } from '../format';
import { placeDuCode, tarifPour, type Parametres } from '../frais';
import { calculerPlusValuesFiscales, TAUX_IR_FORFAITAIRE, TAUX_PRELEVEMENTS_SOCIAUX } from '../portfolio';
import {
  actionsRachetables,
  dividendeParAction,
  lotsRestants,
  miseARecuperer,
  planDeVentes,
  prixPourRecuperer,
  prixRachatEquilibre,
  quantitePourRecuperer,
  venteSimulee,
  type ContexteSimulation,
} from '../simulateur';
import type { Compte, Position, Transaction } from '../types';

export interface LignePlan {
  quantite: string;
  prix: string;
}

const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));
const pct1 = (x: number) => `${(x * 100).toFixed(1).replace('.', ',')} %`;

/** Simulateur de ventes d'une action : récupérer sa mise, dividendes perdus, rachat si le cours baisse. */
export function Simulateur({
  p,
  compte,
  transactions,
  parametres,
  tmi,
  plan,
  onPlan,
  valeurPortefeuille,
}: {
  p: Position;
  compte: Compte | undefined;
  transactions: Transaction[];
  parametres: Parametres | undefined;
  tmi: number;
  plan: LignePlan[] | undefined;
  onPlan: (lignes: LignePlan[]) => void;
  valeurPortefeuille: number;
}) {
  const [ouvert, setOuvert] = useState(false);
  const cto = compte?.type === 'CTO';
  const [regime, setRegime] = useState<'bareme' | 'flat'>('bareme');
  const tauxFlat = (TAUX_IR_FORFAITAIRE + TAUX_PRELEVEMENTS_SOCIAUX) / 100;
  const tauxBareme = (tmi + TAUX_PRELEVEMENTS_SOCIAUX) / 100;
  const annee = String(new Date().getFullYear());
  const divAnnee = dividendeParAction(transactions, p.compteId, p.ticker, annee);
  const dividende =
    divAnnee.brut > 0 ? divAnnee : dividendeParAction(transactions, p.compteId, p.ticker, String(Number(annee) - 1));
  const ttf = transactions.some(
    (t) => t.compteId === p.compteId && t.ticker === p.ticker && t.type === 'achat' && t.ttf,
  );
  // Pertes des années passées encore à déduire (estimation de l'application, modifiable).
  const pvAnnees = cto ? calculerPlusValuesFiscales(transactions, [p.compteId]) : [];
  const derniereAnnee = [...pvAnnees].sort((a, b) => b.annee.localeCompare(a.annee))[0];
  const reportConnu = derniereAnnee ? derniereAnnee[regime === 'flat' ? 'pfu' : 'bareme'].reportRestant : 0;
  const [moinsValuesTapees, setMoinsValuesTapees] = useState<string | null>(null);
  const moinsValues = moinsValuesTapees != null ? Math.max(0, num(moinsValuesTapees) || 0) : reportConnu;
  const lots = lotsRestants(transactions, p.compteId, p.ticker);
  const lotsInconnus = lots.some((l) => l.inconnue);
  const lotsAvant2018 = lots.filter((l) => !l.inconnue && l.date < '2018-01-01').reduce((s, l) => s + l.quantite, 0);
  // Ce que vos ventes (après frais et impôt) et, si coché, vos dividendes vous ont déjà rendu.
  const [avecDividendes, setAvecDividendes] = useState(false);
  const tauxPasse = cto ? (regime === 'flat' ? tauxFlat : tauxBareme) : 0;
  const deja = miseARecuperer(transactions, p.compteId, p.ticker, tauxPasse, avecDividendes);
  const miseRestante = Math.max(0, deja.reste);
  const c: ContexteSimulation = {
    quantite: p.quantite,
    pru: p.pru,
    investi: miseRestante,
    typeCompte: compte?.type ?? 'CTO',
    tarif: tarifPour(parametres, compte, placeDuCode(p.ticker, p.isin)),
    tauxTTF: ttf ? (parametres?.tauxTTF ?? 0.4) : 0,
    tauxImpot: cto ? (regime === 'flat' ? tauxFlat : tauxBareme) : 0,
    dividende,
    fiscal: cto ? { regime, tmi, lots, moinsValues, dateVente: new Date().toISOString().slice(0, 10) } : undefined,
  };
  const cours = p.coursActuel;
  // Action en dollars : les prix se tapent en dollars, convertis au taux du jour ; les montants restent en euros.
  const tauxJour = p.devise === 'USD' && p.coursDevise && p.coursActuel ? p.coursDevise / p.coursActuel : null;
  const usd = tauxJour != null;
  const enEur = (x: number) => (tauxJour ? x / tauxJour : x);
  const px = (eur: number | null) =>
    eur == null ? '—' : tauxJour ? `${dollars(eur * tauxJour)} (${euros(eur)})` : euros(eur);
  const monnaie = usd ? '$' : '€';

  const [part, setPart] = useState('100');
  const [prixObjectif, setPrixObjectif] = useState(() => {
    const v = usd ? p.coursDevise : cours;
    return v ? String(Math.round(v * 10000) / 10000).replace('.', ',') : '';
  });
  const [nInverse, setNInverse] = useState('');
  const [prixRachat, setPrixRachat] = useState('');

  const lignes: LignePlan[] =
    plan && plan.length
      ? plan
      : [
          { quantite: '', prix: '' },
          { quantite: '', prix: '' },
          { quantite: '', prix: '' },
        ];
  const changerLigne = (i: number, champ: keyof LignePlan, v: string) =>
    onPlan(lignes.map((l, j) => (j === i ? { ...l, [champ]: v } : l)));

  if (!ouvert)
    return (
      <button type="button" className="retrouver-prix" onClick={() => setOuvert(true)}>
        Simuler des ventes (récupérer ma mise, dividendes, rachat)
      </button>
    );

  const partNum = num(part) / 100;
  const pObj = enEur(num(prixObjectif));
  const nObj = partNum > 0 && pObj > 0 ? quantitePourRecuperer(c, pObj, partNum) : null;
  const vObj = nObj ? venteSimulee(c, nObj, pObj) : null;
  const nInv = Math.round(num(nInverse));
  const prixInv = nInv > 0 && partNum > 0 ? prixPourRecuperer(c, nInv, partNum) : null;

  const etapes = planDeVentes(
    c,
    lignes.map((l) => ({ quantite: Math.round(num(l.quantite)), prix: enEur(num(l.prix)) })),
  );
  const faites = etapes.filter((e): e is NonNullable<typeof e> => e != null);
  const tot = faites.reduce(
    (s, e) => ({
      q: s.q + e.quantite,
      brut: s.brut + e.brut,
      frais: s.frais + e.frais,
      impot: s.impot + e.impot,
      net: s.net + e.net,
      pv: s.pv + e.plusValue,
      divNet: s.divNet + e.dividendesPerdusNet,
      divBrut: s.divBrut + e.dividendesPerdusBrut,
      abattement: s.abattement + e.abattement,
      pertes: s.pertes + e.pertesDeduites,
      imposableBareme: s.imposableBareme + e.imposableBareme,
    }),
    {
      q: 0,
      brut: 0,
      frais: 0,
      impot: 0,
      net: 0,
      pv: 0,
      divNet: 0,
      divBrut: 0,
      abattement: 0,
      pertes: 0,
      imposableBareme: 0,
    },
  );
  const derniere = faites[faites.length - 1];
  const prixMoyen = tot.q > 0 ? tot.brut / tot.q : 0;
  const equilibre = tot.q > 0 ? prixRachatEquilibre(c, tot.net, tot.q) : 0;
  const pR = enEur(num(prixRachat));
  const rendementVente = prixMoyen > 0 ? dividende.net / prixMoyen : 0;
  const coutImmediat = tot.impot + tot.frais;
  const resteValeur = derniere && cours ? derniere.reste * cours : null;

  return (
    <div className="retrouver-prix-panneau simulateur">
      <div className="entete-simu">
        <strong>Simulateur de ventes — {p.nom || p.ticker}</strong>
        <button type="button" onClick={() => setOuvert(false)}>
          Fermer
        </button>
      </div>

      <p className="sous">
        Vous avez {nombre(p.quantite)} actions (PRU {euros(p.pru)}, frais d’achat compris)
        {cours ? `, cours ${euros(cours)}` : ''}. Dividende par action (d’après{' '}
        {divAnnee.brut > 0 ? annee : Number(annee) - 1}) :{' '}
        {dividende.brut > 0
          ? `${euros(dividende.brut)} brut, ${euros(dividende.net)} net reçu${cours ? `, soit ${pct1(dividende.net / cours)} net par an au cours actuel` : ''}.`
          : 'aucun.'}
      </p>
      <p>
        Vous avez payé <strong>{euros(deja.paye)}</strong> pour cette action (frais compris).
        {deja.ventesNettes > 0 || (avecDividendes && deja.dividendes > 0) ? (
          <>
            {' '}
            Déjà récupéré : ventes {euros(deja.ventesNettes)} après frais
            {deja.impot > 0 ? ` − impôt estimé ${euros(deja.impot)}` : ''}
            {avecDividendes && deja.dividendes > 0 ? ` + dividendes nets ${euros(deja.dividendes)}` : ''} ={' '}
            {euros(deja.recupere)}.
          </>
        ) : null}{' '}
        {deja.reste > 0 ? (
          <>
            Reste à récupérer : <strong>{euros(deja.reste)}</strong> (c’est la « mise » utilisée ci-dessous).
          </>
        ) : (
          <strong>
            Votre mise est déjà entièrement récupérée (+{euros(-deja.reste)}) : les actions restantes ne vous coûtent
            plus rien.
          </strong>
        )}
      </p>
      {deja.dividendes > 0 && (
        <label className="case">
          <input type="checkbox" checked={avecDividendes} onChange={(e) => setAvecDividendes(e.target.checked)} />{' '}
          Compter aussi les dividendes reçus ({euros(deja.dividendes)} net, ceux enregistrés dans l’application)
        </label>
      )}
      {cto ? (
        <label>
          Impôt sur la plus-value
          <select value={regime} onChange={(e) => setRegime(e.target.value as 'bareme' | 'flat')}>
            <option value="bareme">
              barème (case 2OP) : tranche {tmi} % + 18,6 % = {pct1(tauxBareme)}
            </option>
            <option value="flat">flat tax : {pct1(tauxFlat)}</option>
          </select>
        </label>
      ) : null}
      {cto && (
        <>
          <label>
            Moins-values à déduire (€)
            <input
              inputMode="decimal"
              value={moinsValuesTapees ?? String(reportConnu).replace('.', ',')}
              onChange={(e) => setMoinsValuesTapees(e.target.value)}
            />
          </label>
          <p className="sous">
            Pertes des années passées pas encore utilisées (rempli d’après vos ventes enregistrées, modifiable). Elles
            sont déduites des plus-values du plan avant l’impôt ; une vente à perte dans le plan s’y ajoute.
            {regime === 'bareme' &&
              (lotsAvant2018 > 0
                ? ` Abattement : vos ${nombre(lotsAvant2018)} actions achetées avant 2018 sont vendues en premier (règle fiscale) ; leur plus-value a un abattement de 50 % (2 à 8 ans) ou 65 % (plus de 8 ans) sur l’impôt, pas sur les 18,6 % de prélèvements sociaux.`
                : ' Pas d’abattement : aucune action de cette ligne n’a été achetée avant 2018.')}
            {regime === 'bareme' &&
              lotsInconnus &&
              ' Attention : certaines dates d’achat sont inconnues (« avant 2026 ») ; pas d’abattement compté pour elles.'}
          </p>
        </>
      )}
      {!cto && <p className="sous">PEA : aucun impôt tant que l’argent reste dans le plan.</p>}

      {usd && tauxJour && (
        <p className="sous">
          Action en dollars : les prix se tapent en dollars et sont convertis au taux du jour ({texteTaux(tauxJour)}),
          l’équivalent en euros est affiché entre parenthèses. Les montants (encaissé, frais, impôt) sont en euros. Les
          frais sont ceux réglés pour les États-Unis, frais de change compris.
        </p>
      )}
      <h4>1. Récupérer ma mise</h4>
      <div className="ligne-champs">
        <label>
          Récupérer (% de la mise)
          <input inputMode="decimal" value={part} onChange={(e) => setPart(e.target.value)} />
        </label>
        <label>
          en vendant au prix de ({monnaie})
          <input inputMode="decimal" value={prixObjectif} onChange={(e) => setPrixObjectif(e.target.value)} />
        </label>
      </div>
      {pObj > 0 && partNum > 0 && (
        <p>
          {vObj && nObj
            ? `Vendre ${nombre(nObj)} actions : ${euros(vObj.net)} vous restent (frais ${euros(vObj.frais)}, impôt ${euros(vObj.impot)}). Il vous en reste ${nombre(p.quantite - nObj)}${
                dividende.net > 0
                  ? ` ; vous ne toucherez plus ${euros(vObj.dividendesPerdusNet)} de dividendes nets par an, il vous en restera ${euros((p.quantite - nObj) * dividende.net)} net (${euros((p.quantite - nObj) * dividende.brut)} brut)`
                  : ''
              }.`
            : nObj === 0
              ? 'Rien à vendre : cette part de votre mise est déjà récupérée.'
              : `Impossible à ce prix, même en vendant toutes vos actions.`}
        </p>
      )}
      {pObj > 0 && partNum > 0 && (
        <div className="table-scroll">
          <table className="table-simu">
            <thead>
              <tr>
                <th>Si le cours monte de</th>
                <th className="num">Prix</th>
                <th className="num">À vendre</th>
                <th className="num">Il reste</th>
                <th className="num">Dividendes perdus / an (net)</th>
                <th className="num">Dividendes gardés / an</th>
              </tr>
            </thead>
            <tbody>
              {[0, 10, 20, 50, 100].map((h) => {
                const prix = Math.round(pObj * (1 + h / 100) * 100) / 100;
                const n = quantitePourRecuperer(c, prix, partNum);
                return (
                  <tr key={h}>
                    <td>{h === 0 ? 'prix tapé' : `+${h} %`}</td>
                    <td className="num">{px(prix)}</td>
                    <td className="num">{n ?? '—'}</td>
                    <td className="num">{n ? nombre(p.quantite - n) : '—'}</td>
                    <td className="num">{n ? euros(n * dividende.net) : '—'}</td>
                    <td className="num">
                      {n
                        ? `${euros((p.quantite - n) * dividende.brut)} brut · ${euros((p.quantite - n) * dividende.net)} net`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="ligne-champs">
        <label>
          Si je vends seulement (actions)
          <input inputMode="numeric" value={nInverse} onChange={(e) => setNInverse(e.target.value)} />
        </label>
      </div>
      {nInv > 0 && partNum > 0 && (
        <p>
          {prixInv
            ? `Il faut vendre au moins à ${px(prixInv)} pour récupérer ${part} % de la mise${cours ? ` (${pourcent(prixInv / cours - 1)} par rapport au cours)` : ''}.`
            : 'Impossible : vous n’avez pas autant d’actions.'}
        </p>
      )}

      <h4>2. Mon plan de ventes (gardé)</h4>
      <p className="sous">
        Une ligne par vente, dans l’ordre où vous comptez les faire. « Plus-value » = gain sur les actions vendues
        (vente − frais − ce qu’elles vous avaient coûté). « Encaissé » = tout l’argent qui arrive sur le compte (mise
        récupérée + plus-value après impôt).
      </p>
      <div className="table-scroll">
        <table className="table-simu">
          <thead>
            <tr>
              <th>Quantité</th>
              <th>Prix ({monnaie})</th>
              <th className="num">Montant de la vente</th>
              <th className="num">Frais</th>
              <th className="num">Plus-value avant impôt</th>
              <th className="num">Impôt</th>
              <th className="num">Plus-value après impôt</th>
              <th className="num">Encaissé (après frais et impôt)</th>
              <th className="num">Il reste</th>
              <th className="num">Mise pas encore récupérée</th>
              <th className="num">Dividendes perdus / an (net)</th>
              <th className="num">Dividendes gardés / an</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, i) => {
              const e = etapes[i];
              return (
                <tr key={i}>
                  <td>
                    <input
                      className="petit"
                      inputMode="numeric"
                      value={l.quantite}
                      onChange={(ev) => changerLigne(i, 'quantite', ev.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="petit"
                      inputMode="decimal"
                      value={l.prix}
                      onChange={(ev) => changerLigne(i, 'prix', ev.target.value)}
                    />
                    {usd && num(l.prix) > 0 && <div className="sous">{euros(enEur(num(l.prix)))}</div>}
                  </td>
                  <td className="num">{e ? euros(e.brut) : ''}</td>
                  <td className="num">{e ? euros(e.frais) : ''}</td>
                  <td className={`num ${e && e.plusValue < 0 ? 'neg' : 'pos'}`}>{e ? euros(e.plusValue) : ''}</td>
                  <td className="num">{e ? euros(e.impot) : ''}</td>
                  <td className={`num ${e && e.plusValue - e.impot < 0 ? 'neg' : 'pos'}`}>
                    {e ? euros(e.plusValue - e.impot) : ''}
                  </td>
                  <td className="num">{e ? euros(e.net) : ''}</td>
                  <td className="num">{e ? nombre(e.reste) : ''}</td>
                  <td className="num">
                    {e ? (e.miseRestante > 0 ? euros(e.miseRestante) : `0 € (+${euros(-e.miseRestante)} en plus)`) : ''}
                  </td>
                  <td className="num">{e ? euros(e.dividendesPerdusNet) : ''}</td>
                  <td className="num">
                    {e ? `${euros(e.reste * dividende.brut)} brut · ${euros(e.reste * dividende.net)} net` : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="boutons">
        <button type="button" onClick={() => onPlan([...lignes, { quantite: '', prix: '' }])}>
          Ajouter une ligne
        </button>
        <button type="button" onClick={() => confirm('Effacer ce plan ?') && onPlan([])}>
          Effacer le plan
        </button>
      </div>

      {derniere && (
        <>
          <h4>3. Est-ce que ça vaut le coup ?</h4>
          <ul className="bilan-simu">
            <li>
              Vous vendez {nombre(tot.q)} actions à {px(prixMoyen)} en moyenne, soit {euros(tot.brut)}. Plus-value :{' '}
              {euros(tot.pv)} avant impôt, <strong>{euros(tot.pv - tot.impot)} après impôt</strong>. Argent encaissé :{' '}
              {euros(tot.net)} (mise récupérée + plus-value après impôt).
            </li>
            {cto && (tot.abattement > 0 || tot.pertes > 0) && (
              <li>
                {tot.pertes > 0 && `Moins-values déduites : ${euros(tot.pertes)}. `}
                {tot.abattement > 0 &&
                  `Abattement pour les actions d’avant 2018 : ${euros(tot.abattement)} (non imposés à l’impôt sur le revenu).`}
              </li>
            )}
            {cto && regime === 'bareme' && tot.imposableBareme > 0 && (
              <li>
                Attention à la tranche : <strong>{euros(tot.imposableBareme)}</strong> s’ajoutent à vos revenus
                imposables de l’année de la vente (avec vos autres plus-values et dividendes). Si cela vous fait
                dépasser la limite de votre tranche ({tmi} %), la partie au-dessus est imposée au taux suivant et le
                calcul ci-dessus est trop bas. Vérifiez sur le simulateur d’impots.gouv.fr ; sinon, comparez avec la
                flat tax.
              </li>
            )}
            <li>
              Coût immédiat : <strong>{euros(coutImmediat)}</strong> (impôt {euros(tot.impot)} + frais{' '}
              {euros(tot.frais)}).
            </li>
            {dividende.net > 0 && (
              <li>
                Dividendes que vous ne toucherez plus : <strong>{euros(tot.divNet)} net par an</strong> (
                {euros(tot.divBrut)} brut).
                {tot.divNet > 0 &&
                  ` Le coût immédiat représente ${(coutImmediat / tot.divNet).toFixed(1).replace('.', ',')} années de ces dividendes.`}
              </li>
            )}
            {dividende.net > 0 && (
              <li>
                Pour garder le même revenu, l’argent récupéré ({euros(tot.net)}) devra rapporter ailleurs au moins{' '}
                <strong>{pct1(tot.net > 0 ? tot.divNet / tot.net : 0)} net par an</strong>. C’est plus que les{' '}
                {pct1(rendementVente)} que rapporte le dividende au prix de vente, parce que l’impôt et les frais
                réduisent la somme récupérée.
              </li>
            )}
            <li>
              Pour racheter {nombre(tot.q)} actions avec cet argent (frais d’achat compris), il faut que le cours
              descende sous <strong>{px(equilibre)}</strong> ({pourcent(prixMoyen > 0 ? equilibre / prixMoyen - 1 : 0)}{' '}
              par rapport à votre prix de vente). Au-dessus, vous récupérez moins d’actions qu’avant.
            </li>
            <li>
              Après le plan : il vous reste {nombre(derniere.reste)} actions
              {resteValeur != null &&
                `, environ ${euros(resteValeur)} au cours actuel${valeurPortefeuille > 0 ? ` (${pct1(resteValeur / valeurPortefeuille)} du portefeuille)` : ''}`}
              {derniere.miseRestante <= 0
                ? ' : votre mise est entièrement récupérée, elles ne vous coûtent plus rien.'
                : ` ; il reste ${euros(derniere.miseRestante)} de mise à récupérer (${euros(derniere.reste > 0 ? derniere.miseRestante / derniere.reste : 0)} par action).`}
            </li>
          </ul>

          <h4>4. Racheter si le cours baisse</h4>
          <div className="table-scroll">
            <table className="table-simu">
              <thead>
                <tr>
                  <th>Si le cours baisse de</th>
                  <th className="num">Prix de rachat</th>
                  <th className="num">Actions rachetées</th>
                  <th className="num">Par rapport aux {nombre(tot.q)} vendues</th>
                </tr>
              </thead>
              <tbody>
                {[10, 20, 30, 50].map((b) => {
                  const r = Math.round(prixMoyen * (1 - b / 100) * 100) / 100;
                  const k = actionsRachetables(c, tot.net, r);
                  return (
                    <tr key={b}>
                      <td>−{b} %</td>
                      <td className="num">{px(r)}</td>
                      <td className="num">{nombre(k)}</td>
                      <td className={`num ${k >= tot.q ? 'pos' : 'neg'}`}>
                        {k >= tot.q ? `+${nombre(k - tot.q)}` : `−${nombre(tot.q - k)}`}
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <td>
                    <input
                      className="petit"
                      inputMode="decimal"
                      placeholder="prix"
                      value={prixRachat}
                      onChange={(e) => setPrixRachat(e.target.value)}
                    />
                  </td>
                  <td className="num">{pR > 0 ? px(pR) : ''}</td>
                  <td className="num">{pR > 0 ? nombre(actionsRachetables(c, tot.net, pR)) : ''}</td>
                  <td className="num">
                    {pR > 0
                      ? (() => {
                          const k = actionsRachetables(c, tot.net, pR);
                          return k >= tot.q ? `+${nombre(k - tot.q)}` : `−${nombre(tot.q - k)}`;
                        })()
                      : ''}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="sous">
            Si vous rachetez après la date de détachement d’un dividende, vous ne le touchez pas : comptez-le comme
            perdu.
          </p>
        </>
      )}

      <details className="explications">
        <summary>Comment savoir si une vente vaut le coup ?</summary>
        <div className="sous">
          <p>
            <strong>Vendre a un coût certain</strong> : les frais, l’impôt sur la plus-value (tout de suite, sur un
            compte-titres) et les dividendes que vous ne toucherez plus. Garder a un risque : que le cours baisse.
          </p>
          <p>
            <strong>Vendre pour racheter plus bas</strong> n’est gagnant que si le cours descend sous le « prix de
            rachat d’équilibre » (partie 3). Plus la plus-value est grosse, plus l’impôt est lourd et plus il faut une
            forte baisse. Sur une petite hausse (votre exemple : vendre à 101 € ce qui a coûté 100 €), on paie frais et
            impôt pour presque rien : ça ne vaut pas le coup.
          </p>
          <p>
            <strong>Vendre pour récupérer sa mise</strong> (prix de revient à 0) sert à mettre de l’argent à l’abri, pas
            à gagner plus. C’est intéressant quand l’action a beaucoup monté et que son dividende rapporte peu par
            rapport à son prix. Le critère : l’argent récupéré doit rapporter ailleurs au moins autant que le dividende
            perdu.
          </p>
          <p>
            <strong>Dividendes et plus-values</strong> sont imposés pareil sur un compte-titres (31,4 % en flat tax). Au
            barème, les dividendes ont un abattement de 40 %, pas les plus-values (sauf actions achetées avant 2018).
            Dans un PEA, ni l’un ni l’autre n’est imposé tant que l’argent reste dans le plan.
          </p>
          <p>
            <strong>Une petite ligne</strong> qui reste après avoir récupéré sa mise n’est pas un problème en soi : elle
            ne vous coûte plus rien. Repère courant : une ligne sous 1 % du portefeuille pèse peu sur le résultat ;
            c’est à vous de voir si vous voulez la suivre. Avec des frais en pourcentage (sans minimum), une petite
            ligne ne coûte pas plus cher à vendre.
          </p>
          <p>Estimations, pas un conseil d’investissement ni un calcul fiscal officiel.</p>
        </div>
      </details>
    </div>
  );
}
