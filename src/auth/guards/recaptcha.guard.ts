import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class RecaptchaGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    //При 2FA не проверяем капчу
    if (request.body?.code) {
      return true;
    }

    // Получаем токен (из заголовков или тела запроса — выберите нужное)
    const token = request.headers['recaptcha'] || request.body?.recaptchaToken;

    if (!token) {
      throw new BadRequestException('reCAPTCHA token is missing');
    }

    const secretKey = process.env.GOOGLE_RECAPTCHA_SECRET_KEY;

    if (!secretKey) {
      throw new BadRequestException(
        'reCAPTCHA secret key is not configured on server',
      );
    }

    try {
      // Используем нативный fetch (доступен в Node.js 20+, который требует NestJS 12)
      const response = await fetch(
        'https://www.google.com/recaptcha/api/siteverify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: secretKey,
            response: token,
          }),
        },
      );

      const data = (await response.json()) as {
        success: boolean;
        score?: number;
      };

      if (!data.success) {
        throw new BadRequestException('reCAPTCHA verification failed');
      }

      // Если вы используете reCAPTCHA v3, можно также валидировать score (минимальный порог)
      // if (data.score !== undefined && data.score < 0.5) {
      //   throw new BadRequestException('Low reCAPTCHA score');
      // }

      return true;
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Internal CAPTCHA error',
      );
    }
  }
}
