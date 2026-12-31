import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const email = `e2e.auth.${Date.now()}@correo.com`;
  const password = 'Password1234';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    // Cleanup test user if it exists.
    const user = await prisma.appUser.findUnique({ where: { email } });
    if (user) {
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.authProvider.deleteMany({ where: { userId: user.id } });
      await prisma.appUser.delete({ where: { id: user.id } });
    }
    await app.close();
  });

  it('creates a user, logs in, refreshes, and logs out', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/users')
      .send({
        email,
        firstName: 'Ana',
        lastName: 'Gomez',
        phone: '+50688888888',
        password,
      })
      .expect(201);

    expect(createRes.body).toMatchObject({
      email,
      firstName: 'Ana',
      lastName: 'Gomez',
      phone: '+50688888888',
    });
    expect(createRes.body).toHaveProperty('id');
    expect(createRes.body).not.toHaveProperty('passwordHash');

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);

    expect(loginRes.body).toHaveProperty('accessToken');
    expect(loginRes.body).toHaveProperty('refreshToken');
    expect(loginRes.body.user).toMatchObject({
      email,
      firstName: 'Ana',
      lastName: 'Gomez',
      phone: '+50688888888',
    });
    expect(loginRes.body.user).not.toHaveProperty('passwordHash');

    const refreshRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: loginRes.body.refreshToken })
      .expect(200);

    expect(refreshRes.body).toHaveProperty('accessToken');
    expect(refreshRes.body).toHaveProperty('refreshToken');
    expect(refreshRes.body.refreshToken).not.toBe(loginRes.body.refreshToken);

    // Old refresh token should no longer work (rotated/reuse protection).
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: loginRes.body.refreshToken })
      .expect(401);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .send({ refreshToken: refreshRes.body.refreshToken })
      .expect(204);

    // After logout, refresh token should be invalid.
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: refreshRes.body.refreshToken })
      .expect(401);
  });
});
