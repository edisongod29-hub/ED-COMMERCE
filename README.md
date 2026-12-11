# ED-COMMERCE — Le commerce sans frontières

Marketplace multi-vendeurs conçue pour le **Bénin** (marché initial en **FCFA / XOF**) avec extension prévue en Afrique de l'Ouest et à l'international.

## 1. Architecture du projet (Partie 1 & Partie 2)

```text
├── server.ts                         # Serveur Express (port 3000) : /api/payments/*, /api/webhooks/:provider, SEO
├── vite.config.ts                    # Configuration Vite + VitePWA (Manifest & Service Worker Workbox)
├── firebase-applet-config.json       # Configuration Firebase générée
├── firebase-blueprint.json           # Modèle intermédiaire (IR) des collections & schémas
├── firestore.rules                   # Règles de sécurité Firestore durcies (Partie 1 & 2)
├── supabase/migrations/
│   ├── 0001_initial_schema.sql       # Schéma PostgreSQL initial (23 tables)
│   ├── 0002_rls_policies.sql         # Politiques RLS initiales
│   ├── 0003_part2_advanced_modules.sql # Commissions, paiements, webhooks, portefeuille, marketing, V2
│   └── 0004_part2_rls.sql            # Politiques RLS des modules avancés Partie 2
├── docs/
│   ├── PAIEMENTS_BENIN.md            # Étude comparative FedaPay / KKiaPay / CinetPay / COD & webhooks
│   ├── CONFORMITE_BENIN.md           # Cadre APDP, DGI (IFU / e-MECeF), BCEAO & KYC vendeurs
│   ├── ARCHITECTURE_V2_MULTI_VENDEURS.md # Commissions 3 niveaux & panier multi-vendeurs V2
│   └── DEPLOYMENT.md                 # Runbook production, HTTPS, sauvegardes & supervision
└── src/
    ├── config/marketplace.ts         # Constantes Bénin, villes, statuts, commissions XOF
    ├── types/marketplace.ts          # Interfaces TypeScript métiers (Partie 1 & 2)
    ├── validations/marketplace.ts    # Schémas Zod (commandes, KYC, règles, zones, coupons)
    ├── utils/                        # format.ts (XOF, arrondis) & whatsapp.ts (wa.me Bénin)
    ├── lib/                          # firebase.ts, firestore-error.ts, webhookCrypto.ts (HMAC-SHA256)
    ├── services/
    │   ├── authService.ts            # Profils, isolation PII, rôles multiples
    │   ├── catalogService.ts         # Catalogue, catégories, marques, avis vérifiés & réponses
    │   ├── cartOrderService.ts       # Commandes transactionnelles, coupons & splitCartByVendor V2
    │   ├── commissionService.ts      # Résolution 3 niveaux (boutique > catégorie > global) & remboursements
    │   ├── paymentProvider.ts        # Architecture PaymentProvider (FedaPay, KKiaPay, CinetPay, COD, Simulation)
    │   ├── walletService.ts          # Registre comptable interne vendeur (non bancaire)
    │   ├── marketingService.ts       # Coupons promo, bannières & campagnes sponsorisées
    │   ├── messagingService.ts       # Messagerie interne Client <-> Vendeur <-> Support
    │   ├── documentService.ts        # Reçus HTML/PDF imprimables & exports CSV financiers
    │   └── workspaceService.ts       # Opérations Client, Vendeur, Admin, Support & Livreur
    ├── components/                   # Header, Footer, ProductCard, CartDrawer, CompareModal, PWA, Messagerie
    └── pages/                        # Site public & espaces Client, Vendeur, Admin, Support & Livreur
```

## 2. Fonctionnalités clés Partie 2

- **Commissions à 3 niveaux & historique immuable** : Priorité `Boutique > Catégorie > Générale`, calcul sur les articles nets de remise hors livraison, arrondi entier XOF et ajustement proportionnel lors des remboursements.
- **Paiements Bénin & Webhooks HMAC** : Abstraction `IPaymentProviderAdapter` avec vérification serveur (`/api/payments/verify`), webhooks signés HMAC-SHA256 et idempotents (`/api/webhooks/:provider`), et *Mode Simulation Test* explicitement signalé.
- **Livraison organisée par le vendeur** : Zones, tarifs XOF, délais, livreurs/partenaires et modalités de remise centralisés pour l'acheteur.
- **Portefeuille & finances vendeur** : Registre comptable interne (*en attente, disponible, bloqué, retiré, ventes, commissions, remboursements*) + reçus commerciaux imprimables et exports CSV.
- **Cockpit Administration & Opérations** : 11 onglets admin (utilisateurs/rôles, KYC, modération catalogue/avis, commandes/remboursements, commissions, référentiels, marketing, paramètres, audit), support et file de livraison enrichie.
- **SEO, PWA & WhatsApp Bénin** : Manifeste installable (`vite-plugin-pwa`), mode hors ligne, `robots.txt` / `sitemap.xml`, JSON-LD `OnlineStore` et partage/contact WhatsApp `+229`.

## 3. Installation et vérifications

```bash
npm install
npm run dev                  # Démarre Express + Vite sur le port 3000
npm run lint                 # Vérification TypeScript (tsc --noEmit)
npm test                     # Tests unitaires, intégration Express & invariants
npx eslint firestore.rules   # Audit statique des règles Firestore
npm run build                # Build de production Vite + PWA
npm start                    # Lancement production Node (NODE_ENV=production)
```
