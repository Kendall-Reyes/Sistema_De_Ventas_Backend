import type { PublicUser } from '../../user/repositories/user.repository.js';

export interface LocalAuthUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  createdAt: Date;
  deletedAt: Date | null;
  passwordHash: string | null;
}

export interface AuthSessionRecord {
  id: number;
  userId: number;
  tokenHash: string;
  familyId: string;
  replaceById: number | null;
  expiresAt: Date;
  revokedAt: Date | null;
  deletedAt: Date | null;
}

export interface CreateSessionInput {
  userId: number;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface RotateSessionInput {
  currentSessionId: number;
  userId: number;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface SessionUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}

export const AUTH_REPOSITORY = Symbol('AUTH_REPOSITORY');

export interface AuthRepository {
  findLocalAuthByEmail(email: string): Promise<LocalAuthUser | null>;
  findSessionByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null>;
  findUserById(userId: number): Promise<SessionUser | null>;
  createSession(data: CreateSessionInput): Promise<AuthSessionRecord>;
  rotateSession(data: RotateSessionInput): Promise<AuthSessionRecord>;
  revokeSessionById(sessionId: number): Promise<void>;
  revokeFamily(familyId: string): Promise<void>;
}

export type AuthUserPayload = PublicUser;
