import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { Compte, Position, Transaction } from './types';
import { Resume } from './components/Resume';
import { Positions } from './components/Positions';
import { Repartition } from './components/Repartition';
import { FormulaireTransaction } from './components/FormulaireTransaction';
import { Historique } from './components/Historique';
import { Comptes } from './components/Comptes';
import { ACompleter } from './components/ACompleter';
import { FicheAction } from './components/FicheAction';

const TOUS = 'tous';

export default function App() {
  const [donnees, setDonnees] = useDonnees();
  const etatSauvegarde = useEtatSauvegarde();
  const fichier = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState<string>(TOUS);

  const { comptes } = donnees;
  const compteChoisi = comptes.find((c) => c.id === selection);
  const vueTous = !compteChoisi;

  const { positions, erreur } = useMemo(() => {
    try {
      return { positions: calculerPositions(donnees.transactions, donnees.cours), erreur: null };
    } catch (e) {
      return { positions: [] as Position[], erreur: (e as Error).message };
    }
  }, [donnees]);

  const positionsVues = vueTous ? positions : positions.filter((p) => p.compteId === compteChoisi.id);
  const transactionsVues = vueTous
    ? donnees.transactions
    : donnees.transactions.filter((t) => t.compteId === compteChoisi.id);
  const resume = useMemo(() => calculerResume(positionsVues, transactionsVues), [positionsVues, transactionsVues]);

  // Codes déjà utilisés, pour les proposer dans le formulaire.
  const titresConnus = [...new Map(positions.map((p) => [p.ticker, { ticker: p.ticker, nom: p.nom, isin: p.isin }])).values()];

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

  // Fiche d'une action, ouverte en touchant une position. Le bouton « retour » du téléphone la ferme.
  const [fiche, setFiche] = useState<string | null>(null);
  const ouvrirFiche = (p: Position) => {
    history.pushState({ fiche: true }, '');
    setFiche(`${p.compteId}|${p.ticker}`);
  };
  const fermerFiche = useCallback(() => {
    if (history.state?.fiche) history.back();
    else setFiche(null);
  }, []);
  useEffect(() => {
    const retour = () => setFiche(null);
    window.addEventListener('popstate', retour);
    return () => window.removeEventListener('popstate', retour);
  }, []);
  const positionFiche = fiche ? positions.find((p) => `${p.compteId}|${p.ticker}` === fiche) : undefined;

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
    setDonnees({ ...donnees, cours });
  };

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
          <ACompleter transactions={transactionsVues} onEnregistrer={modifierLot} />
          <Resume r={resume} />
          <div className="grille">
            <Positions
              positions={positionsVues}
              comptes={comptes}
              afficherCompte={vueTous}
              onCours={majCours}
              onOuvrir={ouvrirFiche}
            />
            <Repartition positions={positionsVues} />
          </div>
          <FormulaireTransaction
            comptes={comptes}
            compteParDefaut={compteChoisi?.id ?? comptes[0].id}
            onAjout={ajouter}
            titresConnus={titresConnus}
          />
          <Historique
            transactions={transactionsVues}
            comptes={comptes}
            afficherCompte={vueTous}
            onSupprimer={supprimer}
            onModifier={modifier}
          />
        </>
      )}

      <Comptes
        comptes={comptes}
        transactions={donnees.transactions}
        onEnregistrer={enregistrerCompte}
        onSupprimer={supprimerCompte}
        onToutEffacer={toutEffacer}
      />

      {positionFiche && (
        <FicheAction
          position={positionFiche}
          compte={comptes.find((c) => c.id === positionFiche.compteId)}
          transactions={donnees.transactions}
          onFermer={fermerFiche}
          onModifier={modifier}
        />
      )}

      <footer>
        Vos données restent uniquement sur cet appareil.{' '}
        {etatSauvegarde.derniere
          ? `Dernière sauvegarde : ${new Date(etatSauvegarde.derniere).toLocaleDateString('fr-FR')}.`
          : 'Aucune sauvegarde faite pour l’instant.'}
      </footer>
    </main>
  );
}
