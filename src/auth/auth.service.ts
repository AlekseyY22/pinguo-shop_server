import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { UserService } from '../user/user.service';
import { ConfigService } from '@nestjs/config';
import { ProviderService } from './provider/provider.service';
import { EmailConfirmationService } from './email-confirmation/email-confirmation.service';
import { TwoFactorAuthService } from './two-factor-auth/two-factor-auth.service';
import { RegisterDto } from './dto/register.dto';
import { AuthMethod, User } from '@prisma/client';
import { LoginDto } from './dto/login.dto';
import { verify } from 'argon2';
import { Request, Response } from 'express';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UserService,
    private readonly configService: ConfigService,
    private readonly providerService: ProviderService,
    private readonly emailConfirmationService: EmailConfirmationService,
    private readonly twoFactorAuthService: TwoFactorAuthService,
  ) {}

  //Регистрация=======================================================
  async register(dto: RegisterDto) {
    const isExistUser = await this.userService.getByEmail(dto.email);

    if (isExistUser) {
      throw new ConflictException(
        'Регистрация не удалась! Пользователь с таким email уже существует!',
      );
    }

    const newUser = await this.userService.create(
      dto.email,
      dto.password,
      dto.name,
      '',
      AuthMethod.CREDENTIALS,
      false,
    );

    try {
      await this.emailConfirmationService.sendVerificationToken(newUser.email);
    } catch (error) {
      this.logger.error(
        `Ошибка отправки письма подтверждения для ${newUser.email}`,
        error,
      );
    }

    return {
      message:
        'Регистрация прошла успешно! Подтвердите ваш email. Сообщение отправлено на ваш почтовый адрес.',
    };
  }

  //Вход==============================================================
  async login(req: Request, dto: LoginDto) {
    const user = await this.userService.getByEmail(dto.email);

    if (!user || !user.password) {
      throw new UnauthorizedException('Неверный email или пароль!');
    }

    const isValidPassword = await verify(user.password, dto.password);

    if (!isValidPassword) {
      throw new UnauthorizedException('Неверный email или пароль!');
    }

    if (!user.isVerified) {
      await this.emailConfirmationService.sendVerificationToken(user.email);
      throw new UnauthorizedException(
        'Ваш email не подтвержден! Пожалуйста, проверьте вашу почту и подтвердите email',
      );
    }

    if (user.isTwoFactorEnabled) {
      if (!dto.code) {
        await this.twoFactorAuthService.sendTwoFactorToken(user.email);
        return {
          message:
            'Проверьте вашу почту. Требуется код двухфакторной аутентификации.',
        };
      }
      await this.twoFactorAuthService.validateTwoFactorToken(
        user.email,
        dto.code,
      );
    }
    return this.saveSession(req, user);
  }

  //Извлечение профиля через соцсети=========================================
  public async extractProfileFromCode(
    req: Request,
    provider: string,
    code: string,
  ) {
    const providerInstance = this.providerService.findByService(provider);

    if (!providerInstance) {
      throw new NotFoundException(
        `Провайдер '${provider}' не найден! Проверьте правильность введенных данных.`,
      );
    }

    const profile = await providerInstance.findUserByCode(code);
    const providerAccountId = String(profile.id);

    const account = await this.prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider: profile.provider,
          providerAccountId,
        },
      },
    });

    let user = account?.userId
      ? await this.userService.getById(account.userId)
      : await this.userService.getByEmail(profile.email);

    if (!user) {
      user = await this.userService.create(
        profile.email,
        '',
        profile.name,
        profile.picture,
        AuthMethod[profile.provider.toUpperCase()],
        true,
      );
    }

    if (!account) {
      await this.prisma.account.create({
        data: {
          userId: user.id,
          type: 'oauth',
          provider: profile.provider,
          providerAccountId,
          accessToken: profile.access_token,
          refreshToken: profile.refresh_token,
          expiresAt: profile.expires_at,
        },
      });
    }
    return this.saveSession(req, user);
  }

  //Выход=============================================================
  public async logout(req: Request, res: Response): Promise<void> {
    const sessionName = this.configService.getOrThrow<string>('SESSION_NAME');
    const sessionDomain = this.configService.get<string>('SESSION_DOMAIN');
    const isProduction = process.env.NODE_ENV === 'production';

    return new Promise((resolve, reject) => {
      req.session.destroy((error) => {
        if (error) {
          this.logger.error('Ошибка при уничтожении сессии', error);
          return reject(
            new InternalServerErrorException(
              'Не удалось завершить сессию! Возможно возникла проблема с сервером или сессия уже была завершена.',
            ),
          );
        }
        res.clearCookie(sessionName, {
          //!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
          // Точка перед доменом критически важна, чтобы прокси на Vercel стер куку!
          ...(sessionDomain ? { domain: sessionDomain } : {}),
          path: '/',
          httpOnly: true,
          secure: isProduction,
          sameSite: 'lax',
        });
        res.json(true);
        resolve();
      });
    });
  }

  //Сохранение сессии=================================================
  public async saveSession(req: Request, user: User) {
    return new Promise((resolve, reject) => {
      req.session.userId = user.id;

      req.session.save((error) => {
        if (error) {
          this.logger.error('Ошибка сохранения сессии в Redis', error);
          return reject(
            new InternalServerErrorException(
              'Не удалось сохранить сессию! Проверьте настройки параметров сессии!',
            ),
          );
        }
        // Вырезаем хеш пароля перед отправкой объекта пользователя на фронтенд
        const { password, ...safeUser } = user;
        resolve({ user: safeUser });
      });
    });
  }
}
