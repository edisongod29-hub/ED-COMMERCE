-- ============================================================================
-- ED-COMMERCE — Migration 0003 : Modules avancés (Partie 2)
-- Commissions 3 niveaux, Paiements & Webhooks, Livraison vendeur,
-- Registre financier interne, Marketing/Coupons, Messagerie, Avis vérifiés,
-- Journaux d'audit & Architecture V2 Multi-Vendeurs.
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'suspended')),
  ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{"inApp":true,"emailSummary":true,"whatsappUpdates":false}'::jsonb;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS whatsapp_phone TEXT,
  ADD COLUMN IF NOT EXISTS delivery_zones JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS delivery_partners JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS handover_modes JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (moderation_status IN ('approved', 'pending', 'rejected', 'removed')),
  ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
  ADD COLUMN IF NOT EXISTS is_sponsored BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.product_reviews
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS is_verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS seller_reply TEXT,
  ADD COLUMN IF NOT EXISTS seller_reply_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS report_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'visible'
    CHECK (moderation_status IN ('visible', 'flagged', 'hidden')),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Règles de commissions configurables (priorité : store > category > global)
CREATE TABLE IF NOT EXISTS public.commission_rules (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('global', 'category', 'store')),
  target_id TEXT,
  target_label TEXT NOT NULL,
  rate NUMERIC(5,4) NOT NULL CHECK (rate >= 0 AND rate <= 0.40),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  updated_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Extension commandes + groupes V2 multi-vendeurs
CREATE TABLE IF NOT EXISTS public.parent_order_groups (
  id TEXT PRIMARY KEY,
  group_number TEXT NOT NULL UNIQUE,
  buyer_uid TEXT NOT NULL,
  total_items_xof INTEGER NOT NULL CHECK (total_items_xof >= 0),
  total_delivery_xof INTEGER NOT NULL CHECK (total_delivery_xof >= 0),
  total_discount_xof INTEGER NOT NULL DEFAULT 0 CHECK (total_discount_xof >= 0),
  grand_total_xof INTEGER NOT NULL CHECK (grand_total_xof >= 0),
  payment_provider TEXT NOT NULL CHECK (payment_provider IN ('cod', 'fedapay', 'kkiapay', 'cinetpay', 'dev_simulation')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'authorized', 'paid', 'failed', 'refunded', 'partially_refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS parent_group_id TEXT REFERENCES public.parent_order_groups(id),
  ADD COLUMN IF NOT EXISTS delivery_zone_label TEXT,
  ADD COLUMN IF NOT EXISTS delivery_delay_label TEXT,
  ADD COLUMN IF NOT EXISTS delivery_partner_name TEXT,
  ADD COLUMN IF NOT EXISTS delivery_handover_mode TEXT,
  ADD COLUMN IF NOT EXISTS payment_provider TEXT DEFAULT 'cod',
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS discount_xof INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coupon_code TEXT,
  ADD COLUMN IF NOT EXISTS commission_scope TEXT CHECK (commission_scope IN ('store', 'category', 'global')),
  ADD COLUMN IF NOT EXISTS commission_rule_label TEXT;

-- Transactions & journaux de webhooks idempotents
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  buyer_uid TEXT NOT NULL,
  store_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('cod', 'fedapay', 'kkiapay', 'cinetpay', 'dev_simulation')),
  method TEXT NOT NULL,
  amount_xof INTEGER NOT NULL CHECK (amount_xof >= 0),
  currency TEXT NOT NULL DEFAULT 'XOF',
  status TEXT NOT NULL CHECK (status IN ('pending', 'authorized', 'paid', 'failed', 'refunded', 'partially_refunded')),
  external_ref TEXT,
  is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
  verification_source TEXT NOT NULL,
  failure_reason TEXT,
  refunded_xof INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_webhook_logs (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  signature_valid BOOLEAN NOT NULL,
  event_type TEXT NOT NULL,
  order_id TEXT,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Registre financier interne vendeur (non bancaire / non séquestre)
CREATE TABLE IF NOT EXISTS public.wallet_ledger (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES public.stores(id),
  owner_uid TEXT NOT NULL,
  order_id TEXT REFERENCES public.orders(id),
  order_number TEXT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('sale_pending', 'sale_available', 'commission', 'refund', 'blocked', 'withdrawal')),
  amount_xof INTEGER NOT NULL CHECK (amount_xof >= 0),
  direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit')),
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'available', 'blocked', 'settled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Marketing : coupons, campagnes sponsorisées et bannières
CREATE TABLE IF NOT EXISTS public.promo_coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL CHECK (scope IN ('platform', 'store')),
  store_id TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed_xof')),
  discount_value INTEGER NOT NULL CHECK (discount_value >= 1),
  min_order_xof INTEGER NOT NULL DEFAULT 0,
  max_uses INTEGER NOT NULL DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  campaign_type TEXT NOT NULL CHECK (campaign_type IN ('sponsored_product', 'banner', 'official_promo')),
  store_id TEXT,
  store_name TEXT,
  owner_uid TEXT NOT NULL,
  product_id TEXT,
  product_name TEXT,
  banner_image_url TEXT,
  target_url TEXT,
  budget_xof INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.banners (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  cta_label TEXT NOT NULL,
  target_route TEXT NOT NULL,
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- Messagerie interne Client <-> Vendeur <-> Support
CREATE TABLE IF NOT EXISTS public.conversations (
  id TEXT PRIMARY KEY,
  participant_uids TEXT[] NOT NULL,
  channel_type TEXT NOT NULL CHECK (channel_type IN ('buyer_seller', 'buyer_support', 'seller_support')),
  store_id TEXT,
  store_name TEXT,
  order_id TEXT,
  subject TEXT NOT NULL,
  last_message_preview TEXT NOT NULL DEFAULT '',
  unread_by_uids TEXT[] NOT NULL DEFAULT '{}',
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.direct_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_uid TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  body TEXT NOT NULL,
  read_by_uids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Journaux d'activité administrateur
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id TEXT PRIMARY KEY,
  actor_uid TEXT NOT NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commission_rules_scope ON public.commission_rules(scope, target_id, is_active);
CREATE INDEX IF NOT EXISTS idx_payment_tx_order ON public.payment_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_store ON public.wallet_ledger(store_id, owner_uid);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON public.marketing_campaigns(approval_status, is_active);
CREATE INDEX IF NOT EXISTS idx_orders_parent_group ON public.orders(parent_group_id);
