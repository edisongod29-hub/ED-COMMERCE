import { useState } from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { resendVerificationEmail } from '../../lib/firebase.ts';
import type { WorkspaceSpace } from '../../types/marketplace.ts';
import { AlertBanner, Button, EmptyState } from '../../components/ui/Primitives.tsx';
import { CustomerWorkspace } from './CustomerWorkspace.tsx';
import { SellerWorkspace } from './SellerWorkspace.tsx';
import { AdminSpace, DeliverySpace, SupportSpace } from './OperationsWorkspaces.tsx';

export function WorkspaceShell({ initialSpace }: { initialSpace?: WorkspaceSpace }) {
  const {
    authReady,
    firebaseUser,
    profile,
    roles,
    isAdmin,
    setAuthModalOpen,
    setSpace,
    signOutUser,
    showToast,
  } = useMarketplace();

  const [selectedSpace, setSelectedSpace] = useState<WorkspaceSpace>(
    initialSpace || profile?.activeSpace || 'CUSTOMER',
  );
  const [resending, setResending] = useState(false);

  if (!authReady) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-slate-500">
        Chargement de votre session...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          title="Connectez-vous pour accéder à votre espace"
          description="Accédez à vos commandes, adresses de livraison, boutique vendeur, messagerie support et paramètres de sécurité."
          action={
            <Button variant="primary" onClick={() => setAuthModalOpen(true)}>
              Se connecter ou créer un compte
            </Button>
          }
        />
      </div>
    );
  }

  const availableSpaces: Array<{ id: WorkspaceSpace; label: string }> = [
    { id: 'CUSTOMER', label: 'Espace Client' },
    { id: 'SELLER', label: 'Espace Vendeur' },
  ];

  if (isAdmin || roles.includes('DELIVERY_AGENT')) {
    availableSpaces.push({ id: 'DELIVERY_AGENT', label: 'Espace Livreur' });
  }
  if (isAdmin || roles.includes('SUPPORT_AGENT')) {
    availableSpaces.push({ id: 'SUPPORT_AGENT', label: 'Espace Support' });
  }
  if (isAdmin) {
    availableSpaces.push({ id: 'ADMIN', label: 'Administration' });
  }

  const currentSpace = availableSpaces.some((s) => s.id === selectedSpace)
    ? selectedSpace
    : 'CUSTOMER';

  const handleSwitch = async (next: WorkspaceSpace) => {
    setSelectedSpace(next);
    await setSpace(next);
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await resendVerificationEmail();
      showToast('E-mail de vérification envoyé.', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Impossible d'envoyer l'e-mail.",
        'error',
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {!firebaseUser.emailVerified && (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
            <p>
              Votre adresse e-mail n&apos;est pas encore vérifiée. Vérifiez votre boîte mail pour
              activer les commandes et les opérations vendeur.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleResend} disabled={resending}>
            {resending ? 'Envoi...' : "Renvoyer l'e-mail"}
          </Button>
        </div>
      )}

      {/* Workspace Switcher Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-center">
        <div>
          <p className="text-xs text-slate-500">
            Compte connecté · {firebaseUser.email}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#10243A]">
            {profile?.displayName || firebaseUser.displayName || 'Mon Espace ED-COMMERCE'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
            {availableSpaces.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => void handleSwitch(sp.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  currentSpace === sp.id
                    ? 'bg-[#10243A] text-white'
                    : 'text-slate-600 hover:bg-[#F5F7FA] hover:text-[#10243A]'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>

          <Button variant="outline" size="sm" onClick={() => void signOutUser()}>
            <LogOut className="h-3.5 w-3.5" />
            Déconnexion
          </Button>
        </div>
      </div>

      <div className="mt-8">
        {currentSpace === 'CUSTOMER' && <CustomerWorkspace />}
        {currentSpace === 'SELLER' && <SellerWorkspace />}
        {currentSpace === 'ADMIN' && isAdmin && <AdminSpace />}
        {currentSpace === 'SUPPORT_AGENT' && (isAdmin || roles.includes('SUPPORT_AGENT')) && (
          <SupportSpace />
        )}
        {currentSpace === 'DELIVERY_AGENT' && (isAdmin || roles.includes('DELIVERY_AGENT')) && (
          <DeliverySpace />
        )}
        {currentSpace !== 'CUSTOMER' &&
          currentSpace !== 'SELLER' &&
          !availableSpaces.some((s) => s.id === currentSpace) && (
            <AlertBanner tone="error" message="Accès non autorisé à cet espace." />
          )}
      </div>
    </div>
  );
}
