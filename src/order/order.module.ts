import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { OrderController } from './order.controller';
import { OrderService } from './order.service';
import { PrismaService } from '../prisma.service';
import { FileService } from '../file/file.service';
import { MailService } from '../mail/mail.service';
import { TelegramService } from '../telegram/telegram.service';

@Module({
  imports: [UserModule],
  controllers: [OrderController],
  providers: [
    OrderService,
    PrismaService,
    FileService,
    TelegramService,
    MailService,
  ],
})
export class OrderModule {}
