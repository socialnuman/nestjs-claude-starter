import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { normaliseEmailTransform } from '../../common/transforms/normalise-email.js';

export class LoginDto {
  @ApiProperty({ example: 'jane@example.com' })
  @Transform(normaliseEmailTransform)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'correct-horse-battery' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}
