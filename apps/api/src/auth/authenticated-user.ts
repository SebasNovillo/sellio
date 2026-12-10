import type { ApplicationRole } from '@sellio/types';

export interface AuthenticatedUser {
  id: string;
  authId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: ApplicationRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface VerifiedIdentity {
  authId: string;
  email: string;
}

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  rawHeaders?: string[];
  user?: AuthenticatedUser;
}
