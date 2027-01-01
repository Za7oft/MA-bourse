# Ma Bourse — consignes et feuille de route

Application de suivi d'un portefeuille boursier (PEA, compte-titres), utilisée surtout sur un téléphone Android.

## Façon de travailler

- L'utilisatrice n'est pas développeuse : tout expliquer en français, sans jargon.
- Poser les questions **avant** de coder chaque étape ; ne rien supposer sur ses choix.
- Avancer étape par étape, dans l'ordre ci-dessous, et montrer le résultat (en ligne, testable sur le téléphone) après chaque étape.
- Cocher l'étape dans ce fichier quand elle est terminée et validée.
- Questions qui ne touchent pas l'application (explications de bourse, de fiscalité, de calcul) : lui proposer de les poser dans la « conversation annexe » de Claude (sous chaque message), pour garder ce fil pour l'application (demandé le 22/12/2026).

## Confidentialité

- Le courtier est désigné par « ZA » : ne jamais chercher, deviner ni écrire son vrai nom. Ses tarifs sont saisis par l'utilisatrice.
- Aucune donnée personnelle dans le code ni dans l'historique : commits signés `Za7oft <350351265+Za7oft@users.noreply.github.com>`.
- Les données du portefeuille restent sur l'appareil ; rien n'est envoyé à un serveur, sauf les codes des actions pour récupérer les cours (étape 5).

## Étapes

- [x] **0. Mise en ligne** — validée le 20/12/2026 sur le Samsung (installation, sauvegarde par partage)
  - Mettre l'application en ligne et la rendre installable sur l'écran d'accueil d'un téléphone Android, pour tester chaque étape dessus.
  - Données privées : expliquer où elles sont enregistrées et comment les sauvegarder.

- [x] **1. Comptes PEA et CTO** — terminée le 21/12/2026 (un PEA et un CTO chez ZA)
  - Chaque opération (achat, vente, dividende, frais) est rattachée à un compte : PEA ou compte-titres (CTO). Plusieurs comptes possibles.
  - Pour un PEA, saisir sa date d'ouverture (la règle des 5 ans change l'impôt).
  - Prévenir si l'on ajoute dans un PEA une action qui n'y est pas autorisée (par exemple une action américaine).
  - Saisir les frais du compte lui-même : droits de garde, frais de tenue de compte, etc.

- [x] **2. Lignes d'achat et de vente par action** — terminée le 21/12/2026
  - Pour une même action, voir chaque ligne d'achat (date, quantité, prix, frais) et chaque ligne de vente.
  - À la vente, choisir à quelle(s) ligne(s) d'achat elle correspond (une partie d'une ligne, ou plusieurs lignes).
  - Pour chaque vente, afficher la plus-value de deux façons : par rapport à la ligne d'achat choisie ET par rapport au PRU.
    Exemple : achat de 10 à 100 €, puis 10 à 140 € (PRU = 120 €). Vente de 10 à 150 € : +500 € par rapport à la 1re ligne, +100 € par rapport à la 2e, +300 € par rapport au PRU.
  - Indiquer que le calcul fiscal officiel (compte-titres) se fait au PRU.

- [x] **3. Frais** — validée le 21/12/2026
  - Saisir les frais réels de chaque opération (ceux de l'avis d'opéré).
  - Proposer des frais par défaut selon la place de cotation (Euronext Paris, Nasdaq, NYSE…), réglables dans les paramètres : part fixe, pourcentage, minimum, frais de change, taxe sur les transactions financières pour les actions françaises concernées.
  - Tous les calculs (PRU, plus-values, simulations, performance) tiennent compte des frais.

- [x] **4. Devises** — validée le 21/12/2026 (dollar)
  - Une action peut être en dollars ou dans une autre devise : saisir le prix dans sa devise et le taux de change du jour de l'achat (ou le montant réellement débité en euros).
  - Afficher partout le prix et la valeur dans la devise ET en euros, au taux du jour.
  - Séparer, si possible, la part du gain due à l'action et la part due à la variation de la devise.

- [x] **5. Cours automatiques** — validée le 21/12/2026 (Google Sheets)
  - Récupérer automatiquement le cours de chaque action et les taux de change, sans saisie à la main.
  - Chercher une action par son nom ou son code ISIN.
  - Proposer un service gratuit et fiable, dire s'il faut créer un compte ou une clé, et guider pas à pas.
  - Afficher l'heure du dernier cours et s'il est différé.

- [x] **6. Simulateur de vente** — validée le 21/12/2026
  - Pour une action, choisir un objectif : récupérer X % de la mise de départ (100 % = toute la mise), et un prix de vente (cours actuel ou prix tapé).
  - Indiquer combien d'actions vendre (arrondi à l'action entière supérieure), le montant net encaissé après frais, combien d'actions il reste et ce qu'elles ont coûté au final.
    Exemple : 20 actions achetées à 100 € (2 000 €), cours à 160 €. Pour récupérer 100 % de la mise, il faut en vendre 13 (12 ne suffisent pas). Il en reste 7.
  - Calcul inverse : à quel cours vendre N actions pour récupérer X % ?
  - Petit tableau : « si l'action monte de +10 %, +20 %, +50 %, +100 %, combien en vendre pour récupérer X % ».
  - En option : estimer l'impôt avec le taux du compte (PEA ou CTO).
  - Demande ajoutée le 20/12/2026 : plusieurs lignes de simulation côte à côte (au moins 3) pour une même action, chacune avec sa quantité et son prix de vente, affichant la plus-value brute et nette. Pouvoir les garder pour « planifier » ses ventes et y revenir.

- [x] **7. Performance et impôts** — validée le 21/12/2026 (sans les cases à cocher dividendes/frais/impôts, jugées inutiles)
  - Performance par compte (PEA, CTO) et pour l'ensemble, en € et en %.
  - Interrupteurs pour inclure ou exclure : les dividendes ; les frais (frais d'ordre, de change, de compte) ; les impôts.
  - Séparer ce qui est encaissé (ventes faites, dividendes reçus) de ce qui est latent (actions encore détenues).
  - Expliquer en mots simples comment la performance est calculée.
  - Impôts, avec des taux réglables dans les paramètres :
    - CTO : flat tax sur plus-values et dividendes, 31,4 % par défaut (12,8 % d'impôt + 18,6 % de prélèvements sociaux) ; autre taux possible si barème progressif.
    - PEA : rien d'imposé tant que l'argent reste dans le plan. Afficher l'impôt « si je retirais aujourd'hui » : avant 5 ans, flat tax complète ; après 5 ans, seulement les prélèvements sociaux (18,6 % par défaut).
    - Dividendes étrangers : saisir la retenue à la source prélevée par le pays d'origine.
  - Indiquer à l'écran que ce sont des estimations, pas un calcul fiscal officiel.

- [x] **8. Affichage sur téléphone** — validée le 21/12/2026 (sections repliables, une seule page)
  - Pensé d'abord pour le téléphone : écran d'accueil avec le total du portefeuille et le détail par compte, puis une carte par action (cours, valeur en euros, plus-value en € et en %, en vert ou rouge).
  - Toucher une action pour voir ses lignes d'achat, ses lignes de vente et le simulateur.

## Questions en suspens

- Cours automatiques : Yahoo et Stooq refusent les demandes venant de Vercel. Le 22/12/2026, l'utilisatrice m'a demandé de choisir « quelque chose qui marche » : Google Sheets. Feuille créée sur son ordinateur le 21/12/2026 : 26 cours lus sur le téléphone (VACBS, un bon de souscription, inconnu de Google : cours à la main).

- Mise en page : l'utilisatrice n'est pas convaincue par la disposition actuelle (boutons, champs) ; à revoir, peut-être avant les autres étapes.
- Import des données existantes : elle a déjà ses données ailleurs et ne veut pas tout ressaisir. Format à connaître (tableur, fichier du site de ZA, PDF ?). Import fait sur le téléphone, sans que les données passent par Claude.

## Décisions prises

- Cours automatiques (étape 5), méthode conseillée : Google Sheets. L'application fabrique une formule (GOOGLEFINANCE) à coller dans la case A1 d'une feuille Google partagée « avec le lien » ; elle lit la case (gviz, CSV). Depuis le 21/12/2026, la formule donne aussi le nom de chaque valeur (GOOGLEFINANCE(code;"name"), séparateur « ; » ou « , » selon la langue de la feuille, devinée d'après la virgule des cours) ; tri des positions par nom de la valeur, par code, par montant ou comme le tableau. La feuille est relue à chaque ouverture (le relais Yahoo au plus toutes les 15 min). Un cours tapé à la main est remplacé à la mise à jour automatique suivante si Google en donne un. Ce que Google ne donne pas est demandé au relais Yahoo s'il est installé.
- Cours automatiques (étape 5), première méthode : aucun service officiel gratuit ne couvre Paris (Twelve Data, Finnhub, FMP, EODHD : gratuit = États-Unis seulement ou 20–25 appels par jour). Choix de l'utilisatrice : Yahoo Finance, sans créer de nouveau compte. Yahoo refuse les appels directs depuis une page web, d'où un relais (`api/`, `vercel.json`) déployé chez Vercel avec son compte GitHub ; l'adresse du relais se colle dans « Cours automatiques ». Le relais ne reçoit que les codes, ne garde rien, ne répond qu'à za7oft.github.io. Mise à jour à l'ouverture (au plus toutes les 15 min) et par bouton ; heure de chaque cours affichée, « différé 15 min » pour Paris et l'Allemagne ; recherche par nom ou ISIN dans « Nouvelle opération ». Ne pas chercher à contourner les limites de Yahoo.
- Devises (étape 4) : dollar seulement. Monnaie de cotation par action (dollar par défaut pour un code sans suffixe, modifiable « Cotée en »). Prix et frais gardés en euros, plus le taux du jour de l'opération ($ pour 1 €). Taux officiels de la Banque centrale européenne (data-api.ecb.europa.eu, gratuit, sans compte, seule la date est envoyée) : taux du jour de chaque achat retrouvé tout seul s'il manque, taux actuel redemandé à chaque ouverture (et au retour dans l'application après 30 min), gardé hors connexion, affiché à côté de « Supprimer » sur chaque action en dollars. Le cours d'une action en dollars se tape en dollars. Saisie d'un achat en dollars : prix en € seul, prix $ + montant €, ou prix $ + taux.
- Frais (étape 3) : tarifs par défaut par compte et par place (Paris, Allemagne, États-Unis, autres places européennes), saisis par l'utilisatrice dans « Frais par défaut » ; 0,25 % proposé d'avance sur le CTO (tarif qu'elle a indiqué), rien sur le PEA tant qu'elle n'a rien saisi. Frais d'un ordre = max(minimum, fixe + %) + change. Taxe sur les transactions financières : case à cocher sur chaque achat (0,4 % réglable), retenue pour les achats suivants de la même action. Les frais se remplissent tout seuls et restent modifiables.
- Montant des cessions (demandé le 21/12/2026) : dans l’encart du haut (tuiles), une tuile par année : brut (quantité × prix), puis net, frais et détail par compte ; suit le compte choisi en haut. Les ventes sans quantité ne comptent pas.
- +/- values par année (demandé le 21/12/2026) : tuile à côté des cessions, comptes-titres seulement, au PRU frais compris. Deux calculs : flat tax (sans abattement) et barème (abattement 50 % de 2 à 8 ans, 65 % au-delà, pour les actions achetées avant 2018 ; durée en premier acheté, premier vendu ; appliqué aussi aux pertes). Pertes reportées sur les 10 années suivantes, les plus anciennes d'abord. Dates « avant 2026 » : abattement inconnu, signalé. La tuile (pleine largeur) montre aussi plus-values et moins-values séparées, l'abattement, l'impôt et ce qu'il reste : flat tax 31,4 % (12,8 + 18,6) ; barème = tranche (choisie sous les tuiles, 30 % par défaut, `parametres.tmi`) sur la plus-value abattue + 18,6 % de prélèvements sociaux sur la plus-value sans abattement. Estimation, pas un calcul officiel.
- Dividendes (demandé le 21/12/2026) : deux cases, montant brut et montant net reçu ; on remplit l'une ou l'autre (ou les deux). Les impôts sont recalculés : 31,4 % prélevés à la source sur un CTO, rien sur un PEA. Enregistré comme brut (prix) + impôts (frais). Dans l'encart du haut, une tuile « Dividendes année (brut) » : brut avant impôts et avant abattement, net, impôts prélevés, détail par compte. Le taux de 31,4 % n'est qu'une estimation (le 21/12/2026, son courtier avait prélevé un peu moins) : dans « Modifier », un dividende a les cases brut et net, les impôts = brut − net. Depuis le 21/12/2026, chaque dividende du CTO a une « Imposition » comme sur le relevé fiscal du courtier : ordinaire (abattement 40 % au barème), sans abattement (sociétés immobilières SIIC), exonéré/non imposé (brut = net) ; et une case « impôt retenu par un pays étranger » (compris dans les prélèvements, ajouté au crédit d'impôt). La tuile Dividendes (pleine largeur) montre la répartition, l'acompte de 12,8 %, les prélèvements sociaux, le crédit d'impôt, et le solde flat tax / barème (tranche choisie). Estimation : le crédit étranger n'est pas plafonné.
- Encart du haut (demandé le 21/12/2026) : tuile en rouge « Gagné en <année> grâce au CTO » sous Dividendes nets et Frais payés : brut (plus-values au PRU frais déduits + dividendes bruts), net après impôts au barème et à la flat tax (plus-value − son impôt + dividendes nets ∓ régularisation de l'an prochain), en % du prix de revient des actions détenues sur le CTO. Les explications (+/- values, impôts) sont repliées, à ouvrir d'un clic. Positions : tri par nom de la valeur et actions entièrement vendues affichées, par défaut. Historique : choix « Voir » (tout, achats, ventes, dividendes, opérations de compte) en plus du tri.
- Montant des impôts (demandé le 30/12/2026) : dans la tuile rouge du CTO, petit tableau « Impôts estimés » (colonnes flat tax / barème) : plus-values, dividendes (impôt complet, prélèvements sociaux compris, avec ce qui est déjà prélevé à la source), total de l'année, et en plus si tout était vendu aujourd'hui. Tuile violette du PEA : impôt si retrait aujourd'hui.
- Années passées (demandé le 01/01/2027) : les tuiles « Gagné en <année> grâce au CTO / au PEA » des années passées (ventes ou dividendes) restent, repliées derrière une flèche, sous celles de l'année en cours, les plus récentes d'abord. Sans la partie latente ; % calculé sur le montant investi au 31/12 de l'année. En tête de chacune, la plus-value réalisée de l'année (au PRU et lignes choisies) ; la tuile « Plus-value réalisée » du haut ne montre plus que l'année en cours (demandé le 01/01/2027). Plus-value latente au 31/12 figée (demandé le 01/01/2027) : enregistrée dans les données (`latentesFinAnnee`, année → compte : pv, investi, date des cours), à la première ouverture de l'année suivante avec les cours connus à l'ouverture (avant mise à jour) ; affichée dans les tuiles repliées, jamais recalculée.
- Simulateur de ventes (étape 6, validée le 21/12/2026) : bouton « Simuler des ventes » sous chaque action détenue. Ce qu'on récupère = brut − frais de vente − impôt sur la plus-value au PRU (CTO : barème = tranche + 18,6 %, ou flat tax 31,4 %, au choix ; PEA : rien). 1) Récupérer X % de la mise à un prix : nombre d'actions à vendre, tableau +10/+20/+50/+100 %, calcul inverse (prix pour N actions). 2) Plan de ventes gardé (`donnees.plans`, clé « compte|code », au moins 3 lignes) : montant de la vente, frais, plus-value avant et après impôt, encaissé, reste, mise pas encore récupérée, dividendes perdus (net) et gardés par an (brut et net) ; ces derniers aussi dans le tableau « si le cours monte ». 3) « Est-ce que ça vaut le coup ? » : coût immédiat (impôt + frais) en années de dividendes, rendement que l'argent récupéré doit atteindre ailleurs, prix de rachat d'équilibre, taille de la ligne restante (% du portefeuille). 4) Rachat si baisse −10/−20/−30/−50 % ou prix tapé. Dividende par action = dividendes de l'année ÷ actions détenues le jour de chaque versement (année précédente si rien cette année). Explications repliées. Calculs dans `src/simulateur.ts`. Depuis le 21/12/2026 : au barème, abattement 50/65 % pour les actions d'avant 2018 (les plus anciennes vendues d'abord, sur l'impôt seulement, pas sur les 18,6 %) ; moins-values à déduire (pertes reportées pré-remplies, modifiables ; une vente à perte du plan s'y ajoute) ; alerte « attention à la tranche » avec le montant ajouté aux revenus imposables.
- Simulateur, mise déjà récupérée (demandé le 21/12/2026) : « mise » = tout ce qui a été payé pour l'action (depuis qu'elle n'était plus à 0) − ce que les ventes ont déjà rendu après frais et impôt estimé sur leur plus-value (taux du choix barème/flat) ; case « compter aussi les dividendes reçus » (nets, ceux enregistrés). Le plan et « récupérer X % » partent de ce reste. Pas de bouton ✕ par ligne de plan (elle efface elle-même).
- Simulateur, action en dollars (demandé le 21/12/2026) : prix tapés en dollars (cours en $ proposé), convertis au taux du jour ; prix affichés « $ (€) » ; montants en euros ; frais du réglage États-Unis (change compris).
- Rendement des dividendes (demandé le 22/12/2026) : sur chaque action détenue qui en a versé, à côté de « Dividendes » : dividendes par action de l'année (ou de l'année passée si rien encore) ÷ PRU (« sur prix d'achat ») et ÷ cours du jour, en brut et en net. Le net vient des montants réellement reçus et enregistrés : un dividende exonéré (net = brut) est donc juste sans calcul spécial.
- Nouvelle action et feuille Google (demandé le 22/12/2026) : l'application ne peut pas écrire dans la feuille (il faudrait une connexion Google ou publier la liste des actions : refusé). Quand une action détenue ou un ordre en cours manque dans la feuille (comparé à la dernière lecture, donc aussitôt l'opération ou l'ordre enregistré), bandeau en haut avec « Copier la formule et ouvrir ma feuille » (copie + ouverture du lien enregistré), puis « C'est collé » pour relire les cours.
- Programme Google (essayé le 22/12/2026, retiré le même jour à sa demande) : un programme Apps Script déployé en « Application Web » devait donner les cours sans rien coller. Sur son Samsung, aucune requête de l'application vers script.google.com n'aboutissait (fetch, balise <script>, ni même l'écriture sans lecture de réponse), alors que l'adresse marchait dans le navigateur. Code retiré (il reste dans l'historique git). Ne pas reproposer sans nouvelle piste.
- Codes tapés dans la feuille (solution de l'utilisatrice, retenue le 22/12/2026 après l'échec du programme Google sur son Samsung : même la version 3, qui récrit la formule sans lire la réponse, n'a rien changé, donc les requêtes vers script.google.com depuis l'application n'aboutissent pas sur son téléphone) : la formule de la case A1 lit aussi les codes tapés à la main dans la colonne A, à partir de A3 (MAP/LAMBDA, code écrit comme dans l'application, place convertie). Bandeau « Nouvelle action » : « Ouvrir ma feuille », taper le code, « C'est fait ». La formule complète (ordinateur) reste dans un repli. Validé le 22/12/2026 : ça marche. Attention, feuille en français : ne pas utiliser dans la formule de noms qui sont aussi des fonctions françaises (TRIM = TRI.M, CODE, BASE…).
- Ordres en cours (demandé le 22/12/2026) : dans « Nouvelle opération », un achat ou une vente se saisit comme d'habitude (prix = limite) puis bouton « Ordre en cours » (`donnees.ordres`, gardés dans la sauvegarde). Partie « Ordres en cours » sous « Nouvelle opération » (aussi les nouvelles actions) et rappel sur la carte de l'action détenue. Alerte en couleur quand le cours atteint la limite (vu à l'ouverture, pas de notification). « Il est passé : l'enregistrer » remplit le formulaire (date du jour, quantité, prix, frais calculés) à corriger avec l'avis d'opéré ; une quantité plus petite laisse le reste en ordre. « Annulé / expiré » retire l'ordre. Les codes des ordres sont ajoutés à la formule Google.
- Actions vendues (demandé le 22/12/2026) : leur cours continue d'être mis à jour (elle pourrait y revenir) ; sur leur carte, « Depuis votre dernière vente (date à prix) » en %.
- Performance (étape 7, demandé le 21/12/2026) : l'utilisatrice veut voir ce qu'elle gagne et en % de ce qu'elle a investi, compte par compte (pas de cumul CTO + PEA, les impôts diffèrent). Tuile rouge « Gagné en <année> grâce au CTO » : en plus, plus-value latente et ce qu'il en resterait après impôt si tout était vendu aujourd'hui (barème avec abattement d'avant 2018, flat tax, pertes reportées déduites), et total année + latent après impôts. Tuile violette pareille pour le PEA : rien d'imposé dans le plan ; si retrait, 18,6 % après 5 ans (31,4 % avant). Calculs dans `src/performance.ts`.
- Gains année par année (demandé le 21/12/2026) : tableau replié « Mes gains année par année » sous les tuiles (CTO brut, net barème, net flat tax ; PEA), recalculé à partir des opérations ; pas de photos des cours (refusé).
- Frais avec palier (demandé le 21/12/2026) : « Ordre de moins de » X € → « Pourcentage alors » (PEA de ZA : 0,25 %, 0,5 % sous 2 000 €, 0,5 % hors Euronext).
- Coller des opérations (demandé le 21/12/2026) : section repliée, une opération par ligne « A ou V ; JJ/MM/AAAA ; quantité ; code ; prix [; frais] », aperçu puis ajout au compte choisi ; frais calculés avec les frais par défaut si absents. Utilisée depuis l'ordinateur.
- Rendement des ventes (demandé le 21/12/2026) : plus-value réalisée ÷ prix de revient des actions vendues (frais compris), par compte (CTO, PEA), au PRU et « lignes choisies » (ventes sans choix comptées au PRU) ; dans la tuile « Plus-value réalisée » et par année dans « Mes gains année par année ».
- Affichage (étape 8, demandé le 21/12/2026) : une seule page (pas d'onglets) ; chaque partie a un titre avec une petite flèche pour la replier ou la déplier, le choix est gardé sur l'appareil (`Repliable.tsx`). Repliées au départ : Coller des opérations, Mes comptes, Frais par défaut. Le reste (tuiles, cartes des actions) est gardé tel quel : l'utilisatrice aime « scroller et tout voir ».
- Cours Google : la formule donne aussi l'heure du dernier calcul de la feuille (« @MAJ », NOW()) ; l'heure affichée des cours est celle-là, et un message prévient si la feuille n'a pas été recalculée depuis plus de 30 min. Guide : régler la feuille sur « Nouveau calcul : en cas de modification et toutes les minutes ».
- Relecture des cours (demandé le 30/12/2026, un cours resté faux 20 min alors que l'application était ouverte) : la feuille Google est aussi relue toutes les 2 min pendant que l'application est affichée, du lundi au vendredi de 9 h à 17 h 45 (heure du téléphone), et au retour dans l'application si la dernière lecture date de plus d'une minute. Google garde son propre retard (jusqu'à 20 min, parfois plus pour les petites valeurs) : on ne peut pas faire mieux sans service payant.
- Répartition (demandé le 21/12/2026) : plus compacte. Légende à gauche (nom de la valeur, %, montant côte à côte), cercle à droite ; 10 valeurs puis « Autres (n) », à toucher pour voir le détail.
- Prix oublié d'une ancienne ligne d'achat : bouton « Retrouver le prix d'anciennes actions » sous chaque action détenue ; on choisit la ligne et on tape le PRU affiché par le courtier, l'application calcule le prix de la ligne (frais compris) et l'applique.
- Lignes repliables (demandé le 28/12/2026) : sous chaque encart bleu, une flèche « Lignes d'achat et de vente (n) », repliée au départ, choix gardé sur l'appareil (`ma-bourse:lignes-ouvertes`). Ouverte d'office s'il y a quelque chose à compléter : quantité à saisir, choix à revoir, ou vente sans ligne d'achat choisie quand l'action a eu plusieurs lignes d'achat.
- Depuis la dernière visite (demandé le 29/12/2026) : à chaque ouverture, « photo » sur l'appareil des plus-values latentes et des cours (`ma-bourse:derniere-visite`, `src/visite.ts`), remplacée tout au long de la visite. Comparaison avec la photo de la visite précédente (ouverture, ou retour après plus de 30 min) : sous la tuile « Plus-value latente » du compte affiché, l'écart total et les 3 actions qui l'expliquent le plus (€ et % du cours) ; sur chaque encart bleu, « Depuis votre visite ». Pas de séparation cours/opérations (son choix).
- Positions : pour chaque action, un résumé puis **une ligne par achat et une ligne par vente**, visibles directement (pas de fiche à ouvrir), dans l'ordre du tableau de l'utilisatrice. Colonnes « +/− au PRU » (impôts) et « +/− ligne choisie ». C'est elle qui choisit les lignes d'achat de chaque vente ; exception (demandée le 21/12/2026) : quand une seule ligne d'achat reste au moment de la vente, elle est choisie d'office.

- Code en React + TypeScript (Vite). Calculs dans `src/portfolio.ts`, testés avec `npm test`.
- Téléphone Samsung : tester avec Samsung Internet (navigateur d'origine). Pas de Chrome.
- Rappel de sauvegarde : bandeau quand des changements ne sont pas sauvegardés depuis 7 jours. La sauvegarde passe par le menu de partage d'Android (Drive, e-mail…), sinon par un téléchargement.
- Synchronisation entre appareils : mise de côté. L'utilisatrice ne veut pas que Google ait accès à ses données ; à rediscuter plus tard, sans engagement.
- Compte GitHub renommé `Za7oft` (pseudo sans nom réel). Mise en ligne avec GitHub Pages : `za7oft.github.io/MA-bourse` (dépôt public, accord donné ; il ne contient aucune donnée personnelle). Publication automatique par `.github/workflows/deploy.yml` à chaque envoi sur `main`.
