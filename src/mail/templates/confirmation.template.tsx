import { Html } from '@react-email/html';
import { Body, Heading, Link, Tailwind, Text } from '@react-email/components';
import * as React from 'react';

interface ConfirmationTemplateProps {
  domain: string;
  token: string;
}

export function ConfirmationTemplate({
  domain,
  token,
}: ConfirmationTemplateProps) {
  const confirmLink = `${domain}/auth/new-verification?token=${token}`;

  return (
    <Tailwind>
      <Html>
        <Body className="text-black">
          <Heading>Подтверждение почты</Heading>
          <Text>
            Чтобы подтвердить свой адрес электронной почты, перейдите по
            следующей ссылке:
          </Text>
          <Link href={confirmLink}>Подтвердить почту</Link>
          <Text>
            Эта ссылка действительна в течении 1 часа. Если вы не запрашивали
            подтверждение, просто игнорируйте это сообщение.
          </Text>
          <Text>Спасибо за использование нашего сервиса!</Text>
        </Body>
      </Html>
    </Tailwind>
  );
}
