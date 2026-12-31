import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { AuthService } from './auth.service.js';
import { JwtTokenService } from './jwt-token.service.js';
import { AUTH_REPOSITORY } from './repositories/auth.repository.js';

vi.mock('bcrypt', () => ({
  default: { compare: vi.fn(), hash: vi.fn() },
}));

describe('AuthService', () => {
  let service: AuthService;
  let compareMock: Mock;

  const repositoryMock = {
    findLocalAuthByEmail: vi.fn(),
    findSessionByTokenHash: vi.fn(),
    findUserById: vi.fn(),
    createSession: vi.fn(),
    rotateSession: vi.fn(),
    revokeSessionById: vi.fn(),
    revokeFamily: vi.fn(),
  };

  const jwtMock = {
    signAccessToken: vi.fn(),
  };

  const context = { ipAddress: '127.0.0.1', userAgent: 'vitest' };

  const localUser = {
    id: 1,
    email: 'usuario@correo.com',
    firstName: 'Ana',
    lastName: 'Gomez',
    phone: null,
    createdAt: new Date('2026-11-11T12:00:00.000Z'),
    deletedAt: null,
    passwordHash: 'hashed-password',
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    compareMock = bcrypt.compare as unknown as Mock;
    compareMock.mockResolvedValue(true);
    jwtMock.signAccessToken.mockResolvedValue('access.jwt.token');
    repositoryMock.createSession.mockResolvedValue({ id: 10 });
    repositoryMock.rotateSession.mockResolvedValue({ id: 11 });

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: AUTH_REPOSITORY, useValue: repositoryMock },
        { provide: JwtTokenService, useValue: jwtMock },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  it('logs in with valid credentials and returns tokens + public user', async () => {
    repositoryMock.findLocalAuthByEmail.mockResolvedValue(localUser);

    const result = await service.login(
      { email: '  Usuario@Correo.COM  ', password: 'Password1234' },
      context,
    );

    expect(repositoryMock.findLocalAuthByEmail).toHaveBeenCalledWith('usuario@correo.com');
    expect(compareMock).toHaveBeenCalledWith('Password1234', 'hashed-password');
    expect(jwtMock.signAccessToken).toHaveBeenCalledWith({
      sub: 1,
      email: 'usuario@correo.com',
    });
    expect(repositoryMock.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 1,
        familyId: expect.any(String),
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date),
        ipAddress: '127.0.0.1',
        userAgent: 'vitest',
      }),
    );
    expect(result.accessToken).toBe('access.jwt.token');
    expect(typeof result.refreshToken).toBe('string');
    expect(result.refreshToken.length).toBeGreaterThan(20);
    expect(result.user).toEqual({
      id: 1,
      email: 'usuario@correo.com',
      firstName: 'Ana',
      lastName: 'Gomez',
      phone: null,
      createdAt: localUser.createdAt,
    });
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('stores only a hash of the refresh token (not the raw token)', async () => {
    repositoryMock.findLocalAuthByEmail.mockResolvedValue(localUser);

    const result = await service.login(
      { email: 'usuario@correo.com', password: 'Password1234' },
      context,
    );

    const stored = repositoryMock.createSession.mock.calls[0][0];
    expect(stored.tokenHash).not.toBe(result.refreshToken);
    expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects login when user does not exist', async () => {
    repositoryMock.findLocalAuthByEmail.mockResolvedValue(null);

    await expect(
      service.login({ email: 'x@correo.com', password: 'Password1234' }, context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(compareMock).not.toHaveBeenCalled();
  });

  it('rejects login when password is wrong', async () => {
    repositoryMock.findLocalAuthByEmail.mockResolvedValue(localUser);
    compareMock.mockResolvedValue(false);

    await expect(
      service.login({ email: 'usuario@correo.com', password: 'WrongPass1234' }, context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repositoryMock.createSession).not.toHaveBeenCalled();
  });

  it('rejects login when user is deleted or has no local password', async () => {
    repositoryMock.findLocalAuthByEmail.mockResolvedValue({ ...localUser, deletedAt: new Date() });
    await expect(
      service.login({ email: 'usuario@correo.com', password: 'Password1234' }, context),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    repositoryMock.findLocalAuthByEmail.mockResolvedValue({ ...localUser, passwordHash: null });
    await expect(
      service.login({ email: 'usuario@correo.com', password: 'Password1234' }, context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refreshes a valid token, rotates session, and returns new tokens', async () => {
    const session = {
      id: 10,
      userId: 1,
      tokenHash: 'oldhash',
      familyId: 'family-1',
      replaceById: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      deletedAt: null,
    };
    repositoryMock.findSessionByTokenHash.mockResolvedValue(session);
    repositoryMock.findUserById.mockResolvedValue(localUser);
    repositoryMock.rotateSession.mockResolvedValue({ id: 11 });

    const result = await service.refresh('old-refresh-token', context);

    expect(repositoryMock.rotateSession).toHaveBeenCalledWith(
      expect.objectContaining({
        currentSessionId: 10,
        userId: 1,
        familyId: 'family-1',
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date),
      }),
    );
    expect(result.accessToken).toBe('access.jwt.token');
    expect(result.refreshToken).toBeTruthy();
    expect(result.refreshToken).not.toBe('old-refresh-token');
    expect(result.user.email).toBe('usuario@correo.com');
  });

  it('rejects refresh when token is unknown', async () => {
    repositoryMock.findSessionByTokenHash.mockResolvedValue(null);

    await expect(service.refresh('nope', context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects refresh when token is expired', async () => {
    repositoryMock.findSessionByTokenHash.mockResolvedValue({
      id: 10,
      userId: 1,
      tokenHash: 'h',
      familyId: 'family-1',
      replaceById: null,
      expiresAt: new Date(Date.now() - 1000),
      revokedAt: null,
      deletedAt: null,
    });

    await expect(service.refresh('expired', context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('revokes family and rejects when a replaced/revoked token is reused', async () => {
    repositoryMock.findSessionByTokenHash.mockResolvedValue({
      id: 10,
      userId: 1,
      tokenHash: 'h',
      familyId: 'family-1',
      replaceById: 11,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      deletedAt: null,
    });

    await expect(service.refresh('reused', context)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repositoryMock.revokeFamily).toHaveBeenCalledWith('family-1');
    expect(repositoryMock.rotateSession).not.toHaveBeenCalled();
  });

  it('logout revokes the family for a known token and is idempotent for unknown token', async () => {
    repositoryMock.findSessionByTokenHash.mockResolvedValue({
      id: 10, userId: 1, tokenHash: 'h', familyId: 'family-1', replaceById: null,
      expiresAt: new Date(Date.now() + 60_000), revokedAt: null, deletedAt: null,
    });
    await service.logout('known');
    expect(repositoryMock.revokeFamily).toHaveBeenCalledWith('family-1');

    vi.clearAllMocks();
    repositoryMock.findSessionByTokenHash.mockResolvedValue(null);
    await expect(service.logout('unknown')).resolves.toBeUndefined();
    expect(repositoryMock.revokeFamily).not.toHaveBeenCalled();
  });
});
