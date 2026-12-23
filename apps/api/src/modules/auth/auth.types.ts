import type { z } from 'zod';
import type { staffRegistrationSchema, staffLoginSchema, ownerBootstrapSchema, assignStaffRolesSchema } from './auth.schema.js';

export type StaffRegistrationInput = z.infer<typeof staffRegistrationSchema>;
export type StaffLoginInput = z.infer<typeof staffLoginSchema>;
export type OwnerBootstrapInput = z.infer<typeof ownerBootstrapSchema>;
export type AssignStaffRolesInput = z.infer<typeof assignStaffRolesSchema>;

export interface RequestMetadata {
  ipAddress?: string;
  userAgent?: string;
}
