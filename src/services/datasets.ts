import type { ColumnMetadata, SupportedDatasetFormat } from './datasetParser';
import { browserDatasetStorage } from './datasetStorage';
import { requireSupabase } from './supabase';

export interface DatasetMetadataJson {
  storage_mode: 'browser' | 'local_agent';
  local_provider: 'indexeddb' | 'local_agent';
  local_file_key: string;
  column_metadata: ColumnMetadata[];
  fingerprint: string;
  metadata_version: number;
}

export interface DatasetRecord {
  id: string;
  owner_id: string;
  name: string;
  original_filename: string;
  file_format: SupportedDatasetFormat | string;
  storage_path: string;
  file_size_bytes: number;
  row_count: number;
  column_count: number;
  source: string;
  processing_status: string;
  metadata: DatasetMetadataJson;
  created_at: string;
  updated_at: string;
  localAvailable?: boolean;
}

export interface CreateDatasetInput {
  id: string;
  name: string;
  original_filename: string;
  file_format: SupportedDatasetFormat;
  file_size_bytes: number;
  row_count: number;
  column_count: number;
  source?: 'upload' | 'kaggle' | 'huggingface';
  metadata: DatasetMetadataJson;
}

const DATASET_SELECT =
  'id, owner_id, name, original_filename, file_format, storage_path, file_size_bytes, row_count, column_count, source, processing_status, metadata, created_at, updated_at';

export async function listUserDatasets(ownerId: string): Promise<DatasetRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('datasets')
    .select(DATASET_SELECT)
    .eq('owner_id', ownerId)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false });

  if (error) throw error;
  const rows = (data ?? []) as DatasetRecord[];

  // Check local IndexedDB availability for each dataset
  return Promise.all(
    rows.map(async (row) => {
      const key = row.metadata?.local_file_key || row.id;
      const localAvailable = await browserDatasetStorage.hasFile(key);
      return { ...row, localAvailable };
    }),
  );
}

export async function createDatasetRecord(
  ownerId: string,
  input: CreateDatasetInput,
): Promise<DatasetRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('datasets')
    .insert({
      id: input.id,
      owner_id: ownerId,
      name: input.name,
      original_filename: input.original_filename,
      file_format: input.file_format,
      storage_path: `${ownerId}/datasets/${input.id}`,
      file_size_bytes: input.file_size_bytes,
      row_count: input.row_count,
      column_count: input.column_count,
      source: input.source ?? 'upload',
      processing_status: 'ready',
      metadata: input.metadata,
    })
    .select(DATASET_SELECT)
    .single();

  if (error) throw error;
  return { ...(data as DatasetRecord), localAvailable: true };
}

export async function softDeleteDataset(ownerId: string, dataset: DatasetRecord): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('datasets')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', dataset.id)
    .eq('owner_id', ownerId);

  if (error) throw error;

  const key = dataset.metadata?.local_file_key || dataset.id;
  await browserDatasetStorage.deleteFile(key).catch(() => {});
}

// ─────── Project <-> Dataset Associations (project_datasets) ───────

export async function listProjectDatasets(
  projectId: string,
  ownerId: string,
): Promise<DatasetRecord[]> {
  const client = requireSupabase();
  const { data: links, error: linkErr } = await client
    .from('project_datasets')
    .select('dataset_id')
    .eq('project_id', projectId)
    .eq('owner_id', ownerId);

  if (linkErr) throw linkErr;
  const ids = (links ?? []).map((r: { dataset_id: string }) => r.dataset_id);
  if (ids.length === 0) return [];

  const { data, error } = await client
    .from('datasets')
    .select(DATASET_SELECT)
    .in('id', ids)
    .eq('owner_id', ownerId)
    .is('deleted_at', null);

  if (error) throw error;
  const rows = (data ?? []) as DatasetRecord[];

  return Promise.all(
    rows.map(async (row) => {
      const key = row.metadata?.local_file_key || row.id;
      const localAvailable = await browserDatasetStorage.hasFile(key);
      return { ...row, localAvailable };
    }),
  );
}

export async function listDatasetProjectIds(
  datasetId: string,
  ownerId: string,
): Promise<string[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('project_datasets')
    .select('project_id')
    .eq('dataset_id', datasetId)
    .eq('owner_id', ownerId);

  if (error) throw error;
  return (data ?? []).map((r: { project_id: string }) => r.project_id);
}

export async function attachDatasetToProject(
  projectId: string,
  datasetId: string,
  ownerId: string,
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('project_datasets')
    .upsert(
      { project_id: projectId, dataset_id: datasetId, owner_id: ownerId },
      { onConflict: 'project_id,dataset_id', ignoreDuplicates: true },
    );

  if (error) throw error;
}

export async function removeDatasetFromProject(
  projectId: string,
  datasetId: string,
  ownerId: string,
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('project_datasets')
    .delete()
    .eq('project_id', projectId)
    .eq('dataset_id', datasetId)
    .eq('owner_id', ownerId);

  if (error) throw error;
}
