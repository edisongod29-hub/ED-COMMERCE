import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';

export function Header() {
  const {
    route,
    navigate,
    firebaseUser,
    profile,
    cart,
    setCartDrawerOpen,
    setAuthModalOpen,
  } = useMarketplace();
  const [mobileOpen, setMobileOpen] = useState(false);

  const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  const navItems: Array<{ label: string; active: boolean; onClick: () => void }> = [
    {
      label: 'Catalogue',
      active: route.name === 'catalog',
      onClick: () => navigate({ name: 'catalog' }),
    },
    {
      label: 'Catégories',
      active: route.name === 'categories',
      onClick: () => navigate({ name: 'categories' }),
    },
    {
      label: 'Boutiques',
      active: route.name === 'stores' || route.name === 'store',
      onClick: () => navigate({ name: 'stores' }),
    },
    {
      label: 'Promotions',
      active: route.name === 'promotions',
      onClick: () => navigate({ name: 'promotions' }),
    },
    {
      label: 'À propos',
      active: route.name === 'about',
      onClick: () => navigate({ name: 'about' }),
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-6 sm:px-6 lg:gap-8 lg:px-8">
        {/* Zone 1 : Single text element wordmark */}
        <button
          type="button"
          onClick={() => navigate({ name: 'home' })}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#10243A] whitespace-nowrap shrink-0 cursor-pointer"
        >
          ED-COMMERCE
        </button>

        {/* Zone 2 : 5 concise single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-[#10243A] ${
                item.active ? 'text-[#10243A] font-semibold' : ''
              }`}
            >
              {item.label}
              {item.active && (
                <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[#F28C28]" />
              )}
            </button>
          ))}
        </nav>

        {/* Zone 3 : Primary action + Cart access */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            aria-label="Ouvrir le panier"
            className="inline-flex h-10 items-center gap-1.5 sm:gap-2 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 text-sm font-medium text-[#10243A] hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4 text-[#10243A]" />
            <span className="hidden sm:inline">Panier</span>
            <span className="font-mono text-xs font-semibold text-[#F28C28] tabular-nums">
              {itemCount}
            </span>
          </button>

          {firebaseUser ? (
            <button
              type="button"
              onClick={() => navigate({ name: 'workspace' })}
              className="inline-flex h-10 items-center rounded-lg bg-[#10243A] px-3 sm:px-4 text-sm font-medium text-white hover:bg-[#1a3656] whitespace-nowrap shrink-0 cursor-pointer max-w-[130px] sm:max-w-[160px] truncate"
            >
              {profile?.displayName || 'Mon Espace'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex h-10 items-center rounded-lg bg-[#F28C28] px-3 sm:px-4 text-sm font-medium text-white hover:bg-[#dc7a1a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Connexion
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Menu mobile"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-[#10243A] lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-2">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.onClick();
                  setMobileOpen(false);
                }}
                className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                  item.active ? 'bg-[#F5F7FA] text-[#10243A]' : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
