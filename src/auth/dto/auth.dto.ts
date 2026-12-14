import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class SetupAdminDto {
  @ApiProperty({ example: 'Dona Drinksstop' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty({ example: 'dona@drinksstop.com.br' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'SenhaForte123!' })
  @IsString()
  @MinLength(6)
  password!: string;
}

export class LoginDto {
  @ApiProperty({ example: 'dona@drinksstop.com.br' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'SenhaForte123!' })
  @IsString()
  @MinLength(6)
  password!: string;
}

export class CreateStaffDto {
  @ApiProperty({ example: 'Camila Operação' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty({ example: 'camila@drinksstop.com.br' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Equipe123!' })
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  canRegisterSale?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canRegisterPurchase?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  canViewStock?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canManageCatalog?: boolean;
}

export class UpdateStaffPermissionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canRegisterSale?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canRegisterPurchase?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canViewStock?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canManageCatalog?: boolean;
}
