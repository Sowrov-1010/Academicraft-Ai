import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Check,
  FilePlus2,
  Loader2,
  LogOut,
  Save,
  Sparkles,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { CheckoutModal } from './components/CheckoutModal';
import { SectionBuilder } from './components/SectionBuilder';
import { SplitCanvasEditor } from './components/SplitCanvasEditor';
import { WorkspaceHistory } from './components/WorkspaceHistory';
import {
  createNewDocument,
  DEFAULT_PRICING_PLANS,
} from './lib/defaults';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
} from './lib/firebase';
import {
  countDocumentWords,
  deleteFirestoreDocument,
  deleteLocalDocument,
  executeCheckoutOrder,
  fetchPricingPlans,
  fetchUserDocuments,
  loadLocalDocuments,
  recordUserTokenUsage,
  saveFirestoreDocument,
  saveLocalDocument,
  syncFirebaseUserProfile,
} from './lib/storage';
import {
  AcademicDocument,
  PaymentGateway,
  PricingPlan,
  UserProfile,
} from './types';

type ActiveTab = 'builder' | 'editor' | 'history' | 'pricing' | 'admin';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [otpUser, setOtpUser] = useState<{
    uid: string;
    phoneNumber: string;
    displayName: string;
    token: string;
  } | null>(() => {
    try {
      const saved = localStorage.getItem('academicraft_otp_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [plans, setPlans] = useState<PricingPlan[]>(DEFAULT_PRICING_PLANS);

  const [documents, setDocuments] = useState<AcademicDocument[]>(() => {
    const local = loadLocalDocuments();
    return local.length > 0 ? local : [createNewDocument('local_guest', 'lab_report', false)];
  });
  const [activeDocId, setActiveDocId] = useState<string>(() => {
    const local = loadLocalDocuments();
    return local[0]?.id || '';
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('editor');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [isDraftingAll, setIsDraftingAll] = useState(false);
  const [savingCloud, setSavingCloud] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [appError, setAppError] = useState<string | null>(null);
  const firestoreSyncedIds = useRef<Set<string>>(new Set());

  const activeDoc =
    documents.find((d) => d.id === activeDocId) || documents[0];

  useEffect(() => {
    if (!activeDocId && documents[0]) {
      setActiveDocId(documents[0].id);
    }
  }, [activeDocId, documents]);

  const isAdmin = Boolean(
    firebaseUser?.email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser?.emailVerified
  );

  const canExportClean = Boolean(
    activeDoc?.unlockedExport ||
      userProfile?.planTier === 'student_pro' ||
      isAdmin
  );

  // Load dynamic pricing plans on startup
  useEffect(() => {
    fetchPricingPlans().then(setPlans).catch(() => {});
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const profile = await syncFirebaseUserProfile({
            uid: user.uid,
            displayName: user.displayName || user.email?.split('@')[0] || 'Researcher',
            email: user.email || undefined,
            photoUrl: user.photoURL || undefined,
          });
          setUserProfile(profile);
          const remoteDocs = await fetchUserDocuments(user.uid);
          remoteDocs.forEach((d) => firestoreSyncedIds.current.add(d.id));
          if (remoteDocs.length > 0) {
            setDocuments(remoteDocs);
            setActiveDocId(remoteDocs[0].id);
          }
        } catch (err) {
          setAppError(err instanceof Error ? err.message : 'Unable to sync profile.');
        }
      } else {
        setUserProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const updateActiveDocument = useCallback(
    (updater: (prev: AcademicDocument) => AcademicDocument) => {
      setDocuments((prevList) =>
        prevList.map((item) => {
          if (item.id !== activeDoc.id) return item;
          const next = updater(item);
          const withWordCount: AcademicDocument = {
            ...next,
            wordCount: countDocumentWords(next),
            updatedAtIso: new Date().toISOString(),
          };
          saveLocalDocument(withWordCount);
          return withWordCount;
        })
      );
    },
    [activeDoc.id]
  );

  const handleSaveToCloud = async (docToSave: AcademicDocument = activeDoc) => {
    saveLocalDocument(docToSave);
    if (!firebaseUser) {
      setSaveFeedback('Saved locally');
      setTimeout(() => setSaveFeedback(null), 2200);
      return;
    }
    setSavingCloud(true);
    setAppError(null);
    try {
      await saveFirestoreDocument(docToSave, firebaseUser.uid);
      firestoreSyncedIds.current.add(docToSave.id);
      setSaveFeedback('Synced to cloud');
      setTimeout(() => setSaveFeedback(null), 2200);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Cloud save failed');
    } finally {
      setSavingCloud(false);
    }
  };

  // Debounced auto-save when signed in (1.5s)
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeDoc) return;
    const timer = setTimeout(() => {
      saveFirestoreDocument(activeDoc, firebaseUser.uid)
        .then(() => firestoreSyncedIds.current.add(activeDoc.id))
        .catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [authReady, firebaseUser, activeDoc]);

  const handleTokensUsed = useCallback(
    (tokens: number) => {
      if (tokens <= 0) return;
      setUserProfile((prev) =>
        prev ? { ...prev, tokensUsed: (prev.tokensUsed || 0) + tokens } : prev
      );
      if (firebaseUser) {
        recordUserTokenUsage(firebaseUser.uid, tokens).catch(() => {});
      }
    },
    [firebaseUser]
  );

  const handleDraftAllSections = async () => {
    if (!activeDoc || activeDoc.sections.length === 0) return;
    setIsDraftingAll(true);
    setAppError(null);
    try {
      const outline = activeDoc.sections.map((s) => s.title);
      const results = await Promise.all(
        activeDoc.sections.map(async (sec) => {
          const res = await fetch('/api/ai/draft-section', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sectionTitle: sec.title,
              documentTitle: activeDoc.metadata.title,
              courseName: activeDoc.metadata.courseName,
              category: activeDoc.category,
              burstinessLevel: activeDoc.burstinessLevel,
              existingOutline: outline,
            }),
          });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error || `Failed drafting ${sec.title}`);
          return {
            id: sec.id,
            content: String(json.content || ''),
            tokens: Number(json.tokensEstimated || 220),
          };
        })
      );

      const totalTokens = results.reduce((acc, r) => acc + r.tokens, 0);
      handleTokensUsed(totalTokens);

      updateActiveDocument((prev) => ({
        ...prev,
        tokensUsed: (prev.tokensUsed || 0) + totalTokens,
        sections: prev.sections.map((sec) => {
          const hit = results.find((r) => r.id === sec.id);
          return hit ? { ...sec, content: hit.content } : sec;
        }),
      }));
      setActiveTab('editor');
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Batch drafting failed.');
    } finally {
      setIsDraftingAll(false);
    }
  };

  const handleCreateNewDocument = (category: 'assignment' | 'lab_report') => {
    const owner = firebaseUser?.uid || otpUser?.uid || 'local_guest';
    const nextDoc = createNewDocument(
      owner,
      category,
      userProfile?.planTier === 'student_pro' || isAdmin
    );
    saveLocalDocument(nextDoc);
    setDocuments((prev) => [nextDoc, ...prev]);
    setActiveDocId(nextDoc.id);
    setActiveTab('builder');
  };

  const handleDeleteDocument = async (docId: string) => {
    deleteLocalDocument(docId);
    if (firebaseUser && firestoreSyncedIds.current.has(docId)) {
      await deleteFirestoreDocument(docId).catch(() => {});
    }
    setDocuments((prev) => {
      const remaining = prev.filter((d) => d.id !== docId);
      if (remaining.length === 0) {
        const fresh = createNewDocument(
          firebaseUser?.uid || otpUser?.uid || 'local_guest',
          'lab_report',
          false
        );
        setActiveDocId(fresh.id);
        return [fresh];
      }
      if (activeDocId === docId) {
        setActiveDocId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleToggleDocumentStatus = (docItem: AcademicDocument) => {
    const nextStatus: AcademicDocument['status'] =
      docItem.status === 'completed' ? 'in_progress' : 'completed';
    setDocuments((prev) =>
      prev.map((d) => {
        if (d.id !== docItem.id) return d;
        const updated: AcademicDocument = {
          ...d,
          status: nextStatus,
          updatedAtIso: new Date().toISOString(),
        };
        saveLocalDocument(updated);
        if (firebaseUser) {
          saveFirestoreDocument(updated, firebaseUser.uid).catch(() => {});
        }
        return updated;
      })
    );
  };

  const handleCompleteCheckout = async (
    planId: 'single_pass' | 'student_pro',
    gateway: PaymentGateway,
    amountUsd: number
  ) => {
    if (!firebaseUser) return;
    await executeCheckoutOrder({
      userId: firebaseUser.uid,
      userEmail: firebaseUser.email || '',
      planId,
      amountUsd,
      gateway,
      documentId: activeDoc.id,
      hasFirestoreDoc: firestoreSyncedIds.current.has(activeDoc.id),
    });

    setUserProfile((prev) =>
      prev
        ? {
            ...prev,
            planTier: planId,
            creditsRemaining: planId === 'student_pro' ? 40 : 1,
          }
        : prev
    );

    updateActiveDocument((prev) => ({ ...prev, unlockedExport: true }));
    if (!firestoreSyncedIds.current.has(activeDoc.id)) {
      await saveFirestoreDocument({ ...activeDoc, unlockedExport: true }, firebaseUser.uid);
      firestoreSyncedIds.current.add(activeDoc.id);
    }
    setSaveFeedback('Export unlocked');
    setTimeout(() => setSaveFeedback(null), 3000);
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    if (otpUser) {
      localStorage.removeItem('academicraft_otp_session');
      setOtpUser(null);
    }
  };

  const currentAccountName =
    firebaseUser?.displayName ||
    firebaseUser?.email ||
    otpUser?.displayName ||
    null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: Single-row, 3-zone layout */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8 no-print">
        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          AcademiCraft AI
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              activeTab === 'builder'
                ? 'text-slate-900 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            Cover & Outline
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('editor')}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              activeTab === 'editor'
                ? 'text-slate-900 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            Canvas Studio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              activeTab === 'history'
                ? 'text-slate-900 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            History
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              activeTab === 'pricing'
                ? 'text-slate-900 border-b-2 border-blue-700'
                : 'hover:text-slate-900'
            }`}
          >
            Pricing
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeTab === 'admin'
                  ? 'text-slate-900 border-b-2 border-blue-700'
                  : 'hover:text-slate-900'
              }`}
            >
              Admin
            </button>
          )}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {currentAccountName ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Mobile Navigation Strip */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-slate-600 no-print">
        {(['builder', 'editor', 'history', 'pricing'] as ActiveTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setActiveTab(t)}
            className={`whitespace-nowrap shrink-0 py-1 ${
              activeTab === t ? 'text-blue-700 font-semibold' : ''
            }`}
          >
            {t === 'builder'
              ? 'Cover & Outline'
              : t === 'editor'
              ? 'Canvas Studio'
              : t === 'history'
              ? 'History'
              : 'Pricing'}
          </button>
        ))}
        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className={`whitespace-nowrap shrink-0 py-1 ${
              activeTab === 'admin' ? 'text-blue-700 font-semibold' : ''
            }`}
          >
            Admin
          </button>
        )}
      </div>

      {/* Workspace Context Bar (Unboxed Metadata + Save / Quick Actions) */}
      <div className="bg-slate-100/70 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
        <div className="flex flex-wrap items-center gap-2 text-slate-600 min-w-0">
          <span className="font-semibold text-slate-900 truncate max-w-[320px]">
            {activeDoc.metadata.title || 'Untitled Document'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-academic-mono">{activeDoc.metadata.courseCode}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{activeDoc.wordCount} words</span>
          {currentAccountName && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-slate-800 font-medium">{currentAccountName}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-medium text-blue-700">
            {isAdmin
              ? 'Admin Access'
              : userProfile?.planTier === 'student_pro'
              ? 'Student Pro'
              : activeDoc.unlockedExport
              ? 'Single Pass Unlocked'
              : 'Free Preview'}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {saveFeedback && (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <Check className="w-3.5 h-3.5" />
              {saveFeedback}
            </span>
          )}
          <button
            type="button"
            onClick={() => handleCreateNewDocument(activeDoc.category)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New Draft
          </button>
          <button
            type="button"
            onClick={() => handleSaveToCloud(activeDoc)}
            disabled={savingCloud}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {savingCloud ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save Draft
          </button>
        </div>
      </div>

      {appError && (
        <div className="max-w-[1400px] w-full mx-auto px-6 pt-4 no-print">
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-2.5 rounded-lg flex items-center justify-between">
            <span className="break-words">{appError}</span>
            <button
              type="button"
              onClick={() => setAppError(null)}
              className="underline font-medium ml-4 shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6">
        {activeTab === 'builder' && (
          <SectionBuilder
            document={activeDoc}
            onChange={updateActiveDocument}
            onDraftAllSections={handleDraftAllSections}
            isDraftingAll={isDraftingAll}
            onTokensUsed={handleTokensUsed}
          />
        )}

        {activeTab === 'editor' && (
          <SplitCanvasEditor
            document={activeDoc}
            onChange={updateActiveDocument}
            canExportClean={canExportClean}
            onOpenPaywall={() => setCheckoutModalOpen(true)}
            onTokensUsed={handleTokensUsed}
          />
        )}

        {activeTab === 'history' && (
          <WorkspaceHistory
            documents={documents}
            activeDocumentId={activeDoc.id}
            onSelectDocument={(docItem) => {
              setActiveDocId(docItem.id);
              setActiveTab('editor');
            }}
            onCreateNew={handleCreateNewDocument}
            onDeleteDocument={handleDeleteDocument}
            onToggleStatus={handleToggleDocumentStatus}
          />
        )}

        {activeTab === 'pricing' && (
          <div className="space-y-6 no-print">
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Plans & Academic Export Tiers
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Draft and preview every document for free. Upgrade when you are ready to export watermark-free A4 PDFs, DOCX, and LaTeX source files.
                </p>
              </div>
              {!canExportClean && (
                <button
                  type="button"
                  onClick={() => setCheckoutModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Unlock Exports
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {plans.map((plan) => {
                const isCurrent =
                  (userProfile?.planTier || 'free') === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`bg-white rounded-xl p-6 border flex flex-col justify-between ${
                      plan.id === 'student_pro'
                        ? 'border-blue-700'
                        : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="uppercase tracking-wider font-medium">
                          {plan.billingCycle === 'monthly'
                            ? 'Monthly Subscription'
                            : plan.billingCycle === 'one_time'
                            ? 'Single Report'
                            : 'Starter'}
                        </span>
                        {isCurrent && (
                          <span className="font-semibold text-blue-700">Current Plan</span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-2">{plan.name}</h3>
                      <p className="text-xs text-slate-500 mt-1">{plan.subtitle}</p>
                      <div className="mt-4 pb-4 border-b border-slate-100 flex items-baseline gap-1.5">
                        <span className="font-academic-mono text-3xl font-bold text-slate-900 tabular-nums">
                          ${plan.priceUsd.toFixed(2)}
                        </span>
                        <span className="text-xs text-slate-500">
                          {plan.billingCycle === 'monthly'
                            ? '/ month'
                            : plan.billingCycle === 'one_time'
                            ? '/ document'
                            : 'forever'}
                        </span>
                      </div>
                      <ul className="mt-4 space-y-2.5 text-xs text-slate-700">
                        <li className="font-medium text-slate-900 tabular-nums">
                          Quota: {plan.monthlyQuota} full AI documents
                        </li>
                        {plan.features.map((f, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={plan.id === 'free' || isCurrent}
                      onClick={() => setCheckoutModalOpen(true)}
                      className={`mt-6 w-full py-2.5 px-4 text-xs font-semibold rounded-lg transition-colors ${
                        plan.id === 'free' || isCurrent
                          ? 'bg-slate-100 text-slate-500 cursor-default'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {isCurrent
                        ? 'Active Tier'
                        : plan.id === 'free'
                        ? 'Included Free'
                        : `Select ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminDashboard plans={plans} onPlansUpdated={setPlans} />
        )}
      </main>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onOtpAuthenticated={(u) => {
          setOtpUser(u);
          localStorage.setItem('academicraft_otp_session', JSON.stringify(u));
        }}
      />

      <CheckoutModal
        open={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        plans={plans}
        isSignedInWithGoogle={Boolean(firebaseUser)}
        onRequestGoogleSignIn={() => {
          setCheckoutModalOpen(false);
          setAuthModalOpen(true);
        }}
        onCompletePurchase={handleCompleteCheckout}
      />
    </div>
  );
}
