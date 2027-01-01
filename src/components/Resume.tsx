import { Fragment } from 'react';
import type { Compte, Position, Resume as R, Transaction } from '../types';
import { gainAnnuelPea, latenteApresImpot, rendementVentes } from '../performance';
import {
  calculerCessions,
  calculerDividendes,
  calculerPlusValuesFiscales,
  impotDividendes,
  impotPlusValues,
  gainAnnuelCto,
  TAUX_IR_FORFAITAIRE,
  TAUX_PRELEVEMENTS_SOCIAUX,
} from '../portfolio';
import { euros, pourcent, signe } from '../format';
import { texteVisite, type Mouvement } from '../visite';
import type { LatenteFinAnnee } from '../storage';

/** Première année dont les cases repliées s'affichent (demandé le 02/01/2027). */
const PREMIERE_ANNEE_AFFICHEE = '2026';

interface Tuile {
  label: string;
  valeur: string;
  detail?: string;
  cls?: string;
  lignes?: string[];
  /** Tuile sur toute la largeur (texte long). */
  large?: boolean;
  /** Contenu ajouté en bas de la tuile. */
  extra?: React.ReactNode;
  /** Tuile repliée derrière une flèche (années passées). */
  repliee?: boolean;
  /** Ligne entre le titre et le montant. */
  sousTitre?: string;
  /** Année de la tuile (cessions, +/- values, dividendes, gains) : les années passées sont regroupées en bas. */
  annee?: string;
}

export function Resume({
  r,
  positions,
  transactions,
  comptes,
  tmi,
  onTmi,
  depuisVisite,
  latentesFinAnnee,
  comptesVus,
}: {
  r: R;
  /** Actions des comptes affichés, avec leur cours. */
  positions: Position[];
  transactions: Transaction[];
  comptes: Compte[];
  /** Tranche d'imposition, en %. */
  tmi: number;
  onTmi: (tmi: number) => void;
  /** Ce qui a bougé depuis la visite précédente. */
  depuisVisite?: { total: number; mouvements: Mouvement[]; date: string } | null;
  /** Plus-values latentes figées en fin d'année (année → compte). */
  latentesFinAnnee?: Record<string, Record<string, LatenteFinAnnee>>;
  /** Comptes affichés. */
  comptesVus?: string[];
}) {
  // Montant des cessions (ventes), une tuile par année : brut, puis net et détail par compte.
  const cessions = calculerCessions(transactions);
  const nomCompte = (id: string) => {
    const c = comptes.find((x) => x.id === id);
    return c ? (c.nom.toUpperCase().includes(c.type) ? c.nom : `${c.type} ${c.nom}`) : id;
  };
  const comptesCto = comptes.filter((c) => c.type === 'CTO').map((c) => c.id);
  const plusValues = calculerPlusValuesFiscales(transactions, comptesCto);
  const tuilesCessions = [...new Set(cessions.map((c) => c.annee))].flatMap((annee): Tuile[] => {
    const lignes = cessions.filter((c) => c.annee === annee);
    const brut = lignes.reduce((s, c) => s + c.brut, 0);
    const net = lignes.reduce((s, c) => s + c.net, 0);
    const frais = lignes.reduce((s, c) => s + c.frais, 0);
    const passee = annee < String(new Date().getFullYear());
    const tuileCession = {
      annee,
      repliee: passee,
      label: `Cessions ${annee} (brut)`,
      valeur: euros(brut),
      large: true,
      detail:
        `net ${euros(net)} (frais ${euros(frais)})` +
        (lignes.length > 1 ? ` · ${lignes.map((c) => `${nomCompte(c.compteId)} : ${euros(c.brut)}`).join(' · ')}` : ''),
    };
    const pv = plusValues.find((x) => x.annee === annee);
    if (!pv) return [tuileCession];
    const impots = impotPlusValues(pv, tmi);
    const resteApres = (impot: number) => euros(Math.max(pv.plusValue, 0) - impot);
    const lignesPv = [`Plus-values : ${euros(pv.gains)} · Moins-values : ${euros(pv.pertes)}`];
    if (pv.pfu.reportUtilise > 0) lignesPv.push(`Pertes des années passées déduites : ${euros(pv.pfu.reportUtilise)}`);
    if (pv.pfu.imposable <= 0 && pv.bareme.imposable <= 0) lignesPv.push('Pas d’impôt cette année.');
    else {
      const tauxFlat = (TAUX_IR_FORFAITAIRE + TAUX_PRELEVEMENTS_SOCIAUX).toFixed(1).replace('.', ',');
      lignesPv.push(
        `Flat tax (${tauxFlat} %) : impôt ${euros(impots.flatTax)}, il reste (= gain final) ${resteApres(impots.flatTax)}`,
      );
      lignesPv.push(
        `Barème (tranche ${tmi} %) : ` +
          (impots.abattement > 0 ? `abattement ${euros(impots.abattement)}, ` : 'pas d’abattement, ') +
          `impôt ${euros(impots.bareme)}, il reste (= gain final) ${resteApres(impots.bareme)}`,
      );
    }
    if (pv.pfu.reportRestant > 0 || pv.bareme.reportRestant > 0)
      lignesPv.push(
        `Moins-values à reporter sur les années suivantes : ${euros(pv.pfu.reportRestant)}` +
          (pv.bareme.reportRestant === pv.pfu.reportRestant ? '' : ` (barème : ${euros(pv.bareme.reportRestant)})`),
      );
    if (pv.incertain) lignesPv.push('Abattement à vérifier : dates d’achat approximatives.');
    return [
      tuileCession,
      {
        annee,
        repliee: passee,
        label: `+/- value ${annee} (CTO, au PRU)`,
        valeur: euros(pv.plusValue),
        cls: signe(pv.plusValue),
        lignes: lignesPv,
        large: true,
      },
    ];
  });
  // Dividendes, une tuile par année : brut (avant impôts et avant tout abattement), puis prélevé, net et par compte.
  const dividendes = calculerDividendes(transactions);
  const tuilesDividendes = [...new Set(dividendes.map((d) => d.annee))].map((annee): Tuile => {
    const lignes = dividendes.filter((d) => d.annee === annee);
    const somme = (
      l: typeof lignes,
      k: 'brut' | 'retenues' | 'net' | 'brutAbattement' | 'brutSansAbattement' | 'brutNonImpose' | 'retenueEtrangere',
    ) => l.reduce((s, d) => s + d[k], 0);
    const brut = somme(lignes, 'brut');
    const retenues = somme(lignes, 'retenues');
    const texte: string[] = [`Net reçu : ${euros(brut - retenues)} · retenu par ZA : ${euros(retenues)}`];
    // Impôts : comptes-titres seulement (rien n'est imposé dans un PEA tant qu'on n'en retire rien).
    const cto = lignes.filter((d) => comptesCto.includes(d.compteId));
    if (cto.length) {
      const d = {
        brutAbattement: somme(cto, 'brutAbattement'),
        brutSansAbattement: somme(cto, 'brutSansAbattement'),
        retenueEtrangere: somme(cto, 'retenueEtrangere'),
      };
      const nonImpose = somme(cto, 'brutNonImpose');
      const i = impotDividendes(d, tmi);
      texte.push(
        `CTO : ${euros(somme(cto, 'brut'))} brut` +
          (d.brutAbattement ? ` · dont ${euros(d.brutAbattement)} avec abattement de 40 %` : '') +
          (d.brutSansAbattement ? ` · dont ${euros(d.brutSansAbattement)} sans abattement` : '') +
          (nonImpose ? ` · dont ${euros(nonImpose)} non imposés` : ''),
      );
      if (i.imposable > 0) {
        const totalFlat = i.flatTax.impot + i.prelevementsSociaux;
        const totalBareme = i.bareme.impot + i.prelevementsSociaux;
        const retenuCto = somme(cto, 'retenues');
        const solde = (x: number) =>
          x < -0.005 ? `vous récupérez ${euros(-x)}` : x > 0.005 ? `reste à payer ${euros(x)}` : 'rien à ajouter';
        texte.push(
          `Impôt total estimé (impôt + prélèvements sociaux) : flat tax ${euros(totalFlat)} · barème ${tmi} % ${euros(totalBareme)}`,
        );
        texte.push(
          `Déjà retenu par ZA sur le CTO : ${euros(retenuCto)}` +
            (d.retenueEtrangere ? ` (dont ${euros(d.retenueEtrangere)} retenus à l’étranger)` : ''),
        );
        texte.push(
          `Régularisation l’an prochain : flat tax, ${solde(totalFlat - retenuCto)} · barème, ${solde(totalBareme - retenuCto)}`,
        );
      }
    }
    const pea = lignes.filter((d) => !comptesCto.includes(d.compteId));
    if (pea.length) texte.push(`PEA : ${euros(somme(pea, 'brut'))} brut, rien d’imposé`);
    return {
      annee,
      repliee: annee < String(new Date().getFullYear()),
      label: `Dividendes ${annee} (brut)`,
      valeur: euros(brut),
      lignes: texte,
      large: true,
    };
  });
  // Ce que le compte-titres a rapporté cette année, avant et après impôts.
  // Année en cours ouverte ; années passées gardées, repliées en dessous (les plus récentes d'abord).
  const anneeEnCours = String(new Date().getFullYear());
  const pct = (x: number | null) => (x == null ? '' : ` (${pourcent(x)})`);
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const pctDe = (x: number, base: number) => (base > 0 ? ` (${pourcent(x / base)})` : '');
  const comptesPea = comptes.filter((c) => c.type === 'PEA');
  const idsPea = comptesPea.map((c) => c.id);
  const anneesPassees = [
    ...new Set([
      ...transactions
        .filter((t) => (t.type === 'vente' || t.type === 'dividende') && t.date.slice(0, 4) < anneeEnCours)
        .map((t) => t.date.slice(0, 4)),
      ...Object.keys(latentesFinAnnee ?? {}).filter((a) => a < anneeEnCours),
    ]),
  ].sort((a, b) => b.localeCompare(a));
  const tuileGain: Tuile[] = [anneeEnCours, ...anneesPassees].flatMap((a) =>
    tuilesGainDe(a, a === anneeEnCours).map((t) => ({ ...t, annee: a })),
  );
  /** Dividendes nets et frais payés d'une année (année en cours en haut, années passées repliées). */
  function tuilesDivFrais(annee: string): Tuile[] {
    const de = transactions.filter((t) => t.date.slice(0, 4) === annee);
    const div = de.filter((t) => t.type === 'dividende').reduce((x, t) => x + t.prix - t.frais, 0);
    const fraisOp = de.filter((t) => t.type === 'achat' || t.type === 'vente').reduce((x, t) => x + t.frais, 0);
    const fraisCompte = de.filter((t) => t.type === 'frais_compte').reduce((x, t) => x + t.prix, 0);
    const repliee = annee !== anneeEnCours;
    return [
      // Années passées : le net se lit dans la case « Dividendes (brut) » de l'année.
      ...(repliee ? [] : [{ annee, repliee, label: `Dividendes nets ${annee}`, valeur: euros(div) }]),
      {
        annee,
        repliee,
        label: `Frais payés ${annee}`,
        valeur: euros(fraisOp + fraisCompte),
        detail: fraisCompte > 0 ? `dont ${euros(fraisCompte)} de frais de compte` : undefined,
      },
    ];
  }
  const anneesDivFrais = [
    ...new Set(
      transactions
        .filter(
          (t) =>
            t.date.slice(0, 4) < anneeEnCours &&
            (t.type === 'dividende' ||
              t.type === 'frais_compte' ||
              ((t.type === 'achat' || t.type === 'vente') && t.frais > 0)),
        )
        .map((t) => t.date.slice(0, 4)),
    ),
  ];
  // Années passées : toutes leurs tuiles (gains, cessions, +/- values, dividendes) ensemble, repliées, les plus récentes d'abord.
  const tuilesAnnees = [
    ...tuileGain,
    ...tuilesCessions,
    ...tuilesDividendes,
    ...anneesDivFrais.flatMap((a) => tuilesDivFrais(a)),
  ];
  const tuilesAnneeEnCours = tuilesAnnees.filter((t) => !t.repliee);
  const tuilesPassees = tuilesAnnees
    // Avant 2026, première année suivie dans l'application : pas de cases (les opérations comptent toujours dans les calculs).
    .filter((t) => t.repliee && (t.annee ?? '') >= PREMIERE_ANNEE_AFFICHEE)
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (b.t.annee ?? '').localeCompare(a.t.annee ?? '') || a.i - b.i)
    .map((x) => x.t);
  /** « Plus-value latente au 31/12 » figée pour une année passée, sur les comptes donnés (vide si rien d'enregistré). */
  function latenteFigee(annee: string, ids: string[]): string[] {
    const parCompte = latentesFinAnnee?.[annee];
    if (!parCompte) return [];
    const l = ids.filter((id) => (!comptesVus || comptesVus.includes(id)) && parCompte[id]).map((id) => parCompte[id]);
    if (l.length === 0) return [];
    const pv = l.reduce((s, x) => s + x.pv, 0);
    const investi = l.reduce((s, x) => s + x.investi, 0);
    const date = l[0].date.split('-').reverse().join('/');
    return [
      `Plus-value latente au 31/12/${annee} : ${euros(pv)}${pctDe(pv, investi)} sur ${euros(investi)} investis (figée, cours du ${date})`,
    ];
  }
  function tuilesGainDe(annee: string, enCours: boolean): Tuile[] {
    const tuileGain: Tuile[] = [];
    const gain = comptesCto.length ? gainAnnuelCto(transactions, comptesCto, annee, tmi) : null;
    const posCto = positions.filter((p) => comptesCto.includes(p.compteId));
    const latCto =
      enCours && posCto.length ? latenteApresImpot(posCto, transactions, 'CTO', tmi, { aujourdhui }) : null;
    if (gain && (!gain.vide || latCto || latenteFigee(annee, comptesCto).length > 0)) {
      const inv = gain.investi;
      tuileGain.push({
        label: `Gagné en ${annee} grâce au CTO`,
        valeur: `${euros(gain.brut)} brut${pct(gain.pctBrut)}`,
        cls: 'rouge',
        large: true,
        repliee: !enCours,
        sousTitre: enCours ? undefined : latenteFigee(annee, comptesCto)[0],
        extra: (
          <ImpotsCto
            annee={annee}
            tmi={tmi}
            pv={[gain.impotPvFlat, gain.impotPvBareme]}
            div={[gain.impotDivFlat, gain.impotDivBareme]}
            dejaPreleve={gain.divDejaPreleve}
            latent={latCto ? [latCto.impotFlat, latCto.impotBareme] : null}
          />
        ),
        lignes: [
          ...(enCours ? [] : texteRendement(annee, 'CTO', `Plus-value réalisée ${annee} : `)),
          `Brut, avant impôts : plus-values ${euros(gain.plusValue)} (frais déduits) + dividendes ${euros(gain.dividendesBrut)} = ${euros(gain.brut)}${pct(gain.pctBrut)}`,
          `Net après impôts, barème (tranche ${tmi} %) : ${euros(gain.netBareme)}${pct(gain.pctBareme)}`,
          `Net après impôts, flat tax : ${euros(gain.netFlat)}${pct(gain.pctFlat)}`,
          ...(latCto
            ? [
                `Plus-value latente (actions gardées) : ${euros(latCto.pv)}${pctDe(latCto.pv, inv)} ; après impôt si tout était vendu aujourd’hui : barème ${euros(latCto.netBareme)}, flat tax ${euros(latCto.netFlat)}` +
                  (latCto.abattement > 0 ? ` (abattement actions d’avant 2018 : ${euros(latCto.abattement)})` : '') +
                  (latCto.pertesDeduites > 0 ? ` (moins-values déduites : ${euros(latCto.pertesDeduites)})` : ''),
                `Total gagné cette année + latent, après impôts : barème ${euros(gain.netBareme + latCto.netBareme)}${pctDe(gain.netBareme + latCto.netBareme, inv)}, flat tax ${euros(gain.netFlat + latCto.netFlat)}${pctDe(gain.netFlat + latCto.netFlat, inv)}`,
              ]
            : []),
          ...(inv > 0
            ? [
                `En % du montant investi sur le CTO (${euros(inv)}, prix de revient des actions détenues${enCours ? '' : ` au 31/12/${annee}`}). Estimation.`,
              ]
            : []),
        ],
      });
    }
    const posPea = enCours ? positions.filter((p) => idsPea.includes(p.compteId)) : [];
    const gainPea = idsPea.length ? gainAnnuelPea(transactions, idsPea, annee) : null;
    if (gainPea && (!gainPea.vide || posPea.length || latenteFigee(annee, idsPea).length > 0)) {
      const cinqAns = `${Number(aujourdhui.slice(0, 4)) - 5}${aujourdhui.slice(4)}`;
      const ancien = comptesPea.every((c) => c.dateOuverture && c.dateOuverture <= cinqAns);
      const lat = latenteApresImpot(posPea, transactions, 'PEA', tmi, { aujourdhui, peaPlusDe5Ans: ancien });
      const inv = gainPea.investi;
      const tauxRetrait = ancien
        ? '18,6 % de prélèvements sociaux (PEA de plus de 5 ans)'
        : '31,4 % (PEA de moins de 5 ans)';
      const brutTotal = gainPea.brut + lat.pv;
      const netRetrait =
        brutTotal -
        Math.max(0, brutTotal) *
          ((ancien ? TAUX_PRELEVEMENTS_SOCIAUX : TAUX_IR_FORFAITAIRE + TAUX_PRELEVEMENTS_SOCIAUX) / 100);
      tuileGain.push({
        label: `Gagné en ${annee} grâce au PEA`,
        valeur: `${euros(gainPea.brut)}${pctDe(gainPea.brut, inv)}`,
        cls: 'violet',
        large: true,
        repliee: !enCours,
        sousTitre: enCours ? undefined : latenteFigee(annee, idsPea)[0],
        lignes: [
          ...(enCours ? [] : texteRendement(annee, 'PEA', `Plus-value réalisée ${annee} : `)),
          `Plus-values ${euros(gainPea.plusValue)} (frais déduits) + dividendes ${euros(gainPea.dividendes)} = ${euros(gainPea.brut)}${pctDe(gainPea.brut, inv)}. Aucun impôt tant que l’argent reste dans le PEA.`,
          ...(enCours
            ? [
                `Plus-value latente (actions gardées) : ${euros(lat.pv)}${pctDe(lat.pv, inv)}`,
                `Total gagné cette année + latent : ${euros(brutTotal)}${pctDe(brutTotal, inv)} ; si vous retiriez tout aujourd’hui (${tauxRetrait}, sur les gains) : impôt environ ${euros(brutTotal - netRetrait)}, il resterait ${euros(netRetrait)}${pctDe(netRetrait, inv)}`,
              ]
            : []),
          ...(inv > 0
            ? [
                `En % du montant investi sur le PEA (${euros(inv)}, prix de revient des actions détenues${enCours ? '' : ` au 31/12/${annee}`}). Estimation.`,
              ]
            : []),
        ],
      });
    }
    return tuileGain;
  }

  // Plus-value réalisée rapportée à ce qu'avaient coûté les actions vendues, par type de compte.
  function texteRendement(annee: string, seulement?: 'CTO' | 'PEA', prefixe = ''): string[] {
    const groupes: [string, string[]][] = (
      [
        ['CTO', comptesCto],
        ['PEA', idsPea],
      ] as [string, string[]][]
    ).filter(([nom]) => !seulement || nom === seulement);
    return groupes.flatMap(([nom, ids]) => {
      const rv = ids.length ? rendementVentes(transactions, ids, annee) : null;
      if (!rv || rv.ventes === 0) return [];
      const choisies =
        rv.nonChoisies < rv.ventes
          ? ` ; avec vos lignes choisies : ${euros(rv.pvLignes)} sur ${euros(rv.coutLignes)}, ${pourcent(rv.pctLignes)}` +
            (rv.nonChoisies > 0 ? ` (${rv.nonChoisies} vente(s) sans ligne choisie, comptée(s) au PRU)` : '')
          : '';
      return [
        `${prefixe || `${nom} : `}${euros(rv.pvPru)} gagnés sur ${euros(rv.coutPru)} investis dans les actions vendues, soit ${pourcent(rv.pctPru)} au PRU${choisies}`,
      ];
    });
  }
  const rendementTexte = texteRendement(anneeEnCours);
  // Plus-value réalisée de l'année en cours (au PRU, frais compris), comptes affichés.
  const pvRealiseeAnnee = [comptesCto, idsPea].reduce(
    (s, ids) => s + (ids.length ? rendementVentes(transactions, ids, anneeEnCours).pvPru : 0),
    0,
  );
  const perfLatente = r.investi > 0 ? r.plusValueLatente / r.investi : null;
  const tuiles: Tuile[] = [
    { label: 'Valeur du portefeuille', valeur: euros(r.valeur) },
    { label: 'Montant investi', valeur: euros(r.investi) },
    {
      label: 'Plus-value latente',
      valeur: euros(r.plusValueLatente),
      detail: pourcent(perfLatente),
      cls: signe(r.plusValueLatente),
      extra: <DepuisVisite v={depuisVisite} />,
    },
    {
      label: `Plus-value réalisée ${anneeEnCours}`,
      valeur: euros(pvRealiseeAnnee),
      cls: signe(pvRealiseeAnnee),
      lignes: rendementTexte,
      large: rendementTexte.length > 0,
    },
    ...tuilesDivFrais(anneeEnCours),
    ...tuilesAnneeEnCours,
    ...(r.versements > 0 || r.retraits > 0
      ? [
          {
            label: 'Argent versé (net)',
            valeur: euros(r.versements - r.retraits),
            detail: r.retraits > 0 ? `${euros(r.versements)} versés, ${euros(r.retraits)} retirés` : undefined,
          },
        ]
      : []),
  ];
  const anneesRepliees = [...new Set(tuilesPassees.map((t) => t.annee ?? ''))];
  // Gains année par année (calculés à partir des opérations enregistrées).
  const anneesGains = [...new Set([...cessions.map((c) => c.annee), ...dividendes.map((d) => d.annee)])].sort((a, b) =>
    b.localeCompare(a),
  );
  const lignesGains = anneesGains.map((a) => ({
    annee: a,
    cto: comptesCto.length ? gainAnnuelCto(transactions, comptesCto, a, tmi) : null,
    pea: idsPea.length ? gainAnnuelPea(transactions, idsPea, a) : null,
  }));
  const pctVentes = (ids: string[], a: string) => {
    const rv = rendementVentes(transactions, ids, a);
    if (rv.ventes === 0) return '—';
    return rv.nonChoisies < rv.ventes
      ? `${pourcent(rv.pctPru)} au PRU · ${pourcent(rv.pctLignes)} lignes choisies`
      : `${pourcent(rv.pctPru)} au PRU`;
  };
  const voirCto = lignesGains.some((l) => l.cto && !l.cto.vide);
  const voirPea = lignesGains.some((l) => l.pea && !l.pea.vide);
  const afficherTuile = (t: Tuile) =>
    t.repliee ? (
      <details className={`tuile large tuile-repliee`} key={t.label}>
        <summary>
          <span className={`tuile-label ${t.cls ?? ''}`}>{t.label}</span>
        </summary>
        {t.sousTitre && (
          <div className={`tuile-sous-titre ${t.cls ?? ''}`}>{libelleNoir(t.sousTitre, t.cls === 'rouge')}</div>
        )}
        <div className={`tuile-valeur ${t.cls ?? ''}`}>{t.valeur}</div>
        {t.detail && <div className={`tuile-detail ${t.cls ?? ''}`}>{t.detail}</div>}
        {t.lignes?.map((l) => (
          <div className={`tuile-detail ${t.cls ?? ''}`} key={l}>
            {libelleNoir(l, t.cls === 'rouge')}
          </div>
        ))}
        {t.extra}
      </details>
    ) : (
      <div className={`tuile ${t.large ? 'large' : ''}`} key={t.label}>
        <div className={`tuile-label ${t.cls === 'rouge' || t.cls === 'violet' ? t.cls : ''}`}>{t.label}</div>
        <div className={`tuile-valeur ${t.cls ?? ''}`}>{t.valeur}</div>
        {t.detail && (
          <div className={`tuile-detail ${t.cls ?? ''}`}>
            {t.detail.split(' · ').map((morceau, i) => (
              <Fragment key={i}>
                {i > 0 && ' · '}
                <span className="morceau">{morceau}</span>
              </Fragment>
            ))}
          </div>
        )}
        {t.lignes?.map((l) => (
          <div className={`tuile-detail ${t.cls === 'rouge' || t.cls === 'violet' ? t.cls : ''}`} key={l}>
            {l}
          </div>
        ))}
        {t.extra}
      </div>
    );
  return (
    <section>
      <div className="tuiles">
        {tuiles.map(afficherTuile)}
        {anneesRepliees.map((a) => (
          <details className="tuile large tuile-repliee annee-repliee" key={`annee-${a}`}>
            <summary>
              <span className="tuile-label">{a}</span>
            </summary>
            <div className="tuiles">{tuilesPassees.filter((t) => t.annee === a).map(afficherTuile)}</div>
          </details>
        ))}
      </div>
      {(voirCto || voirPea) && (
        <details className="explications">
          <summary>Mes gains année par année</summary>
          <div className="table-scroll">
            <table className="table-simu">
              <thead>
                <tr>
                  <th>Année</th>
                  {voirCto && <th className="num rouge">CTO brut</th>}
                  {voirCto && <th className="num rouge">CTO net (barème)</th>}
                  {voirCto && <th className="num rouge">CTO net (flat tax)</th>}
                  {voirCto && <th className="num rouge">CTO ventes (% du prix des actions vendues)</th>}
                  {voirPea && <th className="num violet">PEA</th>}
                  {voirPea && <th className="num violet">PEA ventes (% du prix des actions vendues)</th>}
                </tr>
              </thead>
              <tbody>
                {lignesGains.map((l) => (
                  <tr key={l.annee}>
                    <td>{l.annee}</td>
                    {voirCto && <td className="num rouge">{l.cto && !l.cto.vide ? euros(l.cto.brut) : '—'}</td>}
                    {voirCto && <td className="num rouge">{l.cto && !l.cto.vide ? euros(l.cto.netBareme) : '—'}</td>}
                    {voirCto && <td className="num rouge">{l.cto && !l.cto.vide ? euros(l.cto.netFlat) : '—'}</td>}
                    {voirCto && <td className="num rouge">{pctVentes(comptesCto, l.annee)}</td>}
                    {voirPea && <td className="num violet">{l.pea && !l.pea.vide ? euros(l.pea.brut) : '—'}</td>}
                    {voirPea && <td className="num violet">{pctVentes(idsPea, l.annee)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sous">
            Gagné et encaissé chaque année : plus-values des ventes (frais déduits) et dividendes. La tranche
            d’imposition utilisée est celle choisie aujourd’hui. Les années restent tant que les opérations sont
            enregistrées.
          </p>
        </details>
      )}
      {plusValues.length > 0 && (
        <details className="explications">
          <summary>Comment sont calculés les +/- values et les impôts ?</summary>
          <p className="sous">
            +/- values : estimation, pas un calcul fiscal officiel (comptes-titres seulement ; le PEA n’est pas imposé
            tant que l’argent y reste). L’abattement (50 % de 2 à 8 ans, 65 % au-delà) ne concerne que les actions
            achetées avant 2018 et seulement si vous choisissez le barème. Les pertes se déduisent des gains des 10
            années suivantes. Impôt : flat tax = 12,8 % d’impôt + 18,6 % de prélèvements sociaux ; barème = votre
            tranche sur la plus-value après abattement + 18,6 % de prélèvements sociaux sur la plus-value sans
            abattement. « Il reste (= gain final) » = plus-value de l’année (frais d’achat et de vente déjà déduits)
            moins l’impôt : ce que vous gagnez vraiment. Dividendes : sur un compte-titres, 12,8 % d’acompte d’impôt et
            18,6 % de prélèvements sociaux sont prélevés au versement ; l’acompte (et l’impôt retenu à l’étranger) est
            un crédit d’impôt déduit l’an prochain. Au barème, abattement de 40 % sur les dividendes ordinaires. La case
            2OP (barème) vaut pour tous les revenus de placement à la fois. « Gagné grâce au CTO » = plus-values de
            l’année + dividendes, avant ou après impôts, en % du prix de revient des actions détenues.
          </p>
        </details>
      )}
      {plusValues.length > 0 && (
        <label className="choix-tmi">
          Votre tranche d’imposition (pour le barème)
          <select value={tmi} onChange={(e) => onTmi(Number(e.target.value))}>
            {[0, 11, 30, 41, 45].map((t) => (
              <option key={t} value={t}>
                {t} %
              </option>
            ))}
          </select>
        </label>
      )}
      {r.coursManquants.length > 0 && (
        <p className="avertissement">
          Cours non renseigné pour {r.coursManquants.join(', ')} : ces lignes sont comptées à leur PRU.
        </p>
      )}
    </section>
  );
}

/** Sous la plus-value latente : écart depuis la visite précédente et les actions qui l'expliquent le plus. */
function DepuisVisite({ v }: { v?: { total: number; mouvements: Mouvement[]; date: string } | null }) {
  if (!v) return null;
  const principaux = v.mouvements.filter((m) => Math.abs(m.ecart) >= 1).slice(0, 3);
  if (principaux.length === 0 && Math.abs(v.total) < 1) return null;
  return (
    <div className="depuis-visite">
      <div>
        Depuis votre visite ({texteVisite(v.date)}) :{' '}
        <strong className={signe(v.total)}>
          {v.total > 0 ? '+' : ''}
          {euros(v.total)}
        </strong>
      </div>
      {principaux.map((m) => (
        <div key={m.cle} className="visite-action">
          {m.nom || m.ticker}{' '}
          <span className={signe(m.ecart)}>
            {m.ecart > 0 ? '+' : ''}
            {euros(m.ecart)}
          </span>
          <span className="sous">
            {m.etat === 'vendue'
              ? ' (vendue depuis)'
              : m.etat === 'nouvelle'
                ? ' (achetée depuis)'
                : m.coursPct != null
                  ? ` (cours ${pourcent(m.coursPct)})`
                  : ''}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Tableau des impôts estimés du compte-titres : flat tax et barème, sur les plus-values et les dividendes. */
function ImpotsCto({
  annee,
  tmi,
  pv,
  div,
  dejaPreleve,
  latent,
}: {
  annee: string;
  tmi: number;
  pv: [number, number];
  div: [number, number];
  dejaPreleve: number;
  latent: [number, number] | null;
}) {
  const vide = pv[0] + pv[1] + div[0] + div[1] === 0 && (!latent || latent[0] + latent[1] === 0);
  if (vide) return null;
  return (
    <div className="impots-cto">
      <table>
        <thead>
          <tr>
            <th>Impôts estimés</th>
            <th className="num">Flat tax</th>
            <th className="num">Barème {tmi} %</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Plus-values</td>
            <td className="num">{euros(pv[0])}</td>
            <td className="num">{euros(pv[1])}</td>
          </tr>
          <tr>
            <td>Dividendes</td>
            <td className="num">{euros(div[0])}</td>
            <td className="num">{euros(div[1])}</td>
          </tr>
          <tr className="total">
            <td>Total {annee}</td>
            <td className="num">{euros(pv[0] + div[0])}</td>
            <td className="num">{euros(pv[1] + div[1])}</td>
          </tr>
          {dejaPreleve > 0 && (
            <tr>
              <td>Déjà retenu par ZA</td>
              <td className="num">−{euros(dejaPreleve)}</td>
              <td className="num">−{euros(dejaPreleve)}</td>
            </tr>
          )}
          {dejaPreleve > 0 && (
            <tr className="total">
              <td>Reste à payer en {Number(annee) + 1}</td>
              {[pv[0] + div[0] - dejaPreleve, pv[1] + div[1] - dejaPreleve].map((x, i) => (
                <td className="num" key={i}>
                  {x < 0 ? `à récupérer ${euros(-x)}` : euros(x)}
                </td>
              ))}
            </tr>
          )}
          {latent && (
            <tr>
              <td>En plus si tout était vendu aujourd’hui</td>
              <td className="num">{euros(latent[0])}</td>
              <td className="num">{euros(latent[1])}</td>
            </tr>
          )}
        </tbody>
      </table>
      {dejaPreleve > 0 && (
        <div className="sous">
          « Reste à payer » : impôt et prélèvements sociaux sur les plus-values, plus ou moins la régularisation des
          dividendes (détail dans la case Dividendes).
        </div>
      )}
    </div>
  );
}

/** Années passées du CTO : le libellé (avant « : ») en noir, les chiffres dans la couleur de la tuile. */
function libelleNoir(ligne: string, actif: boolean) {
  const i = ligne.indexOf(' : ');
  if (!actif || i < 0) return ligne;
  return (
    <>
      <span className="libelle-noir">{ligne.slice(0, i)}</span>
      {ligne.slice(i)}
    </>
  );
}
