import { useState } from 'react';
import type { Compte } from '../types';
import { PLACES, TAUX_TTF_DEFAUT, tarifPour, type Parametres, type Place, type Tarif } from '../frais';

interface Props {
  comptes: Compte[];
  parametres?: Parametres;
  onChange: (p: Parametres) => void;
}

const CHAMPS: { id: keyof Tarif; libelle: string; unite: string; court: string }[] = [
  { id: 'pourcent', libelle: 'Pourcentage', unite: '%', court: '%' },
  { id: 'fixe', libelle: 'Part fixe', unite: '€', court: 'Fixe €' },
  { id: 'minimum', libelle: 'Minimum', unite: '€', court: 'Mini €' },
  { id: 'change', libelle: 'Change', unite: '%', court: 'Change %' },
  { id: 'seuil', libelle: 'Ordre de moins de', unite: '€', court: 'Moins de €' },
  { id: 'pourcentSousSeuil', libelle: 'Pourcentage alors', unite: '%', court: 'Alors %' },
];

const texte = (x: number) => String(x).replace('.', ',');
const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));

/** Réglage des frais par défaut : pour chaque compte et chaque place, et taux de la taxe. */
export function FraisParDefaut({ comptes, parametres, onChange }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const p: Parametres = parametres ?? { tarifs: {}, tauxTTF: TAUX_TTF_DEFAUT };
  if (comptes.length === 0) return null;

  const changerTarif = (compte: Compte, place: Place, champ: keyof Tarif, valeur: number) => {
    const actuel = tarifPour(p, compte, place);
    if (actuel[champ] === valeur) return;
    onChange({
      ...p,
      tarifs: { ...p.tarifs, [compte.id]: { ...p.tarifs[compte.id], [place]: { ...actuel, [champ]: valeur } } },
    });
  };

  return (
    <section>
      <div className="entete-section">
        <h2>Frais par défaut</h2>
        <button onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}>
          {ouvert ? 'Replier' : 'Voir et régler'}
        </button>
      </div>
      <p className="sous">
        Ces tarifs servent à remplir tout seuls les frais quand vous ajoutez un achat ou une vente. Vous pouvez toujours
        les corriger avec ceux de votre avis d’opéré. Frais d’un ordre = le plus grand entre le minimum et (part fixe +
        pourcentage du montant), plus les frais de change pour une action dans une autre devise. Si le pourcentage
        change selon le montant (exemple : 0,5 % sous 2 000 €, 0,25 % au-dessus), mettez 0,25 dans « Pourcentage », 2000
        dans « Ordre de moins de » et 0,5 dans « Pourcentage alors ».
      </p>
      {ouvert && (
        <>
          {comptes.map((c) => (
            <div key={c.id} className="tarifs-compte">
              <h3>
                {c.nom} <span className={`badge ${c.type}`}>{c.type}</span>
              </h3>
              <div className="table-scroll">
                <table className="table-tarifs">
                  <thead>
                    <tr>
                      <th>Place</th>
                      {CHAMPS.map((x) => (
                        <th key={x.id} className="num">
                          {x.libelle} ({x.unite})
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PLACES.map((pl) => {
                      const t = tarifPour(p, c, pl.id);
                      return (
                        <tr key={pl.id}>
                          <td>{pl.libelle}</td>
                          {CHAMPS.map((x) => (
                            <td key={x.id} className="num" data-label={x.court}>
                              <ChampNombre
                                key={`${c.id}-${pl.id}-${x.id}-${t[x.id] ?? 0}`}
                                valeur={t[x.id] ?? 0}
                                libelle={`${x.libelle} pour ${pl.libelle}, ${c.nom}`}
                                onChange={(v) => changerTarif(c, pl.id, x.id, v)}
                              />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          <div className="tarifs-compte">
            <h3>Taxe sur les transactions financières</h3>
            <p className="sous">
              Une taxe de l’État prélevée à l’achat des actions des grandes entreprises françaises (plus d’un milliard
              d’euros en Bourse), en plus des frais du courtier. Elle n’existe pas à la vente. Cochez la case « Soumis à
              la taxe » sur l’achat quand votre avis d’opéré la mentionne : l’application s’en souviendra pour les
              achats suivants de la même action.
            </p>
            <label className="champ-ttf">
              Taux (%)
              <ChampNombre
                key={`ttf-${p.tauxTTF}`}
                valeur={p.tauxTTF}
                libelle="Taux de la taxe sur les transactions financières"
                onChange={(v) => v !== p.tauxTTF && onChange({ ...p, tauxTTF: v })}
              />
            </label>
          </div>
        </>
      )}
    </section>
  );
}

function ChampNombre({
  valeur,
  libelle,
  onChange,
}: {
  valeur: number;
  libelle: string;
  onChange: (v: number) => void;
}) {
  const [t, setT] = useState(texte(valeur));
  return (
    <input
      inputMode="decimal"
      aria-label={libelle}
      value={t}
      onChange={(e) => setT(e.target.value)}
      onBlur={() => {
        const v = t.trim() === '' ? 0 : num(t);
        if (Number.isFinite(v) && v >= 0) onChange(v);
        else setT(texte(valeur));
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}
