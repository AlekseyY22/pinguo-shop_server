import { Module } from '@nestjs/common';
import { PasswordRecoveryService } from './password-recovery.service';
import { PasswordRecoveryController } from './password-recovery.controller';
import { UserService } from '../../user/user.service';
import { MailService } from '../../mail/mail.service';
import { PrismaService } from '../../prisma.service';

@Module({
  controllers: [PasswordRecoveryController],
  providers: [PasswordRecoveryService, UserService, MailService, PrismaService],
})
export class PasswordRecoveryModule {}
