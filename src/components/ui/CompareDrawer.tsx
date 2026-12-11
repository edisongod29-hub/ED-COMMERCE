import { Scale, ShoppingBag, Trash2 } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { PRODUCT_CONDITION_LABELS } from '../../config/marketplace.ts';
import { formatFCFA } from '../../utils/format.ts';
import { Button, Modal } from './Primitives.tsx';
import { ProductVisual } from './ProductCard.tsx';

export function CompareModal() {
  const {
    products,
    compareIds,
    toggleCompareProduct,
    clearCompare,
    compareModalOpen,
    setCompareModalOpen,
    navigate,
    addToCart,
  } = useMarketplace();

  const comparedProducts = products.filter((p) => compareIds.includes(p.id));

  return (
    <>
      {compareIds.length > 0 && (
        <div className="fixed bottom-5 left-5 z-40 flex items-center gap-3 rounded-xl border border-slate-200 bg-[#10243A] px-4 py-2.5 text-white shadow-xl">
          <Scale className="h-4 w-4 text-[#F28C28]" />
          <span className="text-xs font-medium whitespace-nowrap">
            Comparateur ({compareIds.length}/3)
          </span>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setCompareModalOpen(true)}
          >
            Comparer
          </Button>
          <button
            type="button"
            aria-label="Vider le comparateur"
            onClick={clearCompare}
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <Modal
        open={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        title="Comparateur de produits ED-COMMERCE"
        maxWidth="max-w-4xl"
      >
        {comparedProducts.length === 0 ? (
          <p className="text-sm text-slate-500">
            Sélectionnez jusqu&apos;à 3 produits dans le catalogue pour comparer leurs prix, états
            et caractéristiques.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="w-36 py-3 pr-4 text-xs uppercase text-slate-500">Critère</th>
                  {comparedProducts.map((p) => (
                    <th key={p.id} className="min-w-[200px] py-3 px-3 align-top">
                      <div className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#F5F7FA] mb-2">
                        <ProductVisual
                          imageUrl={p.images[0]}
                          title={p.name}
                          categoryName={p.categoryName}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCompareModalOpen(false);
                          navigate({ name: 'product', productId: p.id });
                        }}
                        className="text-left font-semibold text-[#10243A] hover:text-[#F28C28] cursor-pointer"
                      >
                        {p.name}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-slate-500">Prix (XOF)</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="px-3 py-3 font-mono font-bold text-[#10243A] tabular-nums">
                      {formatFCFA(p.priceXof)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-slate-500">Boutique</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="px-3 py-3 text-slate-700">
                      {p.storeName}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-slate-500">État</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="px-3 py-3 text-slate-700">
                      {PRODUCT_CONDITION_LABELS[p.condition]}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-slate-500">Disponibilité</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="px-3 py-3 font-mono text-xs tabular-nums">
                      {p.stockQuantity > 0 ? `${p.stockQuantity} en stock` : 'Rupture'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-slate-500">Résumé</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="px-3 py-3 text-xs text-slate-600">
                      {p.shortDescription}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-semibold text-slate-500">Actions</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="px-3 py-3">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={p.stockQuantity <= 0}
                          onClick={() => {
                            void addToCart(p, 1, p.variants?.[0]?.label);
                            setCompareModalOpen(false);
                          }}
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          Ajouter
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleCompareProduct(p)}
                        >
                          Retirer
                        </Button>
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </>
  );
}
