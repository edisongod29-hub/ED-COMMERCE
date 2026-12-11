# Conformité réglementaire & Cadre juridique — ED-COMMERCE (République du Bénin)

Ce document recense les exigences techniques et juridiques mises en place pour opérer **ED-COMMERCE** au Bénin et prépare les points devant être validés par un conseil juridique et fiscal béninois avant l’ouverture commerciale grand public.

---

## 1. Protection des données personnelles (Code du Numérique & APDP)

- **Référentiel** : Loi n° 2017-20 portant Code du Numérique en République du Bénin (Livre V — Protection des données à caractère personnel) et recommandations de l’**APDP** (*Autorité de Protection des Données à Caractère Personnel*).
- **Mesures implémentées dans le code** :
  - Isolation stricte des données personnelles (PII : e-mail, téléphone, adresses) dans `profiles/{uid}/private/info`, inaccessible publiquement (`firestore.rules`).
  - Minimisation des champs collectés dans les profils publics (nom d’affichage, ville, rôle).
  - Politique de confidentialité et préférences de notifications accessibles depuis l’espace client (`CustomerWorkspace`).
  - Journal d’audit des actions sensibles (`audit_logs`) réservé aux administrateurs.
- **Action requise avant mise en production** :
  - *À valider avec un juriste béninois* : dépôt du dossier de déclaration / autorisation de traitement auprès de l’APDP (Bénin), mention du DPO / contact vie privée officiel, et durée légale de conservation des journaux et factures (généralement 5 à 10 ans selon la nature comptable).

---

## 2. Fiscalité béninoise (DGI — IFU & facturation normalisée e-MECeF)

- **Référentiel** : Code Général des Impôts du Bénin — **DGI** (*Direction Générale des Impôts*), identifiant **IFU** (*Identifiant Fiscal Unique*) et système de facturation normalisée **e-MECeF**.
- **Mesures implémentées dans le code** :
  - Collecte du numéro **IFU** et des références **RCCM / CNI** lors de l’onboarding KYC vendeur (`sellerOnboardingSchema`).
  - Génération de **reçus commerciaux imprimables HTML/PDF** (`src/services/documentService.ts`) incluant le détail des articles, remises, frais de livraison, taux/montant de commission et identifiants commande.
  - Mention de transparence explicite sur chaque reçu : **« Document commercial interne — ne remplace pas une facture normalisée DGI e-MECeF »**.
- **Action requise avant mise en production** :
  - *À valider avec un expert-comptable béninois* : raccordement officiel à l’API **e-MECeF / SFE** de la DGI pour l’émission de factures normalisées sur les commissions perçues par ED-COMMERCE, et vérification du régime fiscal applicable aux vendeurs particuliers vs vendeurs immatriculés (IFU obligatoire au-delà du seuil réglementaire).

---

## 3. Paiements, Mobile Money & Règles BCEAO

- **Référentiel** : Réglementation **BCEAO / UEMOA** relative aux services de paiement et à la monnaie électronique.
- **Mesures implémentées dans le code** :
  - Encaissement en ligne délégué exclusivement à des agrégateurs agréés au Bénin (**FedaPay**, **KKiaPay**, **CinetPay**) via `IPaymentProviderAdapter` — ED-COMMERCE ne collecte ni ne stocke aucun numéro de carte bancaire ni code PIN Mobile Money.
  - Le module **Portefeuille Vendeur** (`walletService.ts`) est strictement un **registre comptable interne de suivi** (*en attente, disponible, bloqué, retiré, ventes, commissions, remboursements*) et affiche l’avertissement légal : **« Registre comptable interne uniquement — ne constitue pas un compte bancaire ni un séquestre agréé BCEAO »**.
- **Action requise avant mise en production** :
  - *À valider avec un juriste bancaire UEMOA* : signature des contrats marchands / sous-marchands (split payment ou reversement par l’agrégateur agréé) afin que les flux de fonds transitent exclusivement via des établissements habilités BCEAO.

---

## 4. Commerce électronique, KYC vendeurs & Livraison

- **Vérification vendeur (KYC)** : Aucune boutique ne peut publier de produits avant approbation administrative (`verificationStatus === 'approved'` vérifié à la fois dans `firestore.rules` et lors de la transaction de commande).
- **Transparence commerciale** :
  - Les produits sponsorisés affichent systématiquement le badge **« Contenu sponsorisé »** (`ProductCard.tsx`).
  - La livraison étant organisée par le vendeur (`SellerWorkspace`), ses zones, tarifs, délais et modalités de remise sont affichés avant la validation de commande (`CartDrawer` & `ProductDetailPage`).
- **Droit de rétractation & litiges** : Parcours complet de réclamation (`payment`, `delivery`, `product`, `seller`, `refund`, `account`), politique de retour dédiée (`InstitutionalPages`), et traçabilité des remboursements.
