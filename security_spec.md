# Spécification de Sécurité — ED-COMMERCE (Phase 0 : Payload-First Security TDD)

## 1. Invariants Fondamentaux de Données
1. **Isolation PII** : Les adresses e-mail, numéros de téléphone et villes privées d'un utilisateur ne sont jamais exposés dans `/profiles/{userId}` (publics), mais isolés dans `/profiles/{userId}/private/info` et accessibles uniquement au propriétaire ou à l'administrateur.
2. **Approbation Vendeur Obligatoire** : Un vendeur ne peut publier un produit (`status == 'published'`) que si sa boutique (`/stores/{storeId}`) possède `verificationStatus == 'approved'` et `isActive == true`. Les vendeurs en attente peuvent uniquement enregistrer des brouillons (`status == 'draft'`).
3. **Anti-Escalade de Privilèges (RBAC)** : Aucun utilisateur ne peut s'auto-attribuer le rôle `ADMIN`, `SUPER_ADMIN`, `SUPPORT_AGENT`, ou `DELIVERY_AGENT` via `/profiles`, `/user_roles` ou `/admins`. L'administrateur initial est vérifié via email vérifié (`edisongod29@gmail.com`) ou document `/admins/{uid}`.
4. **Intégrité des Commandes et Prix** : Les totaux de commande (`subtotalXof`, `deliveryFeeXof`, `commissionXof`, `sellerNetXof`, `totalXof`) doivent être positifs, cohérents mathématiquement (`totalXof == subtotalXof + deliveryFeeXof`, `commissionXof + sellerNetXof == subtotalXof`), et correspondre à une boutique existante.
5. **Verrouillage des États Terminaux** : Une commande ayant atteint l'état terminal `delivered`, `cancelled` ou `refunded` ne peut plus être modifiée par le client ou le livreur (seul un administrateur peut corriger un état exceptionnel).
6. **Immutabilité des Champs de Création** : Les identifiants propriétaires (`ownerUid`, `buyerUid`, `userId`, `authorUid`) et horodatages `createdAt` ne peuvent jamais être modifiés après création, et `createdAt`/`updatedAt` doivent correspondre à `request.time`.
7. **Requêtes Sécurisées (`allow list`)** : Toute opération `list` sur des collections privées (`addresses`, `orders`, `favorites`, `notifications`, `support_tickets`, `seller_documents`) évalue explicitement `resource.data` côté serveur.

## 2. Les 12 Charges Utiles Malveillantes ("Dirty Dozen")
1. **Shadow Update sur Profil** : Envoi de `{ displayName: "Hack", role: "ADMIN", isAdmin: true }` sur `/profiles/{uid}` -> **BLOQUÉ** (`hasOnly` + absence de champs RBAC).
2. **Usurpation d'Identité Vendeur** : Création d'un produit sur `/products/{id}` avec `ownerUid: "autre_uid"` -> **BLOQUÉ** (`ownerUid == request.auth.uid` et vérification propriétaire de boutique).
3. **Publication sans Approbation Admin** : Vendeur en attente créant un produit avec `status: "published"` -> **BLOQUÉ** (`get(.../stores/$(storeId)).data.verificationStatus == 'approved'`).
4. **Auto-Approbation Boutique** : Vendeur mettant à jour `/stores/{storeId}` avec `verificationStatus: "approved"` -> **BLOQUÉ** (seul `isAdmin()` peut modifier `verificationStatus` et `commissionRate`).
5. **Injection d'ID Géant (Denial of Wallet)** : Écriture d'un document avec un ID de 1500 caractères ou `../escape` -> **BLOQUÉ** (`isValidId()` regex + `size() <= 128`).
6. **Lecture PII Transverse** : Utilisateur A lisant `/profiles/{userB}/private/info` -> **BLOQUÉ** (`isOwner(userId) || isAdmin()`).
7. **Liste Globale Commandes** : Utilisateur non-admin exécutant `list` sur `/orders` sans filtre sur `buyerUid` ou `storeOwnerUid` -> **BLOQUÉ** (`resource.data.buyerUid == request.auth.uid || resource.data.storeOwnerUid == request.auth.uid || isAdmin() || isDeliveryAgent()`).
8. **Manipulation de Commission** : Client créant une commande avec `commissionRate: 0, commissionXof: 0, sellerNetXof: 50000, totalXof: 100` -> **BLOQUÉ** (contrôle arithmétique et bornes sur `commissionRate`, `totalXof == subtotalXof + deliveryFeeXof`).
9. **Modification d'une Commande Livrée** : Client tentant de passer une commande `delivered` à `cancelled` -> **BLOQUÉ** (verrouillage état terminal).
10. **Falsification d'Horodatage** : Envoi de `createdAt: "2020-01-01"` au lieu du `serverTimestamp()` (`request.time`) -> **BLOQUÉ** (`incoming().createdAt == request.time`).
11. **Tableau Non Borné sur Panier** : Envoi de 500 articles dans `/carts/{uid}` -> **BLOQUÉ** (`items.size() <= 30`).
12. **E-mail Admin Non Vérifié** : Requête utilisant un jeton avec email admin mais `email_verified: false` -> **BLOQUÉ** (`request.auth.token.email_verified == true`).
