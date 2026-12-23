import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  startingPriceKobo: number | null;
  isActive: boolean;
  sortOrder: number;
  _count?: { packages: number };
}

export interface CatalogPackage {
  id: string;
  slug: string;
  name: string;
  category: string;
  serviceCategoryId: string | null;
  serviceCategory: { id: string; name: string; slug: string } | null;
  tagline: string;
  shortDescription: string;
  description: string;
  priceKobo: number;
  paymentPolicy: 'FULL_PAYMENT' | 'DEPOSIT' | 'FLEXIBLE';
  depositPercentage: number;
  allowPayLater: boolean;
  includedPhotos: number;
  durationMinutes: number | null;
  features: string[];
  badge: string | null;
  imageUrl: string;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  discountEnabled: boolean;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
  discountValue: number | null;
  discountStartsAt: string | null;
  discountEndsAt: string | null;
}

export interface PublicCatalogPackage extends Omit<CatalogPackage, 'serviceCategory' | 'shortDescription' | 'description' | 'isActive' | 'sortOrder' | 'discountEnabled' | 'discountStartsAt' | 'discountEndsAt'> {
  categoryId: string | null;
  categorySlug: string | null;
  description: string;
  longDescription: string;
  currentPriceKobo: number;
  discountEnabled: boolean;
  discountKobo: number;
  discountLabel: string | null;
  serviceCategory?: never;
}

export interface PublicCatalogCategory {
  id: string | null;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  startingPriceKobo: number | null;
  packageCount: number;
}

export interface PublicCatalog {
  categories: PublicCatalogCategory[];
  packages: PublicCatalogPackage[];
  paymentOptions: { paystackEnabled: boolean; currency: 'NGN' };
}

export interface CategoryInput {
  name: string;
  description: string | null;
  imageUrl: string | null;
  startingPriceKobo: number | null;
  isActive: boolean;
  sortOrder: number;
}

export interface PackageInput {
  serviceCategoryId: string;
  name: string;
  tagline: string;
  shortDescription: string;
  description: string;
  priceKobo: number;
  paymentPolicy: 'FULL_PAYMENT' | 'DEPOSIT' | 'FLEXIBLE';
  depositPercentage: number;
  allowPayLater: boolean;
  includedPhotos: number;
  durationMinutes: number | null;
  features: string[];
  badge: string | null;
  imageUrl: string;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  discountEnabled: boolean;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
  discountValue: number | null;
  discountStartsAt: string | null;
  discountEndsAt: string | null;
}

export const catalogApi = {
  publicCatalog() {
    return apiRequest<ApiEnvelope<PublicCatalog>>('/public/catalog', {}, false);
  },
  categories() {
    return apiRequest<ApiEnvelope<ServiceCategory[]>>('/catalog/categories');
  },
  createCategory(input: CategoryInput) {
    return apiRequest<ApiEnvelope<ServiceCategory>>('/catalog/categories', { method: 'POST', body: JSON.stringify(input) });
  },
  updateCategory(id: string, input: Partial<CategoryInput>) {
    return apiRequest<ApiEnvelope<ServiceCategory>>(`/catalog/categories/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  },
  updateCategoryImage(id: string, imageUrl: string) {
    return apiRequest<ApiEnvelope<ServiceCategory>>(`/catalog/categories/${id}/image`, { method: 'PATCH', body: JSON.stringify({ imageUrl }) });
  },
  setCategoryActive(id: string, isActive: boolean) {
    return apiRequest<ApiEnvelope<ServiceCategory>>(`/catalog/categories/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) });
  },
  packages() {
    return apiRequest<ApiEnvelope<CatalogPackage[]>>('/catalog/packages');
  },
  createPackage(input: PackageInput) {
    return apiRequest<ApiEnvelope<CatalogPackage>>('/catalog/packages', { method: 'POST', body: JSON.stringify(input) });
  },
  updatePackage(id: string, input: PackageInput) {
    return apiRequest<ApiEnvelope<CatalogPackage>>(`/catalog/packages/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  },
  updatePackageImage(id: string, imageUrl: string) {
    return apiRequest<ApiEnvelope<CatalogPackage>>(`/catalog/packages/${id}/image`, { method: 'PATCH', body: JSON.stringify({ imageUrl }) });
  },
  setPackageActive(id: string, isActive: boolean) {
    return apiRequest<ApiEnvelope<CatalogPackage>>(`/catalog/packages/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) });
  },
};
