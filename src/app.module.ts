import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { join } from 'path';
import { AiAdvisorModule } from './ai-advisor/ai-advisor.module';
import { AuthModule } from './auth/auth.module';
import { FinanceModule } from './finance/finance.module';
import { InventoryModule } from './inventory/inventory.module';
import { PrismaModule } from './prisma/prisma.module';
import { WhatsappImportModule } from './whatsapp-import/whatsapp-import.module';

@ApiTags('Health')
@Controller('health')
class HealthController {
  @Get()
  @ApiOperation({ summary: 'Status da API Drinksstop Delivery' })
  check() {
    return { status: 'ok', service: 'drinksstop-delivery-api', timestamp: new Date().toISOString() };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
      exclude: ['/api/(.*)'],
    }),
    PrismaModule,
    AuthModule,
    InventoryModule,
    FinanceModule,
    WhatsappImportModule,
    AiAdvisorModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
