import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Ip,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthService, type AuthResponse } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';

const USER_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'number', example: 1 },
    email: { type: 'string', example: 'usuario@correo.com' },
    firstName: { type: 'string', example: 'Ana' },
    lastName: { type: 'string', example: 'Gomez' },
    phone: { type: 'string', nullable: true, example: '+50688888888' },
    createdAt: { type: 'string', format: 'date-time', example: '2026-11-11T12:00:00.000Z' },
  },
};

const AUTH_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    accessToken: { type: 'string', example: '<jwt-access-token>' },
    refreshToken: { type: 'string', example: '<opaque-refresh-token>' },
    user: USER_SCHEMA,
  },
};

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Log in with email and password',
    description:
      'Validates LOCAL credentials with bcrypt, issues a short-lived JWT access token (15 min) and an opaque refresh token (30 days, rotated).',
  })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ description: 'Authenticated successfully.', schema: AUTH_RESPONSE_SCHEMA })
  @ApiBadRequestResponse({ description: 'Invalid payload.' })
  @ApiUnauthorizedResponse({
    description: 'Invalid credentials.',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Invalid credentials' },
        error: { type: 'string', example: 'Unauthorized' },
      },
    },
  })
  login(
    @Body() dto: LoginDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
  ): Promise<AuthResponse> {
    return this.authService.login(dto, {
      ipAddress: ip || null,
      userAgent: userAgent ?? null,
    });
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate refresh token and issue a new access token',
    description:
      'Validates an opaque refresh token, rotates it (same family), and returns a new access/refresh token pair. Reuse of a rotated/revoked token revokes the whole family.',
  })
  @ApiBody({ type: RefreshTokenDto })
  @ApiOkResponse({ description: 'Tokens rotated successfully.', schema: AUTH_RESPONSE_SCHEMA })
  @ApiUnauthorizedResponse({ description: 'Invalid, expired, revoked, or reused refresh token.' })
  refresh(
    @Body() dto: RefreshTokenDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
  ): Promise<AuthResponse> {
    return this.authService.refresh(dto.refreshToken, {
      ipAddress: ip || null,
      userAgent: userAgent ?? null,
    });
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Log out by revoking the refresh token family',
    description:
      'Revokes the session family associated with the refresh token. Idempotent: returns 204 even if the token is unknown.',
  })
  @ApiBody({ type: RefreshTokenDto })
  @ApiOkResponse({ description: 'Logged out (no content).' })
  async logout(@Body() dto: RefreshTokenDto): Promise<void> {
    await this.authService.logout(dto.refreshToken);
  }
}
