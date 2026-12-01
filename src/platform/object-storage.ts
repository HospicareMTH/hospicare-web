import {
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";

const storageEnvironmentSchema = z.object({
  STORAGE_ENDPOINT: z.url(),
  STORAGE_REGION: z.string().min(1),
  STORAGE_ACCESS_KEY_ID: z.string().min(1),
  STORAGE_SECRET_ACCESS_KEY: z.string().min(1),
  STORAGE_ATTACHMENTS_BUCKET: z.string().min(1),
});

// SA-04: el proveedor rechaza un archivo cuyo tipo o tamaño no coincide con lo firmado.
const SIGNED_UPLOAD_HEADERS = new Set(["content-type", "content-length"]);

type ObjectStorage = {
  client: S3Client;
  attachmentsBucket: string;
};

export type AttachmentUpload = {
  objectKey: string;
  contentType: string;
  sizeBytes: number;
  expiresInSeconds: number;
};

let objectStorage: ObjectStorage | undefined;

function getObjectStorage(): ObjectStorage {
  if (objectStorage) {
    return objectStorage;
  }

  const environment = storageEnvironmentSchema.safeParse(process.env);
  if (!environment.success) {
    throw new Error(
      "Falta configurar el almacenamiento de archivos: revisá las variables STORAGE_*.",
    );
  }
  objectStorage = {
    client: new S3Client({
      endpoint: environment.data.STORAGE_ENDPOINT,
      region: environment.data.STORAGE_REGION,
      credentials: {
        accessKeyId: environment.data.STORAGE_ACCESS_KEY_ID,
        secretAccessKey: environment.data.STORAGE_SECRET_ACCESS_KEY,
      },
      forcePathStyle: true,
      // B2 no admite las sumas de verificación que el SDK agrega por defecto.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    }),
    attachmentsBucket: environment.data.STORAGE_ATTACHMENTS_BUCKET,
  };
  return objectStorage;
}

export function createAttachmentUploadUrl({
  objectKey,
  contentType,
  sizeBytes,
  expiresInSeconds,
}: AttachmentUpload): Promise<string> {
  const { client, attachmentsBucket } = getObjectStorage();
  const command = new PutObjectCommand({
    Bucket: attachmentsBucket,
    Key: objectKey,
    ContentType: contentType,
    ContentLength: sizeBytes,
  });
  return getSignedUrl(client, command, {
    expiresIn: expiresInSeconds,
    signableHeaders: SIGNED_UPLOAD_HEADERS,
  });
}

export async function findAttachmentSize(
  objectKey: string,
): Promise<number | null> {
  const { client, attachmentsBucket } = getObjectStorage();
  try {
    const object = await client.send(
      new HeadObjectCommand({ Bucket: attachmentsBucket, Key: objectKey }),
    );
    return object.ContentLength ?? null;
  } catch (error) {
    if (error instanceof NotFound) {
      return null;
    }
    throw error;
  }
}
