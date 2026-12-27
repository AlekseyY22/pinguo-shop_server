import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class ProductImageDto {
  @IsString({ message: 'Ссылка на картинку должна быть строкой!' })
  @IsNotEmpty({ message: 'URL изображения обязателен' })
  url!: string;

  @IsOptional()
  @IsInt()
  order?: number;

  @IsOptional()
  @IsString()
  attributeId?: string | null;

  @IsOptional()
  @IsString()
  attributeValue?: string | null;
}

export class ProductDto {
  //=====================================================
  @IsString({ message: 'Название должно быть строкой!' })
  @IsNotEmpty({ message: 'Обязательное поле!' })
  title!: string;

  //======================================================
  @IsString({ message: 'Описание должно быть строкой!' })
  @IsNotEmpty({ message: 'Обязательное поле!' })
  description!: string;

  //======================================================
  @IsArray({ message: 'Картинки должны быть переданы массивом!' })
  @ArrayMinSize(1, { message: 'Должна быть хотя бы одна картинка!' })
  @ValidateNested({ each: true })
  @Type(() => ProductImageDto)
  images!: ProductImageDto[];

  //=======================================================
  @IsString({ message: 'Категория должна быть строкой!' })
  @IsNotEmpty({ message: 'Обязательное поле!' })
  subcategoryId!: string;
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

export class FindAllProductsDto extends PaginationDto {
  @IsOptional()
  @IsString()
  searchTerm?: string;
}
