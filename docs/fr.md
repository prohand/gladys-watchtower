# Watchtower

Suivez les mises à jour de conteneurs faites par [Watchtower](https://containrrr.dev/watchtower/) et lancez-les depuis Gladys : combien de conteneurs ont été vérifiés, mis à jour ou en échec au dernier passage, des scènes quand un passage se termine ou quand Watchtower ne répond plus, et un bouton « Mettre à jour » sur le tableau de bord.

L'intégration parle à Watchtower uniquement sur votre réseau local, par son API HTTP. Rien ne passe par Internet.

## Préparer Watchtower

Watchtower doit exposer son API HTTP. Ajoutez ces variables au conteneur Watchtower et publiez son port 8080 :

| Variable                             | Valeur                  | Pourquoi                                                                           |
| ------------------------------------ | ----------------------- | ---------------------------------------------------------------------------------- |
| `WATCHTOWER_HTTP_API_METRICS`        | `true`                  | les chiffres lus par Gladys (`/v1/metrics`)                                        |
| `WATCHTOWER_HTTP_API_UPDATE`         | `true`                  | les mises à jour lancées depuis Gladys (`/v1/update`)                              |
| `WATCHTOWER_HTTP_API_TOKEN`          | un long jeton aléatoire | protège l'API : Gladys l'envoie avec chaque requête                                |
| `WATCHTOWER_HTTP_API_PERIODIC_POLLS` | `true`                  | garde les vérifications planifiées : sans elle, l'API de mise à jour les désactive |

Par exemple, le Watchtower qui met à jour Gladys lui-même devient :

```bash
docker run -d \
  --name watchtower \
  --restart=always \
  -p 8080:8080 \
  -e WATCHTOWER_HTTP_API_METRICS=true \
  -e WATCHTOWER_HTTP_API_UPDATE=true \
  -e WATCHTOWER_HTTP_API_PERIODIC_POLLS=true \
  -e WATCHTOWER_HTTP_API_TOKEN=remplacez-par-un-long-jeton-aleatoire \
  -v /var/run/docker.sock:/var/run/docker.sock \
  containrrr/watchtower --cleanup --include-restarting
```

Générez le jeton avec `openssl rand -hex 32`, par exemple. Gardez le port 8080 sur votre réseau local : qui détient le jeton peut lancer des mises à jour.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Watchtower** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **Adresse de Watchtower** : l'adresse de la machine où tourne Watchtower, avec le port, par exemple `http://192.168.1.10:8080`. Utilisez l'adresse réseau de la machine, pas `localhost` : l'intégration tourne dans son propre conteneur.
- **Jeton d'API** : la valeur de `WATCHTOWER_HTTP_API_TOKEN`.
- **Intervalle de rafraîchissement** : fréquence de lecture des chiffres, en secondes (5 minutes par défaut, 1 minute minimum).

Enregistrez, puis cliquez sur **Tester la connexion** : le message indique les conteneurs vérifiés au dernier passage, ou ce qui ne va pas (adresse, jeton, API désactivée). Le bouton **Mettre à jour les conteneurs** lance une mise à jour tout de suite, de tous les conteneurs ou des seules images listées (`nginx, redis`). Il attend Watchtower jusqu'à 100 secondes ; une mise à jour plus longue continue en arrière-plan.

## Appareil

Dans **Découvrir**, ajoutez l'appareil **Watchtower**. Ses fonctionnalités suivent les chiffres de Watchtower, avec historique :

- conteneurs vérifiés, mis à jour et en échec au dernier passage ;
- passages depuis le démarrage de Watchtower, et passages ignorés (un passage était encore en cours).

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **Passage de Watchtower terminé** : Watchtower a fini de vérifier les conteneurs. Filtre sur le résultat (rien à mettre à jour, conteneurs mis à jour, des mises à jour ont échoué). Variables : résultat, conteneurs vérifiés, mis à jour et en échec. Exemple : envoyer un message quand une mise à jour a échoué.
- **Watchtower en ligne / hors ligne** : Watchtower ne répond plus, ou répond de nouveau. Filtre sur l'état. Variables : état et, hors ligne, la raison (`unreachable`, `unauthorized`, `timeout`…).

**Actions de scène**

- **Mettre à jour les conteneurs** : demande à Watchtower de mettre à jour maintenant, tous les conteneurs ou les images listées. Sorties : mise à jour terminée (oui/non : non quand Watchtower travaille encore après 100 secondes), conteneurs vérifiés, mis à jour et en échec. Le passage lancé par une scène ne déclenche pas « Passage terminé » : une scène ne peut pas boucler.
- **Lire l'état de Watchtower** : lit les chiffres maintenant pour les actions suivantes de la scène. Sorties : Watchtower en ligne, conteneurs vérifiés, mis à jour et en échec au dernier passage, passages depuis le démarrage.

**Widget de tableau de bord**

Le widget **Watchtower** affiche les chiffres du dernier passage, la connexion, le résultat du dernier passage, les compteurs de passages, et un bouton **Mettre à jour** (avec confirmation).

## Bon à savoir

- Watchtower ne donne que les chiffres de son **dernier** passage, pas le nom des conteneurs. Quand plusieurs passages ont lieu entre deux lectures, Gladys voit le dernier.
- Quand Watchtower redémarre, ses compteurs repartent de zéro : aucun événement n'est émis pour ça.
- Watchtower fait une mise à jour à la fois : une mise à jour de tous les conteneurs demandée pendant qu'une autre tourne est ignorée par Watchtower.

## Aide

Une question, un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-watchtower/issues).
