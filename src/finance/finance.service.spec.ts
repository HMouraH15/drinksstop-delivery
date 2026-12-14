import { ExpenseCategory } from '@prisma/client';
import { FinanceService } from './finance.service';

describe('FinanceService (Braço Direito da Dona & MEI)', () => {
  const prismaMock: any = {
    sale: { findMany: jest.fn() },
    expense: { findMany: jest.fn(), create: jest.fn() },
    product: { findMany: jest.fn() },
  };
  let service: FinanceService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new FinanceService(prismaMock);
  });

  it('deve separar lucro líquido real, pró-labore seguro, retiradas pessoais e status MEI', async () => {
    prismaMock.sale.findMany
      .mockResolvedValueOnce([
        { grossAmount: 5000, deliveryFee: 200, paymentFee: 100, totalCost: 2600 },
      ])
      .mockResolvedValueOnce([{ grossAmount: 72000 }]); // 89% do teto MEI 81k!

    prismaMock.expense.findMany.mockResolvedValue([
      { category: ExpenseCategory.PAYROLL, amount: 600, isPersonal: false },
      { category: ExpenseCategory.OWNER_DRAW, amount: 500, isPersonal: true },
    ]);

    prismaMock.product.findMany.mockResolvedValue([
      { name: 'Heineken Long Neck', stockQty: 6, minStock: 24, unitsPerPack: 12, costPrice: 5.2 },
    ]);

    const dash = await service.getOwnerDashboard();

    expect(dash.summary.grossRevenue).toBe(5000);
    expect(dash.summary.realNetProfit).toBeCloseTo(1624.1, 1);
    expect(dash.pocketSeparation.alreadyWithdrawnByOwner).toBe(500);
    expect(dash.meiCompliance.status).toBe('CRITICAL_MIGRATE_SIMPLES');
    expect(dash.lowStockProducts).toHaveLength(1);
    expect(dash.lowStockProducts[0].suggestedBuyPacks).toBeGreaterThan(0);
  });

  it('deve simular preço mínimo (break-even) e preço sugerido com margem alvo', () => {
    const res = service.simulatePricing({
      packCost: 60,
      unitsPerPack: 12,
      extraUnitCost: 0.5,
      feePct: 5,
      targetMarginPct: 35,
    });
    expect(res.baseUnitCost).toBe(5);
    expect(res.breakEvenPrice).toBeGreaterThan(5.5);
    expect(res.suggestedPrice).toBeGreaterThan(res.breakEvenPrice);
  });
});
