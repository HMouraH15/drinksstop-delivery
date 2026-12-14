import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto, LoginDto, SetupAdminDto, UpdateStaffPermissionsDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async setupAdmin(dto: SetupAdminDto) {
    const existingAdmin = await this.prisma.user.findFirst({ where: { role: Role.ADMIN } });
    if (existingAdmin) {
      throw new ForbiddenException('Admin já configurado. Use login ou peça à Dona para criar conta.');
    }

    const email = dto.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const admin = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
        role: Role.ADMIN,
        canRegisterSale: true,
        canRegisterPurchase: true,
        canViewStock: true,
        canManageCatalog: true,
      },
      select: this.safeUserSelect(),
    });

    return { accessToken: this.jwtService.sign({ sub: admin.id, role: admin.role }), user: admin };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.active) {
      throw new UnauthorizedException('Credenciais inválidas ou usuário desativado.');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Credenciais inválidas.');

    const { passwordHash: _, ...safe } = user;
    return { accessToken: this.jwtService.sign({ sub: user.id, role: user.role }), user: safe };
  }

  async createStaff(dto: CreateStaffDto) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('Já existe um usuário com este e-mail.');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    return this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
        role: Role.STAFF,
        canRegisterSale: dto.canRegisterSale ?? true,
        canRegisterPurchase: dto.canRegisterPurchase ?? false,
        canViewStock: dto.canViewStock ?? true,
        canManageCatalog: dto.canManageCatalog ?? false,
      },
      select: this.safeUserSelect(),
    });
  }

  async listTeam() {
    return this.prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      select: this.safeUserSelect(),
    });
  }

  async updateStaffPermissions(id: string, dto: UpdateStaffPermissionsDto) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Funcionária não encontrada.');
    if (target.role === Role.ADMIN) {
      throw new ForbiddenException('Não é permitido restringir a conta Admin principal.');
    }
    return this.prisma.user.update({
      where: { id },
      data: dto,
      select: this.safeUserSelect(),
    });
  }

  private safeUserSelect() {
    return {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      canRegisterSale: true,
      canRegisterPurchase: true,
      canViewStock: true,
      canManageCatalog: true,
      createdAt: true,
    };
  }
}
