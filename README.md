# Ma Bourse

Application web pour suivre un portefeuille boursier : achats, ventes, dividendes, PRU, plus-values et répartition.

## Lancer l'application

```bash
npm install
npm run dev
```

Puis ouvrir l'adresse affichée (par défaut http://localhost:5173).

Autres commandes : `npm test` (tests des calculs), `npm run build` (version de production dans `dist/`).

## Fonctionnement

- **Opérations** : achat, vente (quantité, prix unitaire, frais) et dividende (montant brut, retenues).
- **PRU** : prix moyen pondéré, frais d'achat inclus (méthode fiscale française). Une vente sort les titres au PRU ; la différence avec le prix de vente net de frais donne la plus-value réalisée.
- **Cours actuels** : saisis à la main dans le tableau des positions. Une ligne sans cours est comptée à son PRU.
- **Données** : enregistrées uniquement sur l'appareil, dans le navigateur. « Sauvegarder » ouvre le menu de partage du téléphone (ou télécharge le fichier sur ordinateur), « Restaurer » recharge une sauvegarde, « Exporter pour tableur » sort l'historique. Un rappel s'affiche après 7 jours de changements non sauvegardés.

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `src/portfolio.ts` | Calculs : positions, PRU, plus-values, résumé |
| `src/portfolio.test.ts` | Tests de ces calculs |
| `src/storage.ts` | Sauvegarde locale, import/export |
| `src/components/` | Écrans : résumé, positions, répartition, formulaire, historique |

## Pistes d'évolution

- Récupérer les cours automatiquement via une API de marché.
- Gérer plusieurs comptes (PEA, compte-titres) et plusieurs devises.
- Graphique d'évolution de la valeur dans le temps.
