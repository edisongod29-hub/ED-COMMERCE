import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { PWAInstallButton } from '../ui/PwaControls.tsx';

export function Footer() {
  const { navigate } = useMarketplace();

  return (
    <footer className="mt-20 border-t border-slate-200 bg-[#10243A] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="md:col-span-1">
            <p className="font-display text-lg font-bold tracking-tight text-white">ED-COMMERCE</p>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Le commerce sans frontières.
            </p>
            <p className="mt-4 text-xs text-slate-400 leading-relaxed">
              Cotonou, Bénin · Extension Afrique de l&apos;Ouest · Devise officielle FCFA (XOF).
            </p>
            <PWAInstallButton />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Marketplace</h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'catalog' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Catalogue des produits
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'categories' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Toutes les catégories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'stores' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Boutiques vérifiées
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'promotions' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Promotions en cours
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'publications' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Annonces officielles
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Aide &amp; Informations</h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'about' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  À propos d&apos;ED-COMMERCE
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'faq' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Foire aux questions (FAQ)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'contact' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Contact &amp; Réclamations
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'returns' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Retours &amp; Remboursements
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Conformité &amp; Espaces</h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'terms' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Conditions générales (CGU)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'privacy' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Politique de confidentialité
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'workspace', space: 'SELLER' })}
                  className="text-[#F28C28] hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Devenir vendeur partenaire
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} ED-COMMERCE. Tous droits réservés.</p>
          <p>Mobile Money, Carte &amp; Paiement à la livraison · Contrôle qualité vendeurs vérifiés</p>
        </div>
      </div>
    </footer>
  );
}
