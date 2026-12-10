import { Controller, Get, Header } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { APPLICATION_ROLES } from '@sellio/types';
import { CurrentUser, Roles } from './auth.decorators.js';
import type { AuthenticatedUser } from './authenticated-user.js';
import { UsersService } from '../users/users.service.js';
import { UserProfileDto } from '../users/user-profile.dto.js';

@ApiTags('Auth')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Access denied.' })
@ApiServiceUnavailableResponse({ description: 'Auth verification or application profile storage is unavailable.' })
@Roles(...APPLICATION_ROLES)
@Controller('auth')
export class AuthController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: UserProfileDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token.' })
  getMe(@CurrentUser() user: AuthenticatedUser): UserProfileDto { return this.users.profile(user); }
}
