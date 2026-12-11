import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import { createSupportTicket } from '../../services/workspaceService.ts';
import { supportTicketSchema } from '../../validations/marketplace.ts';
import { AlertBanner, Button, FormField, inputClassName } from '../../components/ui/Primitives.tsx';
import type { z } from 'zod';

type ContactForm = z.infer<typeof supportTicketSchema>;

export function FaqPage() {
  const faqs = [
    {
      q: 'Comment fonctionne le panier mono-vendeur ?',
      a: "Pour garantir une préparation rapide et des frais de livraison cohérents, chaque commande regroupe des articles d'une seule boutique. Si vous souhaitez commander auprès d'une autre boutique, finalisez votre panier actuel ou videz-le avant de continuer.",
    },
    {
      q: 'Comment sont calculés les prix et les frais de livraison ?',
      a: 'Tous les prix sont exprimés en Francs CFA (FCFA / XOF). Lors de la validation de votre commande, le système recalcule le sous-total et la livraison directement depuis la base de données pour prévenir toute erreur.',
    },
    {
      q: 'Comment devenir vendeur sur ED-COMMERCE ?',
      a: "Connectez-vous à votre compte puis accédez à l'Espace Vendeur pour enregistrer votre boutique et déposer un justificatif (CNI, RCCM, IFU ou passeport). Après validation par notre équipe d'administration, vous pourrez publier vos articles.",
    },
    {
      q: 'Quelles villes sont desservies au Bénin ?',
      a: 'Nos boutiques livrent à Cotonou, Abomey-Calavi, Porto-Novo, Parakou, Bohicon, Ouidah, Natitingou, Lokossa, Djougou et Kandi, avec extension progressive vers l’Afrique de l’Ouest.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-[#10243A]">Foire aux questions</h1>
      <p className="mt-2 text-sm text-slate-500">
        Réponses claires sur les achats, les livraisons et la vente sur ED-COMMERCE.
      </p>
      <div className="mt-8 space-y-4">
        {faqs.map((item) => (
          <div key={item.q} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-[#10243A]">{item.q}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactPage() {
  const { firebaseUser, profile, privateInfo, showToast } = useMarketplace();
  const [sentTicketId, setSentTicketId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    getFieldState,
    formState: { errors, isSubmitting },
  } = useForm<ContactForm>({
    resolver: zodResolver(supportTicketSchema),
    defaultValues: {
      userName: '',
      userEmail: '',
      orderId: '',
      subject: '',
      category: 'general',
      description: '',
    },
  });

  const syncedName = profile?.displayName || firebaseUser?.displayName || '';
  const syncedEmail = privateInfo?.email || firebaseUser?.email || '';

  useEffect(() => {
    if (!getFieldState('userName').isDirty && getValues('userName') !== syncedName) {
      setValue('userName', syncedName);
    }
    if (!getFieldState('userEmail').isDirty && getValues('userEmail') !== syncedEmail) {
      setValue('userEmail', syncedEmail);
    }
  }, [getFieldState, getValues, setValue, syncedEmail, syncedName]);

  const onSubmit = async (data: ContactForm) => {
    setSubmitError(null);
    try {
      const ticket = await createSupportTicket({
        userId: firebaseUser?.uid,
        userName: data.userName,
        userEmail: data.userEmail,
        orderId: data.orderId,
        subject: data.subject,
        category: data.category,
        description: data.description,
      });
      setSentTicketId(ticket.id);
      reset();
      showToast('Votre demande a été enregistrée auprès du support.', 'success');
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Impossible d'envoyer votre message.",
      );
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-[#10243A]">
        Contact &amp; Support Client
      </h1>
      <p className="mt-2 text-sm text-slate-500">
        Signalez un problème sur une commande ou posez une question à notre équipe de Cotonou.
      </p>

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        {sentTicketId && (
          <div className="mb-6">
            <AlertBanner
              tone="success"
              title="Ticket enregistré"
              message={`Référence de suivi : ${sentTicketId}. Notre équipe support vous répondra rapidement.`}
            />
          </div>
        )}
        {submitError && (
          <div className="mb-6">
            <AlertBanner tone="error" message={submitError} />
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Votre nom" error={errors.userName?.message}>
              <input {...register('userName')} className={inputClassName} />
            </FormField>
            <FormField label="Adresse e-mail" error={errors.userEmail?.message}>
              <input type="email" {...register('userEmail')} className={inputClassName} />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Catégorie" error={errors.category?.message}>
              <select {...register('category')} className={inputClassName}>
                <option value="general">Question générale</option>
                <option value="order_issue">Suivi ou incident commande</option>
                <option value="refund">Demande de remboursement</option>
                <option value="seller_inquiry">Vérification vendeur</option>
                <option value="technical">Assistance technique</option>
              </select>
            </FormField>
            <FormField label="Numéro de commande (optionnel)" error={errors.orderId?.message}>
              <input {...register('orderId')} placeholder="Ex: ED-842190" className={inputClassName} />
            </FormField>
          </div>

          <FormField label="Objet" error={errors.subject?.message}>
            <input {...register('subject')} className={inputClassName} />
          </FormField>

          <FormField label="Message détaillé" error={errors.description?.message}>
            <textarea {...register('description')} rows={4} className={inputClassName} />
          </FormField>

          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? 'Envoi en cours...' : 'Envoyer au support'}
          </Button>
        </form>
      </div>
    </div>
  );
}

export function InstitutionalPage({ page }: { page: 'about' | 'terms' | 'privacy' | 'returns' }) {
  const content: Record<
    'about' | 'terms' | 'privacy' | 'returns',
    { title: string; subtitle: string; sections: Array<{ heading: string; body: string }> }
  > = {
    about: {
      title: "À propos d'ED-COMMERCE",
      subtitle: 'Le commerce sans frontières — Bénin & Afrique de l’Ouest.',
      sections: [
        {
          heading: 'Notre mission',
          body: 'ED-COMMERCE connecte les commerçants, artisans et marques technologiques du Bénin avec les acheteurs locaux et régionaux sur une infrastructure fiable, transparente et sécurisée en FCFA.',
        },
        {
          heading: 'Confiance et vérification',
          body: 'Chaque boutique partenaire fait l’objet d’une vérification documentaire préalable par nos administrateurs avant la mise en vente publique de son catalogue.',
        },
      ],
    },
    terms: {
      title: "Conditions générales d'utilisation (CGU)",
      subtitle: 'Règles régissant les acheteurs, vendeurs et livreurs sur ED-COMMERCE.',
      sections: [
        {
          heading: '1. Rôle de la plateforme',
          body: 'ED-COMMERCE agit en tant que marketplace multi-vendeurs mettant en relation des acheteurs et des boutiques partenaires vérifiées, moyennant une commission variable calculée sur chaque vente réalisée.',
        },
        {
          heading: '2. Prix et disponibilité',
          body: 'Les prix en FCFA et niveaux de stock sont vérifiés côté serveur lors de la confirmation de commande. Aucune commande ne peut excéder le stock disponible.',
        },
      ],
    },
    privacy: {
      title: 'Politique de confidentialité',
      subtitle: 'Protection et cloisonnement des données personnelles.',
      sections: [
        {
          heading: 'Collecte minimale et isolation PII',
          body: 'Vos coordonnées personnelles (adresse e-mail, numéro de téléphone, adresses de livraison) sont isolées et protégées par contrôle d’accès strict. Elles ne sont partagées qu’avec la boutique et le livreur nécessaires au traitement de votre commande.',
        },
        {
          heading: 'Vos droits',
          body: 'Vous pouvez modifier vos informations personnelles, gérer vos adresses et consulter l’historique de vos données directement depuis votre espace client.',
        },
      ],
    },
    returns: {
      title: 'Politique de retour et remboursement',
      subtitle: 'Garantie acheteur et résolution des réclamations.',
      sections: [
        {
          heading: 'Délai de réclamation',
          body: 'En cas d’article non conforme ou endommagé à la réception, vous disposez d’un délai de 7 jours pour ouvrir un ticket de réclamation depuis votre espace client ou la page Contact.',
        },
        {
          heading: 'Médiation support',
          body: 'Notre équipe Support examine chaque litige avec la boutique concernée et assure le suivi jusqu’à résolution ou remboursement intégral.',
        },
      ],
    },
  };

  const docData = content[page];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-[#10243A]">{docData.title}</h1>
      <p className="mt-2 text-sm text-slate-500">{docData.subtitle}</p>
      <div className="mt-8 space-y-6">
        {docData.sections.map((sec) => (
          <section key={sec.heading} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-[#10243A]">{sec.heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{sec.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
