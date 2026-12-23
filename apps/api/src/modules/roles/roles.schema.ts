import { z } from 'zod';

export const roleIdParamSchema = z.object({
  roleId: z.string().uuid('Invalid role ID.'),
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).nullable().optional(),
}).strict();

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: 'Provide at least one role field to update.',
});

export const replaceRolePermissionsSchema = z.object({
  permissionCodes: z.array(z.string().trim().min(1).max(120)).max(200)
    .refine((codes) => new Set(codes).size === codes.length, 'Duplicate permissions are not allowed.'),
}).strict();
