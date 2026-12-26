import { ICapturePayment, YooCheckout } from '@a2seven/yoo-checkout';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { MailService } from '../mail/mail.service';
import { OrderStatus, Prisma } from '@prisma/client';
import { OrderDto } from './dto/order.dto';
import { v4 as uuidv4 } from 'uuid';
import { TelegramService } from '../telegram/telegram.service';
import { ConfigService } from '@nestjs/config';

const ORDER_DETAILS_INCLUDE = {
  items: {
    include: {
      variant: {
        include: {
          product: {
            select: {
              id: true,
              title: true,
              images: {
                orderBy: { order: 'asc' },
              },
            },
          },
          properties: { include: { attribute: true } },
        },
      },
    },
  },
  deliveryMethod: true,
  paymentMethod: true,
} satisfies Prisma.OrderInclude;

type FullOrderPayload = Prisma.OrderGetPayload<{
  include: typeof ORDER_DETAILS_INCLUDE;
}>;

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);
  private readonly checkout: YooCheckout;

  constructor(
    private readonly prisma: PrismaService,
    private telegramService: TelegramService,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
  ) {
    this.checkout = new YooCheckout({
      shopId: this.configService.getOrThrow<string>('YOOKASSA_SHOP_ID'),
      secretKey: this.configService.getOrThrow<string>('YOOKASSA_API_KEY'),
    });
  }

  // Приватный хелпер для безопасной пагинации
  private getPaginationParams(page: number, perPage: number) {
    const safePage = Math.max(1, page);
    const safePerPage = Math.min(100, Math.max(1, perPage));
    return {
      skip: (safePage - 1) * safePerPage,
      take: safePerPage,
      safePage,
      safePerPage,
    };
  }

  // Приватный хелпер для приведения Prisma Decimal к number перед отправкой в шаблоны писем/ТГ
  private formatOrderForNotifications(order: FullOrderPayload) {
    return {
      ...order,
      total: Number(order.total),
      items: order.items.map((item) => ({
        ...item,
        priceAtPurchase: Number(item.priceAtPurchase),
        variant: {
          ...item.variant,
          price: Number(item.variant.price),
        },
      })),
    };
  }

  // Получение всех заказов (для админа)
  async getAll(page: number = 1, perPage: number = 10) {
    const { skip, take, safePage, safePerPage } = this.getPaginationParams(
      page,
      perPage,
    );

    const [orders, totalCount] = await Promise.all([
      this.prisma.order.findMany({
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, email: true, displayName: true, picture: true },
          },
          items: {
            include: {
              variant: {
                include: {
                  properties: {
                    include: { attribute: true },
                  },
                  product: {
                    include: {
                      images: {
                        orderBy: { order: 'asc' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.order.count(),
    ]);
    return {
      orders,
      meta: {
        totalCount,
        currentPage: safePage,
        totalPages: Math.ceil(totalCount / safePerPage),
        hasMore: safePage * safePerPage < totalCount,
      },
    };
  }

  // Получение заказов текущего пользователя============
  async getByUserId(userId: string, page: number = 1, perPage: number = 10) {
    const { skip, take, safePage, safePerPage } = this.getPaginationParams(
      page,
      perPage,
    );

    const whereFilter = { userId };

    const [orders, totalCount] = await Promise.all([
      this.prisma.order.findMany({
        skip,
        take,
        where: whereFilter,
        orderBy: { createdAt: 'desc' },
        include: {
          items: {
            include: {
              variant: {
                include: {
                  properties: {
                    include: { attribute: true },
                  },
                  product: {
                    include: {
                      images: {
                        orderBy: { order: 'asc' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.order.count({ where: whereFilter }),
    ]);
    return {
      orders,
      meta: {
        totalCount,
        currentPage: safePage,
        totalPages: Math.ceil(totalCount / safePerPage),
        hasMore: safePage * safePerPage < totalCount,
      },
    };
  }

  //Получение по id===============================
  async getById(
    orderId: string,
    currentUserId: string | null,
    currentUserRole: string | null,
  ) {
    const order = await this.prisma.order.findUnique({
      where: {
        id: orderId,
      },
      include: {
        user: {
          select: { id: true, email: true, displayName: true, picture: true },
        },
        ...ORDER_DETAILS_INCLUDE,
      },
    });

    if (!order) throw new NotFoundException('Заказ не найден!');

    if (currentUserRole === 'ADMIN') {
      return order;
    }

    if (order.userId && order.userId !== currentUserId) {
      throw new ForbiddenException('У вас нет прав для просмотра этого заказа');
    }

    if (!order.userId) {
      return {
        id: order.id,
        status: order.status,
        total: order.total,
        createdAt: order.createdAt,
        deliveryMethod: order.deliveryMethod,
        paymentMethod: order.paymentMethod,
        items: order.items,
      };
    }

    return order;
  }

  //Изменение статуса заказа вручную=======================
  async updateStatusManual(orderId: string, newStatus: OrderStatus) {
    let orderForNotifications: FullOrderPayload | null = null;

    const updatedResult = await this.prisma.$transaction(async (tx) => {
      // 1. Ищем заказ
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          status: true,
          items: { select: { variantId: true, quantity: true } },
        },
      });

      if (!order) {
        throw new NotFoundException(`Заказ №${orderId} не найден`);
      }

      // Если статус совпадает с текущим — прерываем выполнение
      if (order.status === newStatus) {
        return null;
      }

      if (order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException(
          'Нельзя изменить статус уже отмененного заказа (товары уже возвращены на склад).',
        );
      }

      // Если заказ отменяется — параллельно возвращаем товары на склад
      if (newStatus === OrderStatus.CANCELLED && order.items.length > 0) {
        await Promise.all(
          order.items.map((item) =>
            tx.variant.update({
              where: { id: item.variantId },
              data: { stock: { increment: item.quantity } },
            }),
          ),
        );
      }

      // Обновляем статус заказа в базе данных
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: { status: newStatus },
        include: ORDER_DETAILS_INCLUDE,
      });

      if (newStatus === OrderStatus.CANCELLED) {
        orderForNotifications = updatedOrder;
      }

      return updatedOrder;
    });

    // ФАЗА УВЕДОМЛЕНИЙ (Выполняется асинхронно вне транзакции БД)
    if (orderForNotifications) {
      void this.sendCancellationNotifications(orderForNotifications);
    }
    return updatedResult;
  }

  // Приватный метод фоновой отправки уведомлений об отмене
  private async sendCancellationNotifications(order: FullOrderPayload) {
    try {
      const formattedOrder = this.formatOrderForNotifications(order);
      await Promise.allSettled([
        this.mailService.sendOrderCancellation(
          formattedOrder.email,
          formattedOrder,
        ),
        this.telegramService.sendAdminCancellationNotification(formattedOrder),
      ]);
    } catch (error) {
      this.logger.error(
        `Ошибка отправки уведомлений об отмене заказа ${order.id}`,
        error,
      );
    }
  }

  //Создание заказа=============================
  async createPayment(dto: OrderDto, userId: string | null) {
    const idempotenceKey = uuidv4();
    const finalizedOrder = await this.prisma.$transaction(
      async (tx) => {
        let total = 0;
        const orderItemsData: Prisma.OrderItemCreateWithoutOrderInput[] = [];
        const validatedVariants: Array<{
          id: string;
          finalPrice: number;
          quantity: number;
        }> = [];

        //Проверяем метод доставки
        const delivery = await tx.deliveryMethod.findUnique({
          where: { id: dto.deliveryMethodId },
        });

        if (!delivery || !delivery.isEnabled)
          throw new BadRequestException('Способ доставки недоступен!');

        //Проверяем метод оплаты
        const payment = await tx.paymentMethod.findUnique({
          where: { id: dto.paymentMethodId },
        });

        if (!payment || !payment.isEnabled) {
          throw new BadRequestException('Способ оплаты недоступен!');
        }

        // Группируем одинаковые variantId и сортируем по ID для защиты от deadlock
        const groupedItemsMap = new Map<string, number>();
        for (const item of dto.items) {
          groupedItemsMap.set(
            item.variantId,
            (groupedItemsMap.get(item.variantId) ?? 0) + item.quantity,
          );
        }

        const sortedItems = Array.from(groupedItemsMap.entries())
          .map(([variantId, quantity]) => ({ variantId, quantity }))
          .sort((a, b) => a.variantId.localeCompare(b.variantId));

        const variantIds = sortedItems.map((i) => i.variantId);

        const lockedVariants = await tx.$queryRaw<
          Array<{
            id: string;
            price: Prisma.Decimal;
            stock: number;
            discount: number;
          }>
        >`
  SELECT v.id, v.price, v.stock, v.discount
  FROM "variant" v
  WHERE v.id = ANY(${variantIds}::text[])
  ORDER BY v.id ASC
  FOR UPDATE OF v
`;

        const variantsMap = new Map(lockedVariants.map((v) => [v.id, v]));

        for (const item of sortedItems) {
          const variant = variantsMap.get(item.variantId);
          if (!variant) {
            throw new BadRequestException(`Товар ${item.variantId} не найден`);
          }

          if (variant.stock < item.quantity) {
            throw new BadRequestException('Недостаточно товара на складе');
          }

          const basePrice = Number(variant.price);

          const finalPrice =
            Math.round(
              (basePrice - (basePrice * variant.discount) / 100) * 100,
            ) / 100;
          total = Math.round((total + finalPrice * item.quantity) * 100) / 100;

          validatedVariants.push({
            id: variant.id,
            finalPrice,
            quantity: item.quantity,
          });
          orderItemsData.push({
            quantity: item.quantity,
            priceAtPurchase: finalPrice,
            variant: { connect: { id: item.variantId } },
          });
        }

        // Создаем заказ со статусом PENDING и списываем stock
        const newOrder = await tx.order.create({
          data: {
            status: OrderStatus.PENDING,
            items: { create: orderItemsData },
            total,
            ...(userId ? { user: { connect: { id: userId } } } : {}),
            firstName: dto.firstName,
            lastName: dto.lastName || null,
            phone: dto.phone,
            email: dto.email,
            address: dto.address || null,
            comment: dto.comment || null,
            paymentMethod: { connect: { id: dto.paymentMethodId } },
            deliveryMethod: { connect: { id: dto.deliveryMethodId } },
          },
          include: ORDER_DETAILS_INCLUDE,
        });

        // Списываем количество со склада
        await Promise.all(
          validatedVariants.map((item) =>
            tx.variant.update({
              where: { id: item.id },
              data: { stock: { decrement: item.quantity } },
            }),
          ),
        );

        // Очищаем корзину авторизованного пользователя
        if (userId) {
          await tx.cartItem.deleteMany({
            where: { userId },
          });
        }

        // Передаем данные дальше из транзакции
        return { newOrder, validatedVariants, total };
      },
      { timeout: 10000 },
    );

    const paymentCode =
      finalizedOrder.newOrder.paymentMethod.code?.toUpperCase();

    if (paymentCode === 'CASH' || paymentCode === 'ERIP') {
      void this.sendNewOrderNotifications(finalizedOrder.newOrder);
      return {
        orderId: finalizedOrder.newOrder.id,
        paymentUrl: null,
      };
    }

    // Если онлайн-оплата — сначала создаем платеж в ЮKassa
    try {
      const clientUrl = this.configService.getOrThrow('CLIENT_URL');
      const payment = await this.checkout.createPayment(
        {
          amount: {
            value: finalizedOrder.total.toFixed(2),
            currency: 'RUB',
          },
          payment_method_data: { type: 'bank_card' },
          confirmation: {
            type: 'redirect',
            return_url: `${clientUrl}/thanks?orderId=${finalizedOrder.newOrder.id}`,
          },
          description: `Оплата заказа №${finalizedOrder.newOrder.id} в Pinguo-shop`,
          metadata: {
            orderId: finalizedOrder.newOrder.id,
          },
        },
        idempotenceKey,
      );

      //Отправляем уведомления только ПОСЛЕ того, как ссылка на оплату успешно создана
      void this.sendNewOrderNotifications(finalizedOrder.newOrder);

      return {
        orderId: finalizedOrder.newOrder.id,
        paymentUrl: payment.confirmation.confirmation_url,
      };
    } catch (paymentError) {
      this.logger.error(
        `Ошибка создания платежа ЮKassa для заказа ${finalizedOrder.newOrder.id}`,
        paymentError,
      );

      await this.prisma.$transaction(async (tx) => {
        await tx.order.update({
          where: { id: finalizedOrder.newOrder.id },
          data: { status: OrderStatus.CANCELLED },
        });
        await Promise.all(
          finalizedOrder.validatedVariants.map((item) =>
            tx.variant.update({
              where: { id: item.id },
              data: { stock: { increment: item.quantity } },
            }),
          ),
        );
      });
      throw new InternalServerErrorException(
        `${paymentError}`,
        'Ошибка шлюза оплаты. Склад восстановлен.',
      );
    }
  }

  private async sendNewOrderNotifications(order: FullOrderPayload) {
    try {
      const formattedOrder = this.formatOrderForNotifications(order);
      await Promise.allSettled([
        this.telegramService.sendAdminNotification(formattedOrder),
        this.mailService.sendOrderConfirmation(
          formattedOrder.email,
          formattedOrder,
        ),
      ]);
    } catch (error) {
      this.logger.error(
        `Ошибка отправки уведомлений о новом заказе ${order.id}, error`,
      );
    }
  }

  //Обновление статуса заказа===========================
  async updateStatus(dto: any) {
    const paymentId = dto?.object?.id;
    if (!paymentId) {
      return true;
    }

    let verifiedPayment;

    try {
      verifiedPayment = await this.checkout.getPayment(paymentId);
    } catch (error) {
      this.logger.error(
        `Не удалось верифицировать платеж ${paymentId} в ЮKassa`,
        error,
      );
      // Выбрасываем 500, чтобы ЮKassa повторила вебхук, если её API временно сбоило
      throw new InternalServerErrorException('Ошибка проверки статуса платежа');
    }
    // 1. Получаем ID заказа из описания платежа ЮKassa
    let orderId = verifiedPayment.metadata?.orderId;

    if (!orderId && verifiedPayment.description) {
      const match = verifiedPayment.description.match(/№([a-z0-9-]+)/i);
      if (match?.[1]) {
        orderId = match[1];
      }
    }

    if (!orderId) {
      this.logger.warn(`Платеж ${paymentId} не содержит orderId в metadata`);
      return true;
    }

    // 1. Двухстадийный платеж ожидает подтверждения (capture)
    if (verifiedPayment.status === 'waiting_for_capture') {
      const capturePayload: ICapturePayment = {
        amount: {
          value: verifiedPayment.amount.value,
          currency: verifiedPayment.amount.currency,
        },
      };
      try {
        await this.checkout.capturePayment(
          paymentId,
          capturePayload,
          `capture-${paymentId}`,
        );
      } catch (captureError) {
        this.logger.error(
          `Ошибка подтверждения платежа ${paymentId}:`,
          captureError,
        );
      }
      return true;
    }

    // 2. Платеж успешно завершен
    if (verifiedPayment.status === 'succeeded') {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: { id: true, total: true, status: true },
      });
      if (!order) {
        this.logger.warn(
          `Заказ ${orderId} не найден при обработке платежа ${paymentId}`,
        );
        return true;
      }
      // Проверяем совпадение оплаченной суммы и валюты с суммой заказа в БД
      const paidAmount = Number(verifiedPayment.amount.value);
      const expectedAmount = Number(order.total);
      if (
        Math.abs(paidAmount - expectedAmount) > 0.01 ||
        verifiedPayment.amount.currency !== 'RUB'
      ) {
        this.logger.error(
          `Несовпадение суммы оплаты для заказа ${orderId}: оплачено ${paidAmount} ${verifiedPayment.amount.currency}, ожидалось ${expectedAmount} RUB`,
        );
        return true;
      }

      // Меняем статус на PAID_AND_WAITING только из PENDING,
      // чтобы запоздалый повторный вебхук не откатил уже отправленный заказ назад
      await this.prisma.order.updateMany({
        where: {
          id: orderId,
          status: OrderStatus.PENDING,
        },
        data: {
          status: OrderStatus.PAID_AND_WAITING,
        },
      });
      return true;
    }

    // 3. Платеж отменен
    if (verifiedPayment.status === 'canceled') {
      const cancelledOrder = await this.prisma.$transaction(async (tx) => {
        const updateResult = await tx.order.updateMany({
          where: {
            id: orderId,
            status: OrderStatus.PENDING, // Отменяем ТОЛЬКО неоплаченный заказ в ожидании
          },
          data: {
            status: OrderStatus.CANCELLED,
          },
        });
        // Если count === 0, значит заказ уже был отменен или уже оплачен — выходим!
        if (updateResult.count === 0) {
          return null;
        }
        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: ORDER_DETAILS_INCLUDE,
        });
        if (order && order.items.length > 0) {
          await Promise.all(
            order.items.map((item) =>
              tx.variant.update({
                where: { id: item.variantId },
                data: { stock: { increment: item.quantity } },
              }),
            ),
          );
        }
        return order;
      });

      if (cancelledOrder) {
        void this.sendCancellationNotifications(cancelledOrder);
      }
      return true;
    }
    return true;
  }
}
