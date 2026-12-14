# 🍾 Drinksstop Delivery — Gestão Inteligente de Adega (Delivery & Retirada) com IA

![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Swagger](https://img.shields.io/badge/Swagger-OpenAPI-85EA2D?style=for-the-badge&logo=swagger&logoColor=black)

Plataforma **mobile-first** construída em **Node.js + NestJS + TypeScript + Prisma + PostgreSQL** para ser o **braço direito de gestão** de uma adega focada em **delivery e retirada**: controle de entradas/saídas, estoque (fardo → unidade), separação **Caixa da Empresa x Bolso Pessoal**, alerta do **teto MEI**, controle granular de acessos **Admin x Funcionárias**, **migração automática de conversas do grupo do WhatsApp via IA** e **Consultora de Negócios IA**.

---

## ✨ Diferenciais de Engenharia & Produto

- **🔐 Segurança & RBAC Granular (`ADMIN` vs `STAFF`):** apenas a Dona (Admin) visualiza lucro líquido, custo das bebidas, retiradas pessoais, folha e alertas fiscais; ela controla individualmente quais funcionárias podem registrar vendas, dar entrada em compras ou gerenciar catálogo.
- **🤖 Leitor de Histórico do Grupo do WhatsApp com IA (Staging + Revisão):**
  - Lê o `.txt` exportado do grupo do WhatsApp (`samples/grupo-whatsapp-drinksstop-exemplo.txt`);
  - Provedor plugável via `.env`: **Google Gemini**, **OpenAI** ou **motor heurístico offline**;
  - Extrai **vendas (delivery/retirada)**, **compras de fornecedores**, **reajustes de preço**, **pagamentos de equipe**, **DAS MEI** e **retiradas pessoais** para revisão humana antes do commit transacional no banco!
- **💰 Motor Financeiro + Guia MEI para Empreendedora Iniciante:**
  - Calcula faturamento, CMV, taxas (Pix/Cartão/iFood), lucro líquido real, **quanto reinvestir em estoque** e **pró-labore seguro**;
  - Acompanha o faturamento anual contra o teto do MEI (**R$ 81.000/ano**) com alertas preventivos;
  - Precificador inteligente de bebidas e combos (break-even + preço sugerido).
- **📱 Web App Mobile-First:** feito para operar direto do celular com botões grandes e navegação inferior.

---

## 🚀 Rodar em 1 Comando (Docker Compose)

```bash
docker compose up --build
```

- **App Mobile-First:** `http://localhost:3001`
- **Swagger OpenAPI:** `http://localhost:3001/api/docs`
- **Health Check:** `http://localhost:3001/api/health`

---

## 🧪 Testes Automatizados (Jest)

```bash
npm install
npx prisma generate
npm test
npm run build
```

Desenvolvido por **Hellen Moura** — [LinkedIn](https://www.linkedin.com/in/hellen-moura-dev) · [GitHub](https://github.com/HMouraH15)
