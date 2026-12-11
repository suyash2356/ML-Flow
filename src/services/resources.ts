import type { ContentStatus } from './learning';
import { requireSupabase } from './supabase';

export interface LearningResourceRow {
  id: string;
  track_id: string;
  concept_id: string | null;
  title: string;
  slug: string;
  short_description: string | null;
  detailed_description: string | null;
  resource_type: string;
  category: string | null;
  tags: string[];
  difficulty: string | null;
  authors: string | null;
  publisher: string | null;
  publication_date: string | null;
  language: string | null;
  doi: string | null;
  arxiv_id: string | null;
  isbn: string | null;
  edition: string | null;
  version: string | null;
  license: string | null;
  external_url: string | null;
  storage_bucket: string | null;
  storage_path: string | null;
  thumbnail_url: string | null;
  estimated_reading_time: number | null;
  page_count: number | null;
  is_featured: boolean;
  display_order: number;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
}

export interface ResourceRatingRow {
  id: string;
  resource_id: string;
  user_id: string;
  rating: number;
  review: string | null;
  is_approved: boolean;
  created_at: string;
  updated_at: string;
}

const RESOURCE_BUCKET = 'learning-resources';

export async function listPublishedResources(
  trackId: string,
  conceptId?: string,
): Promise<LearningResourceRow[]> {
  const client = requireSupabase();
  let req = client
    .from('learning_resources')
    .select('*')
    .eq('track_id', trackId)
    .eq('status', 'published')
    .order('is_featured', { ascending: false })
    .order('display_order', { ascending: true });

  if (conceptId) {
    req = req.eq('concept_id', conceptId);
  }

  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as LearningResourceRow[];
}

export async function adminListResources(trackId?: string): Promise<LearningResourceRow[]> {
  const client = requireSupabase();
  let req = client
    .from('learning_resources')
    .select('*')
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (trackId) req = req.eq('track_id', trackId);
  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as LearningResourceRow[];
}

export async function adminSaveResource(
  input: Partial<LearningResourceRow> & { track_id: string; title: string; slug: string },
): Promise<LearningResourceRow> {
  const client = requireSupabase();
  const payload = {
    track_id: input.track_id,
    concept_id: input.concept_id ?? null,
    title: input.title.trim(),
    slug: input.slug.trim(),
    short_description: input.short_description ?? null,
    detailed_description: input.detailed_description ?? null,
    resource_type: input.resource_type ?? 'article',
    category: input.category ?? null,
    tags: input.tags ?? [],
    difficulty: input.difficulty ?? 'Beginner',
    authors: input.authors ?? null,
    publisher: input.publisher ?? null,
    publication_date: input.publication_date || null,
    language: input.language ?? 'English',
    doi: input.doi ?? null,
    arxiv_id: input.arxiv_id ?? null,
    isbn: input.isbn ?? null,
    edition: input.edition ?? null,
    version: input.version ?? null,
    license: input.license ?? null,
    external_url: input.external_url ?? null,
    storage_bucket: input.storage_bucket ?? null,
    storage_path: input.storage_path ?? null,
    thumbnail_url: input.thumbnail_url ?? null,
    estimated_reading_time: input.estimated_reading_time ?? null,
    page_count: input.page_count ?? null,
    is_featured: Boolean(input.is_featured),
    display_order: input.display_order ?? 0,
    status: input.status ?? 'draft',
    updated_at: new Date().toISOString(),
  };

  if (input.id) {
    const { data, error } = await client
      .from('learning_resources')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as LearningResourceRow;
  }

  const { data, error } = await client
    .from('learning_resources')
    .insert(payload)
    .select('*')
    .single();
  if (error) throw error;
  return data as LearningResourceRow;
}

export async function adminDeleteResource(resource: LearningResourceRow): Promise<void> {
  const client = requireSupabase();
  if (resource.storage_path) {
    await client.storage.from(resource.storage_bucket || RESOURCE_BUCKET).remove([resource.storage_path]);
  }
  const { error } = await client.from('learning_resources').delete().eq('id', resource.id);
  if (error) throw error;
}

export async function uploadResourceFile(
  resourceId: string,
  file: File,
): Promise<{ bucket: string; path: string }> {
  const client = requireSupabase();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${resourceId}/${safeName}`;

  const { error } = await client.storage.from(RESOURCE_BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type || 'application/octet-stream',
  });
  if (error) throw error;

  return { bucket: RESOURCE_BUCKET, path };
}

export async function getResourceSignedUrl(
  storagePath: string,
  bucket = RESOURCE_BUCKET,
): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.storage.from(bucket).createSignedUrl(storagePath, 300);
  if (error) throw error;
  return data.signedUrl;
}

export async function recordResourceView(resourceId: string): Promise<void> {
  const client = requireSupabase();
  await client.rpc('record_learning_resource_view', { p_resource_id: resourceId });
}

export async function listResourceRatings(resourceId: string): Promise<ResourceRatingRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('learning_resource_ratings')
    .select('*')
    .eq('resource_id', resourceId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as ResourceRatingRow[];
}

export async function upsertResourceRating(
  resourceId: string,
  userId: string,
  rating: number,
  review: string | null,
): Promise<ResourceRatingRow> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('learning_resource_ratings')
    .upsert(
      {
        resource_id: resourceId,
        user_id: userId,
        rating,
        review: review?.trim() || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'resource_id,user_id' },
    )
    .select('*')
    .single();
  if (error) throw error;
  return data as ResourceRatingRow;
}
