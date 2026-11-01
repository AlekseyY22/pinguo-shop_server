import { Module } from '@nestjs/common';
import { TwoFactorAuthService } from './two-factor-auth.service';
import { MailService } from '../../mail/mail.service';
import { PrismaService } from '../../prisma.service';

@Module({
  providers: [TwoFactorAuthService, MailService, PrismaService],
})
export class TwoFactorAuthModule {}
