export type StaffAccountStatus = 'PENDING_APPROVAL' | 'ACTIVE';

export interface AuthenticatedUser {
  userId: string;
  status: StaffAccountStatus;
}
