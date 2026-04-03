export type UploadStatus =
  | "pending"
  | "hashing"
  | "checking"
  | "uploading"
  | "confirming"
  | "done"
  | "error"
  | "skipped";

export interface DuplicateInfo {
  document_id: string;
  filename: string;
}

export interface UploadFile {
  id: string;
  file: File;
  status: UploadStatus;
  progress: number;
  sha256Hash: string | null;
  objectKey: string | null;
  error: string | null;
  duplicate: DuplicateInfo | null;
}
