import type { ServerEnv } from "../config/env.js";
import {
  createMySqlCompatClient,
  type MySqlCompatClient,
} from "../infra/mysql-client.js";
import { getMySqlPool } from "../infra/mysql-pool.js";
import { createR2StorageAdapter } from "../infra/r2-storage.js";

export type AdminSupabaseClient = MySqlCompatClient;

export function createAdminSupabaseClient(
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
): AdminSupabaseClient {
  if (!env.mysqlHost || !env.mysqlUser || !env.mysqlDatabase) {
    throw new Error(
      "MYSQL_HOST, MYSQL_USER, and MYSQL_DATABASE are required.",
    );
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

  return createMySqlCompatClient({ pool, storage });
}
