import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut } from '../lib/firebase.ts';
import { DEFAULT_SYSTEM_SETTINGS, MARKETPLACE_CONFIG } from '../config/marketplace.ts';
import { syncUserAccountOnLogin, switchActiveSpace } from '../services/authService.ts';
import { fetchPublicMarketplace } from '../services/catalogService.ts';
import {
  addItemToSingleVendorCart,
  clearUserCart,
  fetchUserCart,
  saveUserCart,
  SingleVendorCartConflictError,
} from '../services/cartOrderService.ts';
import { fetchFavorites, toggleFavoriteProduct } from '../services/workspaceService.ts';
import type {
  AppRole,
  BannerItem,
  Brand,
  Cart,
  CartItem,
  Category,
  CommissionRule,
  Favorite,
  MarketingCampaign,
  Product,
  Publication,
  Store,
  SystemSetting,
  UserPrivateInfo,
  UserProfile,
  WorkspaceSpace,
} from '../types/marketplace.ts';

export type PageRoute =
  | { name: 'home' }
  | { name: 'catalog'; categoryId?: string; searchQuery?: string }
  | { name: 'categories' }
  | { name: 'product'; productId: string }
  | { name: 'stores' }
  | { name: 'store'; storeId: string }
  | { name: 'promotions' }
  | { name: 'publications' }
  | { name: 'faq' }
  | { name: 'contact' }
  | { name: 'about' }
  | { name: 'terms' }
  | { name: 'privacy' }
  | { name: 'returns' }
  | { name: 'workspace'; space?: WorkspaceSpace };

const RECENTLY_VIEWED_KEY = 'ed_commerce_recently_viewed_v1';

interface MarketplaceContextValue {
  route: PageRoute;
  navigate: (next: PageRoute) => void;
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  roles: AppRole[];
  isAdmin: boolean;
  categories: Category[];
  brands: Brand[];
  stores: Store[];
  products: Product[];
  publications: Publication[];
  banners: BannerItem[];
  commissionRules: CommissionRule[];
  campaigns: MarketingCampaign[];
  settings: SystemSetting;
  catalogLoading: boolean;
  refreshMarketplace: () => Promise<void>;
  refreshUserSession: () => Promise<void>;
  cart: Cart;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  conflictPendingItem: { item: CartItem; currentStoreName: string } | null;
  clearConflictPendingItem: () => void;
  addToCart: (
    product: Product,
    quantity?: number,
    variantLabel?: string,
    replaceStore?: boolean,
  ) => Promise<void>;
  updateCartQuantity: (
    productId: string,
    variantLabel: string | undefined,
    quantity: number,
  ) => Promise<void>;
  emptyCart: () => Promise<void>;
  favorites: Favorite[];
  toggleFavorite: (product: Product) => Promise<void>;
  recentlyViewedIds: string[];
  trackProductViewed: (productId: string) => void;
  compareIds: string[];
  toggleCompareProduct: (product: Product) => void;
  clearCompare: () => void;
  compareModalOpen: boolean;
  setCompareModalOpen: (open: boolean) => void;
  setSpace: (space: WorkspaceSpace) => Promise<void>;
  signOutUser: () => Promise<void>;
  toast: { tone: 'success' | 'error' | 'info'; message: string } | null;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<PageRoute>({ name: 'home' });
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [publications, setPublications] = useState<Publication[]>([]);
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [commissionRules, setCommissionRules] = useState<CommissionRule[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [settings, setSettings] = useState<SystemSetting>({
    ...DEFAULT_SYSTEM_SETTINGS,
    updatedAt: new Date(),
  });
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [cart, setCart] = useState<Cart>({ userId: 'guest', items: [], updatedAt: new Date() });
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENTLY_VIEWED_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [conflictPendingItem, setConflictPendingItem] = useState<{
    item: CartItem;
    currentStoreName: string;
  } | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(
    null,
  );

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      setToast({ message, tone });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Dynamic SEO title updates per route
  useEffect(() => {
    const titleMap: Record<PageRoute['name'], string> = {
      home: 'ED-COMMERCE — Le commerce sans frontières | Marketplace Bénin (FCFA)',
      catalog: 'Catalogue des produits en FCFA — ED-COMMERCE',
      categories: 'Catégories — ED-COMMERCE',
      product: 'Fiche produit — ED-COMMERCE',
      stores: 'Boutiques vérifiées au Bénin — ED-COMMERCE',
      store: 'Vitrine boutique — ED-COMMERCE',
      promotions: 'Promotions en cours — ED-COMMERCE',
      publications: 'Publications officielles — ED-COMMERCE',
      faq: 'Foire aux questions — ED-COMMERCE',
      contact: 'Contact & Support — ED-COMMERCE',
      about: 'À propos d’ED-COMMERCE — Bénin',
      terms: 'Conditions Générales d’Utilisation — ED-COMMERCE',
      privacy: 'Politique de Confidentialité (APDP Bénin) — ED-COMMERCE',
      returns: 'Politique de Retour & Remboursement — ED-COMMERCE',
      workspace: 'Mon Espace — ED-COMMERCE',
    };
    let nextTitle = titleMap[route.name] || titleMap.home;
    if (route.name === 'product') {
      const p = products.find((item) => item.id === route.productId);
      if (p) nextTitle = `${p.name} (${p.priceXof.toLocaleString('fr-FR')} FCFA) — ED-COMMERCE`;
    } else if (route.name === 'store') {
      const s = stores.find((item) => item.id === route.storeId);
      if (s) nextTitle = `${s.name} (${s.city}) — ED-COMMERCE`;
    }
    document.title = nextTitle;
  }, [products, route, stores]);

  const navigate = useCallback((next: PageRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const trackProductViewed = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      try {
        localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const toggleCompareProduct = useCallback(
    (product: Product) => {
      setCompareIds((prev) => {
        if (prev.includes(product.id)) {
          showToast(`"${product.name}" retiré du comparateur.`, 'info');
          return prev.filter((id) => id !== product.id);
        }
        if (prev.length >= 3) {
          showToast('Vous pouvez comparer jusqu’à 3 produits simultanément.', 'info');
          return prev;
        }
        showToast(`"${product.name}" ajouté au comparateur.`, 'success');
        return [...prev, product.id];
      });
    },
    [showToast],
  );

  const clearCompare = useCallback(() => setCompareIds([]), []);

  const refreshMarketplace = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const snap = await fetchPublicMarketplace();
      setCategories(snap.categories);
      setBrands(snap.brands);
      setStores(snap.stores);
      setProducts(snap.products);
      setPublications(snap.publications);
      setBanners(snap.banners);
      setCommissionRules(snap.commissionRules);
      setCampaigns(snap.campaigns);
      setSettings(snap.settings);
    } catch (error) {
      console.error('Error loading marketplace:', error);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadUserWorkspaceData = useCallback(async (user: User) => {
    try {
      const synced = await syncUserAccountOnLogin(user);
      setProfile(synced.profile);
      setPrivateInfo(synced.privateInfo);
      setRoles(synced.roles);

      const [userCart, userFavs] = await Promise.all([
        fetchUserCart(user.uid),
        fetchFavorites(user.uid),
      ]);
      setCart(userCart);
      setFavorites(userFavs);
    } catch (error) {
      console.error('Failed to sync user session:', error);
    }
  }, []);

  useEffect(() => {
    void refreshMarketplace();
  }, [refreshMarketplace]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await loadUserWorkspaceData(user);
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setRoles([]);
        setCart({ userId: 'guest', items: [], updatedAt: new Date() });
        setFavorites([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserWorkspaceData]);

  const refreshUserSession = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserWorkspaceData(auth.currentUser);
    }
  }, [loadUserWorkspaceData]);

  const isAdmin = Boolean(
    roles.includes('ADMIN') ||
      roles.includes('SUPER_ADMIN') ||
      (firebaseUser?.emailVerified &&
        firebaseUser.email?.toLowerCase() === MARKETPLACE_CONFIG.adminBootstrapEmail),
  );

  const addToCart = useCallback(
    async (product: Product, quantity = 1, variantLabel?: string, replaceStore = false) => {
      if (product.stockQuantity <= 0) {
        showToast('Cet article est actuellement en rupture de stock.', 'error');
        return;
      }

      if (!firebaseUser) {
        setAuthModalOpen(true);
        showToast('Connectez-vous pour enregistrer votre panier et commander.', 'info');
        return;
      }

      if (!firebaseUser.emailVerified) {
        showToast('Veuillez vérifier votre adresse e-mail avant de commander.', 'error');
        return;
      }

      if (profile?.accountStatus === 'suspended') {
        showToast('Votre compte est temporairement suspendu. Contactez le support.', 'error');
        return;
      }

      const matchedVariant = variantLabel
        ? product.variants?.find((v) => v.label === variantLabel)
        : undefined;
      const unitPriceXof = matchedVariant?.priceOverrideXof || product.priceXof;

      const cartItem: CartItem = {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        storeId: product.storeId,
        storeName: product.storeName,
        categoryId: product.categoryId,
        variantLabel,
        unitPriceXof,
        quantity,
        imageUrl: product.images[0],
      };

      try {
        const updatedCart = await addItemToSingleVendorCart({
          uid: firebaseUser.uid,
          currentCart: cart,
          item: cartItem,
          replaceIfDifferentStore: replaceStore,
        });
        setCart(updatedCart);
        setConflictPendingItem(null);
        setCartDrawerOpen(true);
        showToast(`"${product.name}" ajouté au panier.`, 'success');
      } catch (error) {
        if (error instanceof SingleVendorCartConflictError) {
          setConflictPendingItem({
            item: cartItem,
            currentStoreName: error.currentStoreName,
          });
          return;
        }
        showToast(
          error instanceof Error ? error.message : "Impossible d'ajouter cet article.",
          'error',
        );
      }
    },
    [cart, firebaseUser, profile?.accountStatus, showToast],
  );

  const updateCartQuantity = useCallback(
    async (productId: string, variantLabel: string | undefined, quantity: number) => {
      if (!firebaseUser) return;
      const nextItems = cart.items
        .map((it) =>
          it.productId === productId && (it.variantLabel || '') === (variantLabel || '')
            ? { ...it, quantity }
            : it,
        )
        .filter((it) => it.quantity > 0);

      const nextCart = await saveUserCart(firebaseUser.uid, {
        storeId: nextItems.length > 0 ? cart.storeId : undefined,
        storeName: nextItems.length > 0 ? cart.storeName : undefined,
        items: nextItems,
      });
      setCart(nextCart);
    },
    [cart, firebaseUser],
  );

  const emptyCart = useCallback(async () => {
    if (!firebaseUser) return;
    await clearUserCart(firebaseUser.uid);
    setCart({ userId: firebaseUser.uid, items: [], updatedAt: new Date() });
    showToast('Votre panier a été vidé.', 'info');
  }, [firebaseUser, showToast]);

  const toggleFavorite = useCallback(
    async (product: Product) => {
      if (!firebaseUser) {
        setAuthModalOpen(true);
        return;
      }
      const existingFav = favorites.find((f) => f.productId === product.id);
      const added = await toggleFavoriteProduct({
        userId: firebaseUser.uid,
        product,
        existingFav,
      });
      const updated = await fetchFavorites(firebaseUser.uid);
      setFavorites(updated);
      showToast(added ? 'Ajouté aux favoris.' : 'Retiré des favoris.', 'success');
    },
    [favorites, firebaseUser, showToast],
  );

  const setSpace = useCallback(
    async (space: WorkspaceSpace) => {
      if (firebaseUser && profile) {
        await switchActiveSpace(firebaseUser.uid, space);
        setProfile({ ...profile, activeSpace: space });
      }
      navigate({ name: 'workspace', space });
    },
    [firebaseUser, navigate, profile],
  );

  const signOutUser = useCallback(async () => {
    await logOut();
    setRoute({ name: 'home' });
    showToast('Vous êtes déconnecté.', 'info');
  }, [showToast]);

  return (
    <MarketplaceContext.Provider
      value={{
        route,
        navigate,
        authReady,
        firebaseUser,
        profile,
        privateInfo,
        roles,
        isAdmin,
        categories,
        brands,
        stores,
        products,
        publications,
        banners,
        commissionRules,
        campaigns,
        settings,
        catalogLoading,
        refreshMarketplace,
        refreshUserSession,
        cart,
        cartDrawerOpen,
        setCartDrawerOpen,
        authModalOpen,
        setAuthModalOpen,
        conflictPendingItem,
        clearConflictPendingItem: () => setConflictPendingItem(null),
        addToCart,
        updateCartQuantity,
        emptyCart,
        favorites,
        toggleFavorite,
        recentlyViewedIds,
        trackProductViewed,
        compareIds,
        toggleCompareProduct,
        clearCompare,
        compareModalOpen,
        setCompareModalOpen,
        setSpace,
        signOutUser,
        toast,
        showToast,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used inside MarketplaceProvider');
  return ctx;
}
