import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { clientUserAccess, effectiveModules } from '@flux/shared';
import { NO_ACCESS, ROLE_ACCESS_SELECT, buildSessionAccess, type LoadedRole } from './access';
import { hashPassword } from './password';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import type { AuthUser } from './auth.types';

/** lastSeenAt is refreshed at most this often, to avoid a write on every request. */
const TOUCH_INTERVAL_MS = 60_000;

type Tx = Prisma.TransactionClient;

export interface ResolvedSession {
  sessionId: string;
  user: AuthUser;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Full access to the tenant: what its built-in Administrator role grants. */
const FULL_ACCESS_ROLE: LoadedRole = {
  isActive: true,
  isSystem: true,
  defaultPortal: 'ADMIN',
  portals: [],
  modules: [],
  permissions: [],
};

/** Reserved address (the .invalid TLD can never receive mail) of a tenant's proxy user. */
export function platformProxyEmail(tenantId: string): string {
  return `platform+${tenantId}@flux.invalid`;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  get ttlMs(): number {
    return this.config.get('SESSION_TTL_HOURS', { infer: true }) * 3_600_000;
  }

  private get idleMs(): number {
    return this.config.get('SESSION_IDLE_MINUTES', { infer: true }) * 60_000;
  }

  /** Creates a session and returns the raw token for the cookie (never stored). */
  async create(
    userId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlMs);
    await this.prisma.session.create({
      data: {
        tokenHash: hashToken(token),
        userId,
        expiresAt,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent?.slice(0, 512),
      },
    });
    return { token, expiresAt };
  }

  /** Returns the session's user if the token is valid, active and the user is enabled. */
  async resolve(token: string): Promise<ResolvedSession | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            status: true,
            tenantId: true,
            isPlatformAdmin: true,
            isPlatformProxy: true,
            clientId: true,
            client: { select: { status: true } },
            tenant: { select: { status: true, modules: { select: { moduleKey: true } } } },
            userRoles: {
              orderBy: { assignedAt: 'asc' },
              select: { role: { select: ROLE_ACCESS_SELECT } },
            },
          },
        },
        actingTenant: {
          select: {
            id: true,
            status: true,
            modules: { select: { moduleKey: true } },
            users: { where: { isPlatformProxy: true }, select: { id: true } },
          },
        },
      },
    });
    if (!session) return null;
    const { user } = session;

    const now = Date.now();
    const expired =
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= now ||
      session.lastSeenAt.getTime() + this.idleMs <= now;
    const tenantSuspended = user.tenant !== null && user.tenant.status !== 'ACTIVE';
    // A client portal user loses access while their client is inactive.
    const clientInactive = user.client !== null && user.client.status !== 'ACTIVE';
    if (
      expired ||
      user.status !== 'ACTIVE' ||
      user.isPlatformProxy ||
      tenantSuspended ||
      clientInactive
    ) {
      return null;
    }

    if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastSeenAt: new Date(now) },
      });
    }
    // A platform admin working inside a tenant: full access to it, through its proxy user.
    const acting = user.isPlatformAdmin ? session.actingTenant : null;
    const proxyId = acting?.users[0]?.id;
    if (acting && proxyId) {
      const licensed = acting.modules.map((m) => m.moduleKey);
      return {
        sessionId: session.id,
        user: {
          id: proxyId,
          email: user.email,
          name: user.name,
          tenantId: acting.id,
          isPlatformAdmin: true,
          clientId: null,
          modules: effectiveModules(licensed),
          access: buildSessionAccess(licensed, [FULL_ACCESS_ROLE]),
          platformActor: { id: user.id, name: user.name, email: user.email },
        },
      };
    }

    const licensed = user.tenant?.modules.map((m) => m.moduleKey) ?? null;
    return {
      sessionId: session.id,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        tenantId: user.tenantId,
        isPlatformAdmin: user.isPlatformAdmin,
        clientId: user.clientId,
        modules: licensed ? effectiveModules(licensed) : [],
        // Client users have fixed access (never roles); staff get theirs from their roles.
        access: !licensed
          ? NO_ACCESS
          : user.clientId
            ? clientUserAccess(effectiveModules(licensed))
            : buildSessionAccess(
                licensed,
                user.userRoles.map((ur) => ur.role),
              ),
      },
    };
  }

  /**
   * Platform admin: work inside a tenant (or, with null, return to platform administration).
   * Creates the tenant's hidden "FLUX platform" user on first use.
   */
  async setActingTenant(sessionId: string, tenantId: string | null): Promise<void> {
    if (tenantId) await this.ensurePlatformProxy(tenantId);
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { actingTenantId: tenantId },
    });
  }

  /** The tenant's "FLUX platform" user (system use; it can never sign in). */
  private async ensurePlatformProxy(tenantId: string): Promise<void> {
    await this.prisma.user.upsert({
      where: { email: platformProxyEmail(tenantId) },
      update: {},
      create: {
        email: platformProxyEmail(tenantId),
        name: 'FLUX platform',
        // Random and never disclosed; sign-in is refused for this user anyway.
        passwordHash: await hashPassword(randomBytes(32).toString('base64url')),
        tenantId,
        isPlatformProxy: true,
      },
    });
  }

  async revokeByToken(token: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Signs out every user of a tenant (e.g. when the tenant is suspended). System use only. */
  async revokeAllForTenant(tenantId: string, tx?: Tx): Promise<void> {
    await (tx ?? this.prisma).session.updateMany({
      where: { user: { tenantId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Signs a user out everywhere (optionally keeping one session, e.g. the current one). */
  async revokeAllForUser(
    userId: string,
    options: { except?: string; tx?: Tx } = {},
  ): Promise<void> {
    await (options.tx ?? this.prisma).session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(options.except ? { id: { not: options.except } } : {}),
      },
      data: { revokedAt: new Date() },
    });
  }
}
