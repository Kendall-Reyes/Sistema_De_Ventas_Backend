import { ApiProperty } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

function trimString({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class LoginDto {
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
    description: 'Plain-text password.',
    example: 'Password1234',
  })
  @IsString()
  @IsNotEmpty()
  password!: string;
}
