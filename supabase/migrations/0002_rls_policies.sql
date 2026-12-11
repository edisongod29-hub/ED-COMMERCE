-- ============================================================================
-- ED-COMMERCE — Migration 0002 : Politiques Row Level Security (RLS)
-- ============================================================================

-- Fonctions utilitaires sécurisées
CREATE OR REPLACE FUNCTION has_role(p_uid UUID, p_role app_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = p_uid AND role = p_role
  );
$$;

CREATE OR REPLACE FUNCTION is_admin(p_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT has_role(p_uid, 'ADMIN') OR has_role(p_uid, 'SUPER_ADMIN');
$$;

-- Activation RLS sur toutes les tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;

-- 1. profiles (PII protégée)
CREATE POLICY profiles_select_own_or_admin ON profiles
  FOR SELECT USING (auth.uid() = id OR is_admin(auth.uid()) OR has_role(auth.uid(), 'SUPPORT_AGENT'));
CREATE POLICY profiles_insert_self ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update_self_or_admin ON profiles
  FOR UPDATE USING (auth.uid() = id OR is_admin(auth.uid()));

-- 2. user_roles (lecture personnelle, modification admin uniquement pour rôles privilégiés)
CREATE POLICY user_roles_select_own_or_admin ON user_roles
  FOR SELECT USING (auth.uid() = user_id OR is_admin(auth.uid()));
CREATE POLICY user_roles_manage_admin ON user_roles
  FOR ALL USING (is_admin(auth.uid())) WITH CHECK (is_admin(auth.uid()));

-- 3. seller_profiles
CREATE POLICY seller_profiles_select_own_or_admin ON seller_profiles
  FOR SELECT USING (auth.uid() = user_id OR is_admin(auth.uid()));
CREATE POLICY seller_profiles_insert_own ON seller_profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id AND verification_status = 'pending');
CREATE POLICY seller_profiles_update_admin_or_own ON seller_profiles
  FOR UPDATE USING (auth.uid() = user_id OR is_admin(auth.uid()));

-- 4. stores
CREATE POLICY stores_select_public_or_owner ON stores
  FOR SELECT USING ((verification_status = 'approved' AND is_active = TRUE) OR owner_id = auth.uid() OR is_admin(auth.uid()));
CREATE POLICY stores_insert_owner ON stores
  FOR INSERT WITH CHECK (owner_id = auth.uid() AND verification_status = 'pending');
CREATE POLICY stores_update_owner_or_admin ON stores
  FOR UPDATE USING (owner_id = auth.uid() OR is_admin(auth.uid()));

-- 5. seller_documents
CREATE POLICY seller_docs_select_owner_or_admin ON seller_documents
  FOR SELECT USING (owner_id = auth.uid() OR is_admin(auth.uid()));
CREATE POLICY seller_docs_insert_owner ON seller_documents
  FOR INSERT WITH CHECK (owner_id = auth.uid() AND status = 'pending');
CREATE POLICY seller_docs_update_admin ON seller_documents
  FOR UPDATE USING (is_admin(auth.uid()));

-- 6. categories & 7. brands
CREATE POLICY categories_public_read ON categories
  FOR SELECT USING (is_active = TRUE OR is_admin(auth.uid()));
CREATE POLICY categories_admin_write ON categories
  FOR ALL USING (is_admin(auth.uid())) WITH CHECK (is_admin(auth.uid()));

CREATE POLICY brands_public_read ON brands
  FOR SELECT USING (is_active = TRUE OR is_admin(auth.uid()));
CREATE POLICY brands_admin_write ON brands
  FOR ALL USING (is_admin(auth.uid())) WITH CHECK (is_admin(auth.uid()));

-- 8. products (publication autorisée uniquement si la boutique est approuvée)
CREATE POLICY products_select_published_or_owner ON products
  FOR SELECT USING (status = 'published' OR owner_id = auth.uid() OR is_admin(auth.uid()));
CREATE POLICY products_insert_owner ON products
  FOR INSERT WITH CHECK (
    owner_id = auth.uid() AND (
      status = 'draft' OR
      EXISTS (SELECT 1 FROM stores s WHERE s.id = store_id AND s.owner_id = auth.uid() AND s.verification_status = 'approved')
    )
  );
CREATE POLICY products_update_owner_or_admin ON products
  FOR UPDATE USING (owner_id = auth.uid() OR is_admin(auth.uid()))
  WITH CHECK (
    is_admin(auth.uid()) OR (
      owner_id = auth.uid() AND (
        status <> 'published' OR
        EXISTS (SELECT 1 FROM stores s WHERE s.id = store_id AND s.owner_id = auth.uid() AND s.verification_status = 'approved')
      )
    )
  );
CREATE POLICY products_delete_owner_or_admin ON products
  FOR DELETE USING (owner_id = auth.uid() OR is_admin(auth.uid()));

-- 9..11 images, variants, attributes
CREATE POLICY product_images_read ON product_images FOR SELECT USING (TRUE);
CREATE POLICY product_images_write ON product_images FOR ALL USING (
  EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND (p.owner_id = auth.uid() OR is_admin(auth.uid())))
);
CREATE POLICY product_variants_read ON product_variants FOR SELECT USING (TRUE);
CREATE POLICY product_variants_write ON product_variants FOR ALL USING (
  EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND (p.owner_id = auth.uid() OR is_admin(auth.uid())))
);
CREATE POLICY product_attributes_read ON product_attributes FOR SELECT USING (TRUE);
CREATE POLICY product_attributes_write ON product_attributes FOR ALL USING (
  EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND (p.owner_id = auth.uid() OR is_admin(auth.uid())))
);

-- 12. product_reviews
CREATE POLICY reviews_public_read ON product_reviews FOR SELECT USING (TRUE);
CREATE POLICY reviews_insert_auth ON product_reviews FOR INSERT WITH CHECK (author_id = auth.uid());
CREATE POLICY reviews_delete_author_or_admin ON product_reviews FOR DELETE USING (author_id = auth.uid() OR is_admin(auth.uid()));

-- 13. addresses
CREATE POLICY addresses_own_all ON addresses FOR ALL USING (user_id = auth.uid() OR is_admin(auth.uid()));

-- 14 & 15. carts & cart_items
CREATE POLICY carts_own_all ON carts FOR ALL USING (user_id = auth.uid());
CREATE POLICY cart_items_own_all ON cart_items FOR ALL USING (
  EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_id AND c.user_id = auth.uid())
);

-- 16, 17, 18. orders, order_items, order_status_history
CREATE POLICY orders_select_involved ON orders FOR SELECT USING (
  buyer_id = auth.uid() OR
  EXISTS (SELECT 1 FROM stores s WHERE s.id = store_id AND s.owner_id = auth.uid()) OR
  has_role(auth.uid(), 'DELIVERY_AGENT') OR
  has_role(auth.uid(), 'SUPPORT_AGENT') OR
  is_admin(auth.uid())
);
CREATE POLICY orders_insert_buyer ON orders FOR INSERT WITH CHECK (buyer_id = auth.uid() AND status = 'pending');
CREATE POLICY orders_update_actors ON orders FOR UPDATE USING (
  is_admin(auth.uid()) OR
  (status NOT IN ('delivered', 'cancelled', 'refunded') AND (
    buyer_id = auth.uid() OR
    EXISTS (SELECT 1 FROM stores s WHERE s.id = store_id AND s.owner_id = auth.uid()) OR
    has_role(auth.uid(), 'DELIVERY_AGENT')
  ))
);

CREATE POLICY order_items_select_involved ON order_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND (
    o.buyer_id = auth.uid() OR is_admin(auth.uid()) OR
    EXISTS (SELECT 1 FROM stores s WHERE s.id = o.store_id AND s.owner_id = auth.uid())
  ))
);

CREATE POLICY order_history_select_involved ON order_status_history FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND (
    o.buyer_id = auth.uid() OR is_admin(auth.uid()) OR
    EXISTS (SELECT 1 FROM stores s WHERE s.id = o.store_id AND s.owner_id = auth.uid())
  ))
);

-- 19. favorites & 20. notifications
CREATE POLICY favorites_own_all ON favorites FOR ALL USING (user_id = auth.uid());
CREATE POLICY notifications_own_read_update ON notifications FOR SELECT USING (user_id = auth.uid() OR is_admin(auth.uid()));
CREATE POLICY notifications_own_update ON notifications FOR UPDATE USING (user_id = auth.uid());

-- 21. support_tickets & 22. messages
CREATE POLICY tickets_select_involved ON support_tickets FOR SELECT USING (
  user_id = auth.uid() OR has_role(auth.uid(), 'SUPPORT_AGENT') OR is_admin(auth.uid())
);
CREATE POLICY tickets_insert_any ON support_tickets FOR INSERT WITH CHECK (user_id IS NULL OR user_id = auth.uid());
CREATE POLICY tickets_update_support ON support_tickets FOR UPDATE USING (
  has_role(auth.uid(), 'SUPPORT_AGENT') OR is_admin(auth.uid())
);

CREATE POLICY messages_select_involved ON messages FOR SELECT USING (
  EXISTS (SELECT 1 FROM support_tickets t WHERE t.id = ticket_id AND (
    t.user_id = auth.uid() OR has_role(auth.uid(), 'SUPPORT_AGENT') OR is_admin(auth.uid())
  ))
);
CREATE POLICY messages_insert_involved ON messages FOR INSERT WITH CHECK (sender_id = auth.uid());

-- 23. system_settings
CREATE POLICY system_settings_read ON system_settings FOR SELECT USING (TRUE);
CREATE POLICY system_settings_admin_write ON system_settings FOR ALL USING (is_admin(auth.uid()));
