import { Injectable } from '@nestjs/common';
import { AuthProviderProvider, Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  DuplicateEmailError,
  type CreateUserInput,
  type ExistingUser,
  type PublicUser,
  type UserRepository,
} from './user.repository.js';

const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  createdAt: true,
} satisfies Prisma.AppUserSelect;

/**
 * Returns `true` only for a unique constraint violation caused by the user
 * email. Any other constraint violation must keep propagating.
 */
function isEmailUniqueViolation(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }

  const target: unknown = error.meta?.target;
  if (target === undefined) {
    return true;
  }

  const fields: unknown[] = Array.isArray(target) ? target : [target];
  return fields.some(
    (field) =>
      typeof field === 'string' && field.toLowerCase().includes('email'),
  );
}

@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<ExistingUser | null> {
    return this.prisma.appUser.findUnique({
      where: { email },
      select: { id: true },
    });
  }

  async createLocalUser(data: CreateUserInput): Promise<PublicUser> {
    try {
      // The nested write creates AppUser and its LOCAL AuthProvider in a single
      // statement, wrapped in an explicit transaction so both rows are
      // committed or rolled back together.
      return await this.prisma.$transaction((transaction) =>
        transaction.appUser.create({
          data: {
            email: data.email,
            firstName: data.firstName,
            lastName: data.lastName,
            phone: data.phone,
            authProviders: {
              create: {
                provider: AuthProviderProvider.LOCAL,
                passwordHash: data.passwordHash,
              },
            },
          },
          select: PUBLIC_USER_SELECT,
        }),
      );
    } catch (error) {
      if (isEmailUniqueViolation(error)) {
        throw new DuplicateEmailError(data.email);
      }
      throw error;
    }
  }
}
