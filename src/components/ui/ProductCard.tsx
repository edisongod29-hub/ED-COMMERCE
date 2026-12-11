import React, { useState } from 'react';
import { Package, Scale, ShoppingBag } from 'lucide-react';
import type { Product } from '../../types/marketplace.ts';
import { formatFCFA, isSafeUrl } from '../../utils/format.ts';

export function ProductVisual({
  imageUrl,
  title,
  categoryName,
  className = '',
}: {
  imageUrl?: string;
  title: string;
  categoryName?: string;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && isSafeUrl(imageUrl) && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#EEF2F6] via-[#F5F7FA] to-[#E5EBF2] p-6 text-center ${className}`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#10243A]/10 bg-white text-[#10243A]">
        <Package className="h-6 w-6" />
      </div>
      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
        {categoryName || 'ED-COMMERCE'}
      </span>
      <span className="mt-1 line-clamp-2 max-w-[180px] text-sm font-semibold text-[#10243A]">
        {title}
      </span>
    </div>
  );
}

export function ProductCard({
  product,
  onSelect,
  onQuickAdd,
  isSponsored,
  isComparing,
  onToggleCompare,
}: {
  product: Product;
  onSelect: (product: Product) => void;
  onQuickAdd?: (product: Product) => void;
  isSponsored?: boolean;
  isComparing?: boolean;
  onToggleCompare?: (product: Product) => void;
}) {
  const hasPromo = typeof product.oldPriceXof === 'number' && product.oldPriceXof > product.priceXof;
  const promoPct = hasPromo
    ? Math.round(((product.oldPriceXof! - product.priceXof) / product.oldPriceXof!) * 100)
    : 0;
  const showSponsored = Boolean(isSponsored || product.isSponsored);

  return (
    <article
      onClick={() => onSelect(product)}
      className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F5F7FA]">
        <ProductVisual
          imageUrl={product.images[0]}
          title={product.name}
          categoryName={product.categoryName}
        />
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate uppercase tracking-wide">
              {showSponsored ? (
                <span className="mr-1.5 font-semibold text-[#F28C28]">Contenu sponsorisé ·</span>
              ) : null}
              {product.categoryName}
            </span>
            {hasPromo ? (
              <span className="shrink-0 font-semibold text-[#F28C28] tabular-nums">
                -{promoPct}%
              </span>
            ) : product.stockQuantity <= 5 && product.stockQuantity > 0 ? (
              <span className="shrink-0 font-medium text-amber-700">Stock limité</span>
            ) : product.stockQuantity === 0 ? (
              <span className="shrink-0 font-medium text-red-600">Rupture</span>
            ) : null}
          </div>

          <h3 className="mt-1.5 line-clamp-2 text-base font-semibold leading-snug text-[#10243A] group-hover:text-[#F28C28] transition-colors">
            {product.name}
          </h3>

          <p className="mt-1 truncate text-xs text-slate-500">
            {product.storeName}
            {product.brandName ? ` · ${product.brandName}` : ''}
          </p>
        </div>

        <div className="mt-4 flex items-end justify-between gap-2 border-t border-slate-100 pt-3">
          <div>
            <p className="font-mono text-[15px] font-semibold text-[#10243A] tabular-nums">
              {formatFCFA(product.priceXof)}
            </p>
            {hasPromo && (
              <p className="font-mono text-xs text-slate-400 line-through tabular-nums">
                {formatFCFA(product.oldPriceXof!)}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {onToggleCompare && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCompare(product);
                }}
                aria-label={`Comparer ${product.name}`}
                title="Comparer ce produit"
                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  isComparing
                    ? 'border-[#10243A] bg-[#10243A] text-white'
                    : 'border-slate-200 bg-white text-slate-500 hover:border-slate-400 hover:text-[#10243A]'
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
              </button>
            )}

            {onQuickAdd && product.stockQuantity > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickAdd(product);
                }}
                aria-label={`Ajouter ${product.name} au panier`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F5F7FA] px-3 text-xs font-medium text-[#10243A] transition-colors hover:border-[#F28C28] hover:bg-[#F28C28] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Ajouter
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
