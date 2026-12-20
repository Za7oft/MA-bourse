import { useMemo, useRef, useState } from 'react';
import { calculerPositions, calculerResume } from './portfolio';
import {
  effacerTout,
  JOURS_AVANT_RAPPEL,
  noterSauvegarde,
  partagerOuTelecharger,
  rappelNecessaire,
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
      const d = valider(JSON.parse(await f.text()));
      if (confirm(`Remplacer vos données par les ${d.transactions.length} opérations de ce fichier ?`)) {
        setDonnees(d);
        setSelection(TOUS);
        // Les données restaurées sont déjà dans un fichier de sauvegarde.
        setTimeout(noterSauvegarde, 0);
      }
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
          <ACompleter transactions={transactionsVues} onEnregistrer={modifier} />
          <Resume r={resume} />
          <div className="grille">
            <Positions positions={positionsVues} comptes={comptes} afficherCompte={vueTous} onCours={majCours} />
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

      <footer>
        Vos données restent uniquement sur cet appareil.{' '}
        {etatSauvegarde.derniere
          ? `Dernière sauvegarde : ${new Date(etatSauvegarde.derniere).toLocaleDateString('fr-FR')}.`
          : 'Aucune sauvegarde faite pour l’instant.'}
      </footer>
    </main>
  );
}
