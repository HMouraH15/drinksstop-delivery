import { ExpenseCategory, ImportItemType, OrderChannel } from '@prisma/client';
import { WhatsappImportService } from './whatsapp-import.service';

describe('WhatsappImportService (Parser & Extração de Grupo da Adega)', () => {
  const prismaMock: any = {};
  const service = new WhatsappImportService(prismaMock);

  const sampleChat = `10/12/2026 14:10 - Dona: Chegou compra da distribuidora: 24 long neck Heineken Long Neck por R$ 124,80
10/12/2026 16:00 - Dona: Tabela nova: Heineken Long Neck tá saindo a R$ 9,50 cada
10/12/2026 19:22 - Camila: Venda delivery: 6 long neck Heineken Long Neck saiu por R$ 57,00 pix recebido
10/12/2026 20:05 - Camila: Pedido retirada balcão: 2 combos Combo Gin + Energetico R$ 110,00
10/12/2026 22:10 - Dona: Paguei a diária da Camila R$ 120,00
10/12/2026 22:15 - Dona: Paguei guia DAS MEI do mês R$ 75,90
10/12/2026 22:20 - Dona: Retirei pra mim pro meu bolso R$ 150,00`;

  it('deve parsear corretamente todas as linhas no formato exportado do WhatsApp BR', () => {
    const parsed = service.parseChatLines(sampleChat);
    expect(parsed).toHaveLength(7);
    expect(parsed[0].sender).toBe('Dona');
  });

  it('deve classificar compras, ajustes de preço, vendas (delivery/retirada), equipe, MEI e retirada pessoal', () => {
    const parsed = service.parseChatLines(sampleChat);
    const events = service.extractWithHeuristic(parsed);

    expect(events).toHaveLength(7);
    expect(events[0].itemType).toBe(ImportItemType.PURCHASE);
    expect(events[1].itemType).toBe(ImportItemType.PRICE_UPDATE);
    expect(events[2]).toMatchObject({ itemType: ImportItemType.SALE, channel: OrderChannel.DELIVERY, amount: 57 });
    expect(events[3]).toMatchObject({ itemType: ImportItemType.SALE, channel: OrderChannel.PICKUP, amount: 110 });
    expect(events[4]).toMatchObject({ itemType: ImportItemType.EXPENSE, category: ExpenseCategory.PAYROLL, amount: 120 });
    expect(events[5]).toMatchObject({ itemType: ImportItemType.EXPENSE, category: ExpenseCategory.TAX_MEI, amount: 75.9 });
    expect(events[6]).toMatchObject({ itemType: ImportItemType.EXPENSE, category: ExpenseCategory.OWNER_DRAW, amount: 150 });
  });
});
