import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guards';
import { CreateExpenseDto, PricingSimulatorDto } from './dto/finance.dto';
import { FinanceService } from './finance.service';

@ApiTags('Financeiro, Bolso vs Empresa & Guia MEI [ADMIN]')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('owner-dashboard')
  @ApiOperation({
    summary: '[ADMIN] Braço Direito da Dona: Lucro Real, Caixa x Bolso, Reposição e Alerta Teto MEI',
  })
  getOwnerDashboard() {
    return this.financeService.getOwnerDashboard();
  }

  @Post('expenses')
  @ApiOperation({ summary: '[ADMIN] Lançar despesa da adega, pagamento de funcionária ou retirada pessoal' })
  createExpense(@CurrentUser() user: AuthUser, @Body() dto: CreateExpenseDto) {
    return this.financeService.createExpense(user.userId, dto);
  }

  @Post('pricing-simulator')
  @ApiOperation({ summary: '[ADMIN] Precificador Inteligente de Bebidas e Combos' })
  simulatePricing(@Body() dto: PricingSimulatorDto) {
    return this.financeService.simulatePricing(dto);
  }
}
