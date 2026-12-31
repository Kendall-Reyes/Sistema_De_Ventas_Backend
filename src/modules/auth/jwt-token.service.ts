import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';

export interface AccessTokenPayload {
  sub: number;
  email: string;
}

function base64UrlEncode(value: string | Buffer): string {
  const buffer = typeof value === 'string' ? Buffer.from(value, 'utf8') : value;
  return buffer
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

@Injectable()
export class JwtTokenService {
  private readonly secret: string;
  private readonly expiresInSeconds: number;

  constructor() {
    this.secret = process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me';
    const minutes = Number(process.env.JWT_ACCESS_TTL_MINUTES ?? '15');
    this.expiresInSeconds = Number.isFinite(minutes) && minutes > 0 ? minutes * 60 : 15 * 60;
  }

  async signAccessToken(payload: AccessTokenPayload): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'HS256', typ: 'JWT' };
    const body = {
      ...payload,
      iat: now,
      exp: now + this.expiresInSeconds,
    };

    const encodedHeader = base64UrlEncode(JSON.stringify(header));
    const encodedBody = base64UrlEncode(JSON.stringify(body));
    const signingInput = `${encodedHeader}.${encodedBody}`;
    const signature = createHmac('sha256', this.secret)
      .update(signingInput)
      .digest();

    return `${signingInput}.${base64UrlEncode(signature)}`;
  }

  getAccessTtlSeconds(): number {
    return this.expiresInSeconds;
  }
}
