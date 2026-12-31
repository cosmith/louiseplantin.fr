# Déploiement direct sur Cloudflare

Le [fichier Cloudflare](cloudflare.config.ts) cible uniquement `test.louiseplantin.fr` avec le Worker `louiseplantin-test`. Les adresses publiques workers.dev et les URL de prévisualisation sont désactivées dans le fichier. GitHub Pages et un push Git ne sont pas nécessaires.

## Vérification sans publication

```sh
npm run test:worker
npm run check:cloudflare
```

La commande de [validation à blanc](https://developers.cloudflare.com/cf/projects/) s’arrête après la compilation et la vérification du lot local. Elle ne confirme ni la disponibilité du nom de domaine ni les droits du compte.

## Préversion avec administration

Le Worker lit et enregistre les contenus dans la base D1 existante `louiseplantin-test` via la liaison `DB`. Le schéma de `migrations/0001_site.sql` et le contenu initial ont déjà été appliqués. Ne pas réinitialiser cette base. Les images initiales sont statiques. Les nouveaux imports utilisent l’espace KV `louiseplantin-test-media` via `MEDIA`. Le formulaire public reste désactivé.

[L’administration](https://test.louiseplantin.fr/admin) demande un code par email à chaque nouvelle connexion. L’application Cloudflare Access protège uniquement `test.louiseplantin.fr/admin` et ses sous-chemins. Sa seule règle Allow contient les deux adresses exactes de Louise et de Corentin. Le seul mode de connexion sélectionné est [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/). Le Worker contrôle à nouveau le jeton et l’adresse. Sans jeton valide, les routes dynamiques de l’administration renvoient 403 si la requête atteint le Worker.

Sur `test.louiseplantin.fr`, les réponses portent la directive `X-Robots-Tag: noindex, nofollow, noarchive`. La préversion reste accessible à toute personne qui connaît son URL. Cette directive de non-indexation réduit volontairement la note SEO de Lighthouse.

## Paramètres pour les mises à jour

Renseigner les cinq variables avant de compiler le lot de déploiement. Les conserver hors de Git. Sans les cinq paramètres, la compilation désactive l’édition. Sans `LP_D1_ID`, elle lit le contenu intégré et ignore les modifications déjà enregistrées en ligne.

| Variable du terminal | Valeur attendue |
| --- | --- |
| `LP_D1_ID` | Identifiant de la base D1 de test |
| `LP_KV_ID` | Identifiant de l’espace KV de test |
| `LP_ACCESS_TEAM` | Origine HTTPS de l’équipe, terminée par `.cloudflareaccess.com`, sans barre finale |
| `LP_ACCESS_AUD` | Audience de l’application Access |
| `LP_EDITOR_EMAILS` | Adresses exactes autorisées à gérer le site, séparées par une virgule |

Le Worker [vérifie le jeton Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) avec les clés publiques de l’équipe, l’émetteur, l’audience, l’expiration et l’email. Il refuse l’accès sans configuration valide. Les écritures requièrent une origine identique. L’activation de l’éditeur laisse le formulaire de contact désactivé. Son activation distincte requiert `LP_CONTACT_FORM=1`. Le code de test local reste hors du lot déployé.

## Mettre à jour uniquement le Worker de test

Vérifier le compte et la version active avec une session autorisée de la CLI du projet. Les commandes ci-dessous conservent les domaines et les routes en place. Vérifier les cinq liaisons et le nom du Worker à la fin de la compilation. La troisième commande envoie une version sans l’activer. Pour la publier, remplacer `UUID_DE_LA_VERSION` par son identifiant et utiliser la quatrième commande.

```sh
node_modules/.bin/cf workers deployments list --worker louiseplantin-test --per-page 1
npm run check:cloudflare
node_modules/.bin/cf workers versions create --prebuilt
node_modules/.bin/cf workers deployments create --worker louiseplantin-test --strategy percentage --versions '[{"version_id":"UUID_DE_LA_VERSION","percentage":100}]'
npm run test:preview
```

Le test en ligne vérifie les pages publiques et les redirections vers Access sans utiliser de code de connexion. Lors d’une session temporaire, exécuter `node_modules/.bin/cf auth logout` après la mise à jour.

En cas d’incident, rétablir la version précédente du Worker depuis l’historique des déploiements. Les données, les politiques et le DNS sont indépendants du code. Pour le premier déploiement, prévoir avec le propriétaire le retrait du seul domaine de test si nécessaire. Toute restauration de données ou de configuration requiert une validation distincte.

## Budget gratuit et limites à surveiller

| Service | Usage et plafond du plan gratuit |
| --- | --- |
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100 000 requêtes dynamiques par jour et 10 ms de CPU par invocation. Une navigation HTML appelle le Worker. Une image chargée depuis KV aussi. |
| [Fichiers statiques](https://developers.cloudflare.com/workers/platform/limits/) | Requêtes gratuites, jusqu’à 20 000 fichiers par version et 25 Mio par fichier. La compilation actuelle comporte environ 23 Mio au total. |
| [D1](https://developers.cloudflare.com/d1/platform/pricing/) | 5 millions de lignes lues et 100 000 écrites par jour. Une lecture du contenu par page. [Limite de 500 Mo par base](https://developers.cloudflare.com/d1/platform/limits/). |
| [Workers KV](https://developers.cloudflare.com/kv/platform/limits/) | 1 Go de stockage par compte, 100 000 lectures et 1 000 écritures par jour. Deux objets par import. Vérifier les fichiers inutilisés avant toute suppression. |
| [Access](https://www.cloudflare.com/plans/zero-trust-services/) | Deux utilisateurs autorisés, sur 50 inclus dans Zero Trust Free. |

Les quotas se partagent avec les autres usages du compte. Surveiller les volumes avant d’ajouter des séries d’images. La propagation des [écritures KV](https://developers.cloudflare.com/kv/concepts/how-kv-works/) peut prendre une minute ou davantage. L’application ne requiert ni Cloudflare Images, ni R2, ni service payant d’envoi de courriels.
