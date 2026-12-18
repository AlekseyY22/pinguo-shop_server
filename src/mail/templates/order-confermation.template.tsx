import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Preview,
  Row,
  Section,
  Tailwind,
  Text,
} from '@react-email/components';
import { Html } from '@react-email/html';
import * as React from 'react';
import { IOrder } from '../mail.service';

interface IAttribute {
  id: string;
  name: string;
}

interface IVariantProperty {
  id: string;
  value: string;
  variantId: string;
  attributeId: string;
  attribute: IAttribute;
}

const formatVariantProperties = (properties?: IVariantProperty[]): string => {
  if (!properties || properties.length === 0) return '';

  return properties
    .map((prop) => {
      const attrName = prop.attribute?.name;
      return attrName && prop.value ? `${attrName}: ${prop.value}` : prop.value;
    })
    .filter(Boolean)
    .join(' • ');
};

export const OrderConfirmationTemplate = (order: IOrder) => {
  // ИСПРАВЛЕНО: Используем тот же короткий номер заказа, что и в теме письма MailService
  const orderNumber = order?.id
    ? order.id.slice(-6).toUpperCase()
    : 'NEW-ORDER';
  const deliveryName = order.deliveryMethod?.name || 'Не указан';
  const paymentName = order.paymentMethod?.name || 'Не указан';
  const previewText = `Ваш заказ №${orderNumber} принят в обработку!`;

  return (
    <Html lang="ru">
      <Head />
      <Preview>{previewText}</Preview>
      <Tailwind>
        <Body className="bg-white my-auto mx-auto font-sans">
          <Container className="border border-solid border-[#eaeaea] rounded my-10 mx-auto p-5 max-w-145">
            <Heading className="text-orange-400 text-[24px] font-bold text-left p-0 m-0 pb-2.5">
              Спасибо за заказ в Pinguo-Shop
              {order.firstName ? `, ${order.firstName}` : ''}!
            </Heading>

            <Text className="text-[16px] leading-6 text-[#333333] mt-4">
              Ваш заказ №<strong>{orderNumber}</strong> принят в обработку!
            </Text>

            <Section className="bg-[#f9fafb] p-4 rounded-lg my-5 border border-solid border-[#e5e7eb]">
              <Text className="text-[14px] m-0 mb-1.5 text-[#4b5563]">
                Метод доставки: <strong>{deliveryName}</strong>
              </Text>
              <Text className="text-[14px] m-0 mb-1.5 text-[#4b5563]">
                Метод оплаты: <strong>{paymentName}</strong>
              </Text>
              {order.address && (
                <Text className="text-[14px] m-0 mb-1.5 text-[#4b5563]">
                  Адрес: <strong>{order.address}</strong>
                </Text>
              )}
              {order.phone && (
                <Text className="text-[14px] m-0 text-[#4b5563]">
                  Телефон: <strong>{order.phone}</strong>
                </Text>
              )}
            </Section>

            {order.items?.map((item) => {
              const unitPrice = Number(item.priceAtPurchase || 0);
              const lineTotal = unitPrice * (item.quantity || 1);
              const propertiesText = formatVariantProperties(
                item.variant?.properties,
              );

              return (
                <Section
                  key={item.id}
                  className="px-3 py-2.5 mb-2 border border-solid border-[#e5e7eb] rounded"
                >
                  <Row>
                    <Column className="w-[58%] pr-2 align-middle">
                      <Text className="m-0 text-[14px] font-medium text-[#333333]">
                        {item.variant?.product?.title || 'Товар без названия'}
                      </Text>

                      {propertiesText && (
                        <Text className="m-0 mt-1 text-[12px] leading-4 text-[#6b7280]">
                          {propertiesText}
                        </Text>
                      )}

                      {item.quantity > 1 && (
                        <Text className="m-0 mt-1 text-[12px] text-[#888888]">
                          {unitPrice.toFixed(2)} BYN × {item.quantity} шт.
                        </Text>
                      )}
                    </Column>

                    <Column className="w-[17%] text-center align-middle">
                      <Text className="m-0 text-[14px] text-[#555555]">
                        {item.quantity} шт.
                      </Text>
                    </Column>

                    <Column className="w-[25%] text-right align-middle">
                      <Text className="m-0 text-[14px] font-semibold text-[#333333]">
                        {lineTotal.toFixed(2)} BYN
                      </Text>
                    </Column>
                  </Row>
                </Section>
              );
            })}

            <Section className="mt-4 text-right">
              <Text className="m-0 text-[16px] font-bold text-[#333333]">
                Итого к оплате:{' '}
                <span className="text-orange-400">
                  {Number(order.total || 0).toFixed(2)} BYN
                </span>
              </Text>
            </Section>

            <Hr className="border-[#cccccc] my-5" />

            <Text className="text-[14px] text-[#666666] leading-5.5 m-0">
              Вы можете отслеживать статус заказа в своем личном кабинете.
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};
