import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateUserDto } from './create-user.dto.js';

async function validatePayload(payload: Record<string, unknown>) {
  const dto = plainToInstance(CreateUserDto, payload);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, properties: errors.map((error) => error.property) };
}

const validPayload = {
  email: 'usuario@correo.com',
  firstName: 'Ana',
  lastName: 'Gomez',
  password: 'Password1234',
};

describe('CreateUserDto', () => {
  it('accepts a valid payload', async () => {
    const { properties } = await validatePayload(validPayload);

    expect(properties).toEqual([]);
  });

  it('trims text fields', async () => {
    const { dto } = await validatePayload({
      ...validPayload,
      email: '  usuario@correo.com  ',
      firstName: '  Ana  ',
      lastName: '  Gomez  ',
      phone: '  +50688888888  ',
    });

    expect(dto.email).toBe('usuario@correo.com');
    expect(dto.firstName).toBe('Ana');
    expect(dto.lastName).toBe('Gomez');
    expect(dto.phone).toBe('+50688888888');
  });

  it('rejects a missing email', async () => {
    const { email, ...payload } = validPayload;
    void email;
    const { properties } = await validatePayload(payload);

    expect(properties).toContain('email');
  });

  it('rejects an invalid email', async () => {
    const { properties } = await validatePayload({
      ...validPayload,
      email: 'not-an-email',
    });

    expect(properties).toContain('email');
  });

  it('rejects whitespace-only required names', async () => {
    const { properties } = await validatePayload({
      ...validPayload,
      firstName: '   ',
      lastName: '   ',
    });

    expect(properties).toContain('firstName');
    expect(properties).toContain('lastName');
  });

  it('rejects a missing password', async () => {
    const { password, ...payload } = validPayload;
    void password;
    const { properties } = await validatePayload(payload);

    expect(properties).toContain('password');
  });

  it('treats a blank optional phone as absent', async () => {
    const { dto, properties } = await validatePayload({
      ...validPayload,
      phone: '   ',
    });

    expect(properties).toEqual([]);
    expect(dto.phone).toBeUndefined();
  });

  it('rejects unexpected properties', async () => {
    const { properties } = await validatePayload({
      ...validPayload,
      isAdmin: true,
    });

    expect(properties).toContain('isAdmin');
  });
});
