import { z } from "zod";

import {
  ATTACHMENT_CONTENT_TYPES,
  ATTACHMENT_FILE_NAME_MAX_LENGTH,
  type AttachmentContentType,
  DOCUMENT_MAX_SIZE_BYTES,
  IMAGE_MAX_SIZE_BYTES,
} from "./tables";

type AttachmentCategory = "pdf" | "image" | "office";

type CategoryRule = {
  maxSizeBytes: number;
  maxSizeLabel: string;
  maxFilesPerUpload: number;
  singularName: string;
  pluralName: string;
};

const CATEGORY_RULES: Record<AttachmentCategory, CategoryRule> = {
  pdf: {
    maxSizeBytes: DOCUMENT_MAX_SIZE_BYTES,
    maxSizeLabel: "16 MB",
    maxFilesPerUpload: 4,
    singularName: "un PDF",
    pluralName: "PDF",
  },
  image: {
    maxSizeBytes: IMAGE_MAX_SIZE_BYTES,
    maxSizeLabel: "8 MB",
    maxFilesPerUpload: 4,
    singularName: "una imagen",
    pluralName: "imágenes",
  },
  office: {
    maxSizeBytes: DOCUMENT_MAX_SIZE_BYTES,
    maxSizeLabel: "16 MB",
    maxFilesPerUpload: 2,
    singularName: "un archivo de Word o Excel",
    pluralName: "archivos de Word o Excel",
  },
};

type FileType = {
  category: AttachmentCategory;
  extensions: readonly string[];
  label: string;
};

const FILE_TYPES: Record<AttachmentContentType, FileType> = {
  "application/pdf": { category: "pdf", extensions: [".pdf"], label: "PDF" },
  "image/jpeg": {
    category: "image",
    extensions: [".jpg", ".jpeg"],
    label: "Imagen JPG",
  },
  "image/png": { category: "image", extensions: [".png"], label: "Imagen PNG" },
  "application/msword": {
    category: "office",
    extensions: [".doc"],
    label: "Word",
  },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    category: "office",
    extensions: [".docx"],
    label: "Word",
  },
  "application/vnd.ms-excel": {
    category: "office",
    extensions: [".xls"],
    label: "Excel",
  },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {
    category: "office",
    extensions: [".xlsx"],
    label: "Excel",
  },
};

const BYTES_PER_KILOBYTE = 1024;
const BYTES_PER_MEGABYTE = BYTES_PER_KILOBYTE * BYTES_PER_KILOBYTE;
const FOLDER_SEPARATOR_PATTERN = /[/\\]/;

export const ATTACHMENT_FILE_INPUT_ACCEPT = [
  ...Object.values(FILE_TYPES).flatMap((fileType) => fileType.extensions),
  ...ATTACHMENT_CONTENT_TYPES,
].join(",");

export const ATTACHMENT_UPLOAD_HELP =
  "PDF de hasta 16 MB, imágenes JPG o PNG de hasta 8 MB, y Word o Excel de hasta 16 MB. Por vez: hasta 4 PDF, 4 imágenes y 2 archivos de Word o Excel.";

const NO_FILES_MESSAGE = "Elegí al menos un archivo.";
const FILE_TYPE_NOT_ALLOWED_MESSAGE =
  "No se puede subir este tipo de archivo. Elegí un PDF, una imagen JPG o PNG, o un archivo de Word o Excel.";
const EMPTY_FILE_MESSAGE = "El archivo está vacío.";
const FILE_NAME_TOO_LONG_MESSAGE = `El nombre tiene más de ${ATTACHMENT_FILE_NAME_MAX_LENGTH} caracteres. Cambiale el nombre y volvé a elegirlo.`;
const FILE_NAME_WITH_FOLDER_MESSAGE =
  "El nombre del archivo no es válido. Cambiale el nombre y volvé a elegirlo.";

function findExtension(fileName: string): string {
  const extensionStart = fileName.lastIndexOf(".");
  return extensionStart === -1
    ? ""
    : fileName.slice(extensionStart).toLocaleLowerCase("en-US");
}

export function findContentTypeByFileName(
  fileName: string,
): AttachmentContentType | null {
  const extension = findExtension(fileName);
  return (
    ATTACHMENT_CONTENT_TYPES.find((contentType) =>
      FILE_TYPES[contentType].extensions.includes(extension),
    ) ?? null
  );
}

// RF-ADJ-05: PDF e imágenes se abren en el navegador; el resto se descarga.
export function opensInBrowser(contentType: AttachmentContentType): boolean {
  return FILE_TYPES[contentType].category !== "office";
}

export function labelContentType(contentType: AttachmentContentType): string {
  return FILE_TYPES[contentType].label;
}

// RF-DOC-05: cómo entra cada tipo de archivo en la carpeta impresa.
export type AttachmentPrintKind = "pdf" | "image" | "word" | "excel";

const PRINT_KINDS: Record<AttachmentContentType, AttachmentPrintKind> = {
  "application/pdf": "pdf",
  "image/jpeg": "image",
  "image/png": "image",
  "application/msword": "word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "word",
  "application/vnd.ms-excel": "excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "excel",
};

export function findPrintKind(
  contentType: AttachmentContentType,
): AttachmentPrintKind {
  return PRINT_KINDS[contentType];
}

export function formatFileSize(sizeBytes: number): string {
  if (sizeBytes < BYTES_PER_MEGABYTE) {
    return `${Math.max(1, Math.round(sizeBytes / BYTES_PER_KILOBYTE))} KB`;
  }
  const megabytes = (sizeBytes / BYTES_PER_MEGABYTE).toLocaleString("es-AR", {
    maximumFractionDigits: 1,
  });
  return `${megabytes} MB`;
}

export type AttachmentFile = {
  fileName: string;
  contentType: AttachmentContentType;
  sizeBytes: number;
};

export type SelectedFile = Omit<AttachmentFile, "contentType"> & {
  contentType: AttachmentContentType | null;
};

// RF-ADJ-01: por qué un archivo no se puede subir, o null si se puede.
export function findFileProblem(file: SelectedFile): string | null {
  if (file.fileName.length > ATTACHMENT_FILE_NAME_MAX_LENGTH) {
    return FILE_NAME_TOO_LONG_MESSAGE;
  }
  if (
    file.fileName.trim() === "" ||
    FOLDER_SEPARATOR_PATTERN.test(file.fileName)
  ) {
    return FILE_NAME_WITH_FOLDER_MESSAGE;
  }
  const contentType = findContentTypeByFileName(file.fileName);
  if (!contentType || contentType !== file.contentType) {
    return FILE_TYPE_NOT_ALLOWED_MESSAGE;
  }
  if (file.sizeBytes <= 0) {
    return EMPTY_FILE_MESSAGE;
  }
  const rule = CATEGORY_RULES[FILE_TYPES[contentType].category];
  if (file.sizeBytes > rule.maxSizeBytes) {
    return `Pesa ${formatFileSize(file.sizeBytes)} y el máximo para ${rule.singularName} es ${rule.maxSizeLabel}.`;
  }
  return null;
}

// RF-ADJ-01: los límites por carga se cuentan por tipo de archivo.
export function findSelectionProblems(
  files: readonly SelectedFile[],
): string[] {
  if (files.length === 0) {
    return [NO_FILES_MESSAGE];
  }
  return Object.entries(CATEGORY_RULES).flatMap(([category, rule]) => {
    const selectedCount = files.filter(
      (file) =>
        file.contentType !== null &&
        FILE_TYPES[file.contentType].category === category,
    ).length;
    return selectedCount > rule.maxFilesPerUpload
      ? [
          `Elegiste ${selectedCount} ${rule.pluralName}: se pueden subir hasta ${rule.maxFilesPerUpload} por vez.`,
        ]
      : [];
  });
}

const attachmentFileSchema = z
  .object({
    fileName: z.string(),
    contentType: z.enum(ATTACHMENT_CONTENT_TYPES, {
      error: FILE_TYPE_NOT_ALLOWED_MESSAGE,
    }),
    sizeBytes: z.int(),
  })
  .superRefine((file, context) => {
    const problem = findFileProblem(file);
    if (problem) {
      context.addIssue({
        code: "custom",
        message: `${file.fileName}: ${problem}`,
      });
    }
  });

export const attachmentUploadRequestSchema = z
  .array(attachmentFileSchema)
  .superRefine((files, context) => {
    for (const problem of findSelectionProblems(files)) {
      context.addIssue({ code: "custom", message: problem });
    }
  });

export const ATTACHMENT_TARGET_KINDS = [
  "admissionInterview",
  "physicalEvaluation",
] as const;

export type AttachmentTargetKind = (typeof ATTACHMENT_TARGET_KINDS)[number];

export type AttachmentTarget = { kind: AttachmentTargetKind; id: string };

export const ATTACHMENT_TARGET_LABELS: Record<AttachmentTargetKind, string> = {
  admissionInterview: "Entrevista de admisión",
  physicalEvaluation: "Evaluación física de ingreso",
};

export const attachmentTargetSchema = z.object({
  kind: z.enum(ATTACHMENT_TARGET_KINDS),
  id: z.uuid(),
});

export const attachmentIdSchema = z.uuid();

export type AttachmentTargetColumns = {
  admissionInterviewId: string | null;
  physicalEvaluationId: string | null;
};

export function toTargetColumns(
  target: AttachmentTarget,
): AttachmentTargetColumns {
  return {
    admissionInterviewId:
      target.kind === "admissionInterview" ? target.id : null,
    physicalEvaluationId:
      target.kind === "physicalEvaluation" ? target.id : null,
  };
}

export function toAttachmentTarget(
  columns: AttachmentTargetColumns,
): AttachmentTarget | null {
  if (columns.admissionInterviewId) {
    return { kind: "admissionInterview", id: columns.admissionInterviewId };
  }
  if (columns.physicalEvaluationId) {
    return { kind: "physicalEvaluation", id: columns.physicalEvaluationId };
  }
  return null;
}

const ATTACHMENTS_PATH = "/adjuntos";

export function buildAttachmentPath(attachmentId: string): string {
  return `${ATTACHMENTS_PATH}/${attachmentId}`;
}

export const attachmentUploadIdSchema = z.uuid();
