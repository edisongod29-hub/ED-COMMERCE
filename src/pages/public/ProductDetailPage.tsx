import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Flag,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Scale,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { PRODUCT_CONDITION_LABELS } from '../../config/marketplace.ts';
import {
  deleteProductReview,
  fetchProductReviews,
  reportProductReview,
  submitProductReview,
  updateOwnProductReview,
} from '../../services/catalogService.ts';
import { reviewSchema } from '../../validations/marketplace.ts';
import type { ProductReview } from '../../types/marketplace.ts';
import { formatDateFr, formatFCFA, isSafeUrl } from '../../utils/format.ts';
import {
  buildProductSellerInquiryWhatsAppLink,
  buildProductShareWhatsAppLink,
} from '../../utils/whatsapp.ts';
import { ProductCard, ProductVisual } from '../../components/ui/ProductCard.tsx';
import { AlertBanner, Button, EmptyState, FormField, inputClassName } from '../../components/ui/Primitives.tsx';
import type { z } from 'zod';

type ReviewForm = z.infer<typeof reviewSchema>;

export function ProductDetailPage({ productId }: { productId: string }) {
  const {
    products,
    stores,
    navigate,
    addToCart,
    favorites,
    toggleFavorite,
    trackProductViewed,
    compareIds,
    toggleCompareProduct,
    firebaseUser,
    profile,
    setAuthModalOpen,
    showToast,
  } = useMarketplace();

  const product = products.find((p) => p.id === productId);
  const store = product ? stores.find((s) => s.id === product.storeId) : undefined;
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<string | undefined>(undefined);
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editComment, setEditComment] = useState('');
  const [editRating, setEditRating] = useState(5);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReviewForm>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: 5, comment: '', imageUrl: '' },
  });

  const loadedProductId = product?.id;
  const firstVariantLabel = product?.variants?.[0]?.label;

  useEffect(() => {
    if (!loadedProductId) return;
    trackProductViewed(loadedProductId);
    setSelectedImageIdx(0);
    setQuantity(1);
    setSelectedVariant(firstVariantLabel);
    setReviewsLoading(true);
    fetchProductReviews(loadedProductId)
      .then(setReviews)
      .catch(() => setReviews([]))
      .finally(() => setReviewsLoading(false));
  }, [firstVariantLabel, loadedProductId, trackProductViewed]);

  if (!product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          title="Produit introuvable"
          description="Cet article n'est plus publié ou a été archivé par le vendeur."
          action={
            <Button variant="secondary" onClick={() => navigate({ name: 'catalog' })}>
              Retour au catalogue
            </Button>
          }
        />
      </div>
    );
  }

  const isFav = favorites.some((f) => f.productId === product.id);
  const isComparing = compareIds.includes(product.id);
  const activeVariantObj = product.variants?.find((v) => v.label === selectedVariant);
  const activePrice = activeVariantObj?.priceOverrideXof || product.priceXof;
  const activeStock = activeVariantObj ? activeVariantObj.stockQuantity : product.stockQuantity;
  const similarProducts = products
    .filter((p) => p.categoryId === product.categoryId && p.id !== product.id)
    .slice(0, 3);

  const onSubmitReview = async (data: ReviewForm) => {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const created = await submitProductReview({
        productId: product.id,
        storeId: product.storeId,
        authorUid: firebaseUser.uid,
        authorName: profile?.displayName || firebaseUser.displayName || 'Client vérifié',
        rating: data.rating,
        comment: data.comment,
        imageUrl: data.imageUrl,
      });
      setReviews((prev) => [created, ...prev]);
      reset();
      showToast('Merci ! Votre avis a été publié.', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Impossible d'enregistrer votre avis.",
        'error',
      );
    }
  };

  const handleSaveEditReview = async (rev: ProductReview) => {
    if (editComment.trim().length < 5) {
      showToast('Le commentaire doit contenir au moins 5 caractères.', 'error');
      return;
    }
    await updateOwnProductReview({
      reviewId: rev.id,
      rating: editRating,
      comment: editComment,
      imageUrl: rev.imageUrl,
    });
    setReviews((prev) =>
      prev.map((r) => (r.id === rev.id ? { ...r, rating: editRating, comment: editComment } : r)),
    );
    setEditingReviewId(null);
    showToast('Avis mis à jour.', 'success');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => navigate({ name: 'catalog' })}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#10243A] cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Retour au catalogue
      </button>

      {/* Contiguous Purchase Module: Gallery Left + Purchase Module Right */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <ProductVisual
              imageUrl={product.images[selectedImageIdx]}
              title={product.name}
              categoryName={product.categoryName}
            />
          </div>

          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img, i) => (
                <button
                  key={img + i}
                  type="button"
                  onClick={() => setSelectedImageIdx(i)}
                  className={`h-20 w-24 shrink-0 overflow-hidden rounded-lg border transition-colors ${
                    selectedImageIdx === i ? 'border-[#F28C28] ring-2 ring-[#F28C28]/25' : 'border-slate-200'
                  }`}
                >
                  <img
                    src={img}
                    alt={`${product.name} vue ${i + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="uppercase tracking-wider">{product.categoryName}</span>
                {product.subCategoryName && (
                  <>
                    <span>·</span>
                    <span>{product.subCategoryName}</span>
                  </>
                )}
                <span>·</span>
                <span className="font-mono">Réf. {product.sku}</span>
              </div>

              <h1 className="mt-2 font-display text-2xl font-bold text-[#10243A] sm:text-3xl">
                {product.name}
              </h1>

              <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                <span>Vendu par</span>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'store', storeId: product.storeId })}
                  className="font-semibold text-[#10243A] underline decoration-[#F28C28] underline-offset-4 hover:text-[#F28C28] cursor-pointer"
                >
                  {product.storeName}
                </button>
              </div>
            </div>

            <div className="border-y border-slate-100 py-4">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-2xl font-bold text-[#10243A] tabular-nums">
                  {formatFCFA(activePrice)}
                </span>
                {product.oldPriceXof && product.oldPriceXof > activePrice && (
                  <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                    {formatFCFA(product.oldPriceXof)}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                État : <strong>{PRODUCT_CONDITION_LABELS[product.condition]}</strong> ·{' '}
                {activeStock > 0 ? (
                  <span className="font-medium text-[#16A36A]">
                    En stock ({activeStock} disponible(s))
                  </span>
                ) : (
                  <span className="font-medium text-red-600">Actuellement épuisé</span>
                )}
              </p>
            </div>

            {product.variants && product.variants.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Options / Variantes
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => setSelectedVariant(variant.label)}
                      className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        selectedVariant === variant.label
                          ? 'border-[#10243A] bg-[#10243A] text-white'
                          : 'border-slate-200 bg-white text-[#10243A] hover:border-slate-400'
                      }`}
                    >
                      {variant.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <div className="inline-flex h-11 items-center rounded-lg border border-slate-300 bg-white">
                <button
                  type="button"
                  aria-label="Diminuer"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-3 text-slate-600 hover:text-[#10243A]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="px-3 font-mono text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Augmenter"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, activeStock), q + 1))}
                  className="px-3 text-slate-600 hover:text-[#10243A]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <Button
                variant="primary"
                size="lg"
                className="flex-1"
                disabled={activeStock <= 0}
                onClick={() => void addToCart(product, quantity, selectedVariant)}
              >
                <ShoppingBag className="h-4 w-4" />
                Ajouter
              </Button>

              <button
                type="button"
                aria-label="Ajouter aux favoris"
                onClick={() => void toggleFavorite(product)}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  isFav
                    ? 'border-[#F28C28] bg-[#F28C28]/10 text-[#F28C28]'
                    : 'border-slate-300 bg-white text-slate-600 hover:text-[#10243A]'
                }`}
              >
                <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                aria-label="Comparer cet article"
                onClick={() => toggleCompareProduct(product)}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  isComparing
                    ? 'border-[#10243A] bg-[#10243A] text-white'
                    : 'border-slate-300 bg-white text-slate-600 hover:text-[#10243A]'
                }`}
              >
                <Scale className="h-4 w-4" />
              </button>
            </div>

            {/* WhatsApp Benin actions */}
            <div className="flex flex-wrap gap-2">
              <a
                href={buildProductSellerInquiryWhatsAppLink(store, product)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#16A36A] hover:bg-emerald-100"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Question boutique WhatsApp
              </a>
              <a
                href={buildProductShareWhatsAppLink(product)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#10243A] hover:bg-[#F5F7FA]"
              >
                <Share2 className="h-3.5 w-3.5" />
                Partager
              </a>
            </div>

            <div className="rounded-lg bg-[#F5F7FA] p-3.5 text-xs text-slate-600 flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A36A] mt-0.5" />
              <span>
                Prix calculé côté serveur en FCFA · Contrôle du stock au moment de la validation ·
                Mobile Money, carte ou paiement à la livraison.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Description & Technical Attributes */}
      <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold text-[#10243A]">
            Description détaillée
          </h2>
          <p className="text-sm font-medium text-slate-700">{product.shortDescription}</p>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">
            {product.description}
          </p>

          {product.attributes && product.attributes.length > 0 && (
            <div className="pt-4 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-[#10243A]">Caractéristiques</h3>
              <dl className="mt-3 divide-y divide-slate-100 border-t border-slate-100 text-sm">
                {product.attributes.map((attr, idx) => (
                  <div key={idx} className="flex justify-between py-2.5 gap-4">
                    <dt className="text-slate-500">{attr.key}</dt>
                    <dd className="font-medium text-[#10243A] text-right">{attr.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        {/* Verified Customer Reviews */}
        <div className="lg:col-span-5 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#10243A]">Avis clients</h2>
            <span className="text-xs font-medium text-slate-500">
              {reviews.length} avis publié(s)
            </span>
          </div>

          <form onSubmit={handleSubmit(onSubmitReview)} className="space-y-3 border-b border-slate-100 pb-6">
            <FormField label="Votre note" error={errors.rating?.message}>
              <select {...register('rating', { valueAsNumber: true })} className={inputClassName}>
                <option value={5}>5 / 5 — Excellent</option>
                <option value={4}>4 / 5 — Très bien</option>
                <option value={3}>3 / 5 — Correct</option>
                <option value={2}>2 / 5 — Passable</option>
                <option value={1}>1 / 5 — Insuffisant</option>
              </select>
            </FormField>
            <FormField label="Votre commentaire" error={errors.comment?.message}>
              <textarea
                {...register('comment')}
                rows={3}
                placeholder="Partagez votre expérience avec ce produit..."
                className={inputClassName}
              />
            </FormField>
            <FormField label="Photo du produit reçu (URL https://, optionnel)" error={errors.imageUrl?.message}>
              <input
                {...register('imageUrl')}
                placeholder="https://..."
                className={inputClassName}
              />
            </FormField>
            {!firebaseUser ? (
              <AlertBanner
                tone="info"
                message="Connectez-vous pour publier un avis vérifié sur cet article."
              />
            ) : null}
            <Button type="submit" variant="secondary" size="sm" disabled={isSubmitting}>
              Publier mon avis
            </Button>
          </form>

          {reviewsLoading ? (
            <p className="text-sm text-slate-500">Chargement des avis...</p>
          ) : reviews.length === 0 ? (
            <p className="text-sm text-slate-500">
              Aucun avis client pour le moment. Soyez le premier à évaluer cet article.
            </p>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => {
                const isAuthor = firebaseUser?.uid === rev.authorUid;
                return (
                  <div key={rev.id} className="border-b border-slate-100 pb-4 last:border-0">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#10243A]">{rev.authorName}</span>
                        {rev.isVerifiedPurchase && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#16A36A]">
                            <CheckCircle2 className="h-3 w-3" />
                            Achat vérifié
                          </span>
                        )}
                      </div>
                      <span>{formatDateFr(rev.createdAt)}</span>
                    </div>

                    <div className="mt-1 flex items-center gap-1 text-[#F28C28]">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>

                    {editingReviewId === rev.id ? (
                      <div className="mt-2 space-y-2">
                        <select
                          value={editRating}
                          onChange={(e) => setEditRating(Number(e.target.value))}
                          className={inputClassName}
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                        <textarea
                          rows={2}
                          value={editComment}
                          onChange={(e) => setEditComment(e.target.value)}
                          className={inputClassName}
                        />
                        <div className="flex gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => void handleSaveEditReview(rev)}
                          >
                            Enregistrer
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingReviewId(null)}
                          >
                            Annuler
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-sm text-slate-600">{rev.comment}</p>
                    )}

                    {rev.imageUrl && isSafeUrl(rev.imageUrl) && (
                      <img
                        src={rev.imageUrl}
                        alt={`Photo client ${rev.authorName}`}
                        referrerPolicy="no-referrer"
                        className="mt-2 h-24 w-24 rounded-lg border border-slate-200 object-cover"
                      />
                    )}

                    {rev.sellerReply && (
                      <div className="mt-2 rounded-lg border border-slate-200 bg-[#F5F7FA] p-2.5 text-xs">
                        <p className="font-semibold text-[#10243A]">Réponse de {product.storeName} :</p>
                        <p className="mt-0.5 text-slate-600">{rev.sellerReply}</p>
                      </div>
                    )}

                    <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400">
                      {isAuthor && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReviewId(rev.id);
                              setEditComment(rev.comment);
                              setEditRating(rev.rating);
                            }}
                            className="inline-flex items-center gap-1 hover:text-[#10243A] cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            Modifier
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteProductReview(rev.id);
                              setReviews((prev) => prev.filter((r) => r.id !== rev.id));
                              showToast('Avis supprimé.', 'info');
                            }}
                            className="inline-flex items-center gap-1 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            Supprimer
                          </button>
                        </>
                      )}
                      {firebaseUser && !isAuthor && (
                        <button
                          type="button"
                          onClick={async () => {
                            await reportProductReview(rev.id, rev.reportCount || 0);
                            showToast('Signalement transmis à la modération.', 'info');
                          }}
                          className="inline-flex items-center gap-1 hover:text-amber-700 cursor-pointer"
                        >
                          <Flag className="h-3 w-3" />
                          Signaler
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Similar Products */}
      {similarProducts.length > 0 && (
        <section className="mt-16 border-t border-slate-200 pt-10">
          <h2 className="font-display text-2xl font-bold text-[#10243A]">Produits similaires</h2>
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {similarProducts.map((p) => (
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
