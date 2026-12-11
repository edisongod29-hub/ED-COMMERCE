# Étude comparative & Architecture Paiements — ED-COMMERCE (Bénin)

## 1. Analyse comparative des solutions compatibles au Bénin

| Critère | FedaPay | KKiaPay | CinetPay | Paiement à la livraison (COD) |
|---|---|---|---|---|
| **Disponibilité au Bénin** | Native (siège & forte implantation au Bénin) | Native (très répandu au Bénin & UEMOA) | Régionale UEMOA / Bénin (couverture multi-pays) | Universelle sur l’ensemble des zones livrées |
| **Mobile Money** | MTN MoMo, Moov Money, Celtiis Cash | MTN MoMo, Moov Money, Celtiis Cash | MTN MoMo, Moov Money, Wave, Orange/autres selon pays | Espèces ou Mobile Money face au livreur |
| **Cartes bancaires** | Visa / Mastercard (selon activation compte) | Visa / Mastercard (selon profil marchand) | Visa / Mastercard (selon activation) | Non applicable (ou TPE vendeur si annoncé) |
| **Frais indicatifs** | ~1,8 % à 2,9 % selon canal et volume (à contractualiser) | ~1,9 % à 3 % selon canal (à contractualiser) | ~2 % à 3,5 % selon pays/canal (à contractualiser) | 0 % passerelle en ligne (coût opérationnel livreur) |
| **Délais de reversement** | J+1 à J+3 ouvrés vers compte bancaire / MoMo pro | J+1 à J+3 ouvrés selon contrat | Hebdomadaire ou J+2/J+5 selon palier KYC | Immédiat au livreur puis rapprochement vendeur |
| **Documentation technique** | REST API + SDK JS/Node + webhooks signés | Widget + SDK Node + endpoint `/api/v1/transactions/status` | API Checkout v2 + notifications IPN POST | Flux interne de statut commande/livraison |
| **Webhooks & Sécurité** | Webhooks HTTPS avec signature HMAC | Vérification serveur obligatoire via clé privée | Notification IPN + vérification signature / double check | Confirmation manuelle livreur/vendeur |
| **Conditions d’utilisation** | RCCM / IFU / pièce dirigeant requis | KYC entreprise béninoise ou auto-entrepreneur | Dossier KYC complet UEMOA | Règles internes de confiance vendeur/acheteur |

> **Décision d’architecture** : Aucun prestataire unique n’est figé dans le code métier. ED-COMMERCE repose sur l’abstraction `IPaymentProviderAdapter` (`src/services/paymentProvider.ts`) et des routes backend dédiées (`server.ts`) permettant d’activer ou basculer entre **FedaPay**, **KKiaPay**, **CinetPay** et le **Paiement à la livraison (COD)** sans modifier le moteur de commande.

---

## 2. Règles de sécurité & flux serveur implémentés

1. **Aucune confiance dans la redirection navigateur** :
   - Une redirection `success` côté navigateur n’est jamais considérée comme une preuve de paiement.
   - Toute confirmation passe par `/api/payments/verify` (avec vérification HMAC-SHA256) ou par webhook serveur `/api/webhooks/:provider`.
2. **Vérification cryptographique des webhooks (`src/lib/webhookCrypto.ts`)** :
   - Vérification en temps constant (`crypto.timingSafeEqual`) sur le corps brut de requête (`rawBody`) avec le secret serveur (`PAYMENT_WEBHOOK_SECRET`).
   - Support des en-têtes `x-webhook-signature`, `x-fedapay-signature`, `x-kkiapay-signature` et `x-cinetpay-signature` (`hex` brut, `sha256=<hex>`, ou `v1=<hex>`).
3. **Idempotence & journalisation** :
   - Chaque événement webhook est dédupliqué via `IdempotencyStore` (clé `x-idempotency-key` ou `${provider}:${eventId || transactionRef}`) afin qu’une relance prestataire ne crédite jamais deux fois une transaction.
   - Les transactions sont enregistrées dans `payment_transactions` (Firestore) et `payment_transactions` + `payment_webhook_events` (PostgreSQL).
4. **Gestion explicite des échecs & remboursements** :
   - Le flux de test inclut un bouton explicite de simulation d’échec (`simulateOutcome: 'failed'`) créant une transaction `failed` sans marquer la commande payée.
   - Les administrateurs et agents support peuvent déclencher un remboursement partiel ou total enregistrant l’ajustement proportionnel de commission et le débit comptable vendeur.
5. **Mode Simulation Test** :
   - Tant que les clés secrètes réelles (`FEDAPAY_SECRET_KEY`, `KKIAPAY_PRIVATE_KEY`, `CINETPAY_API_KEY`) ne sont pas configurées côté serveur, l’interface affiche explicitement la mention **« MODE SIMULATION TEST : aucun prélèvement réel »**.
