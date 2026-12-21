import { useEffect, useState } from 'react';
import type { Affectation, Compte, Position, Transaction } from '../types';
import { detailPosition, type LigneAchat, type LigneVente } from '../portfolio';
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
  const [enChoix, setEnChoix] = useState<string | null>(null);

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
            {d.achats.map(({ t, coutUnitaire, vendues }) => {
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
                  {vendues > 0 && (
                    <div className="sous">
                      Rattachées à des ventes : {nombre(vendues)} sur {nombre(t.quantite)}
                    </div>
                  )}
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
            {d.ventes.map((v) => {
              const { t, pru, net, plusValuePru, parts, plusValueLignes, aRevoir } = v;
              return (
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
                  <div className="pv-ligne">
                    <span>Par rapport au PRU ({euros(pru)}) — calcul des impôts</span>
                    <strong className={signe(plusValuePru)}>{euros(plusValuePru)}</strong>
                  </div>
                  {plusValueLignes != null && (
                    <>
                      <div className="pv-ligne">
                        <span>Par rapport aux lignes d’achat choisies</span>
                        <strong className={signe(plusValueLignes)}>{euros(plusValueLignes)}</strong>
                      </div>
                      <ul className="parts">
                        {parts.map((x) => (
                          <li key={x.achat.id}>
                            {nombre(x.quantite)} de la ligne {dateLigne(x.achat)} ({euros(x.achat.prix)}) : {euros(x.net)} −{' '}
                            {euros(x.cout)} = <span className={signe(x.plusValue)}>{euros(x.plusValue)}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {aRevoir && <p className="erreur">À revoir : {aRevoir}</p>}
                  {enChoix === t.id ? (
                    <ChoixLignes
                      vente={v}
                      achats={d.achats}
                      onAnnuler={() => setEnChoix(null)}
                      onEnregistrer={(affectations) => {
                        const err = onModifier({ ...t, affectations });
                        if (!err) setEnChoix(null);
                        return err;
                      }}
                    />
                  ) : (
                    <div className="boutons-ligne">
                      <button onClick={() => setEnChoix(t.id)}>
                        {parts.length > 0 ? 'Changer les lignes d’achat' : 'Choisir les lignes d’achat'}
                      </button>
                      {boutonModif(t)}
                    </div>
                  )}
                  {formulaire(t)}
                </li>
              );
            })}
          </ul>
          {d.ventes.length > 0 && (
            <p className="sous">
              Plus-value = (prix de vente × quantité − frais de vente) − (prix d’achat × quantité + frais d’achat). Quand
              une partie seulement d’une ligne est vendue, on compte la même part de ses frais. Sur un compte-titres,
              l’impôt se calcule officiellement par rapport au PRU (prix de revient moyen, frais compris) : la plus-value
              par ligne sert à vous repérer, pas à déclarer.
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

interface PropsChoix {
  vente: LigneVente;
  achats: LigneAchat[];
  onEnregistrer: (a: Affectation[] | undefined) => string | null;
  onAnnuler: () => void;
}

const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));

/** Choisir de quelle(s) ligne(s) d'achat viennent les actions vendues. */
function ChoixLignes({ vente: v, achats, onEnregistrer, onAnnuler }: PropsChoix) {
  const t = v.t;
  // Achats faits avant la vente (ou le même jour).
  const possibles = achats.filter((l) => l.t.date <= t.date);
  const dejaChoisi = (id: string) => t.affectations?.find((a) => a.achatId === id)?.quantite ?? 0;
  const [saisies, setSaisies] = useState<Record<string, string>>(() =>
    Object.fromEntries(possibles.map((l) => [l.t.id, dejaChoisi(l.t.id) ? String(dejaChoisi(l.t.id)).replace('.', ',') : ''])),
  );
  const [erreur, setErreur] = useState<string | null>(null);

  // Ce qui reste de chaque ligne, sans compter cette vente-ci.
  const disponible = (l: LigneAchat) => l.t.quantite - (l.vendues - dejaChoisi(l.t.id));
  const quantite = (id: string) => (saisies[id]?.trim() ? num(saisies[id]) : 0);
  const total = possibles.reduce((s, l) => s + (quantite(l.t.id) || 0), 0);
  const reste = t.quantite - total;

  const enregistrer = () => {
    for (const l of possibles) {
      const q = quantite(l.t.id);
      if (!(q >= 0)) return setErreur(`Quantité invalide pour la ligne ${dateLigne(l.t)}.`);
      if (q > disponible(l) + 1e-9)
        return setErreur(`La ligne ${dateLigne(l.t)} n’a que ${nombre(Math.max(0, disponible(l)))} actions disponibles.`);
    }
    if (Math.abs(reste) > 1e-9) return setErreur(`Il faut choisir ${nombre(t.quantite)} actions en tout (${nombre(total)} pour l’instant).`);
    setErreur(onEnregistrer(possibles.filter((l) => quantite(l.t.id) > 0).map((l) => ({ achatId: l.t.id, quantite: quantite(l.t.id) }))));
  };

  /** Remplit une ligne avec ce qu'il manque, dans la limite de ce qui est disponible. */
  const completer = (l: LigneAchat) => {
    const q = Math.max(0, Math.min(disponible(l), (quantite(l.t.id) || 0) + reste));
    setSaisies({ ...saisies, [l.t.id]: String(q).replace('.', ',') });
  };

  return (
    <div className="choix-lignes">
      <p>
        De quelles lignes d’achat viennent les <strong>{nombre(t.quantite)}</strong> actions vendues ?
      </p>
      {possibles.length === 0 && <p className="vide">Aucun achat complété avant cette vente.</p>}
      {possibles.map((l) => (
        <div className="choix-ligne" key={l.t.id}>
          <div>
            <strong>{dateLigne(l.t)}</strong> · {euros(l.t.prix)}
            <div className="sous">
              {nombre(Math.max(0, disponible(l)))} disponibles sur {nombre(l.t.quantite)}
            </div>
          </div>
          <input
            inputMode="decimal"
            aria-label={`Quantité prise sur la ligne ${dateLigne(l.t)}`}
            value={saisies[l.t.id] ?? ''}
            onChange={(e) => setSaisies({ ...saisies, [l.t.id]: e.target.value })}
          />
          <button type="button" onClick={() => completer(l)} disabled={reste <= 0 || disponible(l) <= 0}>
            Compléter
          </button>
        </div>
      ))}
      <p className={reste === 0 ? 'pos' : ''}>
        {reste === 0 ? 'Le compte est bon ✓' : reste > 0 ? `Encore ${nombre(reste)} à répartir.` : `${nombre(-reste)} de trop.`}
      </p>
      <div className="boutons">
        <button className="principal" onClick={enregistrer}>
          Enregistrer ce choix
        </button>
        <button onClick={onAnnuler}>Annuler</button>
        {t.affectations?.length ? (
          <button className="danger" onClick={() => setErreur(onEnregistrer(undefined))}>
            Retirer le choix
          </button>
        ) : null}
      </div>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </div>
  );
}
