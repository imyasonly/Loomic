import { copyFile, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type R2StorageConfig = {
  endpoint?: string | undefined;
  region?: string | undefined;
  bucket?: string | undefined;
  accessKeyId?: string | undefined;
  secretAccessKey?: string | undefined;
  publicBaseUrl?: string | undefined;
  keyPrefix?: string | undefined;
  forcePathStyle?: boolean | undefined;
  localUploadDir?: string | undefined;
  webOrigin?: string | undefined;
};

export type StorageBucketClient = {
  upload(
    objectPath: string,
    body: Buffer | Uint8Array | ArrayBuffer | Blob | string,
    options?: { contentType?: string; upsert?: boolean; cacheControl?: string },
  ): Promise<{ data: { path: string } | null; error: { message: string } | null }>;
  download(
    objectPath: string,
  ): Promise<{ data: Blob | null; error: { message: string } | null }>;
  remove(
    paths: string[],
  ): Promise<{ data: unknown[] | null; error: { message: string } | null }>;
  copy(
    fromPath: string,
    toPath: string,
  ): Promise<{ data: { path: string } | null; error: { message: string } | null }>;
  getPublicUrl(objectPath: string): { data: { publicUrl: string } };
  createSignedUrl(
    objectPath: string,
    expiresInSeconds: number,
  ): Promise<{ data: { signedUrl: string } | null; error: { message: string } | null }>;
  createSignedUrls(
    objectPaths: string[],
    expiresInSeconds: number,
  ): Promise<{
    data: Array<{ path: string; signedUrl: string; error: string | null }> | null;
    error: { message: string } | null;
  }>;
};

export type StorageAdapter = {
  from(bucket: string): StorageBucketClient;
};

async function toBuffer(
  body: Buffer | Uint8Array | ArrayBuffer | Blob | string,
): Promise<Buffer> {
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (typeof body === "string") return Buffer.from(body, "utf8");
  return Buffer.from(await body.arrayBuffer());
}

function normalizePath(p: string): string {
  return p.replace(/^\/+/, "").replace(/\/+/g, "/");
}

export function createR2StorageAdapter(config: R2StorageConfig): StorageAdapter {
  const useS3 = Boolean(
    config.endpoint &&
      config.bucket &&
      config.accessKeyId &&
      config.secretAccessKey,
  );

  const s3 = useS3
    ? new S3Client({
        region: config.region ?? "auto",
        endpoint: config.endpoint!,
        forcePathStyle: config.forcePathStyle ?? true,
        credentials: {
          accessKeyId: config.accessKeyId!,
          secretAccessKey: config.secretAccessKey!,
        },
      })
    : null;

  const keyPrefix = normalizePath(config.keyPrefix ?? "studio");
  const publicBase = config.publicBaseUrl?.replace(/\/+$/, "");
  const localDir = config.localUploadDir ?? "/app/uploads";
  const fallbackPublicBase = `${(config.webOrigin ?? "http://localhost:3001").replace(/\/+$/, "")}/api/storage`;

  const makeKey = (bucket: string, objectPath: string) =>
    normalizePath(`${keyPrefix}/${bucket}/${normalizePath(objectPath)}`);

  return {
    from(bucket: string): StorageBucketClient {
      return {
        async upload(objectPath, body, options) {
          const cleanPath = normalizePath(objectPath);
          const buf = await toBuffer(body);

          if (s3 && config.bucket) {
            try {
              const key = makeKey(bucket, cleanPath);
              await s3.send(
                new PutObjectCommand({
                  Bucket: config.bucket,
                  Key: key,
                  Body: buf,
                  ContentType: options?.contentType ?? "application/octet-stream",
                  CacheControl: options?.cacheControl ?? "public, max-age=31536000",
                }),
              );
              return { data: { path: cleanPath }, error: null };
            } catch (err) {
              return {
                data: null,
                error: {
                  message: err instanceof Error ? err.message : "R2 upload failed",
                },
              };
            }
          }

          // Local filesystem fallback (dev or when R2 env isn't set)
          try {
            const fullPath = join(localDir, bucket, cleanPath);
            await mkdir(dirname(fullPath), { recursive: true });
            await writeFile(fullPath, buf);
            return { data: { path: cleanPath }, error: null };
          } catch (err) {
            return {
              data: null,
              error: {
                message: err instanceof Error ? err.message : "Local upload failed",
              },
            };
          }
        },

        async download(objectPath) {
          const cleanPath = normalizePath(objectPath);
          if (s3 && config.bucket) {
            try {
              const key = makeKey(bucket, cleanPath);
              const res = await s3.send(
                new GetObjectCommand({ Bucket: config.bucket, Key: key }),
              );
              const bytes = await res.Body?.transformToByteArray();
              if (!bytes) {
                return { data: null, error: { message: "Empty object body" } };
              }
              return {
                data: new Blob([bytes], {
                  type: res.ContentType ?? "application/octet-stream",
                }),
                error: null,
              };
            } catch (err) {
              return {
                data: null,
                error: {
                  message: err instanceof Error ? err.message : "R2 download failed",
                },
              };
            }
          }

          try {
            const fullPath = join(localDir, bucket, cleanPath);
            const buf = await readFile(fullPath);
            return { data: new Blob([buf]), error: null };
          } catch (err) {
            return {
              data: null,
              error: {
                message: err instanceof Error ? err.message : "Local read failed",
              },
            };
          }
        },

        async remove(paths) {
          if (s3 && config.bucket) {
            try {
              for (const p of paths) {
                await s3.send(
                  new DeleteObjectCommand({
                    Bucket: config.bucket,
                    Key: makeKey(bucket, p),
                  }),
                );
              }
              return { data: paths, error: null };
            } catch (err) {
              return {
                data: null,
                error: {
                  message: err instanceof Error ? err.message : "R2 remove failed",
                },
              };
            }
          }

          for (const p of paths) {
            await unlink(join(localDir, bucket, normalizePath(p))).catch(() => {});
          }
          return { data: paths, error: null };
        },

        async copy(fromPath, toPath) {
          const cleanFrom = normalizePath(fromPath);
          const cleanTo = normalizePath(toPath);
          if (s3 && config.bucket) {
            try {
              const sourceKey = makeKey(bucket, cleanFrom);
              const targetKey = makeKey(bucket, cleanTo);
              await s3.send(
                new CopyObjectCommand({
                  Bucket: config.bucket,
                  CopySource: `${config.bucket}/${sourceKey}`,
                  Key: targetKey,
                }),
              );
              return { data: { path: cleanTo }, error: null };
            } catch (err) {
              return {
                data: null,
                error: {
                  message: err instanceof Error ? err.message : "R2 copy failed",
                },
              };
            }
          }

          try {
            const src = join(localDir, bucket, cleanFrom);
            const dst = join(localDir, bucket, cleanTo);
            await mkdir(dirname(dst), { recursive: true });
            await copyFile(src, dst);
            return { data: { path: cleanTo }, error: null };
          } catch (err) {
            return {
              data: null,
              error: {
                message: err instanceof Error ? err.message : "Local copy failed",
              },
            };
          }
        },

        getPublicUrl(objectPath) {
          const cleanPath = normalizePath(objectPath);
          if (useS3 && publicBase) {
            const key = makeKey(bucket, cleanPath);
            return { data: { publicUrl: `${publicBase}/${key}` } };
          }
          return {
            data: { publicUrl: `${fallbackPublicBase}/${bucket}/${cleanPath}` },
          };
        },

        async createSignedUrl(objectPath, expiresInSeconds) {
          const cleanPath = normalizePath(objectPath);
          if (s3 && config.bucket) {
            // If a public R2 custom domain is configured, returning the direct URL
            // or presigned URL both work; presigned works even for private buckets!
            if (publicBase) {
              const key = makeKey(bucket, cleanPath);
              return { data: { signedUrl: `${publicBase}/${key}` }, error: null };
            }
            try {
              const key = makeKey(bucket, cleanPath);
              const signedUrl = await getSignedUrl(
                s3,
                new GetObjectCommand({ Bucket: config.bucket, Key: key }),
                { expiresIn: Math.max(60, Math.min(expiresInSeconds, 604800)) },
              );
              return { data: { signedUrl }, error: null };
            } catch (err) {
              return {
                data: null,
                error: {
                  message:
                    err instanceof Error ? err.message : "R2 presign failed",
                },
              };
            }
          }
          return {
            data: { signedUrl: `${fallbackPublicBase}/${bucket}/${cleanPath}` },
            error: null,
          };
        },

        async createSignedUrls(objectPaths, expiresInSeconds) {
          const results: Array<{ path: string; signedUrl: string; error: string | null }> = [];
          for (const rawPath of objectPaths) {
            const res = await this.createSignedUrl(rawPath, expiresInSeconds);
            results.push({
              path: rawPath,
              signedUrl: res.data?.signedUrl ?? "",
              error: res.error?.message ?? null,
            });
          }
          return { data: results, error: null };
        },
      };
    },
  };
}
