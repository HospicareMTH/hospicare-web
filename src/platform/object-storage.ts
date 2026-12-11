import {
  GetObjectCommand,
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

export type AttachmentDownload = {
  objectKey: string;
  fileName: string;
  disposition: "inline" | "attachment";
  expiresInSeconds: number;
};

let objectStorage: ObjectStorage | undefined;

const storageEndpointSchema = storageEnvironmentSchema.pick({
  STORAGE_ENDPOINT: true,
});

export function findStorageOrigin(): string | undefined {
  const environment = storageEndpointSchema.safeParse(process.env);
  if (!environment.success) {
    return undefined;
  }
  return new URL(environment.data.STORAGE_ENDPOINT).origin;
}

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

// RF-DOC-05: el servidor lee el archivo para incorporarlo a la carpeta.
export async function readAttachmentObject(
  objectKey: string,
): Promise<Uint8Array> {
  const { client, attachmentsBucket } = getObjectStorage();
  const object = await client.send(
    new GetObjectCommand({ Bucket: attachmentsBucket, Key: objectKey }),
  );
  if (!object.Body) {
    throw new Error("El almacenamiento devolvió un archivo sin contenido.");
  }
  return object.Body.transformToByteArray();
}

const NON_ASCII_OR_QUOTE_PATTERN = /[^\x20-\x7e]|["\\]/g;
const RFC_5987_RESERVED_PATTERN = /['()*]/g;

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    RFC_5987_RESERVED_PATTERN,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

// RFC 6266: los navegadores viejos leen filename y los actuales, filename* con acentos.
function buildContentDisposition(
  disposition: AttachmentDownload["disposition"],
  fileName: string,
): string {
  const asciiFileName = fileName.replace(NON_ASCII_OR_QUOTE_PATTERN, "_");
  return `${disposition}; filename="${asciiFileName}"; filename*=UTF-8''${encodeRfc5987(fileName)}`;
}

export function createAttachmentDownloadUrl({
  objectKey,
  fileName,
  disposition,
  expiresInSeconds,
}: AttachmentDownload): Promise<string> {
  const { client, attachmentsBucket } = getObjectStorage();
  const command = new GetObjectCommand({
    Bucket: attachmentsBucket,
    Key: objectKey,
    ResponseContentDisposition: buildContentDisposition(disposition, fileName),
  });
  return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}
