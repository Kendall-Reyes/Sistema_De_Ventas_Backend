import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiInternalServerErrorResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CreateUserDto } from './dto/create-user.dto.js';
import type { PublicUser } from './repositories/user.repository.js';
import { UserService } from './user.service.js';

const CREATED_USER_EXAMPLE = {
  id: 1,
  email: 'usuario@correo.com',
  firstName: 'Ana',
  lastName: 'Gomez',
  phone: null,
  createdAt: '2026-11-11T12:00:00.000Z',
};

@ApiTags('Users')
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a user',
    description:
      'Creates an application user together with its LOCAL authentication provider. Public endpoint.',
  })
  @ApiBody({
    type: CreateUserDto,
    examples: {
      withPhone: {
        summary: 'User with phone number',
        value: {
          email: 'usuario@correo.com',
          firstName: 'Ana',
          lastName: 'Gomez',
          phone: '+50688888888',
          password: 'Password1234',
        },
      },
      withoutPhone: {
        summary: 'User without phone number',
        value: {
          email: 'otro.usuario@correo.com',
          firstName: 'Luis',
          lastName: 'Rojas',
          password: 'Segura2024',
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'User created successfully. Only public fields are returned.',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'number', example: CREATED_USER_EXAMPLE.id },
        email: { type: 'string', example: CREATED_USER_EXAMPLE.email },
        firstName: { type: 'string', example: CREATED_USER_EXAMPLE.firstName },
        lastName: { type: 'string', example: CREATED_USER_EXAMPLE.lastName },
        phone: {
          type: 'string',
          nullable: true,
          example: CREATED_USER_EXAMPLE.phone,
        },
        createdAt: {
          type: 'string',
          format: 'date-time',
          example: CREATED_USER_EXAMPLE.createdAt,
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'Invalid payload or password policy violation. Validation details are listed in `message`.',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: {
          type: 'array',
          items: { type: 'string' },
          example: [
            'Password must be at least 8 characters long',
            'Password must contain at least one uppercase letter',
          ],
        },
        error: { type: 'string', example: 'Bad Request' },
      },
    },
  })
  @ApiConflictResponse({
    description: 'A user with the given email already exists.',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 409 },
        message: {
          type: 'string',
          example: 'A user with email "usuario@correo.com" already exists',
        },
        error: { type: 'string', example: 'Conflict' },
      },
    },
  })
  @ApiInternalServerErrorResponse({
    description: 'Unexpected error while creating the user.',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 500 },
        message: { type: 'string', example: 'Internal server error' },
      },
    },
  })
  create(@Body() createUserDto: CreateUserDto): Promise<PublicUser> {
    return this.userService.create(createUserDto);
  }
}
