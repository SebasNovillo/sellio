export interface HealthResponse {
  status: 'ok';
  service: 'sellio-api';
}

export const APPLICATION_ROLES = ['CUSTOMER', 'MANAGER', 'ADMIN'] as const;
export type ApplicationRole = typeof APPLICATION_ROLES[number];

export interface UserProfile {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: ApplicationRole;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateMyProfile {
  firstName?: string | null;
  lastName?: string | null;
}
