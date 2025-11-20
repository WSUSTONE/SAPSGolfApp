import { FileObject } from '@supabase/storage-js';
import type { SupabaseClient } from '@supabase/supabase-js';

export type DocumentType = 'code_of_conduct' | 'rules' | 'bylaws';

export const DOCUMENTS_BUCKET = 'documents';

export interface DocumentMetadata {
  id: string;
  storagePath: string;
  docType: DocumentType;
  version: string;
  title: string;
  uploadedAt: Date | null;
}

export interface MeetingMinutesEntry {
  path: string;
  meetingDate: string | null;
  title: string;
  uploadedAt: Date | null;
  size: number | null;
  file: FileObject;
}

export const formatBytes = (bytes?: number | null) => {
  if (!bytes && bytes !== 0) return '—';
  const units = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  if (bytes === 0) return '0 Bytes';
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, index);
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[index]}`;
};

export const formatDate = (value: Date | null, options?: Intl.DateTimeFormatOptions) => {
  if (!value) return 'Unknown';
  return value.toLocaleString(undefined, options);
};


export const deserializeDocumentMetadata = (row: any): DocumentMetadata => {
  return {
    id: row?.id,
    storagePath: row?.storage_path,
    docType: row?.doc_type,
    version: row?.version,
    title: row?.title,
    uploadedAt: row?.uploaded_at ? new Date(row.uploaded_at) : null,
  } as DocumentMetadata;
};

export const parseMeetingMinutesFile = (file: FileObject): MeetingMinutesEntry => {
  const [dateSegment, titlePart, ...rest] = file.name.split('__');
  const titleWithExt = rest.length ? rest.join('__') : titlePart;
  const dotIndex = titleWithExt?.lastIndexOf('.') ?? -1;
  const title = titleWithExt ? (dotIndex > 0 ? titleWithExt.slice(0, dotIndex) : titleWithExt) : 'Meeting Minutes';
  const updatedAt = file.updated_at ? new Date(file.updated_at) : null;
  const createdAt = file.created_at ? new Date(file.created_at) : null;
  const uploadedAt = updatedAt ?? createdAt;

  return {
    path: file.name,
    meetingDate: dateSegment && /\d{4}-\d{2}-\d{2}/.test(dateSegment) ? dateSegment : null,
    title: title?.replace(/-/g, ' ') || 'Meeting Minutes',
    uploadedAt,
    size: file.metadata?.size ?? null,
    file,
  };
};

export const sortMeetingMinutesEntries = (entries: MeetingMinutesEntry[]) => {
  return [...entries].sort((a, b) => {
    if (a.meetingDate && b.meetingDate) {
      return b.meetingDate.localeCompare(a.meetingDate);
    }

    if (a.uploadedAt && b.uploadedAt) {
      return b.uploadedAt.getTime() - a.uploadedAt.getTime();
    }

    return b.path.localeCompare(a.path);
  });
};

export const fetchLatestDocumentMetadata = async (
  supabase: SupabaseClient,
  docType: DocumentType
): Promise<DocumentMetadata | null> => {
  const { data, error } = await supabase.rpc('get_latest_document', { p_doc_type: docType });

  if (error) {
    throw error;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return null;
  }

  return deserializeDocumentMetadata(row);
};

export const fetchAllDocumentMetadata = async (supabase: SupabaseClient) => {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .order('uploaded_at', { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map(deserializeDocumentMetadata);
};
