import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderChannel, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsInt, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'Heineken Long Neck 330ml' })
  @IsString()
  name!: string;

  @ApiProperty({ example: 'Cerveja' })
  @IsString()
  category!: string;

  @ApiPropertyOptional({ example: 12, description: 'Unidades por fardo/caixa' })
  @IsOptional()
  @IsInt()
  @Min(1)
  unitsPerPack?: number;

  @ApiProperty({ example: 5.2 })
  @IsNumber()
  @Min(0)
  costPrice!: number;

  @ApiProperty({ example: 9.5 })
  @IsNumber()
  @Min(0)
  salePrice!: number;

  @ApiPropertyOptional({ example: 48 })
  @IsOptional()
  @IsInt()
  @Min(0)
  stockQty?: number;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @IsInt()
  @Min(0)
  minStock?: number;
}

export class CreateStockEntryDto {
  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiProperty({ example: 4, description: 'Quantidade de fardos/caixas (0 se lançamento avulso)' })
  @IsInt()
  @Min(0)
  packsQty!: number;

  @ApiPropertyOptional({ example: 0, description: 'Unidades avulsas extras' })
  @IsOptional()
  @IsInt()
  @Min(0)
  extraUnits?: number;

  @ApiProperty({ example: 249.6, description: 'Valor total pago ao fornecedor' })
  @IsNumber()
  @Min(0)
  totalPaid!: number;

  @ApiPropertyOptional({ example: 'Distribuidora Zé Bebidas' })
  @IsOptional()
  @IsString()
  supplierName?: string;
}

export class SaleItemInputDto {
  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({ description: 'Override de preço unitário (opcional)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;
}

export class CreateSaleDto {
  @ApiProperty({ enum: OrderChannel, default: OrderChannel.DELIVERY })
  @IsEnum(OrderChannel)
  channel!: OrderChannel;

  @ApiProperty({ enum: PaymentMethod, default: PaymentMethod.PIX })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({ example: 'Cliente WhatsApp #42' })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional({ example: 7.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  deliveryFee?: number;

  @ApiPropertyOptional({ example: 'Sem troco, entrega rápida' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [SaleItemInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items!: SaleItemInputDto[];
}
