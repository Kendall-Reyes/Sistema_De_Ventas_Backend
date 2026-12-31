import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Opaque refresh token previously issued by the server.',
    example: 'rt_example',
  })
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}
