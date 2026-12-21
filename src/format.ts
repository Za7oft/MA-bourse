const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const pct = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
const nb = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 6 });

export const euros = (x: number | null) => (x == null ? '—' : eur.format(x));
export const pourcent = (x: number | null) => (x == null ? '—' : pct.format(x));
export const nombre = (x: number) => nb.format(x);
export const signe = (x: number | null) => (x == null || x === 0 ? '' : x > 0 ? 'pos' : 'neg');

const eurPrecis = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 4 });
/** Prix unitaire : jusqu'à 4 décimales, pour les actions à quelques centimes. */
export const prixEuros = (x: number | null) => (x == null ? '—' : eurPrecis.format(x));

const usd = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
/** Montant en dollars, à la française : « 145,87 $ ». */
export const dollars = (x: number | null) => (x == null ? '—' : `${usd.format(x)} $`);
/** Taux de change : « 1 € = 1,1501 $ ». */
export const texteTaux = (taux: number) => `1 € = ${taux.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} $`;
