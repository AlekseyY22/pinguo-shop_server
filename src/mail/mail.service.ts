import { MailerService } from '@nestjs-modules/mailer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConfirmationTemplate } from './templates/confirmation.template';
import { render } from '@react-email/components';
import { ResetPasswordTemplate } from './templates/reset-password.template';
import { TwoFactorAuthTemplate } from './templates/two-factor-auth.template';
import { OrderConfirmationTemplate } from './templates/order-confermation.template';
import { OrderCancelledTemplate } from './templates/order-cancelled.template';

interface IOrderItem {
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

interface IVariantProperty {
  id: string;
  value: string;
  variantId: string;
  attributeId: string;
  attribute: IAttribute;
}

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

export interface IOrder {
  id: string;
  firstName: string;
  total: number;
  items: IOrderItem[];
  address: string | null;
  phone: string;
  deliveryMethod: IDelivery;
  paymentMethod: IPayment;
}

@Injectable()
export class MailService {
  public constructor(
    private readonly mailerService: MailerService,
    private readonly configService: ConfigService,
  ) {}

  //Подтверждение почты======================================================
  public async sendConfirmationEmail(email: string, token: string) {
    const domain = this.configService.getOrThrow<string>('ALLOWED_ORIGIN');
    const html = await render(ConfirmationTemplate({ domain, token }));

    return this.sendMail(email, 'Подтверждение почты', html);
  }

  //Сброс пароля============================================================
  public async sendResetPassword(email: string, token: string) {
    const domain = this.configService.getOrThrow<string>('ALLOWED_ORIGIN');
    const html = await render(ResetPasswordTemplate({ domain, token }));

    return this.sendMail(email, 'Сброс пароля', html);
  }

  //2-х факторная аутентификация=============================================
  public async sendTwoFactorToken(email: string, token: string) {
    const html = await render(TwoFactorAuthTemplate({ token }));

    return this.sendMail(email, 'Двухфакторная аутентификация', html);
  }

  //Подтверждение заказа
  public async sendOrderConfirmation(email: string, order: IOrder) {
    const html = await render(OrderConfirmationTemplate(order));

    return this.sendMail(
      email,
      `Pinguo-Shop | Заказ №${order.id.slice(-6).toUpperCase()} принят!`,
      html,
    );
  }

  //Отмена заказа
  public async sendOrderCancellation(email: string, order: IOrder) {
    const html = await render(OrderCancelledTemplate(order));

    return this.sendMail(
      email,
      `Pinguo-Shop | Заказ №${order.id.slice(-6).toUpperCase()} отменен!`,
      html,
    );
  }

  //=========================================================================
  private sendMail(email: string, subject: string, html: string) {
    return this.mailerService.sendMail({
      to: email,
      subject,
      html,
    });
  }
}
