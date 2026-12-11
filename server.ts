import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  computeHmacSha256Hex,
  IdempotencyStore,
  verifyHmacSha256Signature,
} from './src/lib/webhookCrypto.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const WEBHOOK_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET || 'edcommerce_dev_simulation_secret_key_benin';

const idempotencyStore = new IdempotencyStore(2000);
const rateWindow = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string, maxRequests = 120, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateWindow.get(ip);
  if (!entry || now > entry.resetAt) {
    rateWindow.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  // Basic API rate limiting
  app.use('/api', (req, res, next) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Trop de requêtes. Veuillez patienter une minute.' });
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'ED-COMMERCE API',
      currency: 'XOF',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/payments/providers', (_req, res) => {
    const hasFedaPay = Boolean(process.env.FEDAPAY_SECRET_KEY);
    const hasKKiaPay = Boolean(process.env.KKIAPAY_PRIVATE_KEY && process.env.KKIAPAY_SECRET);
    const hasCinetPay = Boolean(process.env.CINETPAY_API_KEY && process.env.CINETPAY_SITE_ID);

    res.json({
      providers: [
        {
          code: 'cod',
          name: 'Paiement à la livraison (Bénin)',
          configuredLive: true,
          simulationMode: false,
          supportedMethods: ['cash_on_delivery', 'mobile_money_on_delivery'],
        },
        {
          code: 'fedapay',
          name: 'FedaPay Bénin',
          configuredLive: hasFedaPay,
          simulationMode: !hasFedaPay,
          supportedMethods: ['online_mobile_money', 'online_card'],
        },
        {
          code: 'kkiapay',
          name: 'KKiaPay',
          configuredLive: hasKKiaPay,
          simulationMode: !hasKKiaPay,
          supportedMethods: ['online_mobile_money', 'online_card'],
        },
        {
          code: 'cinetpay',
          name: 'CinetPay UEMOA',
          configuredLive: hasCinetPay,
          simulationMode: !hasCinetPay,
          supportedMethods: ['online_mobile_money', 'online_card'],
        },
        {
          code: 'dev_simulation',
          name: 'Mode Simulation Test (Développement)',
          configuredLive: false,
          simulationMode: true,
          supportedMethods: ['online_mobile_money', 'online_card'],
        },
      ],
    });
  });

  app.get('/api/system/integrations-status', (req, res) => {
    const origin =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL.replace(/\/$/, '')
        : `${req.protocol}://${req.get('host') || 'localhost:3000'}`;

    const webhookSecretCustom =
      Boolean(process.env.PAYMENT_WEBHOOK_SECRET) &&
      process.env.PAYMENT_WEBHOOK_SECRET !== 'CHANGE_ME_STRONG_HMAC_SECRET' &&
      process.env.PAYMENT_WEBHOOK_SECRET !== 'edcommerce_dev_simulation_secret_key_benin';

    res.json({
      webhookSecretConfigured: webhookSecretCustom,
      appUrlConfigured: Boolean(process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'),
      integrations: [
        {
          id: 'fedapay',
          label: 'FedaPay Bénin',
          category: 'Paiement en ligne',
          configured: Boolean(process.env.FEDAPAY_SECRET_KEY),
          environment: process.env.FEDAPAY_ENV || 'sandbox',
          webhookUrl: `${origin}/api/webhooks/fedapay`,
          requiredEnvVars: [
            { name: 'FEDAPAY_PUBLIC_KEY', set: Boolean(process.env.FEDAPAY_PUBLIC_KEY), required: false },
            { name: 'FEDAPAY_SECRET_KEY', set: Boolean(process.env.FEDAPAY_SECRET_KEY), required: true },
            { name: 'FEDAPAY_WEBHOOK_SECRET', set: Boolean(process.env.FEDAPAY_WEBHOOK_SECRET), required: false },
            { name: 'FEDAPAY_ENV', set: Boolean(process.env.FEDAPAY_ENV), required: false },
          ],
        },
        {
          id: 'kkiapay',
          label: 'KKiaPay Bénin',
          category: 'Paiement en ligne',
          configured: Boolean(process.env.KKIAPAY_PRIVATE_KEY && process.env.KKIAPAY_SECRET),
          environment: process.env.KKIAPAY_SANDBOX === 'false' ? 'live' : 'sandbox',
          webhookUrl: `${origin}/api/webhooks/kkiapay`,
          requiredEnvVars: [
            { name: 'KKIAPAY_PUBLIC_KEY', set: Boolean(process.env.KKIAPAY_PUBLIC_KEY), required: true },
            { name: 'KKIAPAY_PRIVATE_KEY', set: Boolean(process.env.KKIAPAY_PRIVATE_KEY), required: true },
            { name: 'KKIAPAY_SECRET', set: Boolean(process.env.KKIAPAY_SECRET), required: true },
            { name: 'KKIAPAY_SANDBOX', set: Boolean(process.env.KKIAPAY_SANDBOX), required: false },
          ],
        },
        {
          id: 'cinetpay',
          label: 'CinetPay UEMOA',
          category: 'Paiement en ligne',
          configured: Boolean(process.env.CINETPAY_API_KEY && process.env.CINETPAY_SITE_ID),
          environment: 'production',
          webhookUrl: `${origin}/api/webhooks/cinetpay`,
          requiredEnvVars: [
            { name: 'CINETPAY_API_KEY', set: Boolean(process.env.CINETPAY_API_KEY), required: true },
            { name: 'CINETPAY_SITE_ID', set: Boolean(process.env.CINETPAY_SITE_ID), required: true },
            { name: 'CINETPAY_SECRET_KEY', set: Boolean(process.env.CINETPAY_SECRET_KEY), required: false },
          ],
        },
        {
          id: 'webhooks_security',
          label: 'Sécurité Webhooks & Domaine',
          category: 'Infrastructure',
          configured: webhookSecretCustom,
          environment: process.env.NODE_ENV || 'development',
          webhookUrl: `${origin}/api/webhooks/<provider>`,
          requiredEnvVars: [
            { name: 'PAYMENT_WEBHOOK_SECRET', set: webhookSecretCustom, required: true },
            {
              name: 'APP_URL',
              set: Boolean(process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'),
              required: true,
            },
          ],
        },
        {
          id: 'whatsapp_cloud',
          label: 'WhatsApp Business Cloud API (Optionnel)',
          category: 'Messagerie automatisée',
          configured: Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
          environment: 'cloud_api',
          webhookUrl: '',
          requiredEnvVars: [
            { name: 'WHATSAPP_CLOUD_TOKEN', set: Boolean(process.env.WHATSAPP_CLOUD_TOKEN), required: false },
            { name: 'WHATSAPP_PHONE_NUMBER_ID', set: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID), required: false },
          ],
        },
        {
          id: 'smtp_email',
          label: 'Serveur SMTP E-mails (Optionnel)',
          category: 'Notifications e-mail',
          configured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
          environment: 'smtp',
          webhookUrl: '',
          requiredEnvVars: [
            { name: 'SMTP_HOST', set: Boolean(process.env.SMTP_HOST), required: false },
            { name: 'SMTP_USER', set: Boolean(process.env.SMTP_USER), required: false },
            { name: 'SMTP_PASS', set: Boolean(process.env.SMTP_PASS), required: false },
          ],
        },
      ],
    });
  });

  app.post('/api/payments/initiate', (req, res) => {
    const { orderId, orderNumber, amountXof, currency, provider } = req.body || {};
    if (!orderId || !orderNumber || typeof amountXof !== 'number' || amountXof < 100) {
      res.status(400).json({ error: 'Paramètres de paiement invalides (montant min. 100 FCFA).' });
      return;
    }
    if (currency && currency !== 'XOF') {
      res.status(400).json({ error: 'Devise non supportée. Seul le FCFA (XOF) est accepté.' });
      return;
    }

    const transactionRef = `TX_${String(provider || 'sim').toUpperCase()}_${Date.now().toString(36)}`;
    const isLiveConfigured =
      (provider === 'fedapay' && Boolean(process.env.FEDAPAY_SECRET_KEY)) ||
      (provider === 'kkiapay' && Boolean(process.env.KKIAPAY_PRIVATE_KEY)) ||
      (provider === 'cinetpay' && Boolean(process.env.CINETPAY_API_KEY));

    const challengePayload = JSON.stringify({
      orderId,
      orderNumber,
      amountXof: Math.round(amountXof),
      provider,
      transactionRef,
    });
    const challengeSignature = computeHmacSha256Hex(challengePayload, WEBHOOK_SECRET);

    res.json({
      transactionRef,
      provider: provider || 'dev_simulation',
      status: 'pending',
      isSimulation: !isLiveConfigured,
      challengeSignature,
      message: isLiveConfigured
        ? `Session prête auprès de ${provider}. Confirmation serveur requise.`
        : 'MODE SIMULATION TEST : aucun prélèvement réel. Confirmez via le flux serveur HMAC.',
    });
  });

  app.post('/api/payments/verify', (req, res) => {
    const {
      orderId,
      orderNumber,
      provider,
      transactionRef,
      amountXof,
      simulateOutcome,
      challengeSignature,
    } = req.body || {};

    if (!orderId || !orderNumber || !transactionRef || typeof amountXof !== 'number') {
      res.status(400).json({ error: 'Requête de vérification incomplète.' });
      return;
    }

    // Never trust client redirect alone: require valid HMAC challenge or explicit server verification
    const expectedPayload = JSON.stringify({
      orderId,
      orderNumber,
      amountXof: Math.round(amountXof),
      provider,
      transactionRef,
    });
    const check = verifyHmacSha256Signature({
      rawBody: expectedPayload,
      signatureHeader: challengeSignature,
      secret: WEBHOOK_SECRET,
    });

    if (!check.valid) {
      res.status(401).json({
        verified: false,
        error: 'Échec de vérification cryptographique serveur (signature invalide).',
      });
      return;
    }

    if (simulateOutcome === 'failed') {
      res.json({
        verified: false,
        provider,
        transactionRef,
        status: 'failed',
        isSimulation: true,
        verificationSource: 'simulation',
        message: 'Paiement simulé refusé (test de gestion d’échec).',
      });
      return;
    }

    res.json({
      verified: true,
      provider,
      transactionRef,
      status: 'paid',
      isSimulation: true,
      verificationSource: 'simulation',
      message: 'Paiement vérifié côté serveur (Mode Simulation Test HMAC-SHA256).',
    });
  });

  app.post('/api/webhooks/:provider', (req, res) => {
    const provider = req.params.provider;
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody || JSON.stringify(req.body || {});
    const sigHeader =
      req.header('x-webhook-signature') ||
      req.header('x-fedapay-signature') ||
      req.header('x-kkiapay-signature') ||
      req.header('x-cinetpay-signature');

    const sigCheck = verifyHmacSha256Signature({
      rawBody,
      signatureHeader: sigHeader,
      secret: WEBHOOK_SECRET,
    });

    if (!sigCheck.valid) {
      res.status(401).json({
        ok: false,
        signatureValid: false,
        error: sigCheck.reason || 'Signature webhook invalide.',
      });
      return;
    }

    const idempotencyKey =
      req.header('x-idempotency-key') ||
      `${provider}:${req.body?.eventId || req.body?.transactionRef || computeHmacSha256Hex(rawBody, 'idemp')}`;

    if (idempotencyStore.has(idempotencyKey)) {
      res.json({
        ok: true,
        signatureValid: true,
        idempotentDuplicate: true,
        idempotencyKey,
        previous: idempotencyStore.get(idempotencyKey),
      });
      return;
    }

    const result = {
      ok: true,
      signatureValid: true,
      idempotentDuplicate: false,
      idempotencyKey,
      provider,
      eventType: req.body?.eventType || 'payment.updated',
      orderId: req.body?.orderId || null,
      status: req.body?.status || 'paid',
      processedAt: new Date().toISOString(),
    };
    idempotencyStore.record(idempotencyKey, result);
    res.json(result);
  });

  // Dynamic SEO endpoints
  app.get('/robots.txt', (_req, res) => {
    const baseUrl = process.env.APP_URL || 'https://ed-commerce.bj';
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        `Sitemap: ${baseUrl.replace(/\/$/, '')}/sitemap.xml`,
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const baseUrl = (process.env.APP_URL || 'https://ed-commerce.bj').replace(/\/$/, '');
    const routes = [
      '/',
      '/?page=catalog',
      '/?page=categories',
      '/?page=stores',
      '/?page=promotions',
      '/?page=publications',
      '/?page=faq',
      '/?page=about',
      '/?page=contact',
    ];
    const urls = routes
      .map(
        (r) =>
          `  <url><loc>${baseUrl}${r}</loc><changefreq>daily</changefreq><priority>${r === '/' ? '1.0' : '0.8'}</priority></url>`,
      )
      .join('\n');
    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const hmrEnabled = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    if (!hmrEnabled) {
      process.env.DISABLE_HMR = 'true';
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: hmrEnabled,
        watch: hmrEnabled ? {} : null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable. Exécutez npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ED-COMMERCE server listening on http://0.0.0.0:${PORT}`);
  });
}

// Only bind port when executed directly (allows Vitest to import createApp safely)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  void startServer();
}
