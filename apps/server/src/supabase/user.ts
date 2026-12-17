import type { FastifyRequest } from "fastify";

import type { ServerEnv } from "../config/env.js";
import { verifyAccessToken } from "../infra/jwt-auth.js";
import {
  createMySqlCompatClient,
  type MySqlCompatClient,
} from "../infra/mysql-client.js";
import { getMySqlPool } from "../infra/mysql-pool.js";
import { createR2StorageAdapter } from "../infra/r2-storage.js";

export type UserSupabaseClient = MySqlCompatClient;

export type AuthenticatedUser = {
  accessToken: string;
  email: string;
  id: string;
  userMetadata: Record<string, unknown>;
};

export type RequestAuthenticator = {
  authenticate(
    request: Pick<FastifyRequest, "headers">,
  ): Promise<AuthenticatedUser | null>;
};

const AUTH_CACHE_TTL_MS = 60 * 1000;
type CachedAuth = { user: AuthenticatedUser; expiresAt: number };
const authCache = new Map<string, CachedAuth>();

function getCachedAuth(token: string): AuthenticatedUser | null {
  const entry = authCache.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    authCache.delete(token);
    return null;
  }
  return entry.user;
}

function setCachedAuth(token: string, user: AuthenticatedUser): void {
  authCache.set(token, { user, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
  if (authCache.size > 500) {
    const now = Date.now();
    for (const [key, val] of authCache) {
      if (now > val.expiresAt) authCache.delete(key);
    }
  }
}

export function createSupabaseRequestAuthenticator(
  env: Pick<
    ServerEnv,
    | "jwtSecret"
    | "supabaseJwtSecret"
    | "mysqlHost"
    | "mysqlPort"
    | "mysqlUser"
    | "mysqlPassword"
    | "mysqlDatabase"
  >,
): RequestAuthenticator {
  // Must match the secret used by signAccessToken in app.ts. Previously this
  // ignored SUPABASE_JWT_SECRET, so tokens signed with it failed verification
  // and every authenticated request returned 401.
  const secret =
    env.jwtSecret ??
    env.supabaseJwtSecret ??
    "riffwave-dev-jwt-secret-change-me";

  return {
    async authenticate(request) {
      const accessToken = readBearerToken(request.headers.authorization);
      if (!accessToken) return null;

      const cached = getCachedAuth(accessToken);
      if (cached) return cached;

      const verified = await verifyAccessToken(accessToken, secret);
      if (!verified) return null;

      if (env.mysqlHost && env.mysqlUser && env.mysqlDatabase) {
        const pool = getMySqlPool({
          host: env.mysqlHost,
          port: env.mysqlPort ?? 3306,
          user: env.mysqlUser,
          password: env.mysqlPassword ?? "",
          database: env.mysqlDatabase,
        });
        const [rows] = (await pool.query(
          `SELECT \`status\` FROM \`profiles\` WHERE \`id\` = ? LIMIT 1`,
          [verified.id],
        )) as [Array<{ status?: string }>, unknown];

        if (rows[0]?.status === "suspended") {
          return null;
        }
      }

      const user: AuthenticatedUser = {
        accessToken,
        email: verified.email,
        id: verified.id,
        userMetadata: verified.userMetadata,
      };
      setCachedAuth(accessToken, user);
      return user;
    },
  };
}

export function createUserSupabaseClientFactory(
  env: Pick<
    ServerEnv,
    | "mysqlHost"
    | "mysqlPort"
    | "mysqlUser"
    | "mysqlPassword"
    | "mysqlDatabase"
    | "s3Endpoint"
    | "s3Region"
    | "s3Bucket"
    | "s3AccessKey"
    | "s3SecretKey"
    | "s3PublicBaseUrl"
    | "s3KeyPrefix"
    | "s3PathStyle"
    | "localUploadDir"
    | "webOrigin"
  >,
) {
  return (accessToken: string): UserSupabaseClient => {
    if (!env.mysqlHost || !env.mysqlUser || !env.mysqlDatabase) {
      throw new Error("MYSQL_HOST, MYSQL_USER, and MYSQL_DATABASE are required.");
    }

    const pool = getMySqlPool({
      host: env.mysqlHost,
      port: env.mysqlPort ?? 3306,
      user: env.mysqlUser,
      password: env.mysqlPassword ?? "",
      database: env.mysqlDatabase,
    });

    const storage = createR2StorageAdapter({
      endpoint: env.s3Endpoint,
      region: env.s3Region,
      bucket: env.s3Bucket,
      accessKeyId: env.s3AccessKey,
      secretAccessKey: env.s3SecretKey,
      publicBaseUrl: env.s3PublicBaseUrl,
      keyPrefix: env.s3KeyPrefix,
      forcePathStyle: env.s3PathStyle,
      localUploadDir: env.localUploadDir,
      webOrigin: env.webOrigin,
    });

    let actorUserId: string | undefined;
    try {
      const parts = accessToken.split(".");
      if (parts.length === 3) {
        const decoded = JSON.parse(
          Buffer.from(parts[1]!, "base64url").toString("utf8"),
        ) as { sub?: string };
        actorUserId = decoded.sub;
      }
    } catch {
      // ignore
    }

    return createMySqlCompatClient({ pool, storage, actorUserId });
  };
}

function readBearerToken(
  authorizationHeader: string | string[] | undefined,
): string | null {
  if (typeof authorizationHeader !== "string") return null;
  const [scheme, token] = authorizationHeader.trim().split(/\s+/, 2);
  if (scheme?.toLowerCase() !== "bearer" || !token) return null;
  return token;
}
