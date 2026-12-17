import React, { useState } from 'react';
import { Check, CreditCard, Loader2, ShieldCheck, X } from 'lucide-react';
import { PaymentGateway, PricingPlan } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  plans: PricingPlan[];
  isSignedInWithGoogle: boolean;
  onRequestGoogleSignIn: () => void;
  onCompletePurchase: (
    planId: 'single_pass' | 'student_pro',
    gateway: PaymentGateway,
    amountUsd: number
  ) => Promise<void>;
}

export const CheckoutModal: React.FC<Props> = ({
  open,
  onClose,
  plans,
  isSignedInWithGoogle,
  onRequestGoogleSignIn,
  onCompletePurchase,
}) => {
  const paidPlans = plans.filter(
    (p) => (p.id === 'single_pass' || p.id === 'student_pro') && p.isActive
  );
  const [selectedPlanId, setSelectedPlanId] = useState<'single_pass' | 'student_pro'>(
    'student_pro'
  );
  const [gateway, setGateway] = useState<PaymentGateway>('stripe');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const chosenPlan =
    paidPlans.find((p) => p.id === selectedPlanId) || paidPlans[0];

  const handleCheckout = async () => {
    if (!chosenPlan) return;
    if (!isSignedInWithGoogle) {
      onRequestGoogleSignIn();
      return;
    }
    setProcessing(true);
    setError(null);
    try {
      await onCompletePurchase(
        chosenPlan.id as 'single_pass' | 'student_pro',
        gateway,
        chosenPlan.priceUsd
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Unlock Submission-Ready Exports
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Remove preview watermarks and download clean A4 PDF, editable DOCX, and LaTeX files
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Plan Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {paidPlans.map((plan) => {
              const active = chosenPlan?.id === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() =>
                    setSelectedPlanId(plan.id as 'single_pass' | 'student_pro')
                  }
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    active
                      ? 'border-blue-700 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{plan.name}</span>
                    <span className="font-academic-mono text-lg font-bold text-slate-900 tabular-nums">
                      ${plan.priceUsd.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{plan.subtitle}</p>
                  <ul className="mt-3 space-y-1.5">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                        <Check className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {/* Payment Gateway Selector (FR-6.3) */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Payment Gateway
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'stripe', label: 'Card / Stripe' },
                  { id: 'paypal', label: 'PayPal' },
                  { id: 'sslcommerz_bkash', label: 'SSLCommerz / bKash' },
                ] as { id: PaymentGateway; label: string }[]
              ).map((gw) => (
                <button
                  key={gw.id}
                  type="button"
                  onClick={() => setGateway(gw.id)}
                  className={`px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors ${
                    gateway === gw.id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {gw.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Instant unlock applied to your account & active document</span>
            </div>
            <button
              type="button"
              onClick={handleCheckout}
              disabled={processing}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {processing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CreditCard className="w-4 h-4" />
              )}
              {isSignedInWithGoogle
                ? `Pay $${chosenPlan?.priceUsd.toFixed(2) || '0.00'} & Unlock`
                : 'Sign In with Google to Checkout'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
