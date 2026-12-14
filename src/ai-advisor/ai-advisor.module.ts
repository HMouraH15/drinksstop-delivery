import { Body, Controller, Injectable, Module, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guards';
import { FinanceModule } from '../finance/finance.module';
import { FinanceService } from '../finance/finance.service';

export class AskAdvisorDto {
  @ApiPropertyOptional({ example: 'Quanto posso tirar pro meu bolso hoje e o que comprar pro fim de semana?' })
  @IsOptional()
  @IsString()
  question?: string;
}

@Injectable()
export class AiAdvisorService {
  constructor(private readonly financeService: FinanceService) {}

  async generateAdvice(question?: string) {
    const dash = await this.financeService.getOwnerDashboard();
    const q = question?.trim() || 'Me dê um plano simples para crescer a Drinksstop esta semana!';

    const actionPlan: string[] = [];

    if (dash.lowStockProducts.length) {
      const top = dash.lowStockProducts.slice(0, 3);
      const totalEst = top.reduce((a, b) => a + b.estimatedCost, 0);
      actionPlan.push(
        `📦 Reposição urgente: ${top.map((p) => `${p.name} (${p.suggestedBuyPacks} fardo(s))`).join(', ')} — reserve cerca de R$ ${totalEst.toFixed(2)} antes do fim de semana para não perder pedido!`,
      );
    } else {
      actionPlan.push('📦 Estoque saudável! Aproveite para criar 2 combos de giro rápido (ex: Destilado + Energético + Gelo de Coco) para aumentar o ticket médio no delivery.');
    }

    actionPlan.push(
      `💰 Bolso x Empresa: seu pró-labore seguro do mês é R$ ${dash.pocketSeparation.safeOwnerProLabore.toFixed(2)} (já retirado: R$ ${dash.pocketSeparation.alreadyWithdrawnByOwner.toFixed(2)}). ${dash.pocketSeparation.alert}`,
    );

    actionPlan.push(`🧾 Imposto & MEI: ${dash.meiCompliance.guidance}`);
    actionPlan.push(
      '🚀 Para vender mais no Delivery/Retirada: ative lista de transmissão no WhatsApp sexta às 18h com combo gelado + taxa grátis para retirada no local!',
    );

    return {
      question: q,
      mentorTone: 'Linguagem simples · Mentora de Negócios Drinksstop',
      summaryNumbers: {
        faturamentoMes: dash.summary.grossRevenue,
        lucroLiquidoReal: dash.summary.realNetProfit,
        reinvestirEstoque: dash.pocketSeparation.recommendedReinvestment,
        podeIrProBolso: dash.pocketSeparation.remainingSafeWithdraw,
        tetoMeiUsadoPct: dash.meiCompliance.meiUsagePct,
      },
      actionPlan,
      beginnerChecklist: dash.beginnerBusinessChecklist,
    };
  }
}

@ApiTags('Consultora de Negócios IA [ADMIN]')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('ai-advisor')
export class AiAdvisorController {
  constructor(private readonly advisorService: AiAdvisorService) {}

  @Post('ask')
  @ApiOperation({
    summary: '[ADMIN] Consultora IA: orientações simples de lucro, reposição, vendas e regras MEI',
  })
  ask(@Body() dto: AskAdvisorDto) {
    return this.advisorService.generateAdvice(dto.question);
  }
}

@Module({
  imports: [FinanceModule],
  controllers: [AiAdvisorController],
  providers: [AiAdvisorService],
})
export class AiAdvisorModule {}
