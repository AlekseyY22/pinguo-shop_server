import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { ProviderService } from './provider/provider.service';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { RegisterDto } from './dto/register.dto';
import { RecaptchaGuard } from './guards/recaptcha.guard';
import { AuthProviderGuard } from './guards/provider.guard';
import type { Request, Response } from 'express';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly providerService: ProviderService,
    private readonly configService: ConfigService,
  ) {}

  //Регистрация======================================================
  @Post('register')
  @UseGuards(RecaptchaGuard)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  public async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  //Вход==============================================================
  @Post('login')
  @UseGuards(RecaptchaGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  public async login(@Req() req: Request, @Body() dto: LoginDto) {
    return this.authService.login(req, dto);
  }

  //=========================================================
  @Get('/oauth/callback/:provider')
  @UseGuards(AuthProviderGuard)
  public async callback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('code') code: string,
    @Param('provider') provider: string,
  ) {
    const clientUrl = this.configService.getOrThrow<string>('ALLOWED_ORIGIN');

    if (!code) {
      throw new BadRequestException('Не предоставлен код авторизации!');
    }

    try {
      await this.authService.extractProfileFromCode(req, provider, code);
      return res.redirect(clientUrl);
    } catch (error) {
      return res.redirect(`${clientUrl}/login?error=oauth_failed`);
    }
  }

  //==========================================================
  @Get('/oauth/connect/:provider')
  @UseGuards(AuthProviderGuard)
  public async connect(@Param('provider') provider: string) {
    const providerInstance = this.providerService.findByService(provider);
    if (!providerInstance) {
      throw new BadRequestException(
        `Провайдер '${provider}' не поддерживается`,
      );
    }
    return {
      url: providerInstance?.getAuthUrl(),
    };
  }

  //Выход==============================================================
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  public async logout(@Req() req: Request, @Res() res: Response) {
    return this.authService.logout(req, res);
  }
}
