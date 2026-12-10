import { createParamDecorator, SetMetadata, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { ApplicationRole } from '@sellio/types';
import type { AuthenticatedRequest, AuthenticatedUser } from './authenticated-user.js';

export const PUBLIC_ROUTE = Symbol('sellio.public');
export const REQUIRED_ROLES = Symbol('sellio.roles');
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const Roles = (...roles: ApplicationRole[]) => SetMetadata(REQUIRED_ROLES, roles);

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedUser => {
  const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
  if (!user) throw new UnauthorizedException();
  return user;
});
