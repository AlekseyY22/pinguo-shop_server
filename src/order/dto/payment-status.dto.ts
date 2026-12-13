import { Allow } from 'class-validator';

class AmountPayment {
  @Allow()
  value!: string;
  @Allow()
  currency!: string;
}

class ObjectPayment {
  @Allow()
  id!: string;
  @Allow()
  status!: string;
  @Allow()
  amount!: AmountPayment;
  @Allow()
  payment_method!: {
    type: string;
    id: string;
    saved: boolean;
    title: string;
    card: object;
  };
  @Allow()
  created_at!: string;
  @Allow()
  expires_at!: string;
  @Allow()
  description!: string;
  @Allow()
  metadata?: {
    orderId?: string;
    [key: string]: string | undefined; // Разрешает любые другие кастомные поля
  };
}

export class PaymentStatusDto {
  @Allow()
  event!:
    | 'payment.succeeded'
    | 'payment.waiting_for_capture'
    | 'payment.cancelled'
    | 'refund.succeeded';
  @Allow()
  type!: string;
  @Allow()
  object!: ObjectPayment;
}
