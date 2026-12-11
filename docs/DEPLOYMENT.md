# Guide de Déploiement, Sauvegarde & Exploitation — ED-COMMERCE

## 1. Variables d’environnement requises en production (`.env` / Secrets Cloud)

Ne jamais stocker de secret dans les variables préfixées `VITE_*`.

| Variable | Portée | Description |
|---|---|---|
| `PORT` | Serveur | Port d’écoute Express (défaut `3000`) |
| `NODE_ENV` | Serveur | `production` pour servir le bundle `dist/` |
| `APP_URL` | Serveur | URL HTTPS canonique (ex. `https://ed-commerce.bj`) utilisée dans `robots.txt` et `sitemap.xml` |
| `PAYMENT_WEBHOOK_SECRET` | Serveur | Clé secrète HMAC-SHA256 dédiée à la vérification des webhooks et signatures paiement |
| `FEDAPAY_SECRET_KEY` | Serveur | Clé API secrète FedaPay (optionnelle en dev, active le mode Live) |
| `FEDAPAY_ENV` | Serveur | `sandbox` ou `live` |
| `KKIAPAY_PRIVATE_KEY` / `KKIAPAY_SECRET` | Serveur | Identifiants privés KKiaPay |
| `CINETPAY_API_KEY` / `CINETPAY_SITE_ID` | Serveur | Identifiants CinetPay |
| `WHATSAPP_CLOUD_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | Serveur | Optionnel — notifications automatisées WhatsApp Cloud API |

---

## 2. Séquence de déploiement

1. **Vérifications préalables** :
   ```bash
   npm install
   npm run lint                 # Vérification TypeScript stricte
   npm test                     # Tests unitaires, intégration Express & règles
   npx eslint firestore.rules   # Audit statique des règles de sécurité Firestore
   npm run build                # Génération bundle Vite + PWA Service Worker dans dist/
   ```
2. **Base de données & Règles** :
   - Déployer les règles Firestore (`firestore.rules`) et vérifier la configuration dans `firebase-applet-config.json`.
   - Pour l’environnement PostgreSQL/Supabase miroir, appliquer les migrations dans l’ordre :
     1. `supabase/migrations/0001_initial_schema.sql`
     2. `supabase/migrations/0002_rls_policies.sql`
     3. `supabase/migrations/0003_part2_advanced_modules.sql`
     4. `supabase/migrations/0004_part2_rls.sql`
3. **Démarrage serveur Node.js** :
   ```bash
   npm start                    # Exécute NODE_ENV=production tsx server.ts
   ```
4. **HTTPS, Domaine & En-têtes** :
   - Placer le serveur derrière un reverse-proxy TLS (Cloud Run, Nginx ou Cloudflare) avec redirection HTTP -> HTTPS obligatoire (indispensable pour les Service Workers PWA et les webhooks FedaPay/KKiaPay/CinetPay).
   - Vérifier que `app.set('trust proxy', 1)` reste actif pour préserver l’IP client dans le rate-limiter.

---

## 3. Sauvegardes, Restauration & Supervision

- **Sauvegardes Firestore / PostgreSQL** :
  - Planifier un export quotidien automatique Firestore vers un bucket dédié (`gcloud firestore export`) avec rétention 30 jours, plus export mensuel des collections financières (`orders`, `payment_transactions`, `wallet_ledger`, `commission_rules`, `audit_logs`).
  - Tester trimestriellement la restauration sur un projet de pré-production avant toute mise à jour de schéma majeure.
- **Journalisation & Alerting** :
  - Superviser `/api/health` (intervalle 60 s) et les codes HTTP `401` / `5xx` sur `/api/webhooks/*` et `/api/payments/*`.
  - Conserver les traces d’audit administrateur dans `audit_logs` et les preuves de webhooks dans `payment_webhook_events` pour le rapprochement comptable XOF.
