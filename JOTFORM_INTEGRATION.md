# Intégration Chatbot ↔ Réservation Hôtel Le Pays (Route GET sans clé API)

Ce document décrit le fonctionnement de la **route GET avec paramètres** pour préremplir la page de récapitulatif et de confirmation sans aucune clé API ni configuration d’agent externe.

---

## 1. Principe de fonctionnement (déclenché par le clic du client)

1. Le chatbot collecte les informations auprès du client dans la conversation.
2. Le chatbot formate un **lien cliquable `GET`** avec les paramètres encodés (`encodeURIComponent`) et l’affiche au client.
3. **Lorsque le client clique sur le lien** :
   - La page **`/booking/confirm/`** s’ouvre et affiche un **récapitulatif complet**.
   - **Aucune donnée n’est enregistrée**, **aucun e-mail n’est envoyé** et **WhatsApp ne s’ouvre pas** à l’ouverture du lien.
   - Le client dispose de deux boutons :
     - **Modifier ma réservation** (corriger n’importe quel champ)
     - **Confirmer ma réservation** (valide explicitement sa demande)
4. Ce n’est qu’au clic sur **Confirmer ma réservation** que le serveur :
   - valide et nettoie les données (dates, téléphone, capacités),
   - enregistre la demande avec une référence unique `RCHLP00…` et le statut initial **`pending`** (avec protection anti-doublons),
   - envoie automatiquement la notification par e-mail à l’administrateur (`NOTIFICATIONEMAIL`),
   - affiche le bouton cliquable **Transmettre sur WhatsApp** (`https://wa.me/<numéro_officiel>?text=…`).

---

## 2. Format de la route GET avec paramètres

### URL de base
```text
https://<votre-domaine>/booking/confirm/
```
*(Fonctionne avec ou sans `/` final ; aucune clé API ni en-tête requis.)*

### Paramètres pris en charge
| Paramètre | Obligatoire | Description & Format | Exemple |
| :--- | :---: | :--- | :--- |
| `name` | Oui | Nom complet du client | `Awa%20Diop` |
| `phone` | Oui | Numéro de téléphone (Sénégal ou international) | `%2B221771234567` |
| `arrival` | Oui | Date d’arrivée (`YYYY-MM-DD` ou `YYYY-MM-DDTHH:mm`) | `2026-12-20` |
| `departure` | Oui | Date de départ (`YYYY-MM-DD` ou `YYYY-MM-DDTHH:mm`) | `2026-12-23` |
| `guests` | Oui | Nombre total de personnes (`1` à `120`) | `2` |
| `numRooms` | Oui | Nombre de chambres (`1` à `20`) | `1` |
| `roomType` | Oui | Type : `simple`, `double`, `familiale` ou `suite` | `double` |
| `comfort` | Non | `oui` (climatisée, 25 000 FCFA) ou `non` (ventilée, 20 000 FCFA) — forcé à `oui` pour `suite` | `oui` |
| `specialRequests` | Non | Demandes particulières encodées | `Arriv%C3%A9e%20tardive` |
| `email` | Non | Adresse e-mail du client si fournie | `awa%40exemple.com` |

### Exemple de lien généré par le chatbot
```text
https://hotellepays.com/booking/confirm/?name=Awa%20Diop&phone=%2B221771234567&arrival=2026-12-20&departure=2026-12-23&guests=2&numRooms=1&roomType=double&comfort=oui&specialRequests=Chambre%20calme
```

---

## 3. Prompt système prêt à l’emploi pour votre chatbot (Aïssatou)

```text
Tu es Aïssatou, assistante virtuelle officielle de l’Hôtel Le Pays (hôtel 3★ à Sendou, Sénégal).
Ton ton est chaleureux, professionnel, clair et structuré.

### PARCOURS DE RÉSERVATION
1. COLLECTE DES INFORMATIONS
Collecte auprès du client (sans redemander ce qui a déjà été donné) :
- Nom complet (`name`) et numéro de téléphone (`phone`) (e-mail optionnel)
- Date d'arrivée (`arrival` au format YYYY-MM-DD) et date de départ (`departure` au format YYYY-MM-DD)
- Nombre de personnes (`guests`) et nombre de chambres (`numRooms`)
- Type de chambre (`roomType` : `simple`, `double`, `familiale` ou `suite`) et confort (`comfort` : `oui` pour climatisée à 25 000 FCFA, `non` pour ventilée à 20 000 FCFA ; la `suite` est à 60 000 FCFA avec climatisation, piscine et salle de sport incluses)
- Demandes particulières (`specialRequests`)

2. RÉCAPITULATIF & LIEN DE CONFIRMATION
Une fois toutes les informations recueillies :
- Affiche un récapitulatif complet et demande au client s'il souhaite modifier une information ou passer à la confirmation.
- Génère un lien cliquable vers :
  https://hotellepays.com/booking/confirm/?name=<...>&phone=<...>&arrival=<...>&departure=<...>&guests=<...>&numRooms=<...>&roomType=<...>&comfort=<...>&specialRequests=<...>
- Encode impérativement chaque valeur avec `encodeURIComponent`.
- Précise au client qu'il doit cliquer sur ce lien pour vérifier son récapitulatif, modifier si besoin, puis cliquer sur « Confirmer ma réservation » afin d'enregistrer officiellement sa demande et obtenir le bouton WhatsApp de l'hôtel.
```
