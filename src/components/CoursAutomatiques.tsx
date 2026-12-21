import { useState } from 'react';
import { expliquerErreur, normaliserRelais, recupererCours } from '../coursAuto';

interface Props {
  relais?: string;
  onChange: (relais: string) => void;
}

/** Réglage des cours automatiques : adresse du relais, test, et guide pour l'installer. */
export function CoursAutomatiques({ relais, onChange }: Props) {
  const [ouvert, setOuvert] = useState(!relais);
  const [adresse, setAdresse] = useState(relais ?? '');
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [enTest, setEnTest] = useState(false);

  const tester = async () => {
    const a = normaliserRelais(adresse);
    if (!a) return setTest({ ok: false, message: 'Collez d’abord l’adresse du relais.' });
    setAdresse(a);
    setEnTest(true);
    setTest(null);
    try {
      // Une action très connue (Air Liquide, Paris) sert d'essai.
      const { cours, erreurs } = await recupererCours(a, ['AI.PA']);
      const c = cours['AI.PA'];
      // Le relais répond : son adresse est bonne, on la garde même si Yahoo refuse pour l'instant.
      onChange(a);
      if (c) {
        setTest({ ok: true, message: `Le relais fonctionne : ${c.nom || 'Air Liquide'} à ${String(c.prix).replace('.', ',')} €. Adresse enregistrée.` });
      } else {
        setTest({
          ok: false,
          message: `Adresse enregistrée : le relais répond, mais ${expliquerErreur(erreurs['AI.PA'] ?? 'pas de cours')}. L’application réessaiera toute seule à la prochaine ouverture.`,
        });
      }
    } catch (e) {
      setTest({ ok: false, message: (e as Error).message });
    }
    setEnTest(false);
  };

  return (
    <section>
      <div className="entete-section">
        <h2>Cours automatiques</h2>
        <button onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}>
          {ouvert ? 'Replier' : relais ? 'Réglages' : 'Installer'}
        </button>
      </div>
      <p className="sous">
        {relais
          ? 'Activés : les cours viennent de Yahoo Finance, par votre relais. Seuls les codes des actions sont envoyés.'
          : 'Pas encore activés : les cours se tapent à la main.'}
      </p>
      {ouvert && (
        <div className="cours-auto">
          <label>
            Adresse de votre relais
            <input
              value={adresse}
              onChange={(e) => setAdresse(e.target.value)}
              placeholder="ex. ma-bourse.vercel.app"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
            />
          </label>
          <div className="boutons">
            <button className="principal" onClick={tester} disabled={enTest}>
              {enTest ? 'Test en cours…' : 'Tester et enregistrer'}
            </button>
            {relais && (
              <button
                onClick={() => {
                  onChange('');
                  setAdresse('');
                  setTest(null);
                }}
              >
                Désactiver
              </button>
            )}
          </div>
          {test && <p className={test.ok ? 'note' : 'erreur'}>{test.message}</p>}

          <details open={!relais}>
            <summary>Comment installer le relais (une seule fois, 5 minutes)</summary>
            <p className="sous">
              Yahoo Finance refuse d’être interrogé directement par une application web. Un petit relais gratuit, à votre
              nom chez Vercel, va chercher les cours pour elle. Vous vous connectez avec votre compte GitHub : pas de
              nouveau mot de passe.
            </p>
            <ol className="guide">
              <li>
                Ouvrez <strong>vercel.com/new</strong> dans Samsung Internet.
              </li>
              <li>
                Touchez <strong>« Continue with GitHub »</strong>, puis acceptez (« Authorize Vercel »). Si Vercel demande
                un type de compte, choisissez <strong>« Hobby »</strong> (gratuit) et tapez un nom, par exemple votre
                pseudo.
              </li>
              <li>
                Dans la liste de vos dépôts, à côté de <strong>MA-bourse</strong>, touchez <strong>« Import »</strong>.
                Si le dépôt n’apparaît pas, touchez « Adjust GitHub App Permissions » et autorisez-le.
              </li>
              <li>
                Ne changez aucun réglage : touchez <strong>« Deploy »</strong> et attendez environ une minute.
              </li>
              <li>
                Quand les confettis apparaissent, touchez <strong>« Continue to Dashboard »</strong>. Copiez l’adresse
                indiquée sous « Domains » (elle finit par <strong>.vercel.app</strong>).
              </li>
              <li>
                Revenez ici, collez-la dans « Adresse de votre relais » et touchez <strong>« Tester et enregistrer »</strong>.
              </li>
            </ol>
            <p className="sous">
              Le relais ne voit que les codes des actions (jamais vos quantités ni vos montants) et ne garde rien. Les cours
              de Paris et d’Allemagne ont environ 15 minutes de retard ; ceux des États-Unis sont presque en direct. Yahoo
              Finance n’est pas un service officiel : s’il change un jour, vous pourrez toujours taper les cours à la main.
            </p>
          </details>
        </div>
      )}
    </section>
  );
}
