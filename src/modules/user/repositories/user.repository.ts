/**
 * Public projection of a user. Never includes credentials or provider data.
 */
export interface PublicUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  createdAt: Date;
}

/**
 * Minimal record returned by the uniqueness check. Only the identifier is
 * needed, and the lookup intentionally ignores `deletedAt` so that the email
 * of a soft-deleted user cannot be reused.
 */
export interface ExistingUser {
  id: number;
}

export interface CreateUserInput {
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  passwordHash: string;
}

/**
 * Raised by the persistence adapter when the database reports a unique
 * constraint violation on the user email. It keeps Prisma error types out of
 * the business layer.
 */
export class DuplicateEmailError extends Error {
  constructor(readonly email: string) {
    super(`A user with email "${email}" already exists`);
    this.name = 'DuplicateEmailError';
  }
}

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

export interface UserRepository {
  findByEmail(email: string): Promise<ExistingUser | null>;
  createLocalUser(data: CreateUserInput): Promise<PublicUser>;
}
