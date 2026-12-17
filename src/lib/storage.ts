import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AcademicDocument,
  PaymentGateway,
  PaymentOrder,
  PlanTier,
  PricingPlan,
  UserProfile,
} from '../types';
import { DEFAULT_PRICING_PLANS } from './defaults';
import { db, handleFirestoreError, OperationType } from './firebase';

const LOCAL_DOCS_KEY = 'academicraft_local_documents_v1';

export function countDocumentWords(docItem: AcademicDocument): number {
  return docItem.sections.reduce((acc, sec) => {
    const words = sec.content.trim() ? sec.content.trim().split(/\s+/).length : 0;
    return acc + words;
  }, 0);
}

// --- Local Draft Persistence (for instant editing & Phone OTP continuity) ---
export function loadLocalDocuments(): AcademicDocument[] {
  try {
    const raw = localStorage.getItem(LOCAL_DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalDocument(docItem: AcademicDocument): void {
  const list = loadLocalDocuments();
  const idx = list.findIndex((d) => d.id === docItem.id);
  const updated = {
    ...docItem,
    wordCount: countDocumentWords(docItem),
    updatedAtIso: new Date().toISOString(),
  };
  if (idx >= 0) {
    list[idx] = updated;
  } else {
    list.unshift(updated);
  }
  try {
    localStorage.setItem(LOCAL_DOCS_KEY, JSON.stringify(list.slice(0, 25)));
  } catch {
    // Ignore quota errors on local cache
  }
}

export function deleteLocalDocument(docId: string): void {
  const list = loadLocalDocuments().filter((d) => d.id !== docId);
  try {
    localStorage.setItem(LOCAL_DOCS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

// --- Firestore User Profile Sync ---
export async function syncFirebaseUserProfile(params: {
  uid: string;
  displayName: string;
  email?: string;
  photoUrl?: string;
}): Promise<UserProfile> {
  const userRef = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const newProfile: Record<string, unknown> = {
      uid: params.uid,
      displayName: (params.displayName || 'University Researcher').slice(0, 120),
      planTier: 'free',
      creditsRemaining: 1,
      tokensUsed: 0,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.email) newProfile.email = params.email.slice(0, 200);
    if (params.photoUrl) newProfile.photoUrl = params.photoUrl.slice(0, 500);

    await setDoc(userRef, newProfile);
    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function recordUserTokenUsage(uid: string, addedTokens: number): Promise<void> {
  if (!uid || addedTokens <= 0) return;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const currentTokens = Number(snap.data().tokensUsed || 0);
    await updateDoc(userRef, {
      tokensUsed: currentTokens + Math.round(addedTokens),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// --- Firestore Documents CRUD ---
export async function fetchUserDocuments(uid: string): Promise<AcademicDocument[]> {
  try {
    const q = query(
      collection(db, 'documents'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as AcademicDocument;
      return {
        ...data,
        updatedAtIso:
          (data.updatedAt as { toDate?: () => Date })?.toDate?.()?.toISOString() ||
          new Date().toISOString(),
      };
    });
  } catch (error) {
    // Fallback without orderBy index if composite index isn't built yet
    try {
      const fallbackQ = query(
        collection(db, 'documents'),
        where('ownerId', '==', uid),
        limit(30)
      );
      const snap = await getDocs(fallbackQ);
      return snap.docs.map((d) => d.data() as AcademicDocument);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'documents');
    }
  }
}

export async function saveFirestoreDocument(docItem: AcademicDocument, uid: string): Promise<void> {
  const docRef = doc(db, 'documents', docItem.id);
  const wordCount = countDocumentWords(docItem);

  // Sanitize sections so Firestore doc stays well below 1MB
  const cleanSections = docItem.sections.slice(0, 20).map((s, idx) => ({
    id: s.id,
    title: s.title.slice(0, 120),
    content: s.content.slice(0, 20000),
    imageUrl: (s.imageUrl || '').slice(0, 40000),
    imageCaption: (s.imageCaption || '').slice(0, 200),
    imageAttribution: (s.imageAttribution || '').slice(0, 160),
    order: idx,
  }));

  const payload = {
    id: docItem.id,
    ownerId: uid,
    category: docItem.category,
    coverTheme: docItem.coverTheme,
    status: docItem.status,
    unlockedExport: docItem.unlockedExport,
    fontFamily: docItem.fontFamily,
    citationStyle: docItem.citationStyle,
    burstinessLevel: Math.min(100, Math.max(0, Math.round(docItem.burstinessLevel))),
    metadata: {
      institution: (docItem.metadata.institution || '').slice(0, 160),
      courseName: (docItem.metadata.courseName || '').slice(0, 160),
      courseCode: (docItem.metadata.courseCode || '').slice(0, 40),
      title: (docItem.metadata.title || '').slice(0, 240),
      experimentNo: (docItem.metadata.experimentNo || '').slice(0, 40),
      instructorName: (docItem.metadata.instructorName || '').slice(0, 120),
      instructorDesignation: (docItem.metadata.instructorDesignation || '').slice(0, 120),
      studentName: (docItem.metadata.studentName || '').slice(0, 120),
      studentId: (docItem.metadata.studentId || '').slice(0, 60),
      department: (docItem.metadata.department || '').slice(0, 120),
      sectionBatch: (docItem.metadata.sectionBatch || '').slice(0, 60),
      submissionDate: (docItem.metadata.submissionDate || '').slice(0, 40),
    },
    sections: cleanSections,
    references: docItem.references.slice(0, 30).map((r) => r.slice(0, 600)),
    wordCount,
    tokensUsed: Math.max(0, Math.round(docItem.tokensUsed || 0)),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(docRef);
    if (!existing.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `documents/${docItem.id}`);
  }
}

export async function deleteFirestoreDocument(docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `documents/${docId}`);
  }
}

// --- Pricing Plans ---
export async function fetchPricingPlans(): Promise<PricingPlan[]> {
  try {
    const snap = await getDocs(collection(db, 'pricing_plans'));
    if (snap.empty) return DEFAULT_PRICING_PLANS;
    const plans = snap.docs.map((d) => d.data() as PricingPlan);
    const order: PlanTier[] = ['free', 'single_pass', 'student_pro'];
    return order.map((id) => plans.find((p) => p.id === id) || DEFAULT_PRICING_PLANS.find((p) => p.id === id)!);
  } catch {
    return DEFAULT_PRICING_PLANS;
  }
}

export async function upsertPricingPlan(plan: PricingPlan): Promise<void> {
  try {
    await setDoc(doc(db, 'pricing_plans', plan.id), {
      ...plan,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pricing_plans/${plan.id}`);
  }
}

// --- Atomic Checkout Order + Plan Upgrade + Document Unlock ---
export async function executeCheckoutOrder(params: {
  userId: string;
  userEmail: string;
  planId: 'single_pass' | 'student_pro';
  amountUsd: number;
  gateway: PaymentGateway;
  documentId: string;
  hasFirestoreDoc: boolean;
}): Promise<string> {
  const orderId = 'ord_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  const batch = writeBatch(db);

  batch.set(doc(db, 'orders', orderId), {
    id: orderId,
    userId: params.userId,
    userEmail: params.userEmail || 'student@academicraft.app',
    planId: params.planId,
    amountUsd: params.amountUsd,
    gateway: params.gateway,
    documentId: params.documentId || 'none',
    status: 'completed',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', params.userId), {
    planTier: params.planId,
    creditsRemaining: params.planId === 'student_pro' ? 40 : 1,
    lastOrderId: orderId,
    updatedAt: serverTimestamp(),
  });

  if (params.documentId && params.hasFirestoreDoc) {
    batch.update(doc(db, 'documents', params.documentId), {
      unlockedExport: true,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

// --- Admin Queries & Management ---
export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchAllDocumentsAdmin(): Promise<AcademicDocument[]> {
  try {
    const q = query(collection(db, 'documents'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AcademicDocument);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'documents');
  }
}

export async function fetchAllOrdersAdmin(): Promise<PaymentOrder[]> {
  try {
    const q = query(collection(db, 'orders'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PaymentOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function adminUpdateUserAccess(
  targetUid: string,
  updates: { planTier?: PlanTier; creditsRemaining?: number; status?: 'active' | 'revoked' }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}
