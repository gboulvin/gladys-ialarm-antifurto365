# iAlarm (Antifurto365)

Armez, désarmez et surveillez votre centrale d'alarme iAlarm / Antifurto365 depuis Gladys, via votre réseau local.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **iAlarm (Antifurto365)** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et renseignez :

- **Adresse IP de la centrale** : l'adresse locale de la centrale (donnez-lui une IP fixe dans votre routeur) ;
- **Port de la centrale** : 18034 sauf modification ;
- **Intervalle de rafraîchissement** : fréquence de lecture de la centrale (30 s par défaut, 10 s minimum).

Le bouton **Tester la connexion** vérifie l'adresse. La centrale est jointe directement sur votre réseau (ni compte, ni cloud). Ne gardez pas l'application mobile iAlarm ouverte en même temps : la centrale accepte peu de connexions simultanées.

## Utilisation

Ouvrez l'onglet **Découverte** et ajoutez la centrale (identifiée par son adresse MAC). Elle expose trois fonctions :

- **Armée** (interrupteur) : allumé arme la centrale (absent), éteint la désarme ;
- **Mode** : désarmée, armée (absent) ou armée (présent) ;
- **Alarme déclenchée** : actif quand une centrale armée a une zone en alarme.

L'état est lu sur la centrale à chaque intervalle de rafraîchissement et après chaque commande.

## Scènes et tableaux de bord

**Déclencheurs** : _État de l'alarme modifié_ (filtre sur le nouvel état), _Alarme déclenchée_ et _Centrale injoignable_ (après trois lectures échouées).

**Actions** : armer (absent), armer (présent), désarmer, annuler l'alarme, lire l'état. Chacune renvoie l'`status` obtenu.

**Widget** : _Alarme_ affiche l'état (vert désarmée, bleu armée, rouge alarme) avec des boutons pour armer, désarmer et annuler l'alarme.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-ialarm-antifurto365/issues).
