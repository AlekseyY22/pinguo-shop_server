import { OrderStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  Allow,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class OrderDto {
  //======================================
  @IsOptional()
  @IsEnum(OrderStatus, {
    message: 'Некорректный статус заказа!',
  })
  status?: OrderStatus;

  //======================================
  @IsArray({ message: 'Некорректный формат списка товаров!' })
  @ArrayMinSize(1, { message: 'В заказе должен быть хотя бы один товар!' })
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];

  //=======================================
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  //=======================================
  @IsString()
  @IsOptional()
  lastName?: string;

  //=======================================
  @IsString()
  @IsNotEmpty({ message: 'Телефон обязателен!' })
  phone!: string;

  //=======================================
  @IsEmail({}, { message: 'Некорректный формат Email!' })
  @IsNotEmpty({ message: 'Email обязателен!' })
  email!: string;

  //=======================================
  @IsString()
  @IsOptional()
  address?: string;

  //=======================================
  @IsString()
  @IsOptional()
  comment?: string;

  //=======================================
  @IsString()
  @IsNotEmpty({ message: 'Выберите способ доставки!' })
  deliveryMethodId!: string;

  //=======================================
  @IsString()
  @IsNotEmpty({ message: 'Выберите способ оплаты!' })
  paymentMethodId!: string;
}

//!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
export class OrderItemDto {
  //=======================================
  @IsInt({ message: 'Количество должно быть целым числом!' })
  @Min(1, { message: 'Минимальное количество товара — 1!' })
  quantity!: number;

  //========================================
  @IsString({ message: 'Значение для товара должно быть строкой!' })
  @IsNotEmpty({ message: 'Не указан вариант товара!' })
  variantId!: string;
}

//======================================================
export class UpdateOrderStatusDto {
  @IsNotEmpty({ message: 'Статус обязателен для заполнения' })
  @IsEnum(OrderStatus, { message: 'Некорректный статус заказа!' })
  status!: OrderStatus;
}

export class PaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1; // значение по умолчанию

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: 'Максимальное количество элементов на странице — 100' })
  perPage?: number = 10; // значение по умолчанию
}

export class YookassaWebhookDto {
  @Allow()
  type?: string;

  @Allow()
  event?: string;

  @Allow()
  object?: {
    id: string;
    status?: string;
    metadata?: Record<string, any>;
  };
}
