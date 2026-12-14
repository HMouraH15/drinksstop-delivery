import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionsGuard,
  RequirePermission,
} from '../auth/auth.guards';
import { CreateProductDto, CreateSaleDto, CreateStockEntryDto } from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Estoque & Vendas (Delivery/Retirada)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('products')
  @RequirePermission('canViewStock')
  @ApiOperation({ summary: 'Listar catálogo e estoque (custo/margem visíveis apenas para Admin)' })
  listProducts(@CurrentUser() user: AuthUser) {
    return this.inventoryService.listProducts(user.role === Role.ADMIN);
  }

  @Post('products')
  @RequirePermission('canManageCatalog')
  @ApiOperation({ summary: 'Cadastrar ou atualizar produto da adega' })
  createProduct(@Body() dto: CreateProductDto) {
    return this.inventoryService.createOrUpdateProduct(dto);
  }

  @Post('stock-entries')
  @RequirePermission('canRegisterPurchase')
  @ApiOperation({ summary: 'Registrar entrada/compra de fornecedor (converte fardo -> unidades)' })
  registerEntry(@CurrentUser() user: AuthUser, @Body() dto: CreateStockEntryDto) {
    return this.inventoryService.registerStockEntry(user.userId, dto);
  }

  @Post('sales')
  @RequirePermission('canRegisterSale')
  @ApiOperation({ summary: 'Registrar venda (Delivery ou Retirada) e baixar estoque automaticamente' })
  registerSale(@CurrentUser() user: AuthUser, @Body() dto: CreateSaleDto) {
    return this.inventoryService.registerSale(user.userId, dto);
  }

  @Get('sales')
  @RequirePermission('canRegisterSale')
  @ApiOperation({ summary: 'Listar últimas vendas (lucro líquido oculto para funcionárias)' })
  listSales(@CurrentUser() user: AuthUser) {
    return this.inventoryService.listRecentSales(user.role === Role.ADMIN);
  }
}
