import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { MailService } from '../../mail/mail.service';
import { TokenType } from '@prisma/client';
import { randomInt, timingSafeEqual } from 'crypto';

@Injectable()
export class TwoFactorAuthService {
  private readonly TOKEN_TTL_MS = 5 * 60 * 1000;

  public constructor(
    private readonly prismaService: PrismaService,
    private readonly mailService: MailService,
  ) {}

  //Валидация токена=========================================================
  public async validateTwoFactorToken(email: string, code: string) {
    const existingToken = await this.prismaService.token.findFirst({
      where: {
        email,
        type: TokenType.TWO_FACTOR,
      },
    });

    if (!existingToken) {
      throw new BadRequestException(
        'Код двухфакторной аутентификации не найден или уже использован. Запросите новый код.',
      );
    }

    const hasExpired = new Date(existingToken.expiresIn) < new Date();

    if (hasExpired) {
      await this.prismaService.token.deleteMany({
        where: { id: existingToken.id },
      });

      throw new BadRequestException(
        'Срок действия кода двухфакторной аутентификации истек! Запросите новый код.',
      );
    }

    const isCodeValid = this.safeCompare(existingToken.token, code.trim());

    if (!isCodeValid) {
      throw new BadRequestException(
        'Неверный код двухфакторной аутентификации! Проверьте введенный код.',
      );
    }

    await this.prismaService.token.deleteMany({
      where: {
        id: existingToken.id,
        type: TokenType.TWO_FACTOR,
      },
    });

    return true;
  }

  //Отправка токена=======================================================
  public async sendTwoFactorToken(email: string) {
    const twoFactorToken = await this.generateTwoFactorToken(email);

    await this.mailService.sendTwoFactorToken(
      twoFactorToken.email,
      twoFactorToken.token,
    );

    return true;
  }

  //Генерация токена====================================================
  private async generateTwoFactorToken(email: string) {
    const token = randomInt(100000, 1000000).toString();
    const expiresIn = new Date(Date.now() + this.TOKEN_TTL_MS);

    await this.prismaService.token.deleteMany({
      where: {
        email,
        type: TokenType.TWO_FACTOR,
      },
    });

    return this.prismaService.token.create({
      data: {
        email,
        token,
        expiresIn,
        type: TokenType.TWO_FACTOR,
      },
    });
  }

  private safeCompare(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);

    if (bufA.length !== bufB.length) {
      return false;
    }

    return timingSafeEqual(bufA, bufB);
  }
}
