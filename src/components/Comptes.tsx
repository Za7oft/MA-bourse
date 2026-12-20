import { useState, type FormEvent } from 'react';
import type { Compte, Transaction, TypeCompte } from '../types';
import { etatPea, PLAFOND_PEA } from '../comptes';
import { euros } from '../format';

interface Props {
  comptes: Compte[];
  transactions: Transaction[];
  onEnregistrer: (c: Compte) => void;
  onSupprimer: (id: string) => void;
  onToutEffacer: () => void;
}

const dateFr = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('fr-FR');

export function Comptes({ comptes, transactions, onEnregistrer, onSupprimer, onToutEffacer }: Props) {
  const [edition, setEdition] = useState<Compte | null>(null);
  const [ajout, setAjout] = useState(comptes.length === 0);

  return (
    <section>
      <h2>Mes comptes</h2>
      {comptes.length === 0 && (
        <p className="vide">Commencez par créer vos comptes (par exemple votre PEA et votre compte-titres).</p>
      )}
      <ul className="liste-comptes">
        {comptes.map((c) =>
          edition?.id === c.id ? (
            <li key={c.id}>
              <FormulaireCompte
                initial={c}
                onValider={(m) => {
                  onEnregistrer(m);
                  setEdition(null);
                }}
                onAnnuler={() => setEdition(null)}
              />
            </li>
          ) : (
            <li key={c.id} className="compte">
              <div className="compte-entete">
                <div>
                  <strong>{c.nom}</strong> <span className={`badge ${c.type}`}>{c.type}</span>
                </div>
                <div className="compte-actions">
                  <button className="lien" onClick={() => setEdition(c)}>Modifier</button>
                  <button
                    className="lien"
                    onClick={() => {
                      const n = transactions.filter((t) => t.compteId === c.id).length;
                      if (n > 0) {
                        alert(`Ce compte contient ${n} opération(s). Supprimez-les d’abord dans l’historique.`);
                      } else if (confirm(`Supprimer le compte « ${c.nom} » ?`)) {
                        onSupprimer(c.id);
                      }
                    }}
                  >
                    Supprimer
                  </button>
                </div>
              </div>
              {c.type === 'PEA' && <InfosPea compte={c} transactions={transactions} />}
              {c.type === 'CTO' && c.dateOuverture && <p className="infos-pea">Ouvert le {dateFr(c.dateOuverture)}</p>}
            </li>
          ),
        )}
      </ul>

      {ajout ? (
        <FormulaireCompte
          initial={{ id: '', nom: '', type: comptes.some((c) => c.type === 'PEA') ? 'CTO' : 'PEA' }}
          onValider={(c) => {
            onEnregistrer({ ...c, id: crypto.randomUUID() });
            setAjout(false);
          }}
          onAnnuler={comptes.length > 0 ? () => setAjout(false) : undefined}
        />
      ) : (
        <button onClick={() => setAjout(true)}>+ Ajouter un compte</button>
      )}

      <details className="zone-danger">
        <summary>Effacer toutes mes données</summary>
        <p>
          Supprime de ce téléphone tous vos comptes et toutes vos opérations. Vos fichiers de sauvegarde ne sont pas
          touchés : vous pourrez toujours les restaurer.
        </p>
        <button
          className="danger"
          onClick={() => {
            if (
              confirm('Effacer TOUTES vos données de ce téléphone ?') &&
              confirm('Dernière confirmation : cette action ne peut pas être annulée. Continuer ?')
            ) {
              onToutEffacer();
            }
          }}
        >
          Tout effacer
        </button>
      </details>
    </section>
  );
}

function InfosPea({ compte, transactions }: { compte: Compte; transactions: Transaction[] }) {
  const e = etatPea(compte, transactions);
  return (
    <div className="infos-pea">
      {e.ans == null ? (
        <p className="avertissement-texte">Indiquez la date d’ouverture (touchez « Modifier ») pour suivre la règle des 5 ans.</p>
      ) : (
        <p>
          Ouvert le {dateFr(compte.dateOuverture!)} —{' '}
          {e.cinqAnsAtteints ? (
            <span className="pos">5 ans atteints : seuls les prélèvements sociaux s’appliquent aux gains retirés.</span>
          ) : (
            <span>
              5 ans le <strong>{dateFr(e.dateCinqAns!)}</strong>. Un retrait avant cette date fait en principe
              clôturer le plan.
            </span>
          )}
        </p>
      )}
      <p>
        Versements : {euros(PLAFOND_PEA - e.resteAVerser)} sur {euros(PLAFOND_PEA)} autorisés
        {e.resteAVerser < PLAFOND_PEA && <> (encore {euros(e.resteAVerser)})</>}.
      </p>
      <div className="jauge" aria-hidden="true">
        <div style={{ width: `${Math.min(100, ((PLAFOND_PEA - e.resteAVerser) / PLAFOND_PEA) * 100)}%` }} />
      </div>
    </div>
  );
}

function FormulaireCompte({
  initial,
  onValider,
  onAnnuler,
}: {
  initial: Compte;
  onValider: (c: Compte) => void;
  onAnnuler?: () => void;
}) {
  const [nom, setNom] = useState(initial.nom);
  const [type, setType] = useState<TypeCompte>(initial.type);
  const [dateOuverture, setDateOuverture] = useState(initial.dateOuverture ?? '');
  const [erreur, setErreur] = useState<string | null>(null);

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) return setErreur('Donnez un nom au compte, par exemple « PEA ZA ».');
    onValider({
      ...initial,
      nom: nom.trim(),
      type,
      dateOuverture: dateOuverture || undefined,
    });
  };

  return (
    <form className="formulaire" onSubmit={soumettre}>
      <div className="types" role="radiogroup" aria-label="Type de compte">
        {(['PEA', 'CTO'] as const).map((k) => (
          <button type="button" key={k} role="radio" aria-checked={type === k} className={type === k ? 'actif' : ''} onClick={() => setType(k)}>
            {k === 'PEA' ? 'PEA' : 'Compte-titres (CTO)'}
          </button>
        ))}
      </div>
      <label>
        Nom du compte
        <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder={type === 'PEA' ? 'ex. PEA ZA' : 'ex. CTO ZA'} />
      </label>
      <label>
        Date d’ouverture {type === 'CTO' && <span className="sous">(facultatif)</span>}
        <input type="date" value={dateOuverture} onChange={(e) => setDateOuverture(e.target.value)} />
      </label>
      <div className="boutons">
        <button type="submit" className="principal">Enregistrer</button>
        {onAnnuler && <button type="button" onClick={onAnnuler}>Annuler</button>}
      </div>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </form>
  );
}
