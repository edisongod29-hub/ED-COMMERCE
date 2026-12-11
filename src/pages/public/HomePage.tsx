import React, { useMemo, useState } from 'react';
import { ArrowRight, Megaphone, Search, ShieldCheck, Store as StoreIcon, Truck } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { ProductCard } from '../../components/ui/ProductCard.tsx';
import { Button, EmptyState } from '../../components/ui/Primitives.tsx';
import { recordCampaignMetric } from '../../services/marketingService.ts';
import { formatDateFr, formatFCFA } from '../../utils/format.ts';

export function HomePage() {
  const {
    navigate,
    categories,
    products,
    stores,
    publications,
    banners,
    campaigns,
    recentlyViewedIds,
    compareIds,
    toggleCompareProduct,
    addToCart,
    catalogLoading,
  } = useMarketplace();
  const [searchInput, setSearchInput] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const suggestions = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (q.length < 2) return [];
    return products
      .filter((p) =>
        `${p.name} ${p.sku} ${p.categoryName} ${p.brandName || ''} ${p.storeName}`
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 5);
  }, [products, searchInput]);

  const sponsoredProductIds = useMemo(
    () =>
      new Set(
        campaigns
          .filter((c) => c.approvalStatus === 'approved' && c.isActive && c.productId)
          .map((c) => c.productId!),
      ),
    [campaigns],
  );

  const filteredFeatured = products
    .filter((p) => (selectedCategory === 'all' ? true : p.categoryId === selectedCategory))
    .slice(0, 6);

  const promoProducts = products
    .filter((p) => typeof p.oldPriceXof === 'number' && p.oldPriceXof > p.priceXof)
    .slice(0, 3);

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 3),
    [products, recentlyViewedIds],
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    navigate({ name: 'catalog', searchQuery: searchInput.trim() });
  };

  return (
    <div className="space-y-20 pb-8">
      {/* 1. Hero Showroom Split */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">

          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-6 lg:py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F28C28]">
                  Bénin &amp; Afrique de l&apos;Ouest · Devise FCFA
                </p>
                <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-[#10243A] sm:text-5xl [text-wrap:balance] leading-[1.1]">
                  Le commerce sans frontières.
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                  ED-COMMERCE réunit des boutiques vérifiées au Bénin et dans la sous-région.
                  Commandez mode, soins au karité, maroquinerie et équipements audio avec suivi
                  transparent et paiements adaptés.
                </p>

                {/* Integrated Search Bar with Instant Suggestions */}
                <form onSubmit={handleSearch} className="relative mt-7 flex gap-2.5 max-w-lg">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={searchInput}
                      onFocus={() => setSearchFocused(true)}
                      onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                      onChange={(e) => {
                        setSearchInput(e.target.value);
                        setSearchFocused(true);
                      }}
                      placeholder="Rechercher un produit, une marque, un SKU..."
                      className="h-12 w-full rounded-lg border border-slate-300 bg-[#F5F7FA] pl-10 pr-4 text-sm text-[#10243A] placeholder:text-slate-500 focus:border-[#10243A] focus:bg-white focus:outline-none"
                    />

                    {searchFocused && suggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-13 z-30 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                        {suggestions.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onMouseDown={() => navigate({ name: 'product', productId: item.id })}
                            className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 text-left text-sm hover:bg-[#F5F7FA] last:border-0 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#10243A]">{item.name}</p>
                              <p className="truncate text-xs text-slate-500">
                                {item.storeName} · {item.categoryName}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold text-[#F28C28] tabular-nums">
                              {formatFCFA(item.priceXof)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <Button type="submit" variant="primary" size="lg">
                    Rechercher
                  </Button>
                </form>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4 pt-6 border-t border-slate-100">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => navigate({ name: 'catalog' })}
                >
                  Explorer le catalogue
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => navigate({ name: 'workspace', space: 'SELLER' })}
                >
                  Ouvrir une boutique
                </Button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-[#F5F7FA]">
                <img
                  src="/src/assets/images/hero_cotonou_market_1797011770722.jpg"
                  alt="Showroom concept store à Cotonou sur ED-COMMERCE"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-slate-100 pt-8 sm:grid-cols-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#16A36A]" />
              <div>
                <p className="text-sm font-semibold text-[#10243A]">Vendeurs contrôlés</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Validation documentaire (IFU, RCCM ou CNI) obligatoire avant publication.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#F28C28]" />
              <div>
                <p className="text-sm font-semibold text-[#10243A]">Livraison Bénin &amp; CEDEAO</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tarifs et délais définis par chaque boutique sur Cotonou, Calavi, Porto-Novo et
                  Parakou.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <StoreIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#10243A]" />
              <div>
                <p className="text-sm font-semibold text-[#10243A]">Transparence en FCFA</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Mobile Money, cartes en ligne ou paiement à la livraison avec reçu commercial.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Admin Banners */}
      {banners.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {banners.slice(0, 2).map((ban) => (
              <div
                key={ban.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#10243A] p-6 text-white"
              >
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#F28C28]">
                    Bannière officielle ED-COMMERCE
                  </p>
                  <h2 className="mt-1.5 font-display text-xl font-bold">{ban.title}</h2>
                  <p className="mt-1 text-sm text-slate-300">{ban.subtitle}</p>
                </div>
                <div className="mt-4">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        ban.targetRoute === 'promotions'
                          ? { name: 'promotions' }
                          : ban.targetRoute === 'stores'
                            ? { name: 'stores' }
                            : { name: 'catalog' },
                      )
                    }
                  >
                    {ban.ctaLabel}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 2. Featured Collection & Category Tabs */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#10243A] sm:text-3xl">
              Sélection du moment
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Articles populaires et nouveautés des boutiques partenaires.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ name: 'catalog' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#10243A] hover:text-[#F28C28] transition-colors cursor-pointer"
          >
            Voir tout le catalogue
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {categories.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#10243A] text-white'
                  : 'text-slate-600 hover:bg-[#F5F7FA] hover:text-[#10243A]'
              }`}
            >
              Tous les articles
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-[#10243A] text-white'
                    : 'text-slate-600 hover:bg-[#F5F7FA] hover:text-[#10243A]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {filteredFeatured.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              title={
                catalogLoading
                  ? 'Chargement du catalogue...'
                  : 'Aucun produit publié pour le moment'
              }
              description="Le catalogue est prêt à accueillir vos premiers articles. Connectez-vous en tant que vendeur ou administrateur pour publier vos produits."
              action={
                !catalogLoading ? (
                  <Button
                    variant="outline"
                    onClick={() => navigate({ name: 'workspace', space: 'SELLER' })}
                  >
                    Ouvrir une boutique
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredFeatured.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isSponsored={sponsoredProductIds.has(product.id)}
                isComparing={compareIds.includes(product.id)}
                onToggleCompare={toggleCompareProduct}
                onSelect={(p) => {
                  const camp = campaigns.find((c) => c.productId === p.id);
                  if (camp) void recordCampaignMetric(camp.id, 'clicks', (camp.clicks || 0) + 1);
                  navigate({ name: 'product', productId: p.id });
                }}
                onQuickAdd={(p) => void addToCart(p, 1, p.variants?.[0]?.label)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Approved Sponsored Campaigns Strip */}
      {campaigns.filter((c) => c.approvalStatus === 'approved' && c.isActive).length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#F28C28]" />
                <h2 className="font-display text-lg font-bold text-[#10243A]">
                  Mises en avant vendeurs
                </h2>
              </div>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Contenu sponsorisé
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {campaigns
                .filter((c) => c.approvalStatus === 'approved' && c.isActive)
                .slice(0, 3)
                .map((camp) => (
                  <button
                    key={camp.id}
                    type="button"
                    onClick={() => {
                      void recordCampaignMetric(camp.id, 'clicks', (camp.clicks || 0) + 1);
                      if (camp.productId) {
                        navigate({ name: 'product', productId: camp.productId });
                      } else if (camp.storeId) {
                        navigate({ name: 'store', storeId: camp.storeId });
                      } else {
                        navigate({ name: 'promotions' });
                      }
                    }}
                    className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 text-left hover:border-[#F28C28] cursor-pointer"
                  >
                    <p className="text-[11px] font-semibold uppercase text-[#F28C28]">
                      Contenu sponsorisé · {camp.storeName || 'ED-COMMERCE'}
                    </p>
                    <p className="mt-1 font-semibold text-[#10243A]">{camp.title}</p>
                    {camp.productName && (
                      <p className="mt-0.5 text-xs text-slate-500">{camp.productName}</p>
                    )}
                  </button>
                ))}
            </div>
          </div>
        </section>
      )}

      {/* 3. Promotions & Recommended Verified Boutiques */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-8 lg:col-span-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#16A36A]">
                Boutiques recommandées
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#10243A]">
                Savoir-faire local &amp; marques agréées
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Chaque vendeur dispose d&apos;une vitrine dédiée, de ses propres zones tarifaires
                de livraison et d&apos;un suivi qualité contrôlé par l&apos;équipe ED-COMMERCE.
              </p>

              <div className="mt-6 divide-y divide-slate-100 border-t border-slate-100">
                {stores.length === 0 ? (
                  <p className="py-4 text-sm text-slate-500">
                    Aucune boutique vérifiée enregistrée pour le moment.
                  </p>
                ) : (
                  stores.slice(0, 3).map((store) => (
                    <button
                      key={store.id}
                      type="button"
                      onClick={() => navigate({ name: 'store', storeId: store.id })}
                      className="flex w-full items-center justify-between py-3.5 text-left transition-colors hover:text-[#F28C28] cursor-pointer"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#10243A]">{store.name}</p>
                        <p className="text-xs text-slate-500">
                          {store.city}, {store.country} · Boutique vérifiée
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100">
              <Button variant="outline" onClick={() => navigate({ name: 'stores' })}>
                Découvrir toutes les boutiques
              </Button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[340px] overflow-hidden rounded-2xl border border-slate-200 bg-[#10243A]">
              <img
                src="/src/assets/images/store_banner_artisan_1797011771364.jpg"
                alt="Atelier partenaire ED-COMMERCE"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#10243A]/90 via-[#10243A]/40 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-8 text-white">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#F28C28]">
                  Espace Vendeurs
                </p>
                <h3 className="mt-1.5 font-display text-2xl font-bold [text-wrap:balance]">
                  Développez vos ventes dans tout le Bénin
                </h3>
                <p className="mt-2 max-w-lg text-sm text-slate-200">
                  Créez votre boutique en quelques minutes, paramétrez vos zones de livraison et
                  suivez votre registre financier en toute clarté.
                </p>
                <Button
                  variant="primary"
                  className="mt-4"
                  onClick={() => navigate({ name: 'workspace', space: 'SELLER' })}
                >
                  Créer ma boutique
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Official Publications & Active Promos */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#10243A]">
                Publications officielles
              </h2>
              <button
                type="button"
                onClick={() => navigate({ name: 'publications' })}
                className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
              >
                Tout lire
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {publications.length === 0 ? (
                <EmptyState
                  title="Aucune publication pour le moment"
                  description="Les annonces officielles et actualités ED-COMMERCE apparaîtront ici dès leur publication."
                />
              ) : (
                publications.slice(0, 2).map((pub) => (
                  <article
                    key={pub.id}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <p className="text-xs text-slate-500">
                      {pub.category === 'promotion'
                        ? 'Offre officielle'
                        : pub.category === 'seller_spotlight'
                          ? 'Portrait vendeur'
                          : 'Annonce ED-COMMERCE'}{' '}
                      · {formatDateFr(pub.createdAt)}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-[#10243A]">{pub.title}</h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{pub.body}</p>
                  </article>
                ))
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#10243A]">
                Promotions vérifiées
              </h2>
              <button
                type="button"
                onClick={() => navigate({ name: 'promotions' })}
                className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
              >
                Toutes les offres
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {promoProducts.length === 0 ? (
                <EmptyState
                  title="Aucune promotion active"
                  description="Les offres et remises publiées par nos boutiques apparaîtront ici."
                />
              ) : (
                promoProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigate({ name: 'product', productId: p.id })}
                    className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-[#F28C28] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10243A]">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        {p.storeName} · {p.categoryName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-semibold text-[#F28C28] tabular-nums">
                        {formatFCFA(p.priceXof)}
                      </p>
                      {p.oldPriceXof && (
                        <p className="font-mono text-xs text-slate-400 line-through tabular-nums">
                          {formatFCFA(p.oldPriceXof)}
                        </p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Recently Viewed Products */}
      {recentlyViewedProducts.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-xl font-bold text-[#10243A]">
            Consultés récemment
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recentlyViewedProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                isComparing={compareIds.includes(p.id)}
                onToggleCompare={toggleCompareProduct}
                onSelect={(item) => navigate({ name: 'product', productId: item.id })}
                onQuickAdd={(item) => void addToCart(item, 1, item.variants?.[0]?.label)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
