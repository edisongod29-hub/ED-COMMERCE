-- ============================================================================
-- ED-COMMERCE — Migration 0004 : Politiques RLS Partie 2
-- ============================================================================

ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_order_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promo_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Lecture publique contrôlée des règles actives, bannières et campagnes approuvées
CREATE POLICY "commission_rules_read_active" ON public.commission_rules
  FOR SELECT USING (is_active = TRUE OR auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN'));

CREATE POLICY "banners_read_active" ON public.banners
  FOR SELECT USING (is_active = TRUE OR auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN'));

CREATE POLICY "campaigns_read_approved_or_owner" ON public.marketing_campaigns
  FOR SELECT USING (
    (approval_status = 'approved' AND is_active = TRUE)
    OR owner_uid = auth.uid()::text
    OR auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN')
  );

-- Isolation stricte des transactions, portefeuilles vendeurs, conversations et journaux d'audit
CREATE POLICY "parent_groups_buyer_or_admin" ON public.parent_order_groups
  FOR SELECT USING (buyer_uid = auth.uid()::text OR auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN'));

CREATE POLICY "payment_tx_parties_or_admin" ON public.payment_transactions
  FOR SELECT USING (
    buyer_uid = auth.uid()::text
    OR auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN', 'SUPPORT_AGENT')
  );

CREATE POLICY "webhook_logs_admin_only" ON public.payment_webhook_logs
  FOR ALL USING (auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN'));

CREATE POLICY "wallet_ledger_owner_or_admin" ON public.wallet_ledger
  FOR SELECT USING (owner_uid = auth.uid()::text OR auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN'));

CREATE POLICY "conversations_participants_only" ON public.conversations
  FOR ALL USING (
    auth.uid()::text = ANY(participant_uids)
    OR auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN', 'SUPPORT_AGENT')
  );

CREATE POLICY "direct_messages_participants_only" ON public.direct_messages
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND (auth.uid()::text = ANY(c.participant_uids) OR auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN', 'SUPPORT_AGENT'))
    )
  );

CREATE POLICY "activity_logs_admin_only" ON public.activity_logs
  FOR SELECT USING (auth.jwt() ->> 'role' IN ('ADMIN', 'SUPER_ADMIN'));
