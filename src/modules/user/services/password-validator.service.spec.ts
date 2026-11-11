import { beforeEach, describe, expect, it } from 'vitest';
import { PasswordValidatorService } from './password-validator.service.js';

describe('PasswordValidatorService', () => {
  let validator: PasswordValidatorService;

  beforeEach(() => {
    validator = new PasswordValidatorService();
  });

  it('accepts a password that satisfies every rule', () => {
    expect(validator.validate('Password1234')).toEqual({
      valid: true,
      failedRules: [],
    });
  });

  it('accepts a password with exactly four digits', () => {
    expect(validator.validate('Abcd1234')).toEqual({
      valid: true,
      failedRules: [],
    });
  });

  it('rejects a password shorter than eight characters', () => {
    expect(validator.validate('Abc1234')).toEqual({
      valid: false,
      failedRules: ['minLength'],
    });
  });

  it('rejects a password without uppercase letters', () => {
    expect(validator.validate('password1234')).toEqual({
      valid: false,
      failedRules: ['uppercase'],
    });
  });

  it('rejects a password without lowercase letters', () => {
    expect(validator.validate('PASSWORD1234')).toEqual({
      valid: false,
      failedRules: ['lowercase'],
    });
  });

  it('rejects a password with fewer than four digits', () => {
    expect(validator.validate('Password123')).toEqual({
      valid: false,
      failedRules: ['minDigits'],
    });
  });

  it('reports every broken rule at once', () => {
    expect(validator.validate('abc')).toEqual({
      valid: false,
      failedRules: ['minLength', 'uppercase', 'minDigits'],
    });
  });

  it('describes each failed rule with a readable message', () => {
    const { failedRules } = validator.validate('abc');

    expect(validator.describeFailures(failedRules)).toEqual([
      'Password must be at least 8 characters long',
      'Password must contain at least one uppercase letter',
      'Password must contain at least 4 digits',
    ]);
  });

  it('does not report any message for a valid password', () => {
    expect(validator.describeFailures([])).toEqual([]);
  });
});
