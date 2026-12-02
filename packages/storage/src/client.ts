import { createHash } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getStorageEnv } from "./env";

let client: S3Client | undefined;

/**
 * S3-compatible object storage. MinIO locally; GCS in production via its S3 interoperability
 * endpoint (`storage.googleapis.com`) — swapping environments is a config change, never a code
 * change (blueprint §13.1 / stack §24).
 */
function getClient(): S3Client {
  if (!client) {
    const env = getStorageEnv();
    client = new S3Client({
      endpoint: env.STORAGE_ENDPOINT,
      region: env.STORAGE_REGION,
      forcePathStyle: env.STORAGE_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.STORAGE_ACCESS_KEY_ID,
        secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
      },
    });
  }
  return client;
}

export interface UploadResult {
  storageUri: string;
  checksumSha256: string;
  sizeBytes: number;
}

/** Uploads a buffer and returns everything `attachments` needs to persist (blueprint §15.4 —
 * checksum recorded for every stored file). Callers must run magic-byte/malware validation
 * *before* calling this; storage itself does not inspect content. */
export async function uploadObject(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<UploadResult> {
  const env = getStorageEnv();
  const checksumSha256 = createHash("sha256").update(body).digest("hex");

  await getClient().send(
    new PutObjectCommand({
      Bucket: env.STORAGE_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );

  return {
    storageUri: `s3://${env.STORAGE_BUCKET}/${key}`,
    checksumSha256,
    sizeBytes: body.byteLength,
  };
}

/** Short-lived signed URL for direct client download — never proxy large files through the app server. */
export async function getSignedDownloadUrl(key: string, expiresInSeconds = 300): Promise<string> {
  const env = getStorageEnv();
  const command = new GetObjectCommand({ Bucket: env.STORAGE_BUCKET, Key: key });
  return getSignedUrl(getClient(), command, { expiresIn: expiresInSeconds });
}

export async function deleteObject(key: string): Promise<void> {
  const env = getStorageEnv();
  await getClient().send(new DeleteObjectCommand({ Bucket: env.STORAGE_BUCKET, Key: key }));
}

export function keyFromStorageUri(storageUri: string): string {
  const match = /^s3:\/\/[^/]+\/(.+)$/.exec(storageUri);
  if (!match?.[1]) throw new Error(`Malformed storage URI: ${storageUri}`);
  return match[1];
}
