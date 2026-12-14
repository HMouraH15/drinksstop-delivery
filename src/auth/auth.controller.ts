import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from './auth.guards';
import { AuthService } from './auth.service';
import { CreateStaffDto, LoginDto, SetupAdminDto, UpdateStaffPermissionsDto } from './dto/auth.dto';

@ApiTags('Auth & Equipe (RBAC)')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('setup-admin')
  @ApiOperation({ summary: 'Criar primeira conta Admin (Dona da Adega)' })
  setupAdmin(@Body() dto: SetupAdminDto) {
    return this.authService.setupAdmin(dto);
  }

  @Post('login')
  @ApiOperation({ summary: 'Login JWT (Admin ou Funcionária)' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dados e permissões do usuário logado' })
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  @Post('staff')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[ADMIN] Cadastrar funcionária com permissões controladas' })
  createStaff(@Body() dto: CreateStaffDto) {
    return this.authService.createStaff(dto);
  }

  @Get('team')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[ADMIN] Listar equipe e permissões' })
  listTeam() {
    return this.authService.listTeam();
  }

  @Patch('staff/:id/permissions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[ADMIN] Ativar/desativar ou alterar permissões de uma funcionária' })
  updatePermissions(@Param('id') id: string, @Body() dto: UpdateStaffPermissionsDto) {
    return this.authService.updateStaffPermissions(id, dto);
  }
}
