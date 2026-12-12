import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IS_DEV_ENV } from './libs/utils/is-dev.util';
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';
import { EmailConfirmationModule } from './auth/email-confirmation/email-confirmation.module';
import { PasswordRecoveryModule } from './auth/password-recovery/password-recovery.module';
import { ProviderModule } from './auth/provider/provider.module';
import { TwoFactorAuthModule } from './auth/two-factor-auth/two-factor-auth.module';
import { MailModule } from './mail/mail.module';
import { FileModule } from './file/file.module';
import { CategoryModule } from './category/category.module';
import { SubcategoryModule } from './subcategory/subcategory.module';
import { StatisticsModule } from './statistics/statistics.module';
import { OrderModule } from './order/order.module';
import { ProductModule } from './product/product.module';
import { VariantModule } from './variant/variant.module';
import { VariantPropertyModule } from './variant-property/variant-property.module';
import { AttributeModule } from './attribute/attribute.module';
import { DeliveryModule } from './delivery/delivery.module';
import { PaymentModule } from './payment/payment.module';
import { AdvertisementModule } from './advertisement/advertisement.module';
import { CartModule } from './cart/cart.module';
import { ReviewModule } from './review/review.module';
import { PromotionModule } from './promotion/promotion.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      ignoreEnvFile: !IS_DEV_ENV,
      isGlobal: true,
    }),
    UserModule,
    AuthModule,
    EmailConfirmationModule,
    PasswordRecoveryModule,
    ProviderModule,
    TwoFactorAuthModule,
    MailModule,
    FileModule,
    CategoryModule,
    SubcategoryModule,
    StatisticsModule,
    OrderModule,
    ProductModule,
    VariantModule,
    VariantPropertyModule,
    AttributeModule,
    DeliveryModule,
    PaymentModule,
    AdvertisementModule,
    PromotionModule,
    CartModule,
    ReviewModule,
  ],
})
export class AppModule {}
