import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

function trimString({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function trimOptionalString({ value }: TransformFnParams): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

export class CreateUserDto {
  @ApiProperty({
    description: 'User email. Stored trimmed and lowercased.',
    example: 'usuario@correo.com',
    maxLength: 255,
  })
  @Transform(trimString)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({
    description: 'User first name.',
    example: 'Ana',
    maxLength: 100,
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @ApiProperty({
    description: 'User last name.',
    example: 'Gomez',
    maxLength: 100,
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName!: string;

  @ApiPropertyOptional({
    description: 'Optional phone number.',
    example: '+50688888888',
    maxLength: 30,
    nullable: true,
  })
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiProperty({
    description:
      'Plain-text password. Minimum 8 characters, at least one uppercase letter, one lowercase letter and four digits.',
    example: 'Password1234',
    minLength: 8,
  })
  @IsString()
  @IsNotEmpty()
  password!: string;
}
