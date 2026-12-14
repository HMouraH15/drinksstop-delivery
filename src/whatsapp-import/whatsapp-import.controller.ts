import { Body, Controller, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ImportItemStatus, Role } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guards';
import { WhatsappImportService } from './whatsapp-import.service';

export class AnalyzeWhatsappDto {
  @ApiPropertyOptional({ example: 'grupo-whatsapp-drinksstop.txt' })
  @IsOptional()
  @IsString()
  filename?: string;

  @ApiProperty({ description: 'Conteúdo completo do arquivo .txt exportado do grupo do WhatsApp' })
  @IsString()
  @MinLength(10)
  content!: string;
}

export class ReviewItemDto {
  @ApiProperty({ enum: ImportItemStatus })
  @IsEnum(ImportItemStatus)
  status!: ImportItemStatus;
}

export class CommitBatchDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  approveAllPending?: boolean;
}

@ApiTags('Migração de Grupo WhatsApp com IA [ADMIN]')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('whatsapp-import')
export class WhatsappImportController {
  constructor(private readonly importService: WhatsappImportService) {}

  @Post('analyze')
  @ApiOperation({
    summary: '[ADMIN] Ler conversa inteira do grupo WhatsApp com IA e gerar fila de revisão (Staging)',
  })
  analyze(@CurrentUser() user: AuthUser, @Body() dto: AnalyzeWhatsappDto) {
    return this.importService.analyzeAndStage(user.userId, dto.filename || 'grupo-whatsapp.txt', dto.content);
  }

  @Patch('items/:itemId')
  @ApiOperation({ summary: '[ADMIN] Aprovar ou rejeitar um item extraído antes de migrar para o banco' })
  reviewItem(@Param('itemId') itemId: string, @Body() dto: ReviewItemDto) {
    return this.importService.reviewItem(itemId, dto.status);
  }

  @Post(':batchId/commit')
  @ApiOperation({
    summary: '[ADMIN] Migrar todos os itens aprovados do WhatsApp para Estoque, Vendas e Financeiro',
  })
  commit(@CurrentUser() user: AuthUser, @Param('batchId') batchId: string, @Body() dto: CommitBatchDto) {
    return this.importService.commitBatch(user.userId, batchId, dto.approveAllPending ?? true);
  }
}
