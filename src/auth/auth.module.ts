import { forwardRef, Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { ProviderModule } from './provider/provider.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { getProvidersConfig } from '../config/providers.config';
import { EmailConfirmationModule } from './email-confirmation/email-confirmation.module';
import { UserService } from '../user/user.service';
import { PrismaService } from '../prisma.service';
import { MailService } from '../mail/mail.service';
import { TwoFactorAuthService } from './two-factor-auth/two-factor-auth.service';

@Module({
  imports: [
    ProviderModule.registerAsync({
      imports: [ConfigModule],
      useFactory: getProvidersConfig,
      inject: [ConfigService],
    }),
    forwardRef(() => EmailConfirmationModule),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    UserService,
    PrismaService,
    MailService,
    TwoFactorAuthService,
  ],
  exports: [AuthService],
})
export class AuthModule {}
