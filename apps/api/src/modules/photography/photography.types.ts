import type {
  CreatePhotographySessionInput,
  UpdatePhotographySessionStatusInput,
} from './photography.schema.js';

export type { CreatePhotographySessionInput, UpdatePhotographySessionStatusInput };

export interface RequestMetadata {
  ipAddress?: string;
  userAgent?: string;
}
