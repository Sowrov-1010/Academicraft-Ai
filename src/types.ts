export type TaskCategory = 'assignment' | 'lab_report';

export type CoverTheme =
  | 'tech_cs'
  | 'natural_sciences'
  | 'business_corp'
  | 'classic_academic';

export type DocumentStatus = 'in_progress' | 'completed';

export type FontChoice = 'serif' | 'sans' | 'mono';

export type CitationStyle = 'IEEE' | 'APA' | 'MLA';

export type PlanTier = 'free' | 'single_pass' | 'student_pro';

export type PaymentGateway = 'stripe' | 'paypal' | 'sslcommerz_bkash';

export interface AcademicMetadata {
  institution: string;
  courseName: string;
  courseCode: string;
  title: string;
  experimentNo: string;
  instructorName: string;
  instructorDesignation: string;
  studentName: string;
  studentId: string;
  department: string;
  sectionBatch: string;
  submissionDate: string;
}

export interface DocumentSection {
  id: string;
  title: string;
  content: string;
  imageUrl?: string;
  imageCaption?: string;
  imageAttribution?: string;
  order: number;
}

export interface AcademicDocument {
  id: string;
  ownerId: string;
  category: TaskCategory;
  coverTheme: CoverTheme;
  status: DocumentStatus;
  unlockedExport: boolean;
  fontFamily: FontChoice;
  citationStyle: CitationStyle;
  burstinessLevel: number;
  metadata: AcademicMetadata;
  sections: DocumentSection[];
  references: string[];
  wordCount: number;
  tokensUsed: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtIso?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  phoneNumber?: string;
  photoUrl?: string;
  planTier: PlanTier;
  creditsRemaining: number;
  tokensUsed: number;
  status: 'active' | 'revoked';
  lastOrderId?: string;
  authProvider?: 'google' | 'phone_otp';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PricingPlan {
  id: PlanTier;
  name: string;
  subtitle: string;
  priceUsd: number;
  billingCycle: 'free' | 'one_time' | 'monthly';
  monthlyQuota: number;
  features: string[];
  isActive: boolean;
  updatedAt?: unknown;
}

export interface PaymentOrder {
  id: string;
  userId: string;
  userEmail: string;
  planId: 'single_pass' | 'student_pro';
  amountUsd: number;
  gateway: PaymentGateway;
  documentId: string;
  status: 'completed' | 'refunded';
  createdAt?: unknown;
}

export type RewriteAction =
  | 'formal'
  | 'expand'
  | 'rephrase'
  | 'anti_plagiarism';
