import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import ipRangeCheck from 'ip-range-check';

@Injectable()
export class YookassaIpGuard implements CanActivate {
  private readonly logger = new Logger(YookassaIpGuard.name);
  // Официальный список подсетей ЮKassa для отправки вебхуков
  private readonly yookassaIpRanges = [
    '185.71.76.0/27',
    '185.71.77.0/27',
    '77.75.153.0/25',
    '77.75.156.128/25',
    '77.75.156.35/32',
    '77.75.154.128/25',
    '2a02:5180::/32', // IPv6 подсеть ЮKassa
  ];

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    const rawIp: string | undefined =
      request.ip || request.socket?.remoteAddress;

    if (!rawIp) {
      throw new ForbiddenException(
        'Не удалось определить IP-адрес отправителя',
      );
    }

    const cleanIp = rawIp.replace(/^::ffff:/, '');

    // Проверяем, входит ли IP-запроса в разрешенные диапазоны ЮKassa
    const isAllowed = ipRangeCheck(cleanIp, this.yookassaIpRanges);

    if (!isAllowed) {
      this.logger.warn(
        `Попытка подделки вебхука с неразрешенного IP: ${cleanIp}`,
      );
      throw new ForbiddenException(
        'Доступ запрещен. Неверный источник запроса.',
      );
    }

    return true;
  }
}
