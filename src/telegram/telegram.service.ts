import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrderStatus } from '@prisma/client';
import { Telegraf } from 'telegraf';

interface IDelivery {
  id: string;
  name: string;
}

interface IPayment {
  id: string;
  name: string;
}

interface IAttribute {
  id: string;
  name: string;
}

export interface IVariantProperty {
  id: string;
  value: string;
  variantId: string;
  attributeId: string;
  attribute: IAttribute;
}

interface OrderItem {
  id: string;
  quantity: number;
  priceAtPurchase: number;
  variant?: {
    product?: {
      title: string;
    } | null;
    properties?: IVariantProperty[];
  } | null;
}

interface IOrder {
  id: string;
  firstName: string;
  lastName?: string | null;
  phone: string;
  email: string;
  address?: string | null;
  comment?: string | null;
  status: OrderStatus;
  total: number;
  items: OrderItem[];
  deliveryMethod: IDelivery;
  paymentMethod: IPayment;
}

@Injectable()
export class TelegramService implements OnModuleInit {
  private readonly logger = new Logger(TelegramService.name);
  private bot: Telegraf | null = null;
  private adminChatId: string | null = null;

  constructor(private readonly configService: ConfigService) {
    const token = this.configService.get<string>('TELEGRAM_BOT_TOKEN');
    this.adminChatId =
      this.configService.get<string>('TELEGRAM_ADMIN_CHAT_ID') ?? null;

    if (token && this.adminChatId) {
      this.bot = new Telegraf(token);
    } else {
      this.logger.warn(
        'Telegram Bot не запущен: отсутствуют TELEGRAM_BOT_TOKEN или TELEGRAM_ADMIN_CHAT_ID в .env',
      );
    }
  }

  onModuleInit() {
    if (this.bot) {
      try {
        // Запускаем бота в режиме лонг-поллинга (не блокирует поток)
        //   this.bot.launch();!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
        this.logger.log('Telegram Bot успешно запущен и готов к работе.');
      } catch (error: any) {
        this.logger.error(
          `Не удалось запустить Telegram Bot: ${error.message}`,
        );
      }
    }
  }

  //=================================================
  private escapeHtml(text?: string | null): string {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  //==========================================================
  private formatVariantProperties(properties?: IVariantProperty[]): string {
    if (!Array.isArray(properties) || properties.length === 0) {
      return '';
    }

    const formatted = properties
      .map((prop) => {
        const attrName = prop.attribute?.name || '';
        const attrValue = prop.value || '';

        if (attrName && attrValue) {
          return `${attrName}: ${attrValue}`;
        }
        return attrValue;
      })
      .filter(Boolean)
      .join(', ');

    return formatted ? ` (${this.escapeHtml(formatted)})` : '';
  }

  //=======================================================
  //   public async sendAdminNotification(order: IOrder) {
  //     if (!this.bot || !this.adminChatId) return;

  //     try {
  //       const itemsText = order.items
  //         .map(
  //           (item) => `▪️ ${item.variant?.product?.title} (${item.quantity} шт.)`,
  //         )
  //         .join('\n');

  //       const deliveryName = order.deliveryMethod?.name || 'Не указан';
  //       const paymentName = order.paymentMethod?.name || 'Не указан';

  //       const message = `🛍 *НОВЫЙ ЗАКАЗ №${order.id}*

  // 👤 *Покупатель:* ${order.firstName} ${order.lastName || ''}
  // 📞 *Телефон:* ${order.phone}
  // 📧 *Email:* ${order.email}
  // 🚚 *Способ доставки:* ${deliveryName}
  // 📍 *Адрес:* ${order.address || 'Не указан'}
  // 💳 *Способ оплаты:* ${paymentName}
  // 💬 *Комментарий:* ${order.comment || 'Нет'}

  // 📦 *Состав заказа:*
  // ${itemsText}

  // 💰 *Сумма:* ${order.total.toFixed(2)} BYN
  // ⚙️ *Статус:* ${order.status}`;

  //       await this.bot.telegram.sendMessage(this.adminChatId, message, {
  //         parse_mode: 'Markdown',
  //       });
  //     } catch (error: any) {
  //       this.logger.error(
  //         `Ошибка отправки сообщения в Telegram: ${error.message}`,
  //       );
  //     }
  //   }

  public async sendAdminNotification(order: IOrder) {
    if (!this.bot || !this.adminChatId) return;

    try {
      const itemsText = order.items?.length
        ? order.items
            .map((item) => {
              const title = this.escapeHtml(
                item.variant?.product?.title || 'Товар',
              );
              const properties = this.formatVariantProperties(
                item.variant?.properties,
              );

              return `▪️ ${title}${properties} — ${item.quantity} шт.`;
            })
            .join('\n')
        : 'Нет товаров';

      const deliveryName = this.escapeHtml(
        order.deliveryMethod?.name || 'Не указан',
      );
      const paymentName = this.escapeHtml(
        order.paymentMethod?.name || 'Не указан',
      );
      const customerName = this.escapeHtml(
        `${order.firstName} ${order.lastName || ''}`.trim(),
      );
      const phone = this.escapeHtml(order.phone);
      const email = this.escapeHtml(order.email);
      const address = this.escapeHtml(order.address || 'Не указан');
      const comment = this.escapeHtml(order.comment || 'Нет');
      const status = this.escapeHtml(order.status);
      const total = Number(order.total || 0).toFixed(2);

      const message = [
        `🛍 <b>НОВЫЙ ЗАКАЗ №${order.id}</b>`,
        `👤 <b>Покупатель:</b> ${customerName}`,
        `📞 <b>Телефон:</b> ${phone}`,
        `📧 <b>Email:</b> ${email}`,
        `🚚 <b>Способ доставки:</b> ${deliveryName}`,
        `📍 <b>Адрес:</b> ${address}`,
        `💳 <b>Способ оплаты:</b> ${paymentName}`,
        `💬 <b>Комментарий:</b> ${comment}`,
        `📦 <b>Состав заказа:</b>\n${itemsText}`,
        `💰 <b>Сумма:</b> ${total} BYN`,
        `⚙️ <b>Статус:</b> ${status}`,
      ].join('\n');

      await this.bot.telegram.sendMessage(this.adminChatId, message, {
        parse_mode: 'HTML',
      });
    } catch (error: any) {
      this.logger.error(
        `Ошибка отправки сообщения в Telegram: ${error.message}`,
      );
    }
  }
  //=========================================================
  public async sendAdminCancellationNotification(order: IOrder) {
    if (!this.bot || !this.adminChatId) return;

    try {
      // 1. Формируем список товаров, которые вернулись на склад
      const itemsText = order.items
        .map(
          (item) => `▪️ ${item.variant?.product?.title} (${item.quantity} шт.)`,
        )
        .join('\n');

      // 2. Конструируем сообщение об отмене
      const message = `❌ *ЗАКАЗ №${order.id} ОТМЕНЕН*

👤 *Покупатель:* ${order.firstName} ${order.lastName ?? ''}
📞 *Телефон:* \`${order.phone}\`
📧 *Email:* ${order.email}

🚚 *Способ доставки:* ${order.deliveryMethod?.name || 'Не указан'}
💳 *Способ оплаты:* ${order.paymentMethod?.name || 'Не указан'}

📦 *Товары, вернувшиеся на склад:*
${itemsText}

💰 *Сумма несостоявшейся сделки:* ${order.total.toFixed(2)} BYN
⚙️ *Новый статус заказа:* \`CANCELLED\``;

      // 3. Отправляем сообщение администраторам
      await this.bot.telegram.sendMessage(this.adminChatId, message, {
        parse_mode: 'Markdown',
      });
    } catch (error: any) {
      this.logger.error(
        `Ошибка отправки сообщения об отмене в Telegram: ${error.message}`,
      );
    }
  }
}
