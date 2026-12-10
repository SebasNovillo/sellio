import { Body, Controller, Get, Header, Patch } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiForbiddenResponse, ApiOkResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { APPLICATION_ROLES } from '@sellio/types';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { UsersService } from './users.service.js';
import { UpdateProfileDto, UpdateProfilePipe, UserProfileDto } from './user-profile.dto.js';

@ApiTags('Users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token.' })
@ApiForbiddenResponse({ description: 'Access denied.' })
@ApiServiceUnavailableResponse({ description: 'Auth verification or application profile storage is unavailable.' })
@Roles(...APPLICATION_ROLES)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: UserProfileDto })
  getMe(@CurrentUser() user: AuthenticatedUser): UserProfileDto { return this.users.profile(user); }

  @Patch('me')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: UserProfileDto })
  @ApiBadRequestResponse({ description: 'Only firstName/lastName: 1–100 characters or null; no protected fields.' })
  @ApiBody({ schema: {
    type: 'object', additionalProperties: false, minProperties: 1,
    properties: {
      firstName: { type: 'string', nullable: true, minLength: 1, maxLength: 100 },
      lastName: { type: 'string', nullable: true, minLength: 1, maxLength: 100 },
    },
  } })
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body(new UpdateProfilePipe()) input: UpdateProfileDto): Promise<UserProfileDto> {
    return this.users.update(user, input);
  }
}
