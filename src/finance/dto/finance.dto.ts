import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExpenseCategory } from '@prisma/client';
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateExpenseDto {
  @ApiProperty({ enum: ExpenseCategory, example: ExpenseCategory.PAYROLL })
  @IsEnum(ExpenseCategory)
  category!: ExpenseCategory;

  @ApiProperty({ example: 'Pagamento diária Camila (fim de semana)' })
  @IsString()
  description!: string;

  @ApiProperty({ example: 240 })
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @ApiPropertyOptional({
    default: false,
    description: 'true = retirada pessoal da dona (pró-labore / bolso); false = despesa da adega',
  })
  @IsOptional()
  @IsBoolean()
  isPersonal?: boolean;
}

export class PricingSimulatorDto {
  @ApiProperty({ example: 62.4, description: 'Preço pago no fardo/caixa' })
  @IsNumber()
  @Min(0.01)
  packCost!: number;

  @ApiProperty({ example: 12, description: 'Unidades dentro do fardo' })
  @IsNumber()
  @Min(1)
  unitsPerPack!: number;

  @ApiPropertyOptional({ example: 0.45, description: 'Custo extra por unidade (gelo/sacola/copo)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  extraUnitCost?: number;

  @ApiPropertyOptional({ example: 4.5, description: 'Taxa maquininha/app em % (ex: 4.5 para 4.5%)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(40)
  feePct?: number;

  @ApiPropertyOptional({ example: 35, description: 'Margem de lucro líquido desejada em %' })
  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(80)
  targetMarginPct?: number;
}
