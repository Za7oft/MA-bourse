import { useEffect, useState } from 'react';
import type { Compte, Position, Transaction } from '../types';
import { detailPosition } from '../portfolio';
import { euros, nombre, pourcent, signe } from '../format';
import { ModifierOperation } from './ModifierOperation';

interface Props {
  position: Position;
  compte?: Compte;
  transactions: Transaction[];
  onFermer: () => void;
  onModifier: (t: Transaction) => string | null;
}

const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const dateLigne = (t: Transaction) => (t.dateApprox ? `≈ ${t.dateApprox}` : dateFr(t.date));

/** Fiche d'une action : résumé, chaque ligne d'achat et chaque ligne de vente. */
export function FicheAction({ position: p, compte, transactions, onFermer, onModifier }: Props) {
  const d = detailPosition(transactions, p.compteId, p.ticker);
  const [enModif, setEnModif] = useState<string | null>(null);

  useEffect(() => {
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && onFermer();
    window.addEventListener('keydown', echap);
    document.body.classList.add('fiche-ouverte');
    return () => {
      window.removeEventListener('keydown', echap);
      document.body.classList.remove('fiche-ouverte');
    };
  }, [onFermer]);

  const boutonModif = (t: Transaction) =>
    enModif === t.id ? null : (
      <button className="lien" onClick={() => setEnModif(t.id)}>
        Modifier
      </button>
    );
  const formulaire = (t: Transaction) =>
    enModif === t.id && (
      <ModifierOperation
        transaction={t}
        compact
        onAnnuler={() => setEnModif(null)}
        onEnregistrer={(m) => {
          const err = onModifier(m);
          if (!err) setEnModif(null);
          return err;
        }}
      />
    );

  const tuiles = [
    { label: 'Quantité détenue', valeur: nombre(p.quantite) },
    { label: 'PRU (frais inclus)', valeur: p.quantite > 0 ? euros(p.pru) : '—' },
    { label: 'Montant investi', valeur: euros(p.investi) },
    { label: 'Cours actuel', valeur: euros(p.coursActuel) },
    { label: 'Valeur', valeur: euros(p.valeur) },
    { label: 'Plus-value latente', valeur: euros(p.plusValueLatente), detail: pourcent(p.plusValueLatentePct), cls: signe(p.plusValueLatente) },
    { label: 'Plus-value réalisée', valeur: euros(p.plusValueRealisee), cls: signe(p.plusValueRealisee) },
  ];

  return (
    <div className="fiche" role="dialog" aria-modal="true" aria-label={`Fiche ${p.ticker}`}>
      <div className="fiche-entete">
        <button className="retour" onClick={onFermer} aria-label="Fermer la fiche">
          ‹ Retour
        </button>
        <div>
          <h2>{p.ticker}</h2>
          <div className="sous">
            {p.nom}
            {compte && (
              <>
                {p.nom && ' · '}
                <span className={`badge ${compte.type}`}>{compte.nom}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="fiche-corps">
        <section>
          <div className="tuiles">
            {tuiles.map((t) => (
              <div className="tuile" key={t.label}>
                <div className="tuile-label">{t.label}</div>
                <div className={`tuile-valeur ${t.cls ?? ''}`}>{t.valeur}</div>
                {t.detail && <div className={`tuile-detail ${t.cls ?? ''}`}>{t.detail}</div>}
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2>Lignes d’achat ({d.achats.length})</h2>
          {d.achats.length === 0 && <p className="vide">Aucun achat complété.</p>}
          <ul className="lignes">
            {d.achats.map(({ t, coutUnitaire }) => {
              const ecart = p.coursActuel != null && coutUnitaire > 0 ? p.coursActuel / coutUnitaire - 1 : null;
              return (
                <li key={t.id}>
                  <div className="ligne-haut">
                    <span>
                      <span className="badge achat">Achat</span> {dateLigne(t)}
                    </span>
                    <strong>{euros(t.quantite * t.prix + t.frais)}</strong>
                  </div>
                  <div className="sous">
                    {nombre(t.quantite)} × {euros(t.prix)} + {euros(t.frais)} de frais = {euros(coutUnitaire)} par action
                  </div>
                  {ecart != null && (
                    <div className="sous">
                      Cours actuel par rapport à cette ligne : <span className={signe(ecart)}>{pourcent(ecart)}</span>
                    </div>
                  )}
                  {boutonModif(t)}
                  {formulaire(t)}
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h2>Lignes de vente ({d.ventes.length})</h2>
          {d.ventes.length === 0 && <p className="vide">Aucune vente complétée.</p>}
          <ul className="lignes">
            {d.ventes.map(({ t, pru, net, plusValuePru }) => (
              <li key={t.id}>
                <div className="ligne-haut">
                  <span>
                    <span className="badge vente">Vente</span> {dateLigne(t)}
                  </span>
                  <strong>{euros(net)}</strong>
                </div>
                <div className="sous">
                  {nombre(t.quantite)} × {euros(t.prix)} − {euros(t.frais)} de frais
                </div>
                <div>
                  Plus-value par rapport au PRU ({euros(pru)}) :{' '}
                  <strong className={signe(plusValuePru)}>{euros(plusValuePru)}</strong>
                </div>
                {boutonModif(t)}
                {formulaire(t)}
              </li>
            ))}
          </ul>
          {d.ventes.length > 0 && (
            <p className="sous">
              Sur un compte-titres, l’impôt se calcule officiellement par rapport au PRU (prix de revient moyen, frais
              compris). La plus-value par rapport à une ligne d’achat précise viendra dans la suite de cette étape.
            </p>
          )}
        </section>

        {d.incompletes.length > 0 && (
          <section>
            <h2>Quantité à saisir ({d.incompletes.length})</h2>
            <p className="sous">Ces lignes ne comptent pas encore dans les calculs.</p>
            <ul className="lignes">
              {d.incompletes.map((t) => (
                <li key={t.id}>
                  <div className="ligne-haut">
                    <span>
                      <span className={`badge ${t.type}`}>{t.type === 'achat' ? 'Achat' : 'Vente'}</span> {dateLigne(t)}
                    </span>
                    <span>{euros(t.prix)}</span>
                  </div>
                  {boutonModif(t)}
                  {formulaire(t)}
                </li>
              ))}
            </ul>
          </section>
        )}

        {d.dividendes.length > 0 && (
          <section>
            <h2>Dividendes ({d.dividendes.length})</h2>
            <ul className="lignes">
              {d.dividendes.map((t) => (
                <li key={t.id}>
                  <div className="ligne-haut">
                    <span>{dateLigne(t)}</span>
                    <strong>{euros(t.prix - t.frais)}</strong>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
