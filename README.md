# Louise Plantin

Portfolio en français pour `test.louiseplantin.fr`. Le Worker Cloudflare génère le HTML. Les photos, dessins, polices, styles et scripts sont servis comme fichiers statiques. L’édition ne demande aucune compilation du site.

## Aperçu local

Node.js 24 ou supérieur et npm sont nécessaires. Les modules sont verrouillés dans `package-lock.json`. Les commandes de test dans Chrome emploient le navigateur déjà installé.

```sh
npm ci --ignore-scripts
npm run dev
```

- [Site local](http://127.0.0.1:4321/) et [éditeur local](http://127.0.0.1:4321/admin)
- Le serveur de développement écoute uniquement sur l’interface locale. Il n’authentifie personne. Ne pas l’exposer à Internet ni l’utiliser avec des données personnelles réelles.
- La [préversion Cloudflare](https://test.louiseplantin.fr/) lit le contenu dans D1 et masque le formulaire. Le lien de rendez-vous ouvre le [profil Cal.com de Louise](https://cal.com/louiseplantin). Le sous-domaine de test est configuré en `noindex`.
- Les changements locaux restent dans `site/.local/preview.sqlite`, hors de Git et de l’artefact Cloudflare. La version Cloudflare ne contient pas ce serveur de développement.
- Le contenu initial est dans [site/content.json](site/content.json). La base D1 de test a reçu une copie initiale de ce fichier. Ensuite, modifier le fichier initial ne remplace pas le contenu déjà enregistré.

## Éditer le site

Pour modifier la préversion, ouvrir [l’administration en ligne](https://test.louiseplantin.fr/admin). Saisir l’adresse autorisée de Louise ou de Corentin, choisir **Send login code** et entrer le code reçu par email. Pour fermer la session, choisir **Déconnexion**.

Les onglets de l’administration donnent accès aux textes, à la navigation, aux images, aux questions et aux projets. Les changements restent en mémoire jusqu’au bouton **Enregistrer**. Celui-ci met à jour le site de l’environnement courant. **Aperçu** ouvre la page choisie dans un nouvel onglet. Un conflit de versions bloque l’écrasement d’une sauvegarde plus récente.

- **Projets** permet d’ajouter une fiche, choisir sa rubrique, saisir le lieu, le client, l’année et des thèmes séparés par des virgules. L’adresse se construit à partir du titre à la création. Conserver ensuite l’adresse pour préserver les liens.
- Choisir une couverture et, si nécessaire, plusieurs images de galerie. Utiliser **Monter** et **Descendre** pour régler leur ordre. Les BD se lisent par deux pages sur écran large et une page sur téléphone. Les flèches, le glissement, les vignettes et la touche Échap commandent la galerie.
- L’import accepte les fichiers JPEG, PNG et WebP jusqu’à 25 Mo avant optimisation. Le navigateur produit deux versions. Les fichiers sont envoyés dès leur sélection, avant l’enregistrement de la fiche. N’importer que des visuels destinés au public. Retirer une image de la page ne supprime pas automatiquement le fichier de KV.
- **FAQ** conserve les questions sans réponse dans l’éditeur. Elles apparaissent sur le site après saisie de la réponse.
- **Messages** affiche les 100 derniers messages du formulaire et permet de les supprimer. Aucun envoi automatique de courriel. L’adresse du visiteur ouvre le logiciel de messagerie. Un lien de réservation vide propose une demande par courriel.

## Sources et contenus à valider

Le dépôt initial est conservé dans l’historique Git. La nouvelle application exploite le catalogue de 49 images de [src/images.json](src/images.json) et les grands JPEG de `public/thumbs/`. Le script de préparation convertit les images en trois dimensions WebP. Garder l’ordre du catalogue stable, les références numériques des fiches en dépendent. L’ancien générateur Python peut changer cet ordre et ne fait pas partie de la nouvelle compilation. Seul `site/public/` constitue le dossier statique, sans le CNAME historique, les sources React ni les originaux.

Les illustrations de mise en page, les portraits, la signature et certains projets proviennent de la maquette. La police locale Mali (licence OFL, via Fontsource) sert de remplacement aux polices de Louise. Les visuels et textes déjà fournis forment un premier ensemble de 44 projets. Les regroupements et les thèmes sont à valider.

- Confirmer le titre et la date du projet de Marseille. Le dessin indique « Rencontres départementales de la nature », 2022. La maquette légende cette couverture « Journée nationale de la Terre », 2024.
- Vérifier les planches de Perfecto, les légendes, l’ordre des projets, la biographie et les tarifs de la FAQ.
- Fournir les textes d’introduction de Bande dessinée, Illustration et « Mettre vos idées en images », les neuf réponses manquantes et les projets récents.
- Avant mise en production, valider les informations de contact, les textes légaux et les informations relatives au traitement et à la durée de conservation des messages.

## Contrôles

| Commande | Vérification |
| --- | --- |
| `npm test` | Liens, filtres, contenu, validation des données, images, formulaire, accès refusés et conflits |
| `npm run test:browser` | Parcours dans Chrome sur une base temporaire, captures de référence dans `test-results/screens/` |
| `npm run test:worker` | Construction puis exécution des 51 pages avec workerd et Miniflare, vérification du refus de l’édition sans connexion |
| `npm run test:preview` | Vérification HTTPS des pages publiques et des redirections vers Cloudflare Access, sans écriture |
| `npm run audit:local` | Lighthouse mobile et ordinateur sur dix pages, synthèse dans `test-results/audits/index.html` |
| `npm run check:cloudflare` | Construction et validation à blanc par `cf deploy --dry-run` |

Lighthouse interroge le serveur local avec compression gzip. Les rapports sont des mesures ponctuelles, sans données terrain. Avant les ajustements de typographie et de cadrage, PageSpeed Insights a mesuré sur l’accueil 100 en performances, en accessibilité et en bonnes pratiques, et 66 en SEO en raison du blocage de l’indexation. Voir les rapports [mobile](https://pagespeed.web.dev/analysis/https-test-louiseplantin-fr/t1r5nlbby049miz63yny7y?form_factor=mobile) et [ordinateur](https://pagespeed.web.dev/analysis/https-test-louiseplantin-fr/t1r5nlbby049miz63yny7y?form_factor=desktop).

Le [guide de déploiement direct](DEPLOIEMENT.md) décrit la configuration de la préversion et de son administration. Aucune publication automatique à la compilation.

Images © Louise Plantin. Design du site historique © Baptiste Plantin.
