import { TitreRepliable } from './Repliable';
import { useState } from 'react';
import { expliquerErreur, normaliserRelais, recupererCours } from '../coursAuto';
import { adresseLecture, coursDeLaFeuille, formuleGoogle, separateurGoogle } from '../coursGoogle';

interface Props {
  relais?: string;
  feuilleGoogle?: string;
  /** Codes de toutes les actions du portefeuille (pour la formule Google). */
  codes: string[];
  onChange: (relais: string) => void;
  onFeuille: (lien: string) => void;
  onMajCours: () => void;
}

/** Réglage des cours automatiques : par Google Sheets (conseillé), ou par le relais Yahoo. */
export function CoursAutomatiques({ relais, feuilleGoogle, codes, onChange, onFeuille, onMajCours }: Props) {
  const [ouvert, setOuvert] = useState(!feuilleGoogle);
  const { formule, refuses } = formuleGoogle(codes, separateurGoogle());

  return (
    <section>
      <TitreRepliable titre="Cours automatiques" ouvert={ouvert} onBasculer={() => setOuvert(!ouvert)} />
      <p className="sous">
        {feuilleGoogle
          ? 'Activés : les cours viennent de Google, par votre feuille Google Sheets. Seuls les codes des actions y figurent.'
          : relais
            ? 'Activés par le relais Yahoo, qui ne répond pas toujours. Conseillé : passer par Google Sheets (ci-dessous).'
            : 'Pas encore activés : les cours se tapent à la main.'}
      </p>
      {ouvert && (
        <div className="cours-auto">
          <ReglageGoogle
            feuilleGoogle={feuilleGoogle}
            formule={formule}
            refuses={refuses}
            onFeuille={onFeuille}
            onMajCours={onMajCours}
            codes={codes}
          />
          <details>
            <summary>Autre méthode : relais Yahoo (peu fiable)</summary>
            <ReglageRelais relais={relais} onChange={onChange} />
          </details>
        </div>
      )}
    </section>
  );
}

function ReglageGoogle({
  feuilleGoogle,
  formule,
  refuses,
  codes,
  onFeuille,
  onMajCours,
}: {
  feuilleGoogle?: string;
  formule: string;
  refuses: string[];
  codes: string[];
  onFeuille: (lien: string) => void;
  onMajCours: () => void;
}) {
  const [lien, setLien] = useState(feuilleGoogle ?? '');
  const [copie, setCopie] = useState<string | null>(null);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [enTest, setEnTest] = useState(false);

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(formule);
      setCopie('Formule copiée. Collez-la dans la case A1 de votre feuille Google.');
    } catch {
      setCopie('Copie impossible : sélectionnez la formule ci-dessous et copiez-la.');
    }
  };

  const tester = async () => {
    const l = lien.trim();
    if (!adresseLecture(l))
      return setTest({
        ok: false,
        message:
          'Collez le lien de votre feuille Google Sheets (il commence par https://docs.google.com/spreadsheets/).',
      });
    setEnTest(true);
    setTest(null);
    try {
      const { cours, presents, noms } = await coursDeLaFeuille(l);
      onFeuille(l);
      const manquants = codes.map((c) => c.toUpperCase()).filter((c) => !presents.includes(c) && !refuses.includes(c));
      const exemple = Object.entries(cours)[0];
      setTest({
        ok: true,
        message:
          `Ça marche : ${Object.keys(cours).length} cours lus${exemple ? ` (par exemple ${exemple[0]} à ${String(exemple[1]).replace('.', ',')})` : ''}. Lien enregistré.` +
          (manquants.length ? ` Il manque ${manquants.join(', ')} : recopiez la formule dans la case A1.` : '') +
          (Object.keys(noms).length === 0
            ? ' Pour avoir aussi les noms des valeurs, recopiez la nouvelle formule dans la case A1.'
            : ` ${Object.keys(noms).length} noms de valeurs lus.`),
      });
      onMajCours();
    } catch (e) {
      setTest({ ok: false, message: (e as Error).message });
    }
    setEnTest(false);
  };

  return (
    <div className="reglage-google">
      <h3>Par Google Sheets (conseillé)</h3>
      <p className="sous">
        Google Sheets (le tableur gratuit de Google) sait donner le cours d’une action. Vous lui confiez une formule qui
        ne contient que les codes de vos actions (jamais vos quantités ni vos montants), et l’application vient lire le
        résultat. Il faut votre compte Google habituel (celui du téléphone), rien à payer. À faire une seule fois.
      </p>
      <ol className="guide">
        <li>
          Touchez ce bouton :{' '}
          <button className="principal" onClick={copier} disabled={!formule}>
            Copier la formule
          </button>
          {typeof navigator.share === 'function' && formule && (
            <>
              {' '}
              <button
                onClick={() =>
                  navigator
                    .share({
                      title: 'Formule Ma Bourse pour Google Sheets',
                      text: `Ouvrir sheets.new sur l'ordinateur, cliquer sur la case A1, coller ce qui suit et appuyer sur Entrée :\n\n${formule}`,
                    })
                    .catch(() => undefined)
                }
              >
                Envoyer la formule (pour l’ordinateur)
              </button>
            </>
          )}
          {copie && <span className="note"> {copie}</span>}
          {!formule && <span className="erreur"> Ajoutez d’abord une action dans le portefeuille.</span>}
          {formule && (
            <textarea className="formule" readOnly value={formule} rows={3} onFocus={(e) => e.target.select()} />
          )}
          {refuses.length > 0 && (
            <span className="sous">
              Google ne comprend pas ces codes : {refuses.join(', ')} (leur cours restera à taper à la main).
            </span>
          )}
        </li>
        <li>
          Touchez{' '}
          <a className="bouton" href="https://docs.google.com/spreadsheets/create" target="_blank" rel="noreferrer">
            Créer la feuille Google
          </a>{' '}
          : une feuille vide s’ouvre. Pas besoin d’installer l’application Google Sheets : Samsung Internet suffit. Si
          Google propose d’installer l’application, refusez ; si la feuille ne se laisse pas modifier, touchez le menu ≡
          de Samsung Internet puis <strong>« Version ordinateur »</strong>. Google peut demander de vous connecter avec
          votre compte Google (celui du Play Store).
        </li>
        <li>
          Touchez deux fois la case <strong>A1</strong> (en haut à gauche), appuyez longuement et choisissez{' '}
          <strong>« Coller »</strong>, puis validez avec ✓. Après quelques secondes, la case affiche les cours.
        </li>
        <li>
          Pour que les cours se mettent à jour même feuille fermée : menu <strong>Fichier</strong> →{' '}
          <strong>Paramètres</strong> → onglet <strong>Calcul</strong> → « Nouveau calcul » :{' '}
          <strong>« En cas de modification et toutes les minutes »</strong>, puis « Enregistrer les paramètres ».
        </li>
        <li>
          Touchez <strong>Partager</strong> (le bonhomme avec un +), puis « Accès général » ou « Modifier » sous « Accès
          limité », et choisissez <strong>« Tous les utilisateurs disposant du lien »</strong> (en lecture seule, «
          Lecteur »). Touchez ensuite <strong>« Copier le lien »</strong>.
        </li>
        <li>Revenez ici, collez le lien ci-dessous et touchez « Tester et enregistrer ».</li>
      </ol>
      <label>
        Lien de votre feuille Google
        <input
          value={lien}
          onChange={(e) => setLien(e.target.value)}
          placeholder="https://docs.google.com/spreadsheets/d/…"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
        />
      </label>
      <div className="boutons">
        <button className="principal" onClick={tester} disabled={enTest}>
          {enTest ? 'Test en cours…' : 'Tester et enregistrer'}
        </button>
        {feuilleGoogle && (
          <button
            onClick={() => {
              onFeuille('');
              setLien('');
              setTest(null);
            }}
          >
            Désactiver
          </button>
        )}
      </div>
      {test && <p className={test.ok ? 'note' : 'erreur'}>{test.message}</p>}
      <p className="sous">
        Nouvelle action : sur le téléphone, ouvrez la feuille et tapez son code (écrit comme dans l’application, par
        exemple AI.PA) dans la colonne A, à partir de la case A3, une case par code. Ou, depuis l’ordinateur : « Copier
        la formule », puis recollez-la dans la case A1. Les cours de Google ont jusqu’à 20 minutes de retard. Toute
        personne qui aurait le lien verrait la liste de vos codes d’actions, rien d’autre.
      </p>
    </div>
  );
}

function ReglageRelais({ relais, onChange }: { relais?: string; onChange: (relais: string) => void }) {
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
      const { cours, erreurs } = await recupererCours(a, ['AI.PA']);
      const c = cours['AI.PA'];
      onChange(a);
      setTest(
        c
          ? {
              ok: true,
              message: `Le relais fonctionne : ${c.nom || 'Air Liquide'} à ${String(c.prix).replace('.', ',')} €. Adresse enregistrée.`,
            }
          : {
              ok: false,
              message: `Adresse enregistrée : le relais répond, mais ${expliquerErreur(erreurs['AI.PA'] ?? 'pas de cours')}.`,
            },
      );
    } catch (e) {
      setTest({ ok: false, message: (e as Error).message });
    }
    setEnTest(false);
  };

  return (
    <div>
      <p className="sous">
        Un relais à votre nom chez Vercel interroge Yahoo Finance. Yahoo refuse souvent ces demandes (« trop de demandes
        ») : à garder seulement en secours, et pour chercher une action par son nom ou son ISIN dans « Nouvelle
        opération ».
      </p>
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
        <button onClick={tester} disabled={enTest}>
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
    </div>
  );
}
