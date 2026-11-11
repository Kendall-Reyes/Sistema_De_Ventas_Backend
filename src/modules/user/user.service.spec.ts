import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { CreateUserDto } from './dto/create-user.dto.js';
import {
  DuplicateEmailError,
  USER_REPOSITORY,
  type PublicUser,
} from './repositories/user.repository.js';
import { PasswordValidatorService } from './services/password-validator.service.js';
import { UserService } from './user.service.js';

vi.mock('bcrypt', () => ({
  default: { hash: vi.fn() },
}));

describe('UserService', () => {
  let service: UserService;
  let hashMock: Mock;

  const repositoryMock = {
    findByEmail: vi.fn(),
    createLocalUser: vi.fn(),
  };

  const validDto = {
    email: 'Usuario@Correo.COM',
    firstName: 'Ana',
    lastName: 'Gomez',
    password: 'Password1234',
  } satisfies CreateUserDto;

  const createdUser: PublicUser = {
    id: 1,
    email: 'usuario@correo.com',
    firstName: 'Ana',
    lastName: 'Gomez',
    phone: null,
    createdAt: new Date('2026-11-11T12:00:00.000Z'),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    hashMock = bcrypt.hash as unknown as Mock;
    hashMock.mockResolvedValue('hashed-password');

    const moduleRef = await Test.createTestingModule({
      providers: [
        UserService,
        PasswordValidatorService,
        { provide: USER_REPOSITORY, useValue: repositoryMock },
      ],
    }).compile();

    service = moduleRef.get(UserService);
  });

  it('creates a user and hashes the password with bcrypt', async () => {
    repositoryMock.findByEmail.mockResolvedValue(null);
    repositoryMock.createLocalUser.mockResolvedValue(createdUser);

    const result = await service.create(validDto);

    expect(result).toEqual(createdUser);
    expect(hashMock).toHaveBeenCalledWith('Password1234', 10);
    expect(repositoryMock.createLocalUser).toHaveBeenCalledWith({
      email: 'usuario@correo.com',
      firstName: 'Ana',
      lastName: 'Gomez',
      phone: null,
      passwordHash: 'hashed-password',
    });
  });

  it('never forwards the plain-text password to the repository', async () => {
    repositoryMock.findByEmail.mockResolvedValue(null);
    repositoryMock.createLocalUser.mockResolvedValue(createdUser);

    await service.create(validDto);

    expect(
      JSON.stringify(repositoryMock.createLocalUser.mock.calls),
    ).not.toContain('Password1234');
  });

  it('trims and lowercases the email before checking uniqueness and persisting', async () => {
    repositoryMock.findByEmail.mockResolvedValue(null);
    repositoryMock.createLocalUser.mockResolvedValue(createdUser);

    await service.create({ ...validDto, email: '  Usuario@Correo.COM  ' });

    expect(repositoryMock.findByEmail).toHaveBeenCalledWith(
      'usuario@correo.com',
    );
    expect(repositoryMock.createLocalUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'usuario@correo.com' }),
    );
  });

  it('trims an optional phone number', async () => {
    repositoryMock.findByEmail.mockResolvedValue(null);
    repositoryMock.createLocalUser.mockResolvedValue(createdUser);

    await service.create({ ...validDto, phone: '  +50688888888  ' });

    expect(repositoryMock.createLocalUser).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '+50688888888' }),
    );
  });

  it('stores null when the optional phone is blank', async () => {
    repositoryMock.findByEmail.mockResolvedValue(null);
    repositoryMock.createLocalUser.mockResolvedValue(createdUser);

    await service.create({ ...validDto, phone: '   ' });

    expect(repositoryMock.createLocalUser).toHaveBeenCalledWith(
      expect.objectContaining({ phone: null }),
    );
  });

  it('rejects a duplicated email found before persisting', async () => {
    repositoryMock.findByEmail.mockResolvedValue({ id: 7 });

    await expect(service.create(validDto)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repositoryMock.createLocalUser).not.toHaveBeenCalled();
    expect(hashMock).not.toHaveBeenCalled();
  });

  it('rejects a duplicated email reported by the database constraint', async () => {
    repositoryMock.findByEmail.mockResolvedValue(null);
    repositoryMock.createLocalUser.mockRejectedValue(
      new DuplicateEmailError('usuario@correo.com'),
    );

    await expect(service.create(validDto)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('propagates unexpected persistence errors', async () => {
    const failure = new Error('connection lost');
    repositoryMock.findByEmail.mockResolvedValue(null);
    repositoryMock.createLocalUser.mockRejectedValue(failure);

    await expect(service.create(validDto)).rejects.toBe(failure);
  });

  it('propagates repository errors from the uniqueness check', async () => {
    const failure = new Error('query timeout');
    repositoryMock.findByEmail.mockRejectedValue(failure);

    await expect(service.create(validDto)).rejects.toBe(failure);
    expect(hashMock).not.toHaveBeenCalled();
  });

  it('rejects a password that violates the policy before touching the repository', async () => {
    await expect(
      service.create({ ...validDto, password: 'weak' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(repositoryMock.findByEmail).not.toHaveBeenCalled();
    expect(hashMock).not.toHaveBeenCalled();
  });

  it('reports every password rule violation in the error message', async () => {
    await expect(
      service.create({ ...validDto, password: 'weak' }),
    ).rejects.toMatchObject({
      response: {
        message: [
          'Password must be at least 8 characters long',
          'Password must contain at least one uppercase letter',
          'Password must contain at least 4 digits',
        ],
      },
    });
  });

  it('never returns password or hash data', async () => {
    repositoryMock.findByEmail.mockResolvedValue(null);
    repositoryMock.createLocalUser.mockResolvedValue(createdUser);

    const result = await service.create(validDto);

    expect(Object.keys(result).sort()).toEqual([
      'createdAt',
      'email',
      'firstName',
      'id',
      'lastName',
      'phone',
    ]);
    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(result)).not.toContain('hashed-password');
  });
});
