import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { MailService } from '../../mail/mail.service';
import { UserService } from '../../user/user.service';
import { AuthService } from '../auth.service';
import { EmailConfirmationDto } from './dto/email-confirmation.dto';
import { TokenType } from '@prisma/client';
import { Request } from 'express';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class EmailConfirmationService {
  private readonly TOKEN_TTL_MS = 3600 * 1000;

  public constructor(
    private readonly prismaService: PrismaService,
    private readonly mailService: MailService,
    private readonly userService: UserService,
    @Inject(forwardRef(() => AuthService))
    private readonly authService: AuthService,
  ) {}

  //Подтверждение почты=======================================================
  public async newVerification(req: Request, dto: EmailConfirmationDto) {
    const existingToken = await this.prismaService.token.findUnique({
      where: {
        token: dto.token,
        type: TokenType.VERIFICATION,
      },
    });

    if (!existingToken) {
      throw new NotFoundException('Токен подтверждения не найден!');
    }

    const hasExpired = new Date(existingToken.expiresIn) < new Date();

    if (hasExpired) {
      // Удаляем просроченный токен из БД, чтобы не копить мусор
      await this.prismaService.token.deleteMany({
        where: { id: existingToken.id },
      });

      throw new BadRequestException(
        'Токен подтверждения истек! Запросите новый токен для подтверждения.',
      );
    }

    const existingUser = await this.userService.getByEmail(existingToken.email);

    if (!existingUser) {
      throw new NotFoundException(
        'Пользователь не найден! Проверьте введенный email.',
      );
    }

    const [updatedUser] = await this.prismaService.$transaction([
      this.prismaService.user.update({
        where: {
          id: existingUser.id,
        },
        data: {
          isVerified: true,
        },
      }),
      this.prismaService.token.deleteMany({
        where: {
          id: existingToken.id,
          type: TokenType.VERIFICATION,
        },
      }),
    ]);

    return this.authService.saveSession(req, updatedUser);
  }

  //Отправка письма на почту=====================================================
  public async sendVerificationToken(email: string) {
    const verificationToken = await this.generateVerificationToken(email);

    await this.mailService.sendConfirmationEmail(
      verificationToken.email,
      verificationToken.token,
    );

    return true;
  }

  //Генерация токена============================================================
  private async generateVerificationToken(email: string) {
    const token = uuidv4();
    const expiresIn = new Date(Date.now() + this.TOKEN_TTL_MS);

    await this.prismaService.token.deleteMany({
      where: {
        email,
        type: TokenType.VERIFICATION,
      },
    });

    return await this.prismaService.token.create({
      data: {
        email,
        token,
        expiresIn,
        type: TokenType.VERIFICATION,
      },
    });
  }
}
