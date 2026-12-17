import {
  BadRequestException,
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
import { AuthMethod, User, Prisma } from '@prisma/client';
import { LoginDto } from './dto/login.dto';
import { verify } from 'argon2';
import { Request, Response } from 'express';
import { parseBoolean } from '../libs/utils/parse-boolean.util';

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

    let newUser: User;
    try {
      newUser = await this.userService.create(
        dto.email,
        dto.password,
        dto.name,
        '',
        AuthMethod.CREDENTIALS,
        false,
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Регистрация не удалась! Пользователь с таким email уже существует!',
        );
      }
      throw error;
    }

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
      try {
        await this.emailConfirmationService.sendVerificationToken(user.email);
      } catch (error) {
        this.logger.warn(
          `Повторная отправка токена для ${user.email} пропущена или завершилась ошибкой`,
        );
      }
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
    if (!profile.email) {
      throw new BadRequestException(
        'Провайдер авторизации не передал ваш Email. Разрешите доступ к Email в настройках соцсети или войдите другим способом.',
      );
    }
    const providerAccountId = String(profile.id);
    const providerKey =
      profile.provider.toUpperCase() as keyof typeof AuthMethod;
    const authMethod = AuthMethod[providerKey];

    if (!authMethod) {
      throw new BadRequestException(
        `Метод авторизации '${profile.provider}' не поддерживается.`,
      );
    }

    const user = await this.prisma.$transaction(async (tx) => {
      const account = await this.prisma.account.findUnique({
        where: {
          provider_providerAccountId: {
            provider: profile.provider,
            providerAccountId,
          },
        },
      });

      let currentUser = account?.userId
        ? await tx.user.findUnique({ where: { id: account.userId } })
        : await tx.user.findUnique({ where: { email: profile.email } });

      if (!currentUser) {
        currentUser = await tx.user.create({
          data: {
            email: profile.email,
            password: '',
            displayName: profile.name,
            picture: profile.picture || '',
            method: authMethod,
            isVerified: true,
          },
        });
      } else if (!currentUser.isVerified) {
        currentUser = await tx.user.update({
          where: { id: currentUser.id },
          data: {
            isVerified: true,
            password: '',
          },
        });
      }
      if (!account) {
        await tx.account.create({
          data: {
            userId: currentUser.id,
            type: 'oauth',
            provider: profile.provider,
            providerAccountId,
            accessToken: profile.access_token,
            refreshToken: profile.refresh_token,
            expiresAt: profile.expires_at,
          },
        });
      }
      return currentUser;
    });
    return this.saveSession(req, user);
  }

  //Выход=============================================================
  public async logout(req: Request, res: Response): Promise<void> {
    const sessionName = this.configService.getOrThrow<string>('SESSION_NAME');
    const sessionDomain = this.configService.get<string>('SESSION_DOMAIN');
    const isSecure = parseBoolean(
      this.configService.getOrThrow<string>('SESSION_SECURE'),
    );
    const isHttpOnly = parseBoolean(
      this.configService.getOrThrow<string>('SESSION_HTTP_ONLY'),
    );

    return new Promise((resolve, reject) => {
      req.session.destroy((error) => {
        if (error) {
          this.logger.error('Ошибка при удалении сессии', error);
          return reject(
            new InternalServerErrorException(
              'Не удалось завершить сессию! Возможно возникла проблема с сервером или сессия уже была завершена.',
            ),
          );
        }
        res.clearCookie(sessionName, {
          ...(sessionDomain ? { domain: sessionDomain } : {}),
          path: '/',
          httpOnly: isHttpOnly,
          secure: isSecure,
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
      req.session.regenerate((regenError) => {
        if (regenError) {
          this.logger.error('Ошибка регенерации сессии в Redis', regenError);
          return reject(
            new InternalServerErrorException(
              'Не удалось инициализировать сессию!',
            ),
          );
        }

        req.session.userId = user.id;

        req.session.save((saveError) => {
          if (saveError) {
            this.logger.error('Ошибка сохранения сессии в Redis', saveError);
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
    });
  }
}
