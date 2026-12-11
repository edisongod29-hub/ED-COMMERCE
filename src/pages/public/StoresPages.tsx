import { ArrowLeft, ArrowRight, MapPin, MessageCircle, Phone, ShieldCheck, Truck } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { ProductCard } from '../../components/ui/ProductCard.tsx';
import { Button, EmptyState } from '../../components/ui/Primitives.tsx';
import { formatFCFA, isSafeUrl } from '../../utils/format.ts';
import { buildStoreWhatsAppLink } from '../../utils/whatsapp.ts';

export function StoresPage() {
  const { stores, products, navigate } = useMarketplace();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#10243A]">
            Boutiques partenaires
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Toutes les boutiques affichées ici ont passé la vérification documentaire
            ED-COMMERCE.
          </p>
        </div>
        <Button variant="primary" onClick={() => navigate({ name: 'workspace', space: 'SELLER' })}>
          Ouvrir ma boutique
        </Button>
      </div>

      {stores.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="Aucune boutique vérifiée pour le moment"
            description="Aucune boutique n'est encore publiée dans la base de données. Créez votre boutique depuis l'Espace Vendeur pour démarrer."
            action={
              <Button variant="primary" onClick={() => navigate({ name: 'workspace', space: 'SELLER' })}>
                Ouvrir ma boutique
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {stores.map((store) => {
            const prodCount = products.filter((p) => p.storeId === store.id).length;
            return (
              <article
                key={store.id}
                onClick={() => navigate({ name: 'store', storeId: store.id })}
                className="group cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="aspect-[16/7] w-full overflow-hidden bg-[#10243A]">
                  {store.bannerUrl && isSafeUrl(store.bannerUrl) ? (
                    <img
                      src={store.bannerUrl}
                      alt={store.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#10243A] to-[#1f3b5c] text-white">
                      <span className="font-display text-xl font-bold">{store.name}</span>
                    </div>
                  )}
                </div>

                <div className="p-6">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-medium text-[#16A36A]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Boutique vérifiée
                    </span>
                    <span>
                      {store.city}, {store.country} · {prodCount} article(s)
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-xl font-bold text-[#10243A] group-hover:text-[#F28C28] transition-colors">
                    {store.name}
                  </h2>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-600 leading-relaxed">
                    {store.description}
                  </p>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs font-semibold text-[#10243A]">
                    <span>Visiter la vitrine</span>
                    <ArrowRight className="h-4 w-4 text-[#F28C28]" />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function StoreProfilePage({ storeId }: { storeId: string }) {
  const {
    stores,
    products,
    compareIds,
    toggleCompareProduct,
    navigate,
    addToCart,
    firebaseUser,
    setAuthModalOpen,
  } = useMarketplace();
  const store = stores.find((s) => s.id === storeId);

  if (!store) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          title="Boutique introuvable"
          description="Cette boutique n'est pas disponible ou est en attente de validation."
          action={
            <Button variant="secondary" onClick={() => navigate({ name: 'stores' })}>
              Voir toutes les boutiques
            </Button>
          }
        />
      </div>
    );
  }

  const storeProducts = products.filter((p) => p.storeId === store.id);
  const activeZones = (store.deliveryZones || []).filter((z) => z.isActive);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => navigate({ name: 'stores' })}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#10243A] cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Toutes les boutiques
      </button>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="aspect-[16/5] w-full bg-[#10243A]">
          {store.bannerUrl && isSafeUrl(store.bannerUrl) ? (
            <img
              src={store.bannerUrl}
              alt={store.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-white">
              <span className="font-display text-2xl font-bold">{store.name}</span>
            </div>
          )}
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A36A]">
                <ShieldCheck className="h-4 w-4" />
                Boutique approuvée ED-COMMERCE
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold text-[#10243A]">
                {store.name}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#F28C28]" />
                {store.city}, {store.country}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-[#10243A]" />
                {store.phone}
              </span>
              <a
                href={buildStoreWhatsAppLink(store)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#16A36A] hover:bg-emerald-100"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp boutique
              </a>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!firebaseUser) {
                    setAuthModalOpen(true);
                    return;
                  }
                  navigate({ name: 'workspace', space: 'CUSTOMER' });
                }}
              >
                Messagerie interne
              </Button>
            </div>
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-slate-600">{store.description}</p>

          {/* Delivery zones & handover details organized by seller */}
          <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#10243A]">
              <Truck className="h-4 w-4 text-[#F28C28]" />
              Organisation de la livraison par le vendeur
            </div>
            {store.deliveryInfo && (
              <p className="text-xs text-slate-600">{store.deliveryInfo}</p>
            )}

            {activeZones.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Zone / Ville</th>
                      <th className="px-3 py-2">Tarif</th>
                      <th className="px-3 py-2">Délai annoncé</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeZones.map((z) => (
                      <tr key={z.id}>
                        <td className="px-3 py-2 font-medium text-[#10243A]">{z.cityOrZone}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">
                          {z.feeXof === 0 ? 'Offerte' : formatFCFA(z.feeXof)}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{z.estimatedDelay}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {store.handoverModes && store.handoverModes.length > 0 && (
              <p className="text-xs text-slate-600">
                <strong>Remise :</strong> {store.handoverModes.join(' · ')}
              </p>
            )}
            <p className="text-[11px] text-slate-500">
              ED-COMMERCE centralise les tarifs et statuts communiqués par la boutique sans opérer
              directement de flotte de livraison propre.
            </p>
          </div>
        </div>
      </div>

      <h2 className="mt-12 font-display text-2xl font-bold text-[#10243A]">
        Catalogue de la boutique ({storeProducts.length})
      </h2>

      {storeProducts.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Aucun article publié pour l'instant"
            description="Cette boutique prépare son catalogue de produits."
          />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {storeProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isComparing={compareIds.includes(product.id)}
              onToggleCompare={toggleCompareProduct}
              onSelect={(p) => navigate({ name: 'product', productId: p.id })}
              onQuickAdd={(p) => void addToCart(p, 1, p.variants?.[0]?.label)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
