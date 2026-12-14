import { Module } from '@nestjs/common';
import { WhatsappImportController } from './whatsapp-import.controller';
import { WhatsappImportService } from './whatsapp-import.service';

@Module({
  controllers: [WhatsappImportController],
  providers: [WhatsappImportService],
  exports: [WhatsappImportService],
})
export class WhatsappImportModule {}
