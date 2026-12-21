import type { FiscaliteDividende } from '../types';

export const LIBELLES_FISCALITE: Record<FiscaliteDividende, string> = {
  abattement: 'Dividende ordinaire (abattement de 40 % au barème)',
  sans_abattement: 'Sans abattement (ex. Covivio, Klépierre : sociétés immobilières)',
  non_impose: 'Exonéré ou non imposé (rien n’a été prélevé)',
};

/** Cases propres à un dividende sur un compte-titres : imposition et impôt retenu à l'étranger. */
export function ChampsDividende({
  fiscalite,
  onFiscalite,
  etranger,
  onEtranger,
}: {
  fiscalite: FiscaliteDividende;
  onFiscalite: (f: FiscaliteDividende) => void;
  etranger: string;
  onEtranger: (v: string) => void;
}) {
  return (
    <>
      <label>
        Imposition <span className="sous">(comme sur le relevé fiscal du courtier)</span>
        <select value={fiscalite} onChange={(e) => onFiscalite(e.target.value as FiscaliteDividende)}>
          {(Object.keys(LIBELLES_FISCALITE) as FiscaliteDividende[]).map((f) => (
            <option key={f} value={f}>
              {LIBELLES_FISCALITE[f]}
            </option>
          ))}
        </select>
      </label>
      {fiscalite !== 'non_impose' && (
        <label>
          Impôt retenu par un pays étranger (€) <span className="sous">(action étrangère seulement, sinon vide)</span>
          <input inputMode="decimal" value={etranger} onChange={(e) => onEtranger(e.target.value)} />
        </label>
      )}
    </>
  );
}
