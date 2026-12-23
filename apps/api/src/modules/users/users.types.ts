export interface RequestMetadata {
  ipAddress?: string;
  userAgent?: string;
}

export interface StaffDirectoryQuery {
  search: string;
  status: 'ALL' | 'ACTIVE' | 'SUSPENDED' | 'DISABLED' | 'PENDING_APPROVAL' | 'INVITED';
  role?: string;
  page: number;
  pageSize: number;
}
