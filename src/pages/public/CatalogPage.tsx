import { useMemo, useState } from 'react';
import { ArrowRight, Search, SlidersHorizontal } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { ProductCard } from '../../components/ui/ProductCard.tsx';
import { Button, EmptyState, inputClassName } from '../../components/ui/Primitives.tsx';
import { formatDateFr, formatFCFA } from '../../utils/format.ts';

export function CatalogPage({
  initialCategoryId,
  initialSearch,
  promotionsOnly = false,
}: {
  initialCategoryId?: string;
  initialSearch?: string;
  promotionsOnly?: boolean;
}) {
  const {
    products,
    categories,
    brands,
    campaigns,
    recentlyViewedIds,
    compareIds,
    toggleCompareProduct,
    navigate,
    addToCart,
  } = useMarketplace();

  const [search, setSearch] = useState(initialSearch || '');
  const [searchFocused, setSearchFocused] = useState(false);
  const [categoryId, setCategoryId] = useState(initialCategoryId || 'all');
  const [brandName, setBrandName] = useState('all');
  const [condition, setCondition] = useState('all');
  const [onlyPromoFilter, setOnlyPromoFilter] = useState(promotionsOnly);
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc' | 'newest'>('popular');

  const sponsoredIds = useMemo(
    () =>
      new Set(
        campaigns
          .filter((c) => c.approvalStatus === 'approved' && c.isActive && c.productId)
          .map((c) => c.productId!),
      ),
    [campaigns],
  );

  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    return products
      .filter((p) => `${p.name} ${p.sku} ${p.brandName || ''} ${p.storeName}`.toLowerCase().includes(q))
      .slice(0, 5);
  }, [products, search]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const maxP = maxPrice ? Number(maxPrice) : null;

    const list = products.filter((p) => {
      if (
        (promotionsOnly || onlyPromoFilter) &&
        !(typeof p.oldPriceXof === 'number' && p.oldPriceXof > p.priceXof)
      ) {
        return false;
      }
      if (categoryId !== 'all' && p.categoryId !== categoryId) return false;
      if (brandName !== 'all' && p.brandName !== brandName) return false;
      if (condition !== 'all' && p.condition !== condition) return false;
      if (maxP && !Number.isNaN(maxP) && p.priceXof > maxP) return false;
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.shortDescription} ${p.storeName} ${p.categoryName} ${p.brandName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.priceXof - b.priceXof;
      if (sortBy === 'price_desc') return b.priceXof - a.priceXof;
      if (sortBy === 'popular') return (b.salesCount || 0) - (a.salesCount || 0);
      return b.id.localeCompare(a.id);
    });
  }, [
    brandName,
    categoryId,
    condition,
    maxPrice,
    onlyPromoFilter,
    products,
    promotionsOnly,
    search,
    sortBy,
  ]);

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 3),
    [products, recentlyViewedIds],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-display text-3xl font-bold text-[#10243A]">
          {promotionsOnly ? 'Promotions en cours' : 'Catalogue ED-COMMERCE'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {filtered.length} produit(s) disponible(s) · Prix affichés en FCFA (XOF).
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => {
              setSearch(e.target.value);
              setSearchFocused(true);
            }}
            placeholder="Nom, SKU, boutique..."
            className={`${inputClassName} pl-9`}
          />
          {searchFocused && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-11 z-30 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={() => navigate({ name: 'product', productId: item.id })}
                  className="flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-[#F5F7FA] last:border-0 cursor-pointer"
                >
                  <span className="truncate font-medium text-[#10243A]">{item.name}</span>
                  <span className="shrink-0 font-mono text-[#F28C28] tabular-nums">
                    {formatFCFA(item.priceXof)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          aria-label="Filtrer par catégorie"
          className={inputClassName}
        >
          <option value="all">Toutes catégories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={brandName}
          onChange={(e) => setBrandName(e.target.value)}
          aria-label="Filtrer par marque"
          className={inputClassName}
        >
          <option value="all">Toutes marques</option>
          {brands.map((b) => (
            <option key={b.id} value={b.name}>
              {b.name}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={0}
          step={500}
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          placeholder="Prix max (FCFA)"
          className={inputClassName}
        />

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-400" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Trier les résultats"
            className={inputClassName}
          >
            <option value="popular">Populaires</option>
            <option value="price_asc">Prix croissant</option>
            <option value="price_desc">Prix décroissant</option>
            <option value="newest">Nouveautés</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-6 text-xs text-slate-600 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span>État :</span>
            {(['all', 'new', 'used', 'refurbished'] as const).map((cond) => (
              <button
                key={cond}
                type="button"
                onClick={() => setCondition(cond)}
                className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                  condition === cond ? 'bg-[#10243A] text-white' : 'bg-[#F5F7FA] hover:bg-slate-200'
                }`}
              >
                {cond === 'all'
                  ? 'Tous'
                  : cond === 'new'
                    ? 'Neuf'
                    : cond === 'used'
                      ? 'Occasion'
                      : 'Reconditionné'}
              </button>
            ))}
          </div>

          {!promotionsOnly && (
            <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-[#10243A]">
              <input
                type="checkbox"
                checked={onlyPromoFilter}
                onChange={(e) => setOnlyPromoFilter(e.target.checked)}
                className="rounded border-slate-300"
              />
              Promotions uniquement
            </label>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title={
              products.length === 0
                ? 'Aucun produit publié pour le moment'
                : 'Aucun produit ne correspond à votre recherche'
            }
            description={
              products.length === 0
                ? 'Le catalogue ne contient aucun article actuellement. Les produits mis en ligne par les boutiques vérifiées apparaîtront ici.'
                : 'Ajustez vos critères de prix, de catégorie ou réinitialisez les filtres pour afficher tout le catalogue.'
            }
            action={
              products.length === 0 ? (
                <Button variant="primary" onClick={() => navigate({ name: 'workspace', space: 'SELLER' })}>
                  Ouvrir une boutique
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setCategoryId('all');
                    setBrandName('all');
                    setCondition('all');
                    setMaxPrice('');
                    setOnlyPromoFilter(false);
                  }}
                >
                  Réinitialiser les filtres
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isSponsored={sponsoredIds.has(product.id)}
              isComparing={compareIds.includes(product.id)}
              onToggleCompare={toggleCompareProduct}
              onSelect={(p) => navigate({ name: 'product', productId: p.id })}
              onQuickAdd={(p) => void addToCart(p, 1, p.variants?.[0]?.label)}
            />
          ))}
        </div>
      )}

      {recentlyViewedProducts.length > 0 && (
        <section className="mt-16 border-t border-slate-200 pt-10">
          <h2 className="font-display text-xl font-bold text-[#10243A]">
            Consultés récemment
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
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

export function CategoriesPage() {
  const { categories, products, navigate } = useMarketplace();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-display text-3xl font-bold text-[#10243A]">Catégories</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Explorez nos rayons organisés par spécialité commerciale.
        </p>
      </div>

      {categories.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="Aucune catégorie enregistrée"
            description="Les rayons du catalogue apparaîtront ici dès qu'ils seront configurés par l'administration."
          />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => {
            const count = products.filter((p) => p.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate({ name: 'catalog', categoryId: cat.id })}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 text-left transition-all hover:-translate-y-0.5 hover:border-[#F28C28] hover:shadow-md cursor-pointer"
              >
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    {count} article(s)
                  </p>
                  <h2 className="mt-2 font-display text-xl font-semibold text-[#10243A]">
                    {cat.name}
                  </h2>
                  {cat.description && (
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">{cat.description}</p>
                  )}
                </div>
                <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#F28C28]">
                  Explorer le rayon
                  <ArrowRight className="h-4 w-4" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PublicationsPage() {
  const { publications } = useMarketplace();

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-display text-3xl font-bold text-[#10243A]">
          Annonces &amp; Publications officielles
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Actualités marketplace, campagnes officielles et mises en avant de partenaires.
        </p>
      </div>

      <div className="mt-8 space-y-6">
        {publications.length === 0 ? (
          <EmptyState
            title="Aucune publication pour le moment"
            description="Les annonces et actualités officielles d'ED-COMMERCE apparaîtront ici dès leur publication."
          />
        ) : (
          publications.map((pub) => (
            <article key={pub.id} className="rounded-xl border border-slate-200 bg-white p-7">
              <p className="text-xs font-medium text-slate-500">
                {pub.category === 'promotion'
                  ? 'Campagne promotionnelle'
                  : pub.category === 'seller_spotlight'
                    ? 'Boutique à la une'
                    : 'Communiqué officiel'}{' '}
                · {formatDateFr(pub.createdAt)}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#10243A]">{pub.title}</h2>
              {pub.subtitle && <p className="mt-1 text-sm font-medium text-[#F28C28]">{pub.subtitle}</p>}
              <p className="mt-4 text-sm leading-relaxed text-slate-600">{pub.body}</p>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
