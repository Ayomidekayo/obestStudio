import { z } from 'zod';

const personName = z.string().trim().min(2, 'Enter at least 2 characters.').max(80);
const normalizedEmail = z.string().trim().email('Enter a valid email address.').max(254).transform((value) => value.toLowerCase());

export const staffRegistrationSchema = z.object({
  firstName: personName,
  lastName: personName,
  email: normalizedEmail,
  phone: z.string().trim().min(7).max(24).optional().or(z.literal('')),
  password: z.string().min(10, 'Password must contain at least 10 characters.').max(128),
}).strict();

export const staffLoginSchema = z.object({
  email: normalizedEmail,
  password: z.string().min(1, 'Password is required.').max(128),
}).strict();

export const ownerBootstrapSchema = z.object({
  firstName: personName,
  lastName: personName,
  email: normalizedEmail,
  password: z.string().min(12, 'Owner password must contain at least 12 characters.').max(128),
}).strict();

export const assignStaffRolesSchema = z.object({
  roleCodes: z.array(z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,39}$/)).min(1, 'Select at least one role.').max(6).refine((items) => new Set(items).size === items.length, 'Duplicate roles are not allowed.'),
}).strict();

export const staffUserIdParamSchema = z.object({
  userId: z.string().uuid('Invalid staff account ID.'),
});

export type StaffRegistrationInput = z.infer<typeof staffRegistrationSchema>;
export type StaffLoginInput = z.infer<typeof staffLoginSchema>;
export type OwnerBootstrapInput = z.infer<typeof ownerBootstrapSchema>;
export type AssignStaffRolesInput = z.infer<typeof assignStaffRolesSchema>;
