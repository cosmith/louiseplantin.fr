# Préversion Cloudflare de la branche v3

Le [fichier de configuration](cloudflare.config.ts) cible uniquement le Worker `louiseplantin-test-v3` et son domaine [test-v3.louiseplantin.fr](https://test-v3.louiseplantin.fr). Les adresses workers.dev et les URL de prévisualisation sont désactivées. Un push Git ne déclenche aucun déploiement.

La préversion est publique et porte la directive `noindex, nofollow, noarchive`. Son contenu provient de [site/content.json](site/content.json). Aucune base ni aucun stockage de la v2 ne sont nécessaires. Le serveur refuse l’administration dynamique. La page de contact propose le courriel et la prise de rendez-vous.

## Vérifier et publier

Utiliser Node.js 24 ou supérieur, Chrome et une session de la CLI Cloudflare autorisée sur la zone du site. Depuis la branche v3, vérifier les tests locaux et le lot.

```sh
npm ci --ignore-scripts
npm test
npm run test:browser
npm run check:cloudflare
node site/tests/cloudflare.mjs
```

Le contrôle local vérifie le nom, le domaine et les 51 pages de la version initiale. Vérifier également l’absence de liaisons pour cette préversion, puis envoyer le lot déjà testé et vérifier le domaine.

```sh
node_modules/.bin/cf deploy --prebuilt
npm run test:preview
```

Le déploiement ne doit toucher ni `test.louiseplantin.fr` ni le site principal. Les tests HTTPS s’effectuent en lecture seule. Si le sous-domaine vient d’être créé, attendre sa résolution DNS et l’émission du certificat avant de conclure à un échec.

## Édition facultative

Le serveur de développement conserve l’éditeur et le formulaire locaux. La configuration Cloudflare de la v3 ignore les variables de la branche v2. Pour une future préversion éditable, prévoir une base D1 dédiée avec [la migration](migrations/0001_site.sql), un espace KV dédié et une application Access spécifique à `test-v3.louiseplantin.fr/admin` et ses sous-chemins. Configurer les variables suivantes uniquement pour cet environnement et les conserver hors de Git.

| Variable | Contenu |
| --- | --- |
| `LP_V3_D1_ID` | Identifiant de la base D1 v3 |
| `LP_V3_KV_ID` | Identifiant de l’espace KV v3 |
| `LP_V3_ACCESS_TEAM` | Origine HTTPS de l’équipe, terminée par .cloudflareaccess.com |
| `LP_V3_ACCESS_AUD` | Audience de l’application Access v3 |
| `LP_V3_EDITOR_EMAILS` | Adresses exactes autorisées, séparées par une virgule |

Le Worker vérifie le jeton et l’adresse en complément de Cloudflare Access. L’activation de l’édition ne rend pas le formulaire public. Laisser `LP_V3_CONTACT_FORM` indéfini pour conserver le mode de contact de la préversion.

## Budget gratuit et limites à surveiller

| Service | Usage et plafond du plan gratuit |
| --- | --- |
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100 000 requêtes dynamiques par jour et 10 ms de CPU par invocation. Une navigation HTML appelle le Worker. Une image chargée depuis KV aussi. |
| [Fichiers statiques](https://developers.cloudflare.com/workers/platform/limits/) | Requêtes gratuites, jusqu’à 20 000 fichiers par version et 25 Mio par fichier. La compilation actuelle comporte environ 23 Mio au total. |
| [D1](https://developers.cloudflare.com/d1/platform/pricing/) | 5 millions de lignes lues et 100 000 écrites par jour. Une lecture du contenu par page. [Limite de 500 Mo par base](https://developers.cloudflare.com/d1/platform/limits/). |
| [Workers KV](https://developers.cloudflare.com/kv/platform/limits/) | 1 Go de stockage par compte, 100 000 lectures et 1 000 écritures par jour. Deux objets par import. Vérifier les fichiers inutilisés avant toute suppression. |
| [Access](https://www.cloudflare.com/plans/zero-trust-services/) | Deux utilisateurs autorisés, sur 50 inclus dans Zero Trust Free. |

Les quotas se partagent avec les autres usages du compte. Surveiller les volumes avant d’ajouter des séries d’images. La propagation des [écritures KV](https://developers.cloudflare.com/kv/concepts/how-kv-works/) peut prendre une minute ou davantage. L’application ne requiert ni Cloudflare Images, ni R2, ni service payant d’envoi de courriels.
