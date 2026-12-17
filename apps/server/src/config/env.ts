import { readFileSync } from "node:fs";

export const DEFAULT_AGENT_BACKEND_MODE = "state";
export const DEFAULT_AGENT_MODEL = "gpt-4.1";
export const DEFAULT_GOOGLE_AGENT_MODEL = "gemini-2.5-flash";
export const DEFAULT_SERVER_PORT = 3001;
export const DEFAULT_WEB_ORIGIN = "http://localhost:3000";

/**
 * Resolve the default agent model based on available provider configuration.
 * When Google/Vertex is configured but OpenAI is not, defaults to Gemini 2.5 Flash.
 */
export function resolveDefaultAgentModel(env: {
  googleApiKey?: string | undefined;
  googleVertexProject?: string | undefined;
  openAIApiKey?: string | undefined;
}): string {
  const hasOpenAI = !!env.openAIApiKey;
  const hasGoogle = !!(env.googleApiKey || env.googleVertexProject);

  if (!hasOpenAI && hasGoogle) return DEFAULT_GOOGLE_AGENT_MODEL;
  return DEFAULT_AGENT_MODEL;
}

export type AgentBackendMode = "filesystem" | "state";

export type ServerEnv = {
  adminCredentialSecret?: string;
  agentBackendMode: AgentBackendMode;
  agentFilesRoot?: string;
  agentModel: string;
  bootstrapAdminEmails?: string[];
  googleApiBase?: string;
  googleApiKey?: string;
  googleApplicationCredentials?: string;
  googleFontsApiKey?: string;
  googleVertexLocation?: string;
  googleVertexProject?: string;
  googleVertexVideoLocation?: string;
  jwtSecret?: string;
  localUploadDir?: string;
  mysqlDatabase?: string;
  mysqlHost?: string;
  mysqlPassword?: string;
  mysqlPort?: number;
  mysqlUser?: string;
  redisDb?: number;
  redisHost?: string;
  redisPassword?: string;
  redisPort?: number;
  s3AccessKey?: string;
  s3Bucket?: string;
  s3Endpoint?: string;
  s3KeyPrefix?: string;
  s3PathStyle?: boolean;
  s3PublicBaseUrl?: string;
  s3Region?: string;
  s3SecretKey?: string;
  metasoApiBase?: string;
  metasoApiKey?: string;
  openAIApiBase?: string;
  openAIApiKey?: string;
  port: number;
  replicateApiToken?: string;
  supabaseAnonKey?: string;
  supabaseDbUrl?: string;
  supabaseJwtSecret?: string;
  supabaseProjectId?: string;
  supabaseServiceRoleKey?: string;
  supabaseUrl?: string;
  version: string;
  volcesApiKey?: string;
  volcesBaseUrl?: string;
  lemonSqueezyApiKey?: string;
  lemonSqueezyStoreId?: string;
  lemonSqueezyWebhookSecret?: string;
  lemonSqueezyVariantStarterMonthly?: string;
  lemonSqueezyVariantStarterYearly?: string;
  lemonSqueezyVariantProMonthly?: string;
  lemonSqueezyVariantProYearly?: string;
  lemonSqueezyVariantUltraMonthly?: string;
  lemonSqueezyVariantUltraYearly?: string;
  lemonSqueezyVariantBusinessMonthly?: string;
  lemonSqueezyVariantBusinessYearly?: string;
  alipayAppId?: string;
  alipayPrivateKey?: string;
  alipayPublicKey?: string;
  alipayGatewayUrl?: string;
  alipayNotifyUrl?: string;
  alipayReturnUrl?: string;
  alipaySellerId?: string;
  alipayWapEnabled?: string;
  skillsRoot?: string;
  webOrigin: string;
  workerConcurrency?: number;
  workerImageConcurrency?: number;
  workerVideoConcurrency?: number;
  workerId?: string;
  workerPollIntervalMs?: number;
  workerMaxBatchSize?: number;
};

export function loadServerEnv(
  overrides: Partial<ServerEnv> = {},
  source: NodeJS.ProcessEnv = process.env,
): ServerEnv {
  const agentFilesRoot =
    overrides.agentFilesRoot ??
    parseAgentFilesRoot(source.LOOMIC_AGENT_FILES_ROOT);
  const jwtSecret =
    overrides.jwtSecret ?? normalizeOptionalString(source.JWT_SECRET);
  const localUploadDir =
    overrides.localUploadDir ??
    normalizeOptionalString(source.STUDIO_UPLOAD_DIR ?? source.ROCK_UPLOAD_DIR);
  const mysqlHost =
    overrides.mysqlHost ??
    normalizeOptionalString(source.MYSQL_HOST ?? source.DB_HOST);
  const mysqlPort =
    overrides.mysqlPort ??
    (source.MYSQL_PORT || source.DB_PORT
      ? Number.parseInt(String(source.MYSQL_PORT ?? source.DB_PORT), 10)
      : undefined);
  const mysqlUser =
    overrides.mysqlUser ??
    normalizeOptionalString(source.MYSQL_USER ?? source.DB_USER);
  const mysqlPassword =
    overrides.mysqlPassword ??
    normalizeOptionalString(source.MYSQL_PASSWORD ?? source.DB_PASS);
  const mysqlDatabase =
    overrides.mysqlDatabase ??
    normalizeOptionalString(source.MYSQL_DATABASE ?? source.STUDIO_DB_NAME);
  const redisHost =
    overrides.redisHost ?? normalizeOptionalString(source.REDIS_HOST);
  const redisPort =
    overrides.redisPort ??
    (source.REDIS_PORT ? Number.parseInt(source.REDIS_PORT, 10) : undefined);
  const redisPassword =
    overrides.redisPassword ??
    normalizeOptionalString(source.REDIS_PASSWORD ?? source.REDIS_PASS);
  const redisDb =
    overrides.redisDb ??
    (source.REDIS_DB ? Number.parseInt(source.REDIS_DB, 10) : undefined);
  const s3Endpoint =
    overrides.s3Endpoint ??
    normalizeOptionalString(source.S3_ENDPOINT ?? source.ROCK_S3_ENDPOINT);
  const s3Region =
    overrides.s3Region ??
    normalizeOptionalString(source.S3_REGION ?? source.ROCK_S3_REGION);
  const s3Bucket =
    overrides.s3Bucket ??
    normalizeOptionalString(source.S3_BUCKET ?? source.ROCK_S3_BUCKET);
  const s3AccessKey =
    overrides.s3AccessKey ??
    normalizeOptionalString(source.S3_ACCESS_KEY ?? source.ROCK_S3_ACCESS_KEY);
  const s3SecretKey =
    overrides.s3SecretKey ??
    normalizeOptionalString(source.S3_SECRET_KEY ?? source.ROCK_S3_SECRET_KEY);
  const s3PublicBaseUrl =
    overrides.s3PublicBaseUrl ??
    normalizeOptionalString(
      source.S3_PUBLIC_BASE_URL ?? source.ROCK_S3_PUBLIC_BASE_URL,
    );
  const s3KeyPrefix =
    overrides.s3KeyPrefix ??
    normalizeOptionalString(source.S3_KEY_PREFIX) ??
    "studio";
  const s3PathStyle =
    overrides.s3PathStyle ??
    (source.S3_PATH_STYLE !== undefined
      ? source.S3_PATH_STYLE !== "false"
      : source.ROCK_S3_PATH_STYLE !== undefined
        ? source.ROCK_S3_PATH_STYLE !== "false"
        : true);
  const adminCredentialSecret =
    overrides.adminCredentialSecret ??
    normalizeOptionalString(source.LOOMIC_CREDENTIAL_SECRET);
  const bootstrapAdminEmails =
    overrides.bootstrapAdminEmails ??
    (source.LOOMIC_BOOTSTRAP_ADMIN_EMAILS
      ? source.LOOMIC_BOOTSTRAP_ADMIN_EMAILS.split(",")
          .map((e) => e.trim())
          .filter(Boolean)
      : undefined);
  const openAIApiBase =
    overrides.openAIApiBase ?? normalizeOptionalString(source.OPENAI_API_BASE);
  const openAIApiKey =
    overrides.openAIApiKey ?? normalizeOptionalString(source.OPENAI_API_KEY);
  const supabaseUrl =
    overrides.supabaseUrl ?? normalizeOptionalString(source.SUPABASE_URL);
  const supabaseAnonKey =
    overrides.supabaseAnonKey ??
    normalizeOptionalString(source.SUPABASE_ANON_KEY);
  const supabaseDbUrl =
    overrides.supabaseDbUrl ?? normalizeOptionalString(source.SUPABASE_DB_URL);
  const supabaseJwtSecret =
    overrides.supabaseJwtSecret ??
    normalizeOptionalString(source.SUPABASE_JWT_SECRET);
  const supabaseServiceRoleKey =
    overrides.supabaseServiceRoleKey ??
    normalizeOptionalString(source.SUPABASE_SERVICE_ROLE_KEY);
  const supabaseProjectId =
    overrides.supabaseProjectId ??
    normalizeOptionalString(source.SUPABASE_PROJECT_ID);
  const googleApiBase =
    overrides.googleApiBase ??
    normalizeOptionalString(source.GOOGLE_API_BASE ?? source.GEMINI_API_BASE);
  const googleApiKey =
    overrides.googleApiKey ?? normalizeOptionalString(source.GOOGLE_API_KEY);
  const googleApplicationCredentials =
    overrides.googleApplicationCredentials ??
    normalizeOptionalString(source.GOOGLE_APPLICATION_CREDENTIALS);
  const googleFontsApiKey =
    overrides.googleFontsApiKey ??
    normalizeOptionalString(source.GOOGLE_FONTS_API_KEY);
  const googleVertexProject =
    overrides.googleVertexProject ??
    normalizeOptionalString(source.GOOGLE_VERTEX_PROJECT);
  const googleVertexLocation =
    overrides.googleVertexLocation ??
    normalizeOptionalString(source.GOOGLE_VERTEX_LOCATION);
  const googleVertexVideoLocation =
    overrides.googleVertexVideoLocation ??
    normalizeOptionalString(source.GOOGLE_VERTEX_VIDEO_LOCATION);
  const replicateApiToken =
    overrides.replicateApiToken ??
    normalizeOptionalString(source.REPLICATE_API_TOKEN);
  const metasoApiKey =
    overrides.metasoApiKey ?? normalizeOptionalString(source.METASO_API_KEY);
  const metasoApiBase =
    overrides.metasoApiBase ?? normalizeOptionalString(source.METASO_API_BASE);
  const volcesApiKey =
    overrides.volcesApiKey ?? normalizeOptionalString(source.VOLCES_API_KEY);
  const volcesBaseUrl =
    overrides.volcesBaseUrl ?? normalizeOptionalString(source.VOLCES_BASE_URL);
  const lemonSqueezyApiKey =
    overrides.lemonSqueezyApiKey ??
    normalizeOptionalString(source.LEMONSQUEEZY_API_KEY);
  const lemonSqueezyStoreId =
    overrides.lemonSqueezyStoreId ??
    normalizeOptionalString(source.LEMONSQUEEZY_STORE_ID);
  const lemonSqueezyWebhookSecret =
    overrides.lemonSqueezyWebhookSecret ??
    normalizeOptionalString(source.LEMONSQUEEZY_WEBHOOK_SECRET);
  const lemonSqueezyVariantStarterMonthly =
    overrides.lemonSqueezyVariantStarterMonthly ??
    normalizeOptionalString(source.LEMONSQUEEZY_VARIANT_STARTER_MONTHLY);
  const lemonSqueezyVariantStarterYearly =
    overrides.lemonSqueezyVariantStarterYearly ??
    normalizeOptionalString(source.LEMONSQUEEZY_VARIANT_STARTER_YEARLY);
  const lemonSqueezyVariantProMonthly =
    overrides.lemonSqueezyVariantProMonthly ??
    normalizeOptionalString(source.LEMONSQUEEZY_VARIANT_PRO_MONTHLY);
  const lemonSqueezyVariantProYearly =
    overrides.lemonSqueezyVariantProYearly ??
    normalizeOptionalString(source.LEMONSQUEEZY_VARIANT_PRO_YEARLY);
  const lemonSqueezyVariantUltraMonthly =
    overrides.lemonSqueezyVariantUltraMonthly ??
    normalizeOptionalString(source.LEMONSQUEEZY_VARIANT_ULTRA_MONTHLY);
  const lemonSqueezyVariantUltraYearly =
    overrides.lemonSqueezyVariantUltraYearly ??
    normalizeOptionalString(source.LEMONSQUEEZY_VARIANT_ULTRA_YEARLY);
  const lemonSqueezyVariantBusinessMonthly =
    overrides.lemonSqueezyVariantBusinessMonthly ??
    normalizeOptionalString(source.LEMONSQUEEZY_VARIANT_BUSINESS_MONTHLY);
  const lemonSqueezyVariantBusinessYearly =
    overrides.lemonSqueezyVariantBusinessYearly ??
    normalizeOptionalString(source.LEMONSQUEEZY_VARIANT_BUSINESS_YEARLY);
  const alipayAppId =
    overrides.alipayAppId ?? normalizeOptionalString(source.ALIPAY_APP_ID);
  const alipayPrivateKey =
    overrides.alipayPrivateKey ??
    normalizeOptionalString(source.ALIPAY_PRIVATE_KEY);
  const alipayPublicKey =
    overrides.alipayPublicKey ??
    normalizeOptionalString(source.ALIPAY_PUBLIC_KEY);
  const alipayGatewayUrl =
    overrides.alipayGatewayUrl ??
    normalizeOptionalString(source.ALIPAY_GATEWAY_URL);
  const alipayNotifyUrl =
    overrides.alipayNotifyUrl ??
    normalizeOptionalString(source.ALIPAY_NOTIFY_URL);
  const alipayReturnUrl =
    overrides.alipayReturnUrl ??
    normalizeOptionalString(source.ALIPAY_RETURN_URL);
  const alipaySellerId =
    overrides.alipaySellerId ??
    normalizeOptionalString(source.ALIPAY_SELLER_ID);
  const alipayWapEnabled =
    overrides.alipayWapEnabled ??
    normalizeOptionalString(source.ALIPAY_WAP_ENABLED);
  const skillsRoot =
    overrides.skillsRoot ?? normalizeOptionalString(source.LOOMIC_SKILLS_ROOT);
  const workerConcurrency =
    overrides.workerConcurrency ??
    (source.WORKER_CONCURRENCY
      ? Number.parseInt(source.WORKER_CONCURRENCY, 10)
      : undefined);
  const workerImageConcurrency =
    overrides.workerImageConcurrency ??
    (source.WORKER_IMAGE_CONCURRENCY
      ? Number.parseInt(source.WORKER_IMAGE_CONCURRENCY, 10)
      : undefined);
  const workerVideoConcurrency =
    overrides.workerVideoConcurrency ??
    (source.WORKER_VIDEO_CONCURRENCY
      ? Number.parseInt(source.WORKER_VIDEO_CONCURRENCY, 10)
      : undefined);
  const workerId =
    overrides.workerId ?? normalizeOptionalString(source.WORKER_ID);
  const workerPollIntervalMs =
    overrides.workerPollIntervalMs ??
    (source.WORKER_POLL_INTERVAL_MS
      ? Number.parseInt(source.WORKER_POLL_INTERVAL_MS, 10)
      : undefined);
  const workerMaxBatchSize =
    overrides.workerMaxBatchSize ??
    (source.WORKER_MAX_BATCH_SIZE
      ? Number.parseInt(source.WORKER_MAX_BATCH_SIZE, 10)
      : undefined);

  // Resolve default agent model based on available provider keys.
  // Explicit LOOMIC_AGENT_MODEL always takes precedence; otherwise fall back
  // to Gemini 2.5 Flash when only Google/Vertex is configured.
  const explicitModel =
    overrides.agentModel ?? parseAgentModel(source.LOOMIC_AGENT_MODEL);
  const resolvedAgentModel =
    explicitModel ??
    resolveDefaultAgentModel({
      googleApiKey,
      googleVertexProject,
      openAIApiKey,
    });

  return {
    agentBackendMode:
      overrides.agentBackendMode ??
      parseAgentBackendMode(source.LOOMIC_AGENT_BACKEND_MODE),
    agentModel: resolvedAgentModel,
    port: overrides.port ?? parsePort(source.LOOMIC_SERVER_PORT ?? source.PORT),
    version: overrides.version ?? readServerVersion(),
    webOrigin:
      overrides.webOrigin ?? source.LOOMIC_WEB_ORIGIN ?? DEFAULT_WEB_ORIGIN,
    ...(agentFilesRoot ? { agentFilesRoot } : {}),
    ...(jwtSecret ? { jwtSecret } : {}),
    ...(localUploadDir ? { localUploadDir } : {}),
    ...(mysqlHost ? { mysqlHost } : {}),
    ...(mysqlPort ? { mysqlPort } : {}),
    ...(mysqlUser ? { mysqlUser } : {}),
    ...(mysqlPassword ? { mysqlPassword } : {}),
    ...(mysqlDatabase ? { mysqlDatabase } : {}),
    ...(redisHost ? { redisHost } : {}),
    ...(redisPort ? { redisPort } : {}),
    ...(redisPassword ? { redisPassword } : {}),
    ...(redisDb !== undefined ? { redisDb } : {}),
    ...(s3Endpoint ? { s3Endpoint } : {}),
    ...(s3Region ? { s3Region } : {}),
    ...(s3Bucket ? { s3Bucket } : {}),
    ...(s3AccessKey ? { s3AccessKey } : {}),
    ...(s3SecretKey ? { s3SecretKey } : {}),
    ...(s3PublicBaseUrl ? { s3PublicBaseUrl } : {}),
    ...(s3KeyPrefix ? { s3KeyPrefix } : {}),
    s3PathStyle,
    ...(adminCredentialSecret ? { adminCredentialSecret } : {}),
    ...(bootstrapAdminEmails && bootstrapAdminEmails.length > 0
      ? { bootstrapAdminEmails }
      : {}),
    ...(googleApiBase ? { googleApiBase } : {}),
    ...(googleApiKey ? { googleApiKey } : {}),
    ...(googleApplicationCredentials ? { googleApplicationCredentials } : {}),
    ...(openAIApiBase ? { openAIApiBase } : {}),
    ...(openAIApiKey ? { openAIApiKey } : {}),
    ...(supabaseUrl ? { supabaseUrl } : {}),
    ...(supabaseAnonKey ? { supabaseAnonKey } : {}),
    ...(supabaseDbUrl ? { supabaseDbUrl } : {}),
    ...(supabaseJwtSecret ? { supabaseJwtSecret } : {}),
    ...(supabaseServiceRoleKey ? { supabaseServiceRoleKey } : {}),
    ...(supabaseProjectId ? { supabaseProjectId } : {}),
    ...(googleFontsApiKey ? { googleFontsApiKey } : {}),
    ...(googleVertexProject ? { googleVertexProject } : {}),
    ...(googleVertexLocation ? { googleVertexLocation } : {}),
    ...(googleVertexVideoLocation ? { googleVertexVideoLocation } : {}),
    ...(replicateApiToken ? { replicateApiToken } : {}),
    ...(metasoApiKey ? { metasoApiKey } : {}),
    ...(metasoApiBase ? { metasoApiBase } : {}),
    ...(volcesApiKey ? { volcesApiKey } : {}),
    ...(volcesBaseUrl ? { volcesBaseUrl } : {}),
    ...(lemonSqueezyApiKey ? { lemonSqueezyApiKey } : {}),
    ...(lemonSqueezyStoreId ? { lemonSqueezyStoreId } : {}),
    ...(lemonSqueezyWebhookSecret ? { lemonSqueezyWebhookSecret } : {}),
    ...(lemonSqueezyVariantStarterMonthly
      ? { lemonSqueezyVariantStarterMonthly }
      : {}),
    ...(lemonSqueezyVariantStarterYearly
      ? { lemonSqueezyVariantStarterYearly }
      : {}),
    ...(lemonSqueezyVariantProMonthly ? { lemonSqueezyVariantProMonthly } : {}),
    ...(lemonSqueezyVariantProYearly ? { lemonSqueezyVariantProYearly } : {}),
    ...(lemonSqueezyVariantUltraMonthly
      ? { lemonSqueezyVariantUltraMonthly }
      : {}),
    ...(lemonSqueezyVariantUltraYearly
      ? { lemonSqueezyVariantUltraYearly }
      : {}),
    ...(lemonSqueezyVariantBusinessMonthly
      ? { lemonSqueezyVariantBusinessMonthly }
      : {}),
    ...(lemonSqueezyVariantBusinessYearly
      ? { lemonSqueezyVariantBusinessYearly }
      : {}),
    ...(alipayAppId ? { alipayAppId } : {}),
    ...(alipayPrivateKey ? { alipayPrivateKey } : {}),
    ...(alipayPublicKey ? { alipayPublicKey } : {}),
    ...(alipayGatewayUrl ? { alipayGatewayUrl } : {}),
    ...(alipayNotifyUrl ? { alipayNotifyUrl } : {}),
    ...(alipayReturnUrl ? { alipayReturnUrl } : {}),
    ...(alipaySellerId ? { alipaySellerId } : {}),
    ...(alipayWapEnabled ? { alipayWapEnabled } : {}),
    ...(skillsRoot ? { skillsRoot } : {}),
    ...(workerConcurrency ? { workerConcurrency } : {}),
    ...(workerImageConcurrency ? { workerImageConcurrency } : {}),
    ...(workerVideoConcurrency ? { workerVideoConcurrency } : {}),
    ...(workerId ? { workerId } : {}),
    ...(workerPollIntervalMs ? { workerPollIntervalMs } : {}),
    ...(workerMaxBatchSize ? { workerMaxBatchSize } : {}),
  };
}

function parseAgentBackendMode(rawMode: string | undefined): AgentBackendMode {
  if (!rawMode) {
    return DEFAULT_AGENT_BACKEND_MODE;
  }

  if (rawMode === "state" || rawMode === "filesystem") {
    return rawMode;
  }

  throw new Error(`Invalid LOOMIC_AGENT_BACKEND_MODE value: ${rawMode}`);
}

function parseAgentFilesRoot(rawRoot: string | undefined) {
  return normalizeOptionalString(rawRoot);
}

function parseAgentModel(rawModel: string | undefined) {
  return normalizeOptionalString(rawModel);
}

function normalizeOptionalString(value: string | undefined) {
  const normalizedValue = value?.trim();
  return normalizedValue || undefined;
}

function parsePort(rawPort: string | undefined) {
  if (!rawPort) {
    return DEFAULT_SERVER_PORT;
  }

  const port = Number.parseInt(rawPort, 10);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`Invalid LOOMIC_SERVER_PORT value: ${rawPort}`);
  }

  return port;
}

function readServerVersion() {
  const packageJson = readFileSync(
    new URL("../../package.json", import.meta.url),
    "utf8",
  );

  const parsed = JSON.parse(packageJson) as { version?: string };
  return parsed.version ?? "0.0.0";
}
