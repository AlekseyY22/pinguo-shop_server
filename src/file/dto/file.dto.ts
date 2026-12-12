import { IsArray, IsNotEmpty, IsString } from 'class-validator';

export class DeleteFilesDto {
  @IsArray({ message: 'url должен быть массивом строк' })
  @IsString({
    each: true,
    message: 'Каждый элемент в url должен быть строкой',
  })
  @IsNotEmpty({ each: true, message: 'URL не может быть пустой строкой' })
  urls!: string[];
}
