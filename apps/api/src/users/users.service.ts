import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { APPLICATION_ROLES, type UpdateMyProfile, type UserProfile } from '@sellio/types';
import { PrismaService } from '../infrastructure/database/prisma.service.js';
import type { AuthenticatedUser, VerifiedIdentity } from '../auth/authenticated-user.js';

const profileSelect = {
  id: true, authId: true, email: true, firstName: true, lastName: true, role: true, createdAt: true, updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private checked(user: AuthenticatedUser): AuthenticatedUser {
    if (!APPLICATION_ROLES.includes(user.role)) throw new ForbiddenException();
    return user;
  }

  async resolve(identity: VerifiedIdentity): Promise<AuthenticatedUser> {
    try {
      const existing = await this.prisma.user.findUnique({ where: { authId: identity.authId }, select: profileSelect });
      if (existing) return this.checked(existing);
      try {
        return this.checked(await this.prisma.user.create({
          data: { authId: identity.authId, email: identity.email, role: 'CUSTOMER' }, select: profileSelect,
        }));
      } catch (error) {
        // The existing auth_id unique constraint arbitrates simultaneous first requests.
        if ((error as { code?: string }).code !== 'P2002') throw error;
        const winner = await this.prisma.user.findUnique({ where: { authId: identity.authId }, select: profileSelect });
        if (!winner) throw error;
        return this.checked(winner);
      }
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new ServiceUnavailableException('The application profile is temporarily unavailable.');
    }
  }

  profile(user: AuthenticatedUser): UserProfile {
    return {
      id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
      role: user.role, createdAt: user.createdAt.toISOString(), updatedAt: user.updatedAt.toISOString(),
    };
  }

  async update(user: AuthenticatedUser, input: UpdateMyProfile): Promise<UserProfile> {
    // Construct the allowlist again at the service boundary; never spread request data.
    const data: UpdateMyProfile = {};
    if (input.firstName !== undefined) data.firstName = input.firstName;
    if (input.lastName !== undefined) data.lastName = input.lastName;
    try {
      const updated = await this.prisma.user.update({
        where: { id: user.id, authId: user.authId }, data, select: profileSelect,
      });
      return this.profile(this.checked(updated));
    } catch (error) {
      if ((error as { code?: string }).code === 'P2025' || error instanceof ForbiddenException) throw new ForbiddenException();
      throw new ServiceUnavailableException('The application profile is temporarily unavailable.');
    }
  }
}
