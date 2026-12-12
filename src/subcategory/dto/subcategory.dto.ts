import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class SubcategoryDto {
  //======================================================
  @IsString({
    message: 'Название должно быть строкой!',
  })
  @IsNotEmpty({ message: 'Обязательное поле!' })
  title!: string;

  //======================================================
  @IsString({
    message: 'Описание должно быть строкой!',
  })
  @IsNotEmpty({ message: 'Обязательное поле!' })
  description!: string;

  //======================================================
  @IsString({
    message: 'Ссылка на картинку должна быть строкой!',
  })
  @IsNotEmpty({
    message: 'Путь к картине не может быть пустым!',
  })
  image!: string;

  //=======================================================
  @IsString({ message: 'Категория должна быть строкой!' })
  @IsNotEmpty({ message: 'Обязательное поле!' })
  categoryId!: string;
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
  perPage?: number = 10; // значение по умолчанию
}

export class FindAllSubcategoriesDto extends PaginationDto {
  @IsOptional()
  @IsString()
  categoryId?: string;
}
