import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import {
  createCategorySchema,
  createPackageSchema,
  updateCatalogImageSchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
  updatePackageStatusSchema,
  updatePackageSchema,
} from './catalog.schema.js';
import {
  createManagedCategory,
  createManagedPackage,
  getPublicCatalog,
  listManagedCategories,
  listManagedPackages,
  setManagedCategoryStatus,
  setManagedPackageStatus,
  updateManagedCategory,
  updateManagedCategoryImage,
  updateManagedPackage,
  updateManagedPackageImage,
} from './catalog.service.js';

type SafeParsed<T> =
  | { success: true; data: T }
  | { success: false; error: { flatten: () => unknown } };

function parseOrThrow<T>(result: SafeParsed<T>): T {
  if (!result.success) {
    throw new AppError('Please review the information and try again.', 400, result.error.flatten());
  }
  return result.data;
}

function routeId(req: Request, key: string): string {
  const raw = req.params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError('A valid record identifier is required.', 400);
  }
  return value;
}

export async function listCategoriesController(_req: Request, res: Response, next: NextFunction) {
  try { return res.json({ success: true, data: await listManagedCategories() }); }
  catch (error) { return next(error); }
}

export async function createCategoryController(req: Request, res: Response, next: NextFunction) {
  try {
    const input = parseOrThrow(createCategorySchema.safeParse(req.body ?? {}));
    return res.status(201).json({ success: true, data: await createManagedCategory(input, req.auth!.userId) });
  } catch (error) { return next(error); }
}

export async function updateCategoryController(req: Request, res: Response, next: NextFunction) {
  try {
    const input = parseOrThrow(updateCategorySchema.safeParse(req.body ?? {}));
    return res.json({ success: true, data: await updateManagedCategory(routeId(req, 'categoryId'), input, req.auth!.userId) });
  } catch (error) { return next(error); }
}

export async function updateCategoryImageController(req: Request, res: Response, next: NextFunction) {
  try {
    const input = parseOrThrow(updateCatalogImageSchema.safeParse(req.body ?? {}));
    return res.json({ success: true, data: await updateManagedCategoryImage(routeId(req, 'categoryId'), input.imageUrl, req.auth!.userId) });
  } catch (error) { return next(error); }
}

export async function updateCategoryStatusController(req: Request, res: Response, next: NextFunction) {
  try {
    const input = parseOrThrow(updateCategoryStatusSchema.safeParse(req.body ?? {}));
    return res.json({ success: true, data: await setManagedCategoryStatus(routeId(req, 'categoryId'), input.isActive, req.auth!.userId) });
  } catch (error) { return next(error); }
}

export async function listPackagesController(_req: Request, res: Response, next: NextFunction) {
  try { return res.json({ success: true, data: await listManagedPackages() }); }
  catch (error) { return next(error); }
}

export async function createPackageController(req: Request, res: Response, next: NextFunction) {
  try {
    const input = parseOrThrow(createPackageSchema.safeParse(req.body ?? {}));
    return res.status(201).json({ success: true, data: await createManagedPackage(input, req.auth!.userId) });
  } catch (error) { return next(error); }
}

export async function updatePackageController(req: Request, res: Response, next: NextFunction) {
  try {
    const input = parseOrThrow(updatePackageSchema.safeParse(req.body ?? {}));
    return res.json({ success: true, data: await updateManagedPackage(routeId(req, 'packageId'), input, req.auth!.userId) });
  } catch (error) { return next(error); }
}

export async function updatePackageImageController(req: Request, res: Response, next: NextFunction) {
  try {
    const input = parseOrThrow(updateCatalogImageSchema.safeParse(req.body ?? {}));
    return res.json({ success: true, data: await updateManagedPackageImage(routeId(req, 'packageId'), input.imageUrl, req.auth!.userId) });
  } catch (error) { return next(error); }
}

export async function updatePackageStatusController(req: Request, res: Response, next: NextFunction) {
  try {
    const input = parseOrThrow(updatePackageStatusSchema.safeParse(req.body ?? {}));
    return res.json({ success: true, data: await setManagedPackageStatus(routeId(req, 'packageId'), input.isActive, req.auth!.userId) });
  } catch (error) { return next(error); }
}

export async function getPublicCatalogController(_req: Request, res: Response, next: NextFunction) {
  try { return res.json({ success: true, data: await getPublicCatalog() }); }
  catch (error) { return next(error); }
}
