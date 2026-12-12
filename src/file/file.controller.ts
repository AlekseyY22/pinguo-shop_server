import {
  Body,
  Controller,
  FileTypeValidator,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileService } from './file.service';
import { Authorization } from '../auth/decorators/auth.decorator';
import { UserRole } from '@prisma/client';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DeleteFilesDto } from './dto/file.dto';

@Controller('files')
export class FileController {
  constructor(private readonly fileService: FileService) {}

  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Post('upload')
  @UseInterceptors(FilesInterceptor('files'))
  async saveFiles(
    @UploadedFiles(
      new ParseFilePipe({
        validators: [
          // Ограничение 4.5MB (лимит Vercel Serverless по умолчанию)
          new MaxFileSizeValidator({
            maxSize: 1024 * 1024 * 4.5,
            message: 'Файл слишком большой! Максимум 4.5MB',
          }),
          // Разрешаем только изображения
          new FileTypeValidator({
            fileType: /^image\/(jpeg|png|webp|svg\+xml)$/,
            errorMessage: 'Неверный формат файла! Разрешены только изображения',
          }),
        ],
        fileIsRequired: true, // Ошибка, если файлов нет в запросе
      }),
    )
    files: Express.Multer.File[],
    @Query('folder') folder?: string,
  ) {
    return this.fileService.saveFiles(files, folder);
  }

  @Post('delete')
  @HttpCode(HttpStatus.OK) // Возвращаем 200 OK вместо дефолтного 201 Created
  @Authorization(UserRole.ADMIN)
  async deleteFiles(@Body() dto: DeleteFilesDto) {
    return await this.fileService.deleteFiles(dto.urls);
  }
}
