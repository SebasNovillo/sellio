import { Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service.js';
import { PUBLIC_ROUTE } from './auth.decorators.js';
import type { AuthenticatedRequest } from './authenticated-user.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auth: AuthService, private readonly users: UsersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const duplicates = request.rawHeaders?.filter((_value, index, values) => index % 2 === 0
      && values[index].toLowerCase() === 'authorization').length ?? 0;
    if (typeof header !== 'string' || duplicates > 1) throw new UnauthorizedException();
    const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
    if (!match) throw new UnauthorizedException();
    const identity = await this.auth.verifyAccessToken(match[1]);
    request.user = await this.users.resolve(identity);
    return true;
  }
}
