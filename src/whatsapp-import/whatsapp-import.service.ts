import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ExpenseCategory, ImportItemStatus, ImportItemType, OrderChannel } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface ParsedWhatsappLine {
  rawLine: string;
  sender: string;
  message: string;
  messageDate: Date | null;
}

export interface ExtractedEvent {
  rawLine: string;
  sender: string;
  messageDate: Date | null;
  itemType: ImportItemType;
  productName?: string;
  quantity?: number;
  amount?: number;
  channel?: OrderChannel;
  category?: ExpenseCategory;
  confidence: number;
  summary: string;
}

@Injectable()
export class WhatsappImportService {
  constructor(private readonly prisma: PrismaService) {}

  parseChatLines(content: string): ParsedWhatsappLine[] {
    const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    // Suporta formatos BR comuns: "12/05/2026 20:15 - Nome: msg" ou "[12/05/2026, 20:15:00] Nome: msg"
    const rx = /^(?:\[)?(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?(?:\])?(?:\s*-\s*|\s+)([^:]+):\s*(.+)$/;
    const parsed: ParsedWhatsappLine[] = [];

    for (const raw of lines) {
      const m = raw.match(rx);
      if (!m) continue;
      const [, dd, mm, yyyyRaw, hh, min, sender, message] = m;
      const yyyy = yyyyRaw.length === 2 ? `20${yyyyRaw}` : yyyyRaw;
      const dt = new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(min));
      parsed.push({
        rawLine: raw.trim(),
        sender: sender.trim(),
        message: message.trim(),
        messageDate: Number.isNaN(dt.getTime()) ? null : dt,
      });
    }
    return parsed;
  }

  extractWithHeuristic(lines: ParsedWhatsappLine[]): ExtractedEvent[] {
    const results: ExtractedEvent[] = [];

    for (const line of lines) {
      const msg = line.message;
      const lower = msg.toLowerCase();
      const amount = this.extractBrlAmount(msg);
      const qtyMatch = msg.match(/\b(\d{1,3})\s*(?:x|un|unid|latas?|long\s*neck|garrafas?|fardos?|caixas?|combos?)/i);
      const quantity = qtyMatch ? Number(qtyMatch[1]) : undefined;

      // 1) Pagamento de funcionária / motoboy / retirada pessoal / despesa
      if (/(di[aá]ria|paguei\s+(?:a|o|pra)|sal[aá]rio|comiss[aã]o|motoboy|aluguel|energia|luz|gelo|das\s+mei|retirei\s+pra\s+mim|meu\s+bolso|pr[oó]-?labore)/i.test(lower) && amount) {
        const isPersonal = /(retirei\s+pra\s+mim|meu\s+bolso|pr[oó]-?labore|pessoal)/i.test(lower);
        const isPayroll = /(di[aá]ria|sal[aá]rio|comiss[aã]o|funcion[aá]ri|camila|motoboy)/i.test(lower);
        const isTax = /(das\s+mei|imposto|guia\s+mei)/i.test(lower);
        const category = isPersonal
          ? ExpenseCategory.OWNER_DRAW
          : isPayroll
          ? ExpenseCategory.PAYROLL
          : isTax
          ? ExpenseCategory.TAX_MEI
          : ExpenseCategory.FIXED_COST;

        results.push({
          rawLine: line.rawLine,
          sender: line.sender,
          messageDate: line.messageDate,
          itemType: ImportItemType.EXPENSE,
          amount,
          category,
          confidence: 0.88,
          summary: `${isPersonal ? 'Retirada pessoal' : 'Despesa'} R$ ${amount.toFixed(2)} — ${msg.slice(0, 70)}`,
        });
        continue;
      }

      // 2) Compra de fornecedor / entrada de estoque
      if (/(comprei|chegou|entrada|fornecedor|distribuidora|fardo|caixa\s+de)/i.test(lower) && (amount || quantity)) {
        const productName = this.guessProductName(msg);
        results.push({
          rawLine: line.rawLine,
          sender: line.sender,
          messageDate: line.messageDate,
          itemType: ImportItemType.PURCHASE,
          productName,
          quantity: quantity ?? 12,
          amount: amount ?? 0,
          category: ExpenseCategory.SUPPLIER_PURCHASE,
          confidence: 0.85,
          summary: `Compra estoque: ${quantity ?? '?'}x ${productName} (R$ ${(amount ?? 0).toFixed(2)})`,
        });
        continue;
      }

      // 3) Atualização de preço
      if (/(novo\s+pre[cç]o|reajust|subiu\s+pra|t[aá]\s+saindo\s+a|tabela\s+nova)/i.test(lower) && amount) {
        const productName = this.guessProductName(msg);
        results.push({
          rawLine: line.rawLine,
          sender: line.sender,
          messageDate: line.messageDate,
          itemType: ImportItemType.PRICE_UPDATE,
          productName,
          amount,
          confidence: 0.82,
          summary: `Ajuste de preço: ${productName} → R$ ${amount.toFixed(2)}`,
        });
        continue;
      }

      // 4) Venda (delivery ou retirada)
      if (/(venda|vendi|pedido|saiu|entrega|delivery|retirada|retiraram|pix\s+recebido|fechou\s+combo)/i.test(lower) && amount) {
        const productName = this.guessProductName(msg);
        const channel = /(retirada|retiraram|balc[aã]o)/i.test(lower) ? OrderChannel.PICKUP : OrderChannel.DELIVERY;
        results.push({
          rawLine: line.rawLine,
          sender: line.sender,
          messageDate: line.messageDate,
          itemType: ImportItemType.SALE,
          productName,
          quantity: quantity ?? 1,
          amount,
          channel,
          confidence: 0.86,
          summary: `Venda (${channel === OrderChannel.PICKUP ? 'Retirada' : 'Delivery'}): ${quantity ?? 1}x ${productName} — R$ ${amount.toFixed(2)}`,
        });
      }
    }

    return results;
  }

  async analyzeAndStage(userId: string, filename: string, content: string) {
    const parsed = this.parseChatLines(content);
    if (!parsed.length) {
      throw new BadRequestException(
        'Nenhuma mensagem válida no formato exportado do WhatsApp foi encontrada (ex: 12/05/2026 20:15 - Nome: Mensagem).',
      );
    }

    const { providerUsed, events } = await this.extractEventsWithPlugableAi(parsed);

    const batch = await this.prisma.whatsappImportBatch.create({
      data: {
        filename: filename || 'conversa-whatsapp.txt',
        providerUsed,
        totalLines: parsed.length,
        createdById: userId,
        items: {
          create: events.map((ev) => ({
            rawLine: ev.rawLine,
            sender: ev.sender,
            messageDate: ev.messageDate,
            itemType: ev.itemType,
            productName: ev.productName,
            quantity: ev.quantity,
            amount: ev.amount,
            channel: ev.channel,
            category: ev.category,
            confidence: ev.confidence,
            summary: ev.summary,
            status: ImportItemStatus.PENDING_REVIEW,
          })),
        },
      },
      include: { items: true },
    });

    return batch;
  }

  async reviewItem(itemId: string, status: ImportItemStatus) {
    return this.prisma.whatsappExtractedItem.update({
      where: { id: itemId },
      data: { status },
    });
  }

  async commitBatch(userId: string, batchId: string, approveAllPending = true) {
    const batch = await this.prisma.whatsappImportBatch.findUnique({
      where: { id: batchId },
      include: { items: true },
    });
    if (!batch) throw new NotFoundException('Lote de importação não encontrado.');

    const toCommit = batch.items.filter((it) =>
      approveAllPending ? it.status !== ImportItemStatus.REJECTED : it.status === ImportItemStatus.APPROVED,
    );

    let salesCreated = 0;
    let purchasesCreated = 0;
    let expensesCreated = 0;
    let pricesUpdated = 0;

    for (const item of toCommit) {
      if (item.itemType === ImportItemType.EXPENSE && item.amount) {
        const cat = item.category ?? ExpenseCategory.OTHER;
        await this.prisma.expense.create({
          data: {
            category: cat,
            description: item.summary,
            amount: item.amount,
            isPersonal: cat === ExpenseCategory.OWNER_DRAW,
            occurredAt: item.messageDate ?? new Date(),
            source: 'WHATSAPP_IMPORT',
            createdById: userId,
          },
        });
        expensesCreated++;
      } else if (item.itemType === ImportItemType.PURCHASE && item.productName) {
        const qty = item.quantity ?? 12;
        const paid = item.amount ?? 0;
        const unitCost = qty > 0 && paid > 0 ? Number((paid / qty).toFixed(2)) : 5.0;
        const prod = await this.ensureProduct(item.productName, unitCost, Number((unitCost * 1.65).toFixed(2)));
        await this.prisma.$transaction([
          this.prisma.stockEntry.create({
            data: {
              productId: prod.id,
              packsQty: 0,
              unitsAdded: qty,
              unitCostPaid: unitCost,
              totalPaid: paid,
              supplierName: item.sender ?? 'Grupo WhatsApp',
              source: 'WHATSAPP_IMPORT',
              occurredAt: item.messageDate ?? new Date(),
              createdById: userId,
            },
          }),
          this.prisma.product.update({
            where: { id: prod.id },
            data: { stockQty: { increment: qty }, costPrice: unitCost },
          }),
        ]);
        purchasesCreated++;
      } else if (item.itemType === ImportItemType.SALE && item.productName && item.amount) {
        const qty = item.quantity ?? 1;
        const unitPrice = Number((item.amount / qty).toFixed(2));
        const prod = await this.ensureProduct(item.productName, Number((unitPrice * 0.6).toFixed(2)), unitPrice);
        const totalCost = Number((prod.costPrice * qty).toFixed(2));
        await this.prisma.$transaction([
          this.prisma.sale.create({
            data: {
              channel: item.channel ?? OrderChannel.DELIVERY,
              grossAmount: item.amount,
              totalCost,
              netProfit: Number((item.amount - totalCost).toFixed(2)),
              source: 'WHATSAPP_IMPORT',
              notes: item.summary,
              occurredAt: item.messageDate ?? new Date(),
              createdById: userId,
              items: {
                create: [{ productId: prod.id, quantity: qty, unitPrice, unitCost: prod.costPrice }],
              },
            },
          }),
          this.prisma.product.update({
            where: { id: prod.id },
            data: { stockQty: { decrement: qty } },
          }),
        ]);
        salesCreated++;
      } else if (item.itemType === ImportItemType.PRICE_UPDATE && item.productName && item.amount) {
        const prod = await this.ensureProduct(item.productName, Number((item.amount * 0.6).toFixed(2)), item.amount);
        await this.prisma.product.update({ where: { id: prod.id }, data: { salePrice: item.amount } });
        pricesUpdated++;
      }

      if (item.status === ImportItemStatus.PENDING_REVIEW) {
        await this.prisma.whatsappExtractedItem.update({
          where: { id: item.id },
          data: { status: ImportItemStatus.APPROVED },
        });
      }
    }

    return {
      batchId,
      migratedTotal: salesCreated + purchasesCreated + expensesCreated + pricesUpdated,
      salesCreated,
      purchasesCreated,
      expensesCreated,
      pricesUpdated,
    };
  }

  private async ensureProduct(name: string, costPrice: number, salePrice: number) {
    return this.prisma.product.upsert({
      where: { name },
      create: { name, category: 'Importado WhatsApp', costPrice, salePrice, stockQty: 0, minStock: 12 },
      update: {},
    });
  }

  private async extractEventsWithPlugableAi(
    lines: ParsedWhatsappLine[],
  ): Promise<{ providerUsed: string; events: ExtractedEvent[] }> {
    const mode = (process.env.AI_PROVIDER || 'auto').toLowerCase();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openaiKey = process.env.OPENAI_API_KEY?.trim();

    if ((mode === 'gemini' || mode === 'auto') && geminiKey) {
      try {
        const events = await this.callGeminiExtractor(geminiKey, lines);
        if (events.length) return { providerUsed: 'gemini', events };
      } catch {
        // Fallback gracioso para heurística local se API falhar
      }
    }

    if ((mode === 'openai' || mode === 'auto') && openaiKey) {
      try {
        const events = await this.callOpenAiExtractor(openaiKey, lines);
        if (events.length) return { providerUsed: 'openai', events };
      } catch {
        // Fallback gracioso
      }
    }

    return { providerUsed: 'heuristic', events: this.extractWithHeuristic(lines) };
  }

  private async callGeminiExtractor(apiKey: string, lines: ParsedWhatsappLine[]): Promise<ExtractedEvent[]> {
    const sample = lines.slice(0, 80).map((l, i) => `[${i}] ${l.rawLine}`).join('\n');
    const prompt = `Extraia eventos financeiros e de estoque de um grupo de WhatsApp de uma adega delivery (Drinksstop).
Retorne APENAS um JSON array válido com objetos: {"lineIndex":0,"itemType":"SALE|PURCHASE|EXPENSE|PRICE_UPDATE","productName":"string","quantity":1,"amount":50.0,"channel":"DELIVERY|PICKUP","category":"SUPPLIER_PURCHASE|PAYROLL|FIXED_COST|TAX_MEI|OWNER_DRAW|OTHER","summary":"resumo curto"}.
Conversas:\n${sample}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      },
    );
    if (!res.ok) return [];
    const data: any = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const arr = JSON.parse(rawText);
    return this.mapLlmOutput(arr, lines);
  }

  private async callOpenAiExtractor(apiKey: string, lines: ParsedWhatsappLine[]): Promise<ExtractedEvent[]> {
    const sample = lines.slice(0, 80).map((l, i) => `[${i}] ${l.rawLine}`).join('\n');
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Retorne JSON {"events":[...]} com eventos SALE, PURCHASE, EXPENSE ou PRICE_UPDATE extraídos do histórico de WhatsApp da adega.',
          },
          { role: 'user', content: sample },
        ],
      }),
    });
    if (!res.ok) return [];
    const data: any = await res.json();
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{"events":[]}');
    return this.mapLlmOutput(parsed.events || [], lines);
  }

  private mapLlmOutput(arr: any[], lines: ParsedWhatsappLine[]): ExtractedEvent[] {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x.lineIndex === 'number' && lines[x.lineIndex])
      .map((x) => {
        const src = lines[x.lineIndex];
        return {
          rawLine: src.rawLine,
          sender: src.sender,
          messageDate: src.messageDate,
          itemType: (Object.values(ImportItemType).includes(x.itemType) ? x.itemType : ImportItemType.UNKNOWN) as ImportItemType,
          productName: x.productName || undefined,
          quantity: typeof x.quantity === 'number' ? x.quantity : undefined,
          amount: typeof x.amount === 'number' ? x.amount : undefined,
          channel: x.channel === 'PICKUP' ? OrderChannel.PICKUP : x.channel === 'DELIVERY' ? OrderChannel.DELIVERY : undefined,
          category: Object.values(ExpenseCategory).includes(x.category) ? x.category : undefined,
          confidence: 0.94,
          summary: x.summary || src.message.slice(0, 80),
        };
      });
  }

  private extractBrlAmount(text: string): number | undefined {
    const m = text.match(/(?:R\$\s*)?(\d{1,5}(?:[.,]\d{2})?)(?:\s*reais)?/i);
    if (!m) return undefined;
    // Prioriza valores precedidos de R$ ou seguidos de reais ou com centavos
    const strong = text.match(/R\$\s*(\d{1,5}(?:[.,]\d{1,2})?)/i) || text.match(/(\d{1,5}[.,]\d{2})/) || text.match(/(\d{1,5})\s*reais/i);
    const chosen = strong ? strong[1] : undefined;
    if (!chosen) return undefined;
    return Number(chosen.replace(',', '.'));
  }

  private guessProductName(msg: string): string {
    const known = [
      'Heineken Long Neck',
      'Heineken Lata',
      'Brahma Duplo Malte',
      'Skol Lata',
      'Budweiser Long Neck',
      'Corona Long Neck',
      'Combo Gin + Energetico',
      'Whisky Red Label',
      'Vodka Smirnoff',
      'Energetico Red Bull',
      'Gelo de Coco',
      'Coca-Cola 2L',
    ];
    const lower = msg.toLowerCase();
    for (const k of known) {
      if (lower.includes(k.split(' ')[0].toLowerCase())) return k;
    }
    return 'Combo / Bebida Diversa';
  }
}
