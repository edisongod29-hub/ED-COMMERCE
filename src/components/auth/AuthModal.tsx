import React, { useState } from 'react';
import {
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../../lib/firebase.ts';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { AlertBanner, Button, FormField, inputClassName, Modal } from '../ui/Primitives.tsx';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, showToast } = useMarketplace();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleGoogle = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      setAuthModalOpen(false);
      showToast('Connexion réussie. Bienvenue sur ED-COMMERCE.', 'success');
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Impossible de finaliser la connexion Google.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      if (mode === 'reset') {
        await requestPasswordReset(email.trim());
        setInfoMsg(
          'Si un compte correspond à cet e-mail, un lien de réinitialisation vient d’être envoyé.',
        );
      } else if (mode === 'register') {
        if (displayName.trim().length < 2) {
          throw new Error('Veuillez saisir votre nom complet (min. 2 caractères).');
        }
        await signUpWithEmail(email.trim(), password, displayName);
        setInfoMsg(
          'Compte créé ! Un e-mail de vérification vient d’être envoyé. Vérifiez votre boîte mail avant de commander.',
        );
      } else {
        await signInWithEmail(email.trim(), password);
        setAuthModalOpen(false);
        showToast('Connexion réussie.', 'success');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('operation-not-allowed')) {
        setErrorMsg(
          "La connexion par e-mail/mot de passe n'est pas encore activée dans Firebase Console (Authentication > Sign-in method). Utilisez « Continuer avec Google » ci-dessous pour accéder immédiatement.",
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={authModalOpen}
      onClose={() => setAuthModalOpen(false)}
      title="Accès à votre compte ED-COMMERCE"
    >
      <div className="space-y-5">
        <div className="space-y-2">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={handleGoogle}
            disabled={loading}
          >
            Continuer avec Google
          </Button>
          <p className="text-center text-xs text-slate-500">
            Accès instantané client, vendeur et gestion de vos commandes.
          </p>
        </div>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="mx-3 shrink-0 text-xs text-slate-400">ou par e-mail</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <div className="flex gap-1 rounded-lg bg-[#F5F7FA] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Inscription
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('reset');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'reset' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Mot de passe oublié
          </button>
        </div>

        {errorMsg && <AlertBanner tone="error" message={errorMsg} />}
        {infoMsg && <AlertBanner tone="success" message={infoMsg} />}

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <FormField label="Nom complet">
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex: Kossi Adjavon"
                className={inputClassName}
              />
            </FormField>
          )}

          <FormField label="Adresse e-mail">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.bj"
              className={inputClassName}
            />
          </FormField>

          {mode !== 'reset' && (
            <FormField label="Mot de passe">
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 caractères minimum"
                className={inputClassName}
              />
            </FormField>
          )}

          <Button type="submit" variant="primary" className="w-full" disabled={loading}>
            {mode === 'login'
              ? 'Se connecter'
              : mode === 'register'
                ? 'Créer mon compte'
                : 'Envoyer le lien de réinitialisation'}
          </Button>
        </form>
      </div>
    </Modal>
  );
}
