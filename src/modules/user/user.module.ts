import { Module } from '@nestjs/common';
import { PrismaUserRepository } from './repositories/prisma-user.repository.js';
import { USER_REPOSITORY } from './repositories/user.repository.js';
import { PasswordValidatorService } from './services/password-validator.service.js';
import { UserController } from './user.controller.js';
import { UserService } from './user.service.js';

@Module({
  controllers: [UserController],
  providers: [
    UserService,
    PasswordValidatorService,
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
  ],
})
export class UserModule {}
