import { useEffect, useMemo, useRef, useState } from 'react';
import { appliquerModifications, calculerPositions, calculerResume } from './portfolio';
import {
  effacerTout,
  JOURS_AVANT_RAPPEL,
  noterSauvegarde,
  partagerOuTelecharger,
  rappelNecessaire,
  reprendreQuantites,
  transactionsEnCsv,
  useDonnees,
  useEtatSauvegarde,
  valider,
} from './storage';
import { estOperationTitre, type Compte, type Devise, type Position, type Transaction } from './types';
import { tauxDuJourDe, useTauxActuel } from './taux';
import { recupererCours, type CoursRecu } from './coursAuto';
import { coursDeLaFeuille, formuleGoogle, separateurGoogle } from './coursGoogle';
import { attendreLaFeuille, coursDuProgramme, ecrireFormuleParProgramme } from './programmeGoogle';
import { Resume } from './components/Resume';
import { Positions } from './components/Positions';
import { Repartition } from './components/Repartition';
import { FormulaireTransaction, type TitreConnu } from './components/FormulaireTransaction';
import { CollerOperations } from './components/CollerOperations';
import { Repliable } from './components/Repliable';
import { Historique } from './components/Historique';
import { Comptes } from './components/Comptes';
import { FraisParDefaut } from './components/FraisParDefaut';
import { CoursAutomatiques } from './components/CoursAutomatiques';
import { calculerFrais, parametresVides, placeDuCode, TAUX_TTF_DEFAUT, tarifPour } from './frais';
import { ACompleter } from './components/ACompleter';
import { Ordres } from './components/Ordres';

const TOUS = 'tous';

export default function App() {
  const [donnees, setDonnees] = useDonnees();
  const etatSauvegarde = useEtatSauvegarde();
  const fichier = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState<string>(TOUS);

  const { comptes } = donnees;
  const compteChoisi = comptes.find((c) => c.id === selection);
  const vueTous = !compteChoisi;

  // Monnaie de cotation : celle choisie, sinon le dollar pour un code sans suffixe (action américaine).
  const { taux: tauxActuel, erreur: erreurTaux } = useTauxActuel();
  const deviseDe = useMemo(() => {
    const isins = new Map(donnees.transactions.filter((t) => t.isin).map((t) => [t.ticker, t.isin]));
    return (ticker: string): Devise =>
      donnees.devises?.[ticker] ?? (placeDuCode(ticker, isins.get(ticker)) === 'usa' ? 'USD' : 'EUR');
  }, [donnees.transactions, donnees.devises]);

  const { positions, erreur } = useMemo(() => {
    try {
      return {
        // Nom de la valeur : celui tapé dans l'opération, sinon celui donné par Google.
        positions: calculerPositions(donnees.transactions, donnees.cours, { deviseDe, tauxActuel: tauxActuel?.taux ?? null }).map(
          (p) => (p.nom ? p : { ...p, nom: donnees.noms?.[p.ticker.toUpperCase()] ?? '' }),
        ),
        erreur: null,
      };
    } catch (e) {
      return { positions: [] as Position[], erreur: (e as Error).message };
    }
  }, [donnees, deviseDe, tauxActuel]);

  // Achats et ventes d'actions en dollars sans taux : on demande à la BCE le taux de leur jour.
  const datesEssayees = useRef(new Set<string>());
  useEffect(() => {
    const manquants = donnees.transactions.filter(
      (t) => (t.type === 'achat' || t.type === 'vente') && !t.taux && deviseDe(t.ticker) === 'USD' && !datesEssayees.current.has(t.date),
    );
    if (manquants.length === 0) return;
    const dates = [...new Set(manquants.map((t) => t.date))];
    dates.forEach((d) => datesEssayees.current.add(d));
    (async () => {
      const trouves = new Map<string, number>();
      for (const d of dates) {
        try {
          trouves.set(d, (await tauxDuJourDe(d)).taux);
        } catch {
          /* hors connexion : on réessaiera à la prochaine ouverture */
        }
      }
      if (trouves.size === 0) return;
      setDonnees((prec) => ({
        ...prec,
        transactions: prec.transactions.map((t) =>
          !t.taux && trouves.has(t.date) && (t.type === 'achat' || t.type === 'vente') && deviseDe(t.ticker) === 'USD'
            ? { ...t, taux: trouves.get(t.date) }
            : t,
        ),
      }));
    })();
  }, [donnees.transactions, deviseDe, setDonnees]);

  const changerDevise = (ticker: string, devise: Devise) =>
    setDonnees({ ...donnees, devises: { ...donnees.devises, [ticker]: devise } });

  const positionsVues = vueTous ? positions : positions.filter((p) => p.compteId === compteChoisi.id);
  const transactionsVues = vueTous
    ? donnees.transactions
    : donnees.transactions.filter((t) => t.compteId === compteChoisi.id);
  const resume = useMemo(() => calculerResume(positionsVues, transactionsVues), [positionsVues, transactionsVues]);

  // Codes déjà utilisés, pour les proposer dans le formulaire (avec la place et la taxe de leur dernier achat).
  const titresConnus = useMemo(() => {
    const m = new Map<string, TitreConnu>();
    for (const t of [...donnees.transactions].sort((a, b) => a.date.localeCompare(b.date))) {
      if (!t.ticker) continue;
      const k = m.get(t.ticker) ?? { ticker: t.ticker, nom: t.nom };
      if (t.nom) k.nom = t.nom;
      if (t.isin) k.isin = t.isin;
      if (t.place) k.place = t.place;
      if (t.type === 'achat' && t.ttf != null) k.ttf = t.ttf;
      m.set(t.ticker, k);
    }
    return [...m.values()];
  }, [donnees.transactions]);

  const ajouter = (t: Transaction): string | null => {
    const transactions = [...donnees.transactions, t];
    try {
      calculerPositions(transactions, {});
    } catch (e) {
      return (e as Error).message;
    }
    setDonnees({ ...donnees, transactions });
    return null;
  };

  const ajouterPlusieurs = (ts: Transaction[]): string | null => {
    const transactions = [...donnees.transactions, ...ts];
    try {
      calculerPositions(transactions, {});
    } catch (e) {
      return (e as Error).message;
    }
    setDonnees({ ...donnees, transactions });
    return null;
  };

  /** Remplace une opération existante, après avoir vérifié que l'historique reste cohérent. */
  const modifier = (t: Transaction): string | null => {
    const transactions = donnees.transactions.map((x) => (x.id === t.id ? t : x));
    try {
      calculerPositions(transactions, {});
    } catch (e) {
      return (e as Error).message;
    }
    setDonnees({ ...donnees, transactions });
    return null;
  };

  /** Enregistre plusieurs opérations (liste « À compléter ») ; renvoie celles refusées, avec la raison. */
  const modifierLot = (ts: Transaction[]): Record<string, string> => {
    const r = appliquerModifications(donnees.transactions, ts);
    if (r.transactions !== donnees.transactions) setDonnees({ ...donnees, transactions: r.transactions });
    return r.erreurs;
  };

  const supprimer = (id: string) =>
    setDonnees({ ...donnees, transactions: donnees.transactions.filter((t) => t.id !== id) });

  const enregistrerCompte = (c: Compte) => {
    const existe = comptes.some((x) => x.id === c.id);
    setDonnees({ ...donnees, comptes: existe ? comptes.map((x) => (x.id === c.id ? c : x)) : [...comptes, c] });
  };

  const supprimerCompte = (id: string) => {
    setDonnees({ ...donnees, comptes: comptes.filter((c) => c.id !== id) });
    if (selection === id) setSelection(TOUS);
  };

  const majCours = (ticker: string, c: number | null) => {
    const cours = { ...donnees.cours };
    if (c == null) delete cours[ticker];
    else cours[ticker] = c;
    // Cours tapé à la main : on oublie l'heure du cours automatique.
    const infosCours = { ...donnees.infosCours };
    delete infosCours[ticker];
    setDonnees({ ...donnees, cours, infosCours });
  };

  // Cours automatiques : par Google Sheets (conseillé) et/ou par le relais (Yahoo Finance).
  // À l'ouverture (au plus toutes les 15 min) et sur demande.
  const relais = donnees.parametres?.relais;
  const feuilleGoogle = donnees.parametres?.feuilleGoogle;
  const programmeGoogle = donnees.parametres?.programmeGoogle;
  const coursActifs = !!relais || !!feuilleGoogle || !!programmeGoogle;
  const [etatCours, setEtatCours] = useState<{ enCours: boolean; message: string | null; erreurs: Record<string, string> }>({
    enCours: false,
    message: null,
    erreurs: {},
  });
  const ordres = donnees.ordres ?? [];
  // Toutes les actions déjà eues (même vendues : on peut y revenir) et celles des ordres en cours : leurs cours sont suivis.
  const codesSuivis = [...new Set([...positions.map((p) => p.ticker), ...ordres.map((o) => o.ticker)])];
  // Tous les codes déjà utilisés (pour la formule Google, qui sert aussi aux actions vendues puis rachetées).
  const tousLesCodes = [
    ...new Set([...donnees.transactions.filter(estOperationTitre).map((t) => t.ticker), ...ordres.map((o) => o.ticker)]),
  ];
  // Ordres : passer un ordre exécuté au formulaire, enlever ce qui a été exécuté ou annulé.
  const [aRemplir, setARemplir] = useState<{ ordre: Transaction; cle: number } | null>(null);
  const ajouterOrdre = (o: Transaction) => setDonnees((prec) => ({ ...prec, ordres: [...(prec.ordres ?? []), o] }));
  const ordreExecute = (id: string, quantite: number) =>
    setDonnees((prec) => ({
      ...prec,
      ordres: (prec.ordres ?? [])
        .map((o) => (o.id === id ? { ...o, quantite: Math.round((o.quantite - quantite) * 1e6) / 1e6 } : o))
        .filter((o) => o.quantite > 0),
    }));
  const coursEuro = (ticker: string): number | null => {
    const c = donnees.cours[ticker];
    if (c == null || !Number.isFinite(c)) return null;
    if (deviseDe(ticker) !== 'USD') return c;
    return tauxActuel?.taux ? c / tauxActuel.taux : null;
  };
  // Actions détenues absentes de la feuille Google : bandeau « mettez à jour votre feuille ».
  // Codes lus dans la feuille à la dernière lecture : une action ajoutée ensuite fait apparaître le bandeau aussitôt.
  const [presentsFeuille, setPresentsFeuille] = useState<string[] | null>(null);
  const manquantsFeuille = presentsFeuille ? codesSuivis.filter((c) => !presentsFeuille.includes(c.toUpperCase())) : [];
  const [noteFeuille, setNoteFeuille] = useState<string | null>(null);
  const copierEtOuvrirFeuille = async () => {
    const { formule } = formuleGoogle(tousLesCodes, separateurGoogle());
    let copiee = true;
    try {
      await navigator.clipboard.writeText(formule);
    } catch {
      copiee = false;
    }
    setNoteFeuille(
      copiee
        ? 'Formule copiée. Dans votre feuille : touchez la case A1, effacez-la, collez, validez. Puis revenez ici et touchez « C’est fait ».'
        : 'Copie impossible ici : ouvrez « Cours automatiques » et utilisez « Copier la formule ».',
    );
    if (copiee && feuilleGoogle) window.open(feuilleGoogle, '_blank', 'noopener');
  };
  const majCoursAuto = async () => {
    if (!coursActifs || codesSuivis.length === 0) return;
    setEtatCours({ enCours: true, message: null, erreurs: {} });
    try {
      let recus: Record<string, CoursRecu> = {};
      let erreurs: Record<string, string> = {};
      let reste = codesSuivis;
      let noteNoms = '';
      let parProgramme = false;
      // Programme Google : les codes sont envoyés, rien à coller dans la feuille.
      if (programmeGoogle) {
        try {
          const g = await coursDuProgramme(programmeGoogle, codesSuivis);
          parProgramme = true;
          if (Object.keys(g.noms).length > 0) setDonnees((prec) => ({ ...prec, noms: { ...prec.noms, ...g.noms } }));
          for (const code of codesSuivis) {
            const prix = g.cours[code.toUpperCase()];
            if (prix != null) recus[code] = { prix, devise: deviseDe(code), heure: Date.now(), place: 'Google', nom: '' };
            else erreurs[code] = 'Google ne connaît pas ce code';
          }
          setPresentsFeuille(null);
          reste = Object.keys(erreurs);
        } catch (e) {
          if (!feuilleGoogle && !relais) throw e;
          if (!feuilleGoogle) noteNoms = ` Programme Google : ${(e as Error).message}`;
        }
      }
      if (feuilleGoogle && !parProgramme) {
        try {
          let g = await coursDeLaFeuille(feuilleGoogle);
          // Des codes manquent et le programme est installé : il récrit lui-même la formule, puis on relit.
          const absents = codesSuivis.filter((c) => !g.presents.includes(c.toUpperCase()));
          if (programmeGoogle && absents.length > 0) {
            try {
              await ecrireFormuleParProgramme(programmeGoogle, tousLesCodes);
              g = await attendreLaFeuille(() => coursDeLaFeuille(feuilleGoogle), absents);
            } catch {
              /* le bandeau proposera de recopier la formule */
            }
          }
          noteNoms = !g.avecNoms
            ? ' Noms des valeurs : la feuille Google a encore l’ancienne formule (elle doit commencer par ="v2").'
            : Object.keys(g.noms).length === 0
              ? ' Google n’a donné aucun nom de valeur.'
              : ` ${Object.keys(g.noms).length} noms de valeurs lus.`;
          if (Object.keys(g.noms).length > 0) setDonnees((prec) => ({ ...prec, noms: { ...prec.noms, ...g.noms } }));
          const maintenant = g.calculeeA ?? Date.now();
          const minutes = g.calculeeA ? Math.round((Date.now() - g.calculeeA) / 60000) : null;
          noteNoms +=
            minutes == null
              ? ' Pour voir l’heure de calcul de la feuille Google, recopiez la nouvelle formule (Cours automatiques).'
              : minutes > 30
                ? ` Attention : la feuille Google n’a pas été recalculée depuis ${minutes >= 120 ? `${Math.round(minutes / 60)} h` : `${minutes} min`} (voir Cours automatiques).`
                : '';
          setPresentsFeuille(g.presents);
          for (const code of codesSuivis) {
            const prix = g.cours[code.toUpperCase()];
            if (prix != null) recus[code] = { prix, devise: deviseDe(code), heure: maintenant, place: 'Google', nom: '' };
            else
              erreurs[code] = g.presents.includes(code.toUpperCase())
                ? 'Google ne connaît pas ce code'
                : 'pas encore dans la feuille Google : recopiez la formule (Cours automatiques)';
          }
        } catch (e) {
          if (!relais) throw e;
          erreurs = Object.fromEntries(codesSuivis.map((c) => [c, (e as Error).message]));
        }
        reste = Object.keys(erreurs);
      }
      // Ce que Google n'a pas donné : on essaie le relais Yahoo, s'il est installé.
      if (relais && reste.length > 0) {
        try {
          const y = await recupererCours(relais, reste);
          recus = { ...recus, ...y.cours };
          for (const c of reste) if (y.cours[c]) delete erreurs[c];
          if (!feuilleGoogle) erreurs = y.erreurs;
        } catch (e) {
          if (!feuilleGoogle) throw e;
        }
      }
      const monnaies: Record<string, string> = {};
      for (const [code, c] of Object.entries(recus)) {
        if (c.devise !== 'EUR' && c.devise !== 'USD') {
          erreurs[code] = `cotée en ${c.devise}, monnaie pas encore gérée`;
          delete recus[code];
        } else monnaies[code] = c.devise;
      }
      setDonnees((prec) => {
        const cours = { ...prec.cours };
        const infosCours = { ...prec.infosCours };
        const devises = { ...prec.devises };
        for (const [code, c] of Object.entries(recus)) {
          cours[code] = c.prix;
          infosCours[code] = { heure: c.heure, place: c.place };
          // La monnaie donnée par Yahoo fait foi, sauf choix fait à la main.
          if (!prec.devises?.[code] && c.place !== 'Google') devises[code] = monnaies[code] as Devise;
        }
        return { ...prec, cours, infosCours, devises };
      });
      localStorage.setItem('ma-bourse:cours-maj', String(Date.now()));
      const n = Object.keys(recus).length;
      setEtatCours({
        enCours: false,
        message: `${n} cours mis à jour à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.${noteNoms}`,
        erreurs,
      });
    } catch (e) {
      setEtatCours({ enCours: false, message: (e as Error).message, erreurs: {} });
    }
  };
  // Programme Google installé : une nouvelle action manquante dans la feuille y est ajoutée toute seule.
  const dernierAjout = useRef('');
  useEffect(() => {
    const cle = manquantsFeuille.join(',');
    if (!programmeGoogle || !cle || etatCours.enCours || dernierAjout.current === cle) return;
    dernierAjout.current = cle;
    void majCoursAuto();
  });
  const coursLances = useRef(false);
  useEffect(() => {
    if (coursLances.current || !coursActifs || codesSuivis.length === 0) return;
    coursLances.current = true;
    const derniere = Number(localStorage.getItem('ma-bourse:cours-maj') ?? 0);
    // La feuille Google se relit à chaque ouverture ; le relais Yahoo, au plus toutes les 15 min.
    if (feuilleGoogle || programmeGoogle || Date.now() - derniere > 15 * 60 * 1000) void majCoursAuto();
  });

  const importer = async (f: File) => {
    try {
      let d = valider(JSON.parse(await f.text()));
      if (!confirm(`Remplacer vos données par les ${d.transactions.length} opérations de ce fichier ?`)) return;
      // Quantités déjà saisies dans l'application : proposer de les garder.
      const essai = reprendreQuantites(d, donnees);
      let fusion = false;
      if (
        essai.reprises > 0 &&
        confirm(
          `Vous avez déjà saisi la quantité de ${essai.reprises} de ces opérations dans l’application. ` +
            'Les garder ? (OK = garder, Annuler = prendre le fichier tel quel)',
        )
      ) {
        d = essai.donnees;
        fusion = true;
      }
      setDonnees(d);
      setSelection(TOUS);
      // Les données restaurées telles quelles sont déjà dans un fichier de sauvegarde.
      if (!fusion) setTimeout(noterSauvegarde, 0);
    } catch (e) {
      alert(e instanceof SyntaxError ? 'Ce fichier n’est pas une sauvegarde de Ma Bourse.' : (e as Error).message);
    }
  };

  const toutEffacer = () => {
    effacerTout();
    location.reload();
  };

  const date = new Date().toISOString().slice(0, 10);

  const sauvegarder = async () => {
    const ok = await partagerOuTelecharger(
      // Format texte : c'est le seul que les téléphones Android acceptent de partager.
      `ma-bourse-sauvegarde-${date}.txt`,
      JSON.stringify(donnees, null, 2),
      'text/plain',
    );
    if (ok) noterSauvegarde();
  };

  const vide = donnees.transactions.length === 0 && comptes.length === 0;

  return (
    <main>
      <header>
        <h1>Ma Bourse</h1>
        <div className="actions">
          <button onClick={sauvegarder} disabled={vide}>
            Sauvegarder
          </button>
          <button onClick={() => fichier.current?.click()}>Restaurer</button>
          <button
            onClick={() =>
              partagerOuTelecharger(
                `ma-bourse-operations-${date}.csv`,
                transactionsEnCsv(donnees.transactions, comptes),
                'text/csv',
              )
            }
            disabled={donnees.transactions.length === 0}
          >
            Exporter pour tableur
          </button>
          <input
            ref={fichier}
            type="file"
            accept=".txt,.json,text/plain,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importer(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {rappelNecessaire(etatSauvegarde) && (
        <div className="rappel" role="status">
          <span>Vos derniers changements ne sont pas sauvegardés depuis plus de {JOURS_AVANT_RAPPEL} jours.</span>
          <button className="principal" onClick={sauvegarder}>Sauvegarder maintenant</button>
        </div>
      )}

      {feuilleGoogle && programmeGoogle && manquantsFeuille.length > 0 && etatCours.enCours && (
        <div className="rappel" role="status">
          <span>Ajout de {manquantsFeuille.join(', ')} à votre feuille Google par le programme… (quelques secondes)</span>
        </div>
      )}
      {feuilleGoogle && manquantsFeuille.length > 0 && !(programmeGoogle && etatCours.enCours) && (
        <div className="rappel" role="status">
          <span>
            Nouvelle action : <strong>{manquantsFeuille.join(', ')}</strong>. Pour avoir son cours, ouvrez votre feuille
            Google et tapez ce code dans la <strong>colonne A</strong>, sur la première ligne libre à partir de la case
            A3 (une case par code, écrit comme ici). Puis revenez et touchez « C’est fait ».
            <span className="sous">
              {' '}
              (Cela marche une fois la nouvelle formule collée dans la case A1 depuis l’ordinateur.)
            </span>
            {noteFeuille && <span className="sous"> {noteFeuille}</span>}
          </span>
          <button
            className="principal"
            onClick={() => {
              window.open(feuilleGoogle, '_blank', 'noopener');
              setNoteFeuille('Feuille ouverte : tapez le code, validez, revenez ici.');
            }}
          >
            Ouvrir ma feuille
          </button>
          <button onClick={() => void majCoursAuto()} disabled={etatCours.enCours}>
            {etatCours.enCours ? 'Lecture…' : 'C’est fait'}
          </button>
          <details className="sous">
            <summary>Sur l’ordinateur : la formule complète</summary>
            <button onClick={() => void copierEtOuvrirFeuille()}>Copier la formule et ouvrir ma feuille</button>{' '}
            {typeof navigator.share === 'function' && (
              <button
                onClick={() =>
                  navigator
                    .share({
                      title: 'Formule Ma Bourse pour Google Sheets',
                      text: `Ouvrir la feuille Google sur l'ordinateur, cliquer sur la case A1, coller ce qui suit et appuyer sur Entrée :\n\n${formuleGoogle(tousLesCodes, separateurGoogle()).formule}`,
                    })
                    .then(() =>
                      setNoteFeuille('Formule envoyée. Collez-la dans la case A1 depuis l’ordinateur, puis touchez « C’est fait ».'),
                    )
                    .catch(() => undefined)
                }
              >
                Envoyer la formule (pour l’ordinateur)
              </button>
            )}
          </details>
        </div>
      )}

      {erreur && <p className="erreur" role="alert">Incohérence dans l’historique : {erreur}</p>}

      {comptes.length > 0 && (
        <nav className="onglets" aria-label="Choix du compte">
          {[{ id: TOUS, nom: 'Tous les comptes' }, ...comptes].map((c) => (
            <button
              key={c.id}
              className={selection === c.id || (c.id === TOUS && vueTous) ? 'actif' : ''}
              aria-pressed={selection === c.id || (c.id === TOUS && vueTous)}
              onClick={() => setSelection(c.id)}
            >
              {c.nom}
            </button>
          ))}
        </nav>
      )}

      {comptes.length > 0 && (
        <>
          <ACompleter
            transactions={transactionsVues}
            onEnregistrer={modifierLot}
            fraisParDefaut={(t, q) =>
              calculerFrais(q * t.prix, tarifPour(donnees.parametres, comptes.find((c) => c.id === t.compteId), t.place ?? placeDuCode(t.ticker, t.isin)), {
                achat: t.type === 'achat',
                ttf: !!t.ttf,
                tauxTTF: donnees.parametres?.tauxTTF ?? TAUX_TTF_DEFAUT,
              }).total
            }
          />
          <Repliable cle="resume" titre="Résumé">
            <Resume
              r={resume}
              positions={positionsVues}
              transactions={transactionsVues}
              comptes={comptes}
              tmi={donnees.parametres?.tmi ?? 30}
              onTmi={(tmi) =>
                setDonnees((prec) => ({ ...prec, parametres: { ...(prec.parametres ?? parametresVides()), tmi } }))
              }
            />
          </Repliable>
          <Repliable cle="positions" titre="Positions">
            <Positions
              positions={positionsVues}
              transactions={transactionsVues}
              comptes={comptes}
              afficherCompte={vueTous}
              onCours={majCours}
              onModifier={modifier}
              onDevise={changerDevise}
              tauxActuel={tauxActuel}
              erreurTaux={erreurTaux}
              infosCours={donnees.infosCours ?? {}}
              coursActifs={coursActifs}
              etatCours={etatCours}
              onMajCours={majCoursAuto}
              parametres={donnees.parametres}
              tmi={donnees.parametres?.tmi ?? 30}
              plans={donnees.plans}
              ordres={ordres}
              onPlan={(cle, lignes) => setDonnees((prec) => ({ ...prec, plans: { ...prec.plans, [cle]: lignes } }))}
              onSupprimerValeur={(compteId, ticker) =>
                setDonnees((prec) => ({
                  ...prec,
                  transactions: prec.transactions.filter((t) => !(t.compteId === compteId && t.ticker === ticker)),
                }))
              }
            />
          </Repliable>
          <Repliable cle="repartition" titre="Répartition">
            <Repartition positions={positionsVues} />
          </Repliable>
          <Repliable cle="nouvelle" titre="Nouvelle opération" ouvrir={aRemplir?.cle}>
            <FormulaireTransaction
              onOrdre={ajouterOrdre}
              aRemplir={aRemplir}
              onExecute={ordreExecute}
              comptes={comptes}
              compteParDefaut={compteChoisi?.id ?? comptes[0].id}
              onAjout={ajouter}
              titresConnus={titresConnus}
              parametres={donnees.parametres}
              deviseDe={deviseDe}
              relais={relais}
            />
          </Repliable>
          <Repliable cle="ordres" titre={`Ordres en cours${ordres.length ? ` (${ordres.length})` : ''}`}>
            <Ordres
              ordres={ordres}
              comptes={comptes}
              noms={donnees.noms ?? {}}
              coursEuro={coursEuro}
              onExecute={(o) => setARemplir({ ordre: o, cle: Date.now() })}
              onAnnuler={(id) => setDonnees((prec) => ({ ...prec, ordres: (prec.ordres ?? []).filter((o) => o.id !== id) }))}
            />
          </Repliable>
          <CollerOperations
            comptes={comptes}
            compteParDefaut={compteChoisi?.id ?? comptes[0].id}
            parametres={donnees.parametres}
            onAjout={ajouterPlusieurs}
          />
          <Repliable cle="historique" titre="Historique">
            <Historique
              transactions={transactionsVues}
              comptes={comptes}
              afficherCompte={vueTous}
              onSupprimer={supprimer}
              onModifier={modifier}
            />
          </Repliable>
        </>
      )}

      <Repliable cle="comptes" titre="Mes comptes" ouvertParDefaut={false}>
      <Comptes
        comptes={comptes}
        transactions={donnees.transactions}
        onEnregistrer={enregistrerCompte}
        onSupprimer={supprimerCompte}
        onToutEffacer={toutEffacer}
      />
      </Repliable>

      <CoursAutomatiques
        relais={relais}
        feuilleGoogle={feuilleGoogle}
        programmeGoogle={programmeGoogle}
        onProgramme={(a) =>
          setDonnees((prec) => ({
            ...prec,
            parametres: { ...(prec.parametres ?? parametresVides()), programmeGoogle: a || undefined },
          }))
        }
        codes={tousLesCodes}
        onChange={(r) =>
          setDonnees((prec) => ({ ...prec, parametres: { ...(prec.parametres ?? parametresVides()), relais: r || undefined } }))
        }
        onFeuille={(f) =>
          setDonnees((prec) => ({
            ...prec,
            parametres: { ...(prec.parametres ?? parametresVides()), feuilleGoogle: f || undefined },
          }))
        }
        onMajCours={majCoursAuto}
      />

      <FraisParDefaut
        comptes={comptes}
        parametres={donnees.parametres}
        onChange={(parametres) => setDonnees({ ...donnees, parametres })}
      />

      <footer>
        Vos données restent uniquement sur cet appareil.{' '}
        {etatSauvegarde.derniere
          ? `Dernière sauvegarde : ${new Date(etatSauvegarde.derniere).toLocaleDateString('fr-FR')}.`
          : 'Aucune sauvegarde faite pour l’instant.'}
      </footer>
    </main>
  );
}
