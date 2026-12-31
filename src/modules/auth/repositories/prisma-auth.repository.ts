import { Injectable } from '@nestjs/common';
import { AuthProviderProvider } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  AuthRepository,
  AuthSessionRecord,
  CreateSessionInput,
  LocalAuthUser,
  RotateSessionInput,
  SessionUser,
} from './auth.repository.js';

const SESSION_SELECT = {
  id: true,
  userId: true,
  tokenHash: true,
  familyId: true,
  replaceById: true,
  expiresAt: true,
  revokedAt: true,
  deletedAt: true,
} as const;

@Injectable()
export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findLocalAuthByEmail(email: string): Promise<LocalAuthUser | null> {
    const user = await this.prisma.appUser.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        createdAt: true,
        deletedAt: true,
        authProviders: {
          where: {
            provider: AuthProviderProvider.LOCAL,
            deletedAt: null,
          },
          select: { passwordHash: true },
          take: 1,
        },
      },
    });

    if (!user) {
      return null;
    }

    const provider = user.authProviders[0];
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      createdAt: user.createdAt,
      deletedAt: user.deletedAt,
      passwordHash: provider?.passwordHash ?? null,
    };
  }

  findSessionByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null> {
    return this.prisma.session.findUnique({
      where: { tokenHash },
      select: SESSION_SELECT,
    });
  }

  findUserById(userId: number): Promise<SessionUser | null> {
    return this.prisma.appUser.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        createdAt: true,
        deletedAt: true,
      },
    });
  }

  createSession(data: CreateSessionInput): Promise<AuthSessionRecord> {
    return this.prisma.session.create({
      data: {
        userId: data.userId,
        tokenHash: data.tokenHash,
        familyId: data.familyId,
        expiresAt: data.expiresAt,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        lastUsedAt: new Date(),
      },
      select: SESSION_SELECT,
    });
  }

  async rotateSession(data: RotateSessionInput): Promise<AuthSessionRecord> {
    return this.prisma.$transaction(async (tx) => {
      const revoked = await tx.session.updateMany({
        where: {
          id: data.currentSessionId,
          replaceById: null,
          revokedAt: null,
          deletedAt: null,
        },
        data: {
          revokedAt: new Date(),
          lastUsedAt: new Date(),
        },
      });

      if (revoked.count !== 1) {
        throw new Error('SESSION_NOT_ROTATABLE');
      }

      const newSession = await tx.session.create({
        data: {
          userId: data.userId,
          tokenHash: data.tokenHash,
          familyId: data.familyId,
          expiresAt: data.expiresAt,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          lastUsedAt: new Date(),
        },
        select: SESSION_SELECT,
      });

      await tx.session.update({
        where: { id: data.currentSessionId },
        data: { replaceById: newSession.id },
      });

      return newSession;
    });
  }

  async revokeSessionById(sessionId: number): Promise<void> {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date(), lastUsedAt: new Date() },
    });
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
