import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { JwtTokenService } from './jwt-token.service.js';
import { LoginDto } from './dto/login.dto.js';
import {
  AUTH_REPOSITORY,
  type AuthRepository,
  type AuthSessionRecord,
} from './repositories/auth.repository.js';
import type { PublicUser } from '../user/repositories/user.repository.js';

const INVALID_CREDENTIALS = 'Invalid credentials';
const INVALID_REFRESH_TOKEN = 'Invalid refresh token';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends AuthTokens {
  user: PublicUser;
}

export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toPublicUser(user: {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  createdAt: Date;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    createdAt: user.createdAt,
  };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

function refreshTtlDays(): number {
  const days = Number(process.env.REFRESH_TTL_DAYS ?? '30');
  return Number.isFinite(days) && days > 0 ? days : 30;
}

function refreshExpiresAt(): Date {
  const expires = new Date();
  expires.setDate(expires.getDate() + refreshTtlDays());
  return expires;
}

function isSessionActive(session: AuthSessionRecord, now: Date): boolean {
  return (
    session.deletedAt === null &&
    session.revokedAt === null &&
    session.replaceById === null &&
    session.expiresAt.getTime() > now.getTime()
  );
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(AUTH_REPOSITORY) private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtTokenService,
  ) {}

  async login(dto: LoginDto, context: RequestContext): Promise<AuthResponse> {
    const email = normalizeEmail(dto.email);
    const user = await this.authRepository.findLocalAuthByEmail(email);

    if (!user || user.deletedAt !== null || !user.passwordHash) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const tokens = await this.issueTokens(user.id, user.email, randomUUID(), context);
    return { ...tokens, user: toPublicUser(user) };
  }

  async refresh(refreshToken: string, context: RequestContext): Promise<AuthResponse> {
    const tokenHash = hashToken(refreshToken);
    const session = await this.authRepository.findSessionByTokenHash(tokenHash);

    if (!session) {
      throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    }

    const now = new Date();
    if (!isSessionActive(session, now)) {
      // Reuse/revoked/replaced token -> revoke whole family as a safety measure.
      if (session.revokedAt !== null || session.replaceById !== null) {
        await this.authRepository.revokeFamily(session.familyId);
      }
      throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    }

    const user = await this.authRepository.findUserById(session.userId);
    if (!user || user.deletedAt !== null) {
      await this.authRepository.revokeFamily(session.familyId);
      throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    }

    const newRefreshToken = generateRefreshToken();
    const newTokenHash = hashToken(newRefreshToken);

    try {
      await this.authRepository.rotateSession({
        currentSessionId: session.id,
        userId: session.userId,
        tokenHash: newTokenHash,
        familyId: session.familyId,
        expiresAt: refreshExpiresAt(),
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'SESSION_NOT_ROTATABLE') {
        await this.authRepository.revokeFamily(session.familyId);
        throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
      }
      throw error;
    }

    const accessToken = await this.jwtService.signAccessToken({
      sub: user.id,
      email: user.email,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user: toPublicUser(user),
    };
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = hashToken(refreshToken);
    const session = await this.authRepository.findSessionByTokenHash(tokenHash);

    if (!session) {
      // Idempotent: do not leak whether token exists.
      return;
    }

    await this.authRepository.revokeFamily(session.familyId);
  }

  private async issueTokens(
    userId: number,
    email: string,
    familyId: string,
    context: RequestContext,
  ): Promise<AuthTokens> {
    const refreshToken = generateRefreshToken();
    const tokenHash = hashToken(refreshToken);

    await this.authRepository.createSession({
      userId,
      tokenHash,
      familyId,
      expiresAt: refreshExpiresAt(),
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    const accessToken = await this.jwtService.signAccessToken({
      sub: userId,
      email,
    });

    return { accessToken, refreshToken };
  }
}
