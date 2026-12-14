import { Injectable } from '@nestjs/common';
import { ExpenseCategory } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpenseDto, PricingSimulatorDto } from './dto/finance.dto';

const MEI_ANNUAL_LIMIT = 81_000;
const MEI_MONTHLY_DAS_ESTIMATE = 75.9;

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async createExpense(userId: string, dto: CreateExpenseDto) {
    const isPersonal = dto.isPersonal ?? dto.category === ExpenseCategory.OWNER_DRAW;
    return this.prisma.expense.create({
      data: {
        category: dto.category,
        description: dto.description.trim(),
        amount: dto.amount,
        isPersonal,
        createdById: userId,
      },
    });
  }

  async getOwnerDashboard() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const [monthSales, yearSales, monthExpenses, products] = await Promise.all([
      this.prisma.sale.findMany({ where: { occurredAt: { gte: startOfMonth } } }),
      this.prisma.sale.findMany({
        where: { occurredAt: { gte: startOfYear } },
        select: { grossAmount: true },
      }),
      this.prisma.expense.findMany({ where: { occurredAt: { gte: startOfMonth } } }),
      this.prisma.product.findMany({ where: { active: true } }),
    ]);

    const grossRevenue = this.sum(monthSales.map((s) => s.grossAmount));
    const deliveryFeesCollected = this.sum(monthSales.map((s) => s.deliveryFee));
    const paymentFees = this.sum(monthSales.map((s) => s.paymentFee));
    const cogs = this.sum(monthSales.map((s) => s.totalCost)); // Custo das bebidas vendidas

    const payroll = this.sum(
      monthExpenses.filter((e) => e.category === ExpenseCategory.PAYROLL).map((e) => e.amount),
    );
    const fixedAndOps = this.sum(
      monthExpenses
        .filter((e) => !e.isPersonal && e.category !== ExpenseCategory.PAYROLL && e.category !== ExpenseCategory.OWNER_DRAW)
        .map((e) => e.amount),
    );
    const ownerDraws = this.sum(
      monthExpenses.filter((e) => e.isPersonal || e.category === ExpenseCategory.OWNER_DRAW).map((e) => e.amount),
    );

    const taxReserve = MEI_MONTHLY_DAS_ESTIMATE;
    const realNetProfit = Number((grossRevenue - cogs - paymentFees - payroll - fixedAndOps - taxReserve).toFixed(2));
    const recommendedReinvestment = Number((cogs + Math.max(0, realNetProfit * 0.25)).toFixed(2));
    const safeOwnerProLabore = Number(Math.max(0, realNetProfit * 0.65).toFixed(2));
    const remainingSafeWithdraw = Number((safeOwnerProLabore - ownerDraws).toFixed(2));

    const yearGrossRevenue = this.sum(yearSales.map((s) => s.grossAmount));
    const meiUsagePct = Math.round((yearGrossRevenue / MEI_ANNUAL_LIMIT) * 100);
    const meiStatus =
      meiUsagePct >= 85 ? 'CRITICAL_MIGRATE_SIMPLES' : meiUsagePct >= 70 ? 'WARNING_CLOSE_TO_LIMIT' : 'SAFE';

    const lowStockProducts = products
      .filter((p) => p.stockQty <= p.minStock)
      .map((p) => ({
        name: p.name,
        stockQty: p.stockQty,
        minStock: p.minStock,
        suggestedBuyPacks: Math.max(1, Math.ceil((p.minStock * 2 - p.stockQty) / Math.max(1, p.unitsPerPack))),
        estimatedCost: Number(
          (
            Math.max(1, Math.ceil((p.minStock * 2 - p.stockQty) / Math.max(1, p.unitsPerPack))) *
            p.unitsPerPack *
            p.costPrice
          ).toFixed(2),
        ),
      }));

    return {
      period: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
      summary: {
        grossRevenue,
        deliveryFeesCollected,
        cogs,
        paymentFees,
        payroll,
        fixedAndOps,
        taxReserve,
        realNetProfit,
      },
      pocketSeparation: {
        recommendedReinvestment,
        safeOwnerProLabore,
        alreadyWithdrawnByOwner: ownerDraws,
        remainingSafeWithdraw,
        alert:
          ownerDraws > safeOwnerProLabore
            ? '⚠️ Atenção: você já retirou acima do pró-labore seguro deste mês! Evite novas retiradas pessoais para não faltar caixa de reposição.'
            : '✅ Caixa saudável! Suas retiradas pessoais estão dentro do limite seguro da adega.',
      },
      meiCompliance: {
        annualLimit: MEI_ANNUAL_LIMIT,
        yearGrossRevenue,
        meiUsagePct,
        monthlyDasEstimate: MEI_MONTHLY_DAS_ESTIMATE,
        status: meiStatus,
        guidance:
          meiStatus === 'CRITICAL_MIGRATE_SIMPLES'
            ? '🚨 Você passou de 85% do teto anual do MEI (R$ 81 mil). Converse com um contador para planejar transição para ME (Simples Nacional) sem multa!'
            : meiStatus === 'WARNING_CLOSE_TO_LIMIT'
            ? '🟡 Você passou de 70% do teto MEI. Acompanhe o faturamento mensal de perto!'
            : '🟢 Faturamento dentro do limite seguro do MEI. Lembre de pagar o DAS mensal até o dia 20!',
      },
      lowStockProducts,
      beginnerBusinessChecklist: [
        'Separar 1 conta PJ (CNPJ) exclusiva da Drinksstop — nunca receber Pix da adega na conta pessoal!',
        'Pagar o DAS MEI todo dia 20 (garante CNPJ ativo, INSS e emissão de nota para fornecedores).',
        'Definir um Pró-labore fixo semanal/mensal para você — o restante do lucro fica no caixa da adega.',
        'Guardar notas fiscais de compra das distribuidoras (obrigatório para controle fiscal e auditoria).',
        'Conferir alvará/licença sanitária municipal para operação de delivery/retirada de bebidas.',
        'Registrar TODO pagamento de diária/motoboy e retirada pessoal no app no mesmo dia.',
      ],
    };
  }

  simulatePricing(dto: PricingSimulatorDto) {
    const baseUnitCost = dto.packCost / dto.unitsPerPack;
    const totalUnitCost = baseUnitCost + (dto.extraUnitCost ?? 0);
    const feeRate = (dto.feePct ?? 4.5) / 100;
    const marginRate = (dto.targetMarginPct ?? 35) / 100;

    const breakEvenPrice = Number((totalUnitCost / (1 - feeRate)).toFixed(2));
    const denom = 1 - feeRate - marginRate;
    const suggestedPrice = denom > 0.05 ? Number((totalUnitCost / denom).toFixed(2)) : Number((breakEvenPrice * 1.4).toFixed(2));
    const unitProfit = Number((suggestedPrice * (1 - feeRate) - totalUnitCost).toFixed(2));

    return {
      baseUnitCost: Number(baseUnitCost.toFixed(2)),
      totalUnitCost: Number(totalUnitCost.toFixed(2)),
      breakEvenPrice,
      suggestedPrice,
      unitProfit,
      tip: `Nunca venda abaixo de R$ ${breakEvenPrice.toFixed(2)} (senão você paga para trabalhar!). A R$ ${suggestedPrice.toFixed(2)}, sobra R$ ${unitProfit.toFixed(2)} limpos por unidade.`,
    };
  }

  private sum(nums: number[]): number {
    return Number(nums.reduce((a, b) => a + b, 0).toFixed(2));
  }
}
