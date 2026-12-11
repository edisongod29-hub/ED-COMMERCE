# Architecture Commissions, Paiements & Évolution V2 Multi-Vendeurs

## 1. Système de commissions à 3 niveaux (`src/services/commissionService.ts`)

### Priorité d’application stricte
Lors de chaque commande transactionnelle (`placeTransactionalOrder`), le serveur/service évalue les règles actives (`isActive === true`) dans l’ordre suivant :
1. **Règle personnalisée du vendeur / boutique** (`scope === 'store'` et `targetId === storeId`)
2. **Règle de catégorie** (`scope === 'category'` et `targetId` présent dans les catégories de la commande)
3. **Règle générale plateforme** (`scope === 'global'`), sinon repli sur `store.commissionRate` puis `system_settings.defaultCommissionRate`.

### Règles de calcul XOF, remises, livraison & remboursements
- **Hors frais de livraison** : Par défaut, la commission porte uniquement sur le montant net des produits (`baseProduits = Math.max(0, subtotalXof - discountXof)`). Les frais de livraison (`deliveryFeeXof`) reviennent intégralement à l’organisation de livraison vendeur.
- **Traitement des codes promo** : La remise (`discountXof`) est déduite avant calcul de la commission afin que le vendeur ne paie pas de commission sur un rabais accordé.
- **Arrondi entier XOF** : Le FCFA n’ayant pas de centimes d’usage courant, la commission est arrondie à l’entier le plus proche (`Math.round(baseProduits * commissionRate)`), et le net vendeur est calculé par différence exacte (`sellerNetXof = baseProduits - commissionXof`) garantissant `commissionXof + sellerNetXof === baseProduits` sans perte d’arrondi.
- **Immutabilité historique** : Chaque document `Order` conserve `commissionRate`, `commissionScope`, `commissionRuleLabel`, `commissionXof` et `sellerNetXof`. Toute modification future d’une règle ne recalcule jamais les commandes passées.
- **Remboursements (`computeRefundCommissionAdjustment`)** : Un remboursement partiel ou total reverse proportionnellement la commission historique (`Math.round(refundProductsXof * order.commissionRate)`) et débite le reliquat sur le registre comptable vendeur.

---

## 2. Préparation V2 — Panier Multi-Vendeurs & Commandes Groupées

En V1, le panier actif applique une règle mono-vendeur (`SingleVendorCartConflictError`) pour garantir des frais de livraison transparents par boutique. L’architecture V2 est déjà préparée à trois niveaux :

1. **Modèle de données (`src/types/marketplace.ts`)** :
   - `ParentOrderGroup` (`id`, `groupNumber`, `buyerUid`, `totalItemsXof`, `totalDeliveryXof`, `totalDiscountXof`, `grandTotalXof`, `subOrderIds`, `paymentProvider`, `paymentStatus`).
   - Champ optionnel `parentGroupId` sur chaque `Order`.
2. **Schéma SQL relationnel (`supabase/migrations/0003_part2_advanced_modules.sql`)** :
   - Table `parent_order_groups` et colonne `orders.parent_group_id REFERENCES parent_order_groups(id)` avec politiques RLS associées (`0004_part2_rls.sql`).
3. **Fonctions pures testées (`src/services/cartOrderService.ts`)** :
   - `splitCartByVendor(items)` : découpe un panier multi-boutiques en sous-paniers indépendants par `storeId` avec sous-total par vendeur.
   - `buildParentOrderGroupSummary({ buyerUid, subOrders, paymentProvider })` : agrège les sous-commandes (articles, frais de livraison propres à chaque boutique, remises, total global) en un groupe de paiement unique.

### Parcours d’activation V2 recommandé
- Autoriser l’ajout multi-boutiques dans `CartContext` en supprimant la levée de `SingleVendorCartConflictError`.
- Au checkout, afficher une section par boutique (zone de livraison, délai vendeur et frais par sous-commande) via `splitCartByVendor`.
- Générer un `ParentOrderGroup` unique pour l’initiation du paiement Mobile Money / Carte, puis ventiler la confirmation serveur vers chaque sous-commande `Order`.
