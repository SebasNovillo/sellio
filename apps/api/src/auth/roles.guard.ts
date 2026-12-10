import { ForbiddenException, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApplicationRole } from '@sellio/types';
import { PUBLIC_ROUTE, REQUIRED_ROLES } from './auth.decorators.js';
import type { AuthenticatedRequest } from './authenticated-user.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const roles = this.reflector.getAllAndOverride<ApplicationRole[]>(REQUIRED_ROLES, targets);
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets)) {
      if (roles) throw new ForbiddenException();
      return true;
    }
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw new UnauthorizedException();
    if (!roles?.length || !roles.includes(user.role)) throw new ForbiddenException();
    return true;
  }
}
