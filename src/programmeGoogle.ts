import { codeGoogle } from './coursGoogle';

/**
 * « Programme Google » : un petit programme (Apps Script) que l'utilisatrice installe une fois dans sa feuille Google.
 * L'application lui envoie les codes des actions et reçoit les cours (GOOGLEFINANCE), sans rien coller
 * ni se connecter sur le téléphone. Le programme ne garde rien : sa feuille de travail est vidée après chaque réponse.
 */
export const TEXTE_PROGRAMME = `// Ma Bourse : donne les cours de Google à l'application.
// Reçoit seulement des codes d'actions, ne garde rien.
function doGet(e) {
  var demande = String((e && e.parameter && e.parameter.c) || '');
  var paires = demande.split('~').map(function (p) { return p.split('='); }).filter(function (p) {
    return p.length === 2 && /^[A-Z0-9][A-Z0-9.\\-]{0,24}$/.test(p[0]) && /^[A-Z0-9][A-Z0-9:.\\-]{0,30}$/.test(p[1]);
  }).slice(0, 300);
  var rappel = String((e && e.parameter && e.parameter.rappel) || '');
  var reponse = { programme: 'ma-bourse', version: 3, cours: {}, noms: {} };
  if (paires.length === 0) return sortie(reponse, rappel);
  if (e.parameter.ecrire === '1') {
    // Met à jour la formule de la case A1 (celle que l'application lit) avec ces codes.
    var cible = feuilleDesCours();
    if (cible) {
      var morceaux = paires.map(function (p) {
        return '"~' + p[0] + '="&IFERROR(GOOGLEFINANCE("' + p[1] + '"))&"="&IFERROR(GOOGLEFINANCE("' + p[1] + '","name"))';
      });
      cible.getRange('A1').setFormula('="v2"&"~@MAJ="&TEXT(NOW(),"dd/mm/yyyy hh:mm")&' + morceaux.join('&'));
      reponse.ecrit = paires.length;
    }
    return sortie(reponse, rappel);
  }
  var verrou = LockService.getScriptLock();
  verrou.waitLock(25000);
  try {
    var classeur = SpreadsheetApp.getActive();
    var feuille = classeur.getSheetByName('Ma Bourse programme') || classeur.insertSheet('Ma Bourse programme', classeur.getNumSheets());
    feuille.clear();
    var zone = feuille.getRange(1, 1, paires.length, 2);
    zone.setFormulas(paires.map(function (p) {
      return ['=GOOGLEFINANCE("' + p[1] + '")', '=GOOGLEFINANCE("' + p[1] + '","name")'];
    }));
    var valeurs = [];
    for (var essai = 0; essai < 12; essai++) {
      SpreadsheetApp.flush();
      valeurs = zone.getValues();
      var attente = valeurs.some(function (v) { return /^(Loading|Chargement)/i.test(String(v[0])); });
      if (!attente) break;
      Utilities.sleep(1000);
    }
    paires.forEach(function (p, i) {
      var prix = valeurs[i][0];
      if (typeof prix === 'number' && prix > 0) reponse.cours[p[0]] = prix;
      var nom = String(valeurs[i][1] || '');
      if (nom && nom.charAt(0) !== '#') reponse.noms[p[0]] = nom;
    });
    feuille.clear();
  } finally {
    verrou.releaseLock();
  }
  return sortie(reponse, rappel);
}

// La feuille dont la case A1 contient la formule des cours (sinon la première qui n'est pas celle du programme).
function feuilleDesCours() {
  var feuilles = SpreadsheetApp.getActive().getSheets();
  for (var i = 0; i < feuilles.length; i++) {
    if (String(feuilles[i].getRange('A1').getFormula()).indexOf('"v2"') >= 0) return feuilles[i];
  }
  for (var j = 0; j < feuilles.length; j++) {
    if (feuilles[j].getName() !== 'Ma Bourse programme') return feuilles[j];
  }
  return null;
}

function sortie(objet, rappel) {
  var texte = JSON.stringify(objet);
  // Réponse lisible aussi par une simple balise <script> (certains navigateurs bloquent l'autre façon).
  if (/^[A-Za-z_$][\\w$]*$/.test(rappel)) {
    return ContentService.createTextOutput(rappel + '(' + texte + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(texte).setMimeType(ContentService.MimeType.JSON);
}
`;

/** Adresse du programme (« application Web » Google) : https://script.google.com/macros/s/…/exec */
export function adresseProgramme(lien: string): string | null {
  const m = lien.trim().match(/^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/([\w-]{20,})\/exec/);
  return m ? `https://script.google.com/macros/s/${m[1]}/exec` : null;
}

export interface ReponseProgramme {
  cours: Record<string, number>;
  noms: Record<string, string>;
  /** Codes demandés au programme (ceux que Google comprend). */
  demandes: string[];
  /** Codes que Google ne comprend pas (ISIN, place inconnue). */
  refuses: string[];
}

export async function coursDuProgramme(lien: string, codes: string[]): Promise<ReponseProgramme> {
  const url = adresseProgramme(lien);
  if (!url) throw new Error('Cette adresse n’est pas celle du programme Google (elle se termine par /exec).');
  const demandes: string[] = [];
  const refuses: string[] = [];
  const morceaux: string[] = [];
  for (const code of [...new Set(codes.map((c) => c.trim().toUpperCase()))]) {
    const g = codeGoogle(code);
    if (!g) refuses.push(code);
    else {
      demandes.push(code);
      morceaux.push(`${code}=${g}`);
    }
  }
  if (morceaux.length === 0) return { cours: {}, noms: {}, demandes, refuses };
  const requete = `${url}?c=${encodeURIComponent(morceaux.join('~'))}`;
  let d: { programme?: string; version?: number; cours?: Record<string, unknown>; noms?: Record<string, unknown> };
  try {
    d = await lireParFetch(requete);
  } catch (e1) {
    // Certains navigateurs refusent cette lecture : on passe par une balise <script> (programme version 2).
    try {
      d = await lireParScript(requete);
    } catch (e2) {
      throw new Error(`${(e2 as Error).message} (détail : ${(e1 as Error).message})`);
    }
  }
  if (d.programme !== 'ma-bourse') throw new Error('Cette adresse ne répond pas comme le programme Ma Bourse.');
  const cours: Record<string, number> = {};
  for (const [k, v] of Object.entries(d.cours ?? {})) if (typeof v === 'number' && v > 0) cours[k] = v;
  const noms: Record<string, string> = {};
  for (const [k, v] of Object.entries(d.noms ?? {})) if (typeof v === 'string' && v) noms[k] = v;
  return { cours, noms, demandes, refuses };
}

async function lireParFetch(requete: string) {
  const r = await fetch(requete);
  const texte = await r.text();
  try {
    return JSON.parse(texte);
  } catch {
    throw new Error(/<html/i.test(texte.slice(0, 500)) ? 'Google demande de se connecter' : 'réponse illisible');
  }
}

let compteurRappel = 0;
function lireParScript(requete: string): Promise<{ programme?: string }> {
  return new Promise((resolve, reject) => {
    const nom = `maBourseCours${Date.now()}_${compteurRappel++}`;
    const w = window as unknown as Record<string, unknown>;
    const balise = document.createElement('script');
    let fini = false;
    const finir = () => {
      fini = true;
      delete w[nom];
      balise.remove();
      clearTimeout(minuterie);
    };
    w[nom] = (donnees: { programme?: string }) => {
      finir();
      resolve(donnees);
    };
    const minuterie = setTimeout(() => {
      if (fini) return;
      finir();
      reject(new Error('Programme Google : pas de réponse au bout de 40 secondes.'));
    }, 40000);
    balise.onerror = () => {
      if (fini) return;
      finir();
      reject(
        new Error(
          'Programme Google pas lisible : installez sa nouvelle version (« Copier le programme », le recoller dans Apps Script, Enregistrer, puis Déployer → Gérer les déploiements → crayon → Nouvelle version → Déployer). Si c’est déjà fait : vérifiez votre connexion.',
        ),
      );
    };
    balise.onload = () =>
      setTimeout(() => {
        if (fini) return;
        finir();
        reject(
          new Error(
            'Le programme Google répond, mais il faut installer sa nouvelle version (le recopier dans Apps Script, puis Déployer → Gérer les déploiements → crayon → Nouvelle version).',
          ),
        );
      }, 0);
    balise.src = `${requete}&rappel=${nom}`;
    document.head.appendChild(balise);
  });
}

/**
 * Seconde voie, quand la réponse du programme ne peut pas être lue par le navigateur : on lui demande seulement
 * de récrire la formule de la case A1 avec tous les codes (sans lire sa réponse), puis l'application relit la
 * feuille comme d'habitude. À appeler avec TOUS les codes : la formule est remplacée.
 */
export async function ecrireFormuleParProgramme(lien: string, codes: string[]): Promise<void> {
  const url = adresseProgramme(lien);
  if (!url) throw new Error('Adresse du programme Google incorrecte.');
  const morceaux = [...new Set(codes.map((c) => c.trim().toUpperCase()))]
    .map((code) => [code, codeGoogle(code)] as const)
    .filter(([, g]) => g)
    .map(([code, g]) => `${code}=${g}`);
  if (morceaux.length === 0) return;
  await fetch(`${url}?ecrire=1&c=${encodeURIComponent(morceaux.join('~'))}`, { mode: 'no-cors' });
}

/** Relit la feuille jusqu'à y trouver tous les codes attendus (Google recalcule la formule : 5 à 40 secondes). */
export async function attendreLaFeuille<T extends { presents: string[] }>(
  lire: () => Promise<T>,
  attendus: string[],
  essais = 8,
): Promise<T> {
  let dernier: T | null = null;
  for (let i = 0; i < essais; i++) {
    await new Promise((ok) => setTimeout(ok, 5000));
    try {
      dernier = await lire();
      if (attendus.every((k) => dernier!.presents.includes(k.toUpperCase()))) return dernier;
    } catch {
      /* la feuille est peut-être en plein calcul : on réessaie */
    }
  }
  if (dernier) return dernier;
  return lire();
}
