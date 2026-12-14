import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard, PassportStrategy } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
  role: Role;
  canRegisterSale: boolean;
  canRegisterPurchase: boolean;
  canViewStock: boolean;
  canManageCatalog: boolean;
}

export const ROLES_KEY = 'roles';
export const PERM_KEY = 'required_permission';

export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
export const RequirePermission = (
  perm: 'canRegisterSale' | 'canRegisterPurchase' | 'canViewStock' | 'canManageCatalog',
) => SetMetadata(PERM_KEY, perm);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest().user as AuthUser;
});

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'drinksstop-dev-secret',
    });
  }

  async validate(payload: { sub: string }): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.active) {
      throw new ForbiddenException('Usuário inativo ou sem permissão.');
    }
    return {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      canRegisterSale: user.canRegisterSale,
      canRegisterPurchase: user.canRegisterPurchase,
      canViewStock: user.canViewStock,
      canManageCatalog: user.canManageCatalog,
    };
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!requiredRoles?.length) return true;
    const user = ctx.switchToHttp().getRequest().user as AuthUser;
    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Acesso restrito ao perfil Admin (Dona da Adega).');
    }
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const perm = this.reflector.getAllAndOverride<keyof AuthUser>(PERM_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!perm) return true;
    const user = ctx.switchToHttp().getRequest().user as AuthUser;
    if (!user) throw new ForbiddenException('Não autenticado.');
    if (user.role === Role.ADMIN) return true;
    if (!user[perm]) {
      throw new ForbiddenException(`Permissão necessária (${String(perm)}) não liberada pela Admin.`);
    }
    return true;
  }
}
