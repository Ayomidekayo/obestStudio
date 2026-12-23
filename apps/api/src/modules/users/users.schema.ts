import { z } from 'zod';

const userIdParamSchema = z.object({
  userId: z.string().uuid('Invalid staff account ID.'),
});

const listStaffQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  status: z.enum(['ALL', 'ACTIVE', 'SUSPENDED', 'DISABLED', 'PENDING_APPROVAL', 'INVITED']).optional().default('ALL'),
  role: z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,39}$/).optional(),
  page: z.coerce.number().int().min(1).max(100_000).optional().default(1),
  pageSize: z.coerce.number().int().min(5).max(50).optional().default(12),
}).strict();

const updateStaffRolesSchema = z.object({
  roleCodes: z.array(z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,39}$/))
    .min(1, 'Select at least one role.')
    .max(6, 'A staff member can have at most six roles.')
    .refine((items) => new Set(items).size === items.length, 'Duplicate roles are not allowed.'),
}).strict();

const updateStaffStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
}).strict();

export { userIdParamSchema, listStaffQuerySchema, updateStaffRolesSchema, updateStaffStatusSchema };
export type ListStaffQuery = z.infer<typeof listStaffQuerySchema>;
export type UpdateStaffRolesInput = z.infer<typeof updateStaffRolesSchema>;
export type UpdateStaffStatusInput = z.infer<typeof updateStaffStatusSchema>;
