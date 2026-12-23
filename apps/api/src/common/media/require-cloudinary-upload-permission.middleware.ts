// import type { RequestHandler } from 'express';
// import { AppError } from '../../common/errors/app-error.js';
// import { prisma } from '../../database/prisma.js';
// import { cloudinarySignatureSchema } from './media.schema.ts';


// const requiredPermissions = {
//   PROFILE: ['media.manage'],
//   PORTFOLIO: ['media.manage'],
//   SITE_CONTENT: ['media.manage'],
//   RAW_PHOTO: ['photos.raw.upload', 'media.manage'],
//   EDITED_PHOTO: ['photos.edit.upload', 'media.manage'],
// } as const;

// export const requireCloudinaryUploadPermission: RequestHandler = async (req, _res, next) => {
//   try {
//     const userId = req.auth?.userId;
//     if (!userId) throw new AppError('Authentication is required.', 401);
//     const parsed = cloudinarySignatureSchema.safeParse(req.body);
//     if (!parsed.success) throw new AppError('Choose a valid upload category.', 400, parsed.error.flatten());
//     const allowed = requiredPermissions[parsed.data.assetType];
//     const assignment = await prisma.userRole.findFirst({
//       where: {
//         userId,
//         role: {
//           isActive: true,
//           permissions: { some: { permission: { code: { in: [...allowed] } } } },
//         },
//       },
//       select: { userId: true },
//     });
//     if (!assignment) throw new AppError('You do not have permission to upload this type of asset.', 403);
//     return next();
//   } catch (error) { return next(error); }
// };
import type { RequestHandler } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { prisma } from '../../database/prisma.js';
import { cloudinarySignatureSchema } from './media.schema.js';

const requiredPermissions = {
  PROFILE: ['media.manage'],
  PORTFOLIO: ['media.manage'],
  SITE_CONTENT: ['media.manage'],
  SERVICE_CATEGORY: ['services.manage', 'media.manage'],
  PACKAGE_IMAGE: ['packages.manage', 'media.manage'],
  RAW_PHOTO: ['photos.raw.upload', 'media.manage'],
  EDITED_PHOTO: ['photos.edit.upload', 'media.manage'],
} as const;

export const requireCloudinaryUploadPermission: RequestHandler = async (req, _res, next) => {
  try {
    const userId = req.auth?.userId;
    if (!userId) throw new AppError('Authentication is required.', 401);
    const parsed = cloudinarySignatureSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError('Choose a valid upload category.', 400, parsed.error.flatten());
    const allowed = requiredPermissions[parsed.data.assetType];
    const assignment = await prisma.userRole.findFirst({
      where: {
        userId,
        role: {
          isActive: true,
          permissions: { some: { permission: { code: { in: [...allowed] } } } },
        },
      },
      select: { userId: true },
    });
    if (!assignment) throw new AppError('You do not have permission to upload this type of asset.', 403);
    return next();
  } catch (error) { return next(error); }
};
