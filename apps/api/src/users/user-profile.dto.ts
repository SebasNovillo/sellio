import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { APPLICATION_ROLES, type ApplicationRole, type UpdateMyProfile, type UserProfile } from '@sellio/types';

export class UserProfileDto implements UserProfile {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'email' }) email!: string;
  @ApiProperty({ type: String, nullable: true }) firstName!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;
  @ApiProperty({ enum: APPLICATION_ROLES }) role!: ApplicationRole;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class UpdateProfileDto implements UpdateMyProfile {
  @ApiPropertyOptional({ type: String, nullable: true, minLength: 1, maxLength: 100 }) firstName?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, minLength: 1, maxLength: 100 }) lastName?: string | null;
}

@Injectable()
export class UpdateProfilePipe implements PipeTransform<unknown, UpdateProfileDto> {
  transform(value: unknown): UpdateProfileDto {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Invalid profile update.');
    const input = value as Record<string, unknown>;
    const keys = Object.keys(input);
    if (!keys.length || keys.some(key => key !== 'firstName' && key !== 'lastName')) {
      throw new BadRequestException('Only firstName and lastName may be updated.');
    }
    const result: UpdateProfileDto = {};
    for (const key of keys as (keyof UpdateProfileDto)[]) {
      const field = input[key];
      if (field === null) { result[key] = null; continue; }
      if (typeof field !== 'string') throw new BadRequestException('Names must be strings or null.');
      const name = field.trim();
      const controlCharacter = [...field].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);
      if (!name || [...name].length > 100 || controlCharacter) {
        throw new BadRequestException('Names must contain 1 to 100 characters, or be null.');
      }
      result[key] = name;
    }
    return result;
  }
}
