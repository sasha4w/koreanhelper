# Synonymes en contexte : design à valider

## Fonctionnement

- **Où** : exercice « Traduis en coréen » (phrase complète). Les phrases à trous donnent déjà le mot, elles ne changent pas.
- **Choix libre** : dans « Avec : », le mot à synonymes apparaît en français et non en coréen. Sinon la réponse est donnée.
- **3 niveaux** :
  - ✅ naturel : réponse juste, la nuance s'affiche.
  - 🟡 moins naturel : réponse juste, avec « ici on dit plutôt X, parce que… ».
  - ❌ faux ici : réponse fausse, avec l'explication.
- **Exercices de mots seuls** : tous les synonymes restent acceptés. La nuance de chacun s'affiche après la réponse.
- **Progression** : elle reste comptée sur le mot demandé.
- **Contenu** : dans un fichier `src/lib/exercises/synonyms.js`. La base ne change pas.

## Contenu proposé

À relire, idéalement avec un locuteur natif : les jugements de naturel sont les miens.

| Groupe | Nuance | Phrase | ✅ naturel | 🟡 moins naturel | ❌ faux ici |
|---|---|---|---|---|---|
| utiliser | 쓰다 : courant · 사용하다 : un peu plus formel · 이용하다 : profiter d'un service ou d'un lieu | Puis-je utiliser mon téléphone ici ? | 쓰다, 사용하다 | 이용하다 | |
| | | Je prends (utilise) souvent le métro. | 이용하다 | | 쓰다, 사용하다 |
| téléphone | 휴대폰, 핸드폰 : courant (핸드폰 très oral) · 휴대전화 : officiel, écrit | Je veux acheter un téléphone. | 휴대폰, 핸드폰 | 휴대전화 | |
| ensemble | 같이 : oral · 함께 : plus soutenu, chaleureux | J'y vais avec un ami. | 같이 | 함께 | |
| | | (formel) Travaillons ensemble. | 함께, 같이 | | |
| pleuvoir | 비가 오다 : courant · 비가 내리다 : écrit, météo, descriptif | S'il pleut, je lirai à la maison. | 비가 오다 | 비가 내리다 | |
| neiger | 눈이 오다 : courant · 눈이 내리다 : descriptif, poétique | S'il neige, je resterai à la maison. | 눈이 오다 | 눈이 내리다 | |
| aider | 도와주다 : rendre service à quelqu'un · 돕다 : aider en général | Aidez-moi, s'il vous plaît. | 도와주다 | | 돕다 |
| | | J'aide mon ami. | 돕다, 도와주다 | | |
| avis | 후기 : retour après un achat ou une expérience · 리뷰 : avis ou critique, aussi d'une œuvre | J'ai lu les avis avant d'acheter. | 후기, 리뷰 | | |
| | | J'ai écrit une critique de film. | 리뷰 | 후기 | |
| client | 손님 : client accueilli, invité · 고객 : terme commercial formel | Un client est arrivé au restaurant. | 손님 | 고객 | |
| | | La société appelle ses clients. | 고객 | | 손님 |
| être ennuyeux | 재미없다 : pas amusant · 지루하다 : long, on s'ennuie | Ce film est ennuyeux. | 재미없다, 지루하다 | | |
| | | Cette blague n'est pas drôle. | 재미없다 | | 지루하다 |
| perdre du poids | 살이 빠지다 : courant, ça se voit · 몸무게가 줄다 : le chiffre sur la balance | J'ai maigri, ces temps-ci. | 살이 빠지다 | 몸무게가 줄다 | |
| prendre du poids | 살이 찌다 : courant, ça se voit · 몸무게가 늘다 : le chiffre sur la balance | J'ai grossi, ces temps-ci. | 살이 찌다 | 몸무게가 늘다 | |
| prix | 가격 : prix commercial · 값 : mot courant, aussi « valeur » | Quel est le prix de ce produit ? | 가격 | 값 | |
| | | C'est trop cher (le prix est élevé). | 가격, 값 | | |
| réparer | 고치다 : réparer ou corriger · 수리하다 : réparation technique | J'ai réparé l'ordinateur. | 고치다, 수리하다 | | |
| | | J'ai corrigé une mauvaise habitude. | 고치다 | | 수리하다 |
| taille | 사이즈 : taille d'un vêtement · 크기 : dimension d'un objet | Avez-vous une plus grande taille (vêtement) ? | 사이즈 | 크기 | |
| | | La taille de la boîte est bonne. | 크기 | 사이즈 | |
| télécharger | 다운로드하다 : neutre · 다운로드를 받다 : oral, souvent sans 를 devant un objet | J'ai téléchargé une application. | 다운로드하다 | 다운로드를 받다 | |
| vendre | 팔다 : courant · 판매하다 : commercial | J'ai vendu mon vélo à un ami. | 팔다 | 판매하다 | |
| | | (formel) Ce magasin vend des fruits. | 판매하다, 팔다 | | |

Les phrases françaises seront ajustées à l'écriture des modèles si une leçon de grammaire nécessaire manque.
