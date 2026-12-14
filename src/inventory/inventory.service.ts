import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentMethod } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto, CreateSaleDto, CreateStockEntryDto } from './dto/inventory.dto';

const PAYMENT_FEE_RATES: Record<PaymentMethod, number> = {
  PIX: 0,
  CASH: 0,
  DEBIT_CARD: 0.019,
  CREDIT_CARD: 0.045,
  IFOOD: 0.12,
};

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async createOrUpdateProduct(dto: CreateProductDto) {
    return this.prisma.product.upsert({
      where: { name: dto.name.trim() },
      create: {
        name: dto.name.trim(),
        category: dto.category.trim(),
        unitsPerPack: dto.unitsPerPack ?? 1,
        costPrice: dto.costPrice,
        salePrice: dto.salePrice,
        stockQty: dto.stockQty ?? 0,
        minStock: dto.minStock ?? 12,
      },
      update: {
        category: dto.category.trim(),
        unitsPerPack: dto.unitsPerPack ?? undefined,
        costPrice: dto.costPrice,
        salePrice: dto.salePrice,
        minStock: dto.minStock ?? undefined,
      },
    });
  }

  async listProducts(includeCost: boolean) {
    const products = await this.prisma.product.findMany({
      where: { active: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    return products.map((p) => {
      const lowStock = p.stockQty <= p.minStock;
      const marginPct = p.salePrice > 0 ? Math.round(((p.salePrice - p.costPrice) / p.salePrice) * 100) : 0;
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        unitsPerPack: p.unitsPerPack,
        salePrice: p.salePrice,
        stockQty: p.stockQty,
        minStock: p.minStock,
        lowStock,
        ...(includeCost ? { costPrice: p.costPrice, marginPct } : {}),
      };
    });
  }

  async registerStockEntry(userId: string, dto: CreateStockEntryDto) {
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException('Produto não encontrado.');

    const unitsAdded = dto.packsQty * product.unitsPerPack + (dto.extraUnits ?? 0);
    if (unitsAdded <= 0) {
      throw new BadRequestException('Informe pelo menos 1 fardo ou unidade para dar entrada.');
    }

    const unitCostPaid = Number((dto.totalPaid / unitsAdded).toFixed(2));

    const [entry, updatedProduct] = await this.prisma.$transaction([
      this.prisma.stockEntry.create({
        data: {
          productId: product.id,
          packsQty: dto.packsQty,
          unitsAdded,
          unitCostPaid,
          totalPaid: dto.totalPaid,
          supplierName: dto.supplierName?.trim(),
          createdById: userId,
        },
      }),
      this.prisma.product.update({
        where: { id: product.id },
        data: {
          stockQty: { increment: unitsAdded },
          costPrice: unitCostPaid,
        },
      }),
    ]);

    return { entry, updatedStock: updatedProduct.stockQty, newUnitCost: unitCostPaid };
  }

  async registerSale(userId: string, dto: CreateSaleDto) {
    if (!dto.items.length) throw new BadRequestException('Adicione pelo menos 1 bebida ao pedido.');

    const productIds = dto.items.map((i) => i.productId);
    const products = await this.prisma.product.findMany({ where: { id: { in: productIds } } });
    const byId = new Map(products.map((p) => [p.id, p]));

    let grossAmount = 0;
    let totalCost = 0;

    const preparedItems = dto.items.map((item) => {
      const prod = byId.get(item.productId);
      if (!prod) throw new NotFoundException(`Produto ${item.productId} não encontrado.`);
      const unitPrice = item.unitPrice ?? prod.salePrice;
      grossAmount += unitPrice * item.quantity;
      totalCost += prod.costPrice * item.quantity;
      return {
        productId: prod.id,
        quantity: item.quantity,
        unitPrice,
        unitCost: prod.costPrice,
      };
    });

    const deliveryFee = dto.channel === 'DELIVERY' ? (dto.deliveryFee ?? 0) : 0;
    const feeRate = PAYMENT_FEE_RATES[dto.paymentMethod] ?? 0;
    const paymentFee = Number(((grossAmount + deliveryFee) * feeRate).toFixed(2));
    const netProfit = Number((grossAmount - totalCost - paymentFee).toFixed(2));

    const sale = await this.prisma.$transaction(async (tx) => {
      const created = await tx.sale.create({
        data: {
          channel: dto.channel,
          paymentMethod: dto.paymentMethod,
          customerName: dto.customerName?.trim(),
          grossAmount: Number(grossAmount.toFixed(2)),
          deliveryFee,
          paymentFee,
          totalCost: Number(totalCost.toFixed(2)),
          netProfit,
          notes: dto.notes?.trim(),
          createdById: userId,
          items: { create: preparedItems },
        },
        include: { items: { include: { product: { select: { name: true } } } } },
      });

      for (const it of preparedItems) {
        await tx.product.update({
          where: { id: it.productId },
          data: { stockQty: { decrement: it.quantity } },
        });
      }

      return created;
    });

    return sale;
  }

  async listRecentSales(isAdmin: boolean) {
    const sales = await this.prisma.sale.findMany({
      take: 30,
      orderBy: { occurredAt: 'desc' },
      include: {
        createdBy: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
      },
    });

    if (isAdmin) return sales;
    // Funcionária vê o pedido operacional, mas NÃO vê custo/lucro líquido da dona!
    return sales.map(({ totalCost: _c, netProfit: _p, ...safe }) => safe);
  }
}
