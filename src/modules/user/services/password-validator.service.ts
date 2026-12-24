import { Injectable } from '@nestjs/common';

export type PasswordRule =
  'minLength' | 'uppercase' | 'lowercase' | 'minDigits';

export interface PasswordValidationResult {
  valid: boolean;
  failedRules: PasswordRule[];
}

const MIN_LENGTH = 8;
const MIN_DIGITS = 4;

const RULE_MESSAGES: Record<PasswordRule, string> = {
  minLength: `Password must be at least ${MIN_LENGTH} characters long`,
  uppercase: 'Password must contain at least one uppercase letter',
  lowercase: 'Password must contain at least one lowercase letter',
  minDigits: `Password must contain at least ${MIN_DIGITS} digits`,
};

/**
 * Centralizes the password policy so every entry point validates the same
 * rules. It only validates plain-text passwords; hashing is a separate concern.
 */
@Injectable()
export class PasswordValidatorService {
  validate(password: string): PasswordValidationResult {
    const failedRules: PasswordRule[] = [];

    if (password.length < MIN_LENGTH) {
      failedRules.push('minLength');
    }
    if (!/\p{Lu}/u.test(password)) {
      failedRules.push('uppercase');
    }
    if (!/\p{Ll}/u.test(password)) {
      failedRules.push('lowercase');
    }
    if ((password.match(/[0-9]/g)?.length ?? 0) < MIN_DIGITS) {
      failedRules.push('minDigits');
    }

    return { valid: failedRules.length === 0, failedRules };
  }

  describeFailures(failedRules: readonly PasswordRule[]): string[] {
    return failedRules.map((rule) => RULE_MESSAGES[rule]);
  }
}
