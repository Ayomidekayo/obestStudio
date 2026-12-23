export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface StaffProfile {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  status: 'ACTIVE' | 'PENDING_APPROVAL' | 'SUSPENDED' | 'DISABLED' | 'INVITED';
  roleAssigned: boolean;
  roles: Array<{ code: string; name: string }>;
  permissions: string[];
}

export interface StaffRegistrationInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
}

export interface StaffRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

export interface PendingStaff {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface HomepagePackage {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  priceKobo: number;
  paymentPolicy: 'FULL_PAYMENT' | 'DEPOSIT' | 'FLEXIBLE';
  depositPercentage: number;
  allowPayLater: boolean;
  includedPhotos: number;
  features: string[];
  badge: string | null;
  isFeatured: boolean;
  imageUrl: string;
}

export interface HomepageAnnouncement {
  id: string;
  title: string;
  message: string;
  buttonLabel: string | null;
  buttonUrl: string | null;
  displayMode: 'BANNER' | 'MODAL';
  theme: string;
  startsAt: string;
  endsAt: string;
  showOncePerVisitor: boolean;
  celebrationEffectEnabled: boolean;
}

export interface PublicHomepage {
  isDemoMode: boolean;
  studioName: string;
  tagline: string;
  packages: HomepagePackage[];
  coupons: unknown[];
  announcements: HomepageAnnouncement[];
}

export interface HomepageAnnouncementSetting {
  id: string;
  title: string;
  isActive: boolean;
  showOnHomepage: boolean;
  celebrationEffectEnabled: boolean;
  startsAt: string;
  endsAt: string;
}
