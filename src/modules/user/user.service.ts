import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto.js';
import {
  DuplicateEmailError,
  USER_REPOSITORY,
  type PublicUser,
  type UserRepository,
} from './repositories/user.repository.js';
import { PasswordValidatorService } from './services/password-validator.service.js';

const BCRYPT_SALT_ROUNDS = 10;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizePhone(phone: string | undefined): string | null {
  if (phone === undefined) {
    return null;
  }

  const trimmed = phone.trim();
  return trimmed.length === 0 ? null : trimmed;
}

@Injectable()
export class UserService {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: UserRepository,
    private readonly passwordValidator: PasswordValidatorService,
  ) {}

  async create(dto: CreateUserDto): Promise<PublicUser> {
    this.assertPasswordIsValid(dto.password);

    const email = normalizeEmail(dto.email);
    const existingUser = await this.userRepository.findByEmail(email);
    if (existingUser !== null) {
      throw new ConflictException(
        `A user with email "${email}" already exists`,
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    try {
      return await this.userRepository.createLocalUser({
        email,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: normalizePhone(dto.phone),
        passwordHash,
      });
    } catch (error) {
      if (error instanceof DuplicateEmailError) {
        throw new ConflictException(
          `A user with email "${email}" already exists`,
        );
      }
      throw error;
    }
  }

  private assertPasswordIsValid(password: string): void {
    const result = this.passwordValidator.validate(password);
    if (!result.valid) {
      throw new BadRequestException(
        this.passwordValidator.describeFailures(result.failedRules),
      );
    }
  }
}
