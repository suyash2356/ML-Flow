export interface HuggingFaceDatasetResult {
  id: string;
  author: string;
  description: string;
  tags: string[];
  downloads: number;
  likes: number;
  gated: boolean;
  url: string;
}

export interface KaggleDatasetResult {
  ref: string;
  title: string;
  subtitle: string;
  totalBytes?: number;
  downloadCount?: number;
  usabilityRating?: number;
  tags: string[];
  url: string;
}

interface RawHfDataset {
  id: string;
  author?: string;
  description?: string;
  tags?: string[];
  downloads?: number;
  likes?: number;
  gated?: boolean | string;
}

export async function searchHuggingFaceDatasets(
  query: string,
  limit = 12,
): Promise<HuggingFaceDatasetResult[]> {
  const q = query.trim();
  const params = new URLSearchParams({
    limit: String(limit),
    sort: 'downloads',
    direction: '-1',
  });
  if (q) {
    params.set('search', q);
  }

  const res = await fetch(`https://huggingface.co/api/datasets?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Hugging Face API returned ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as RawHfDataset[];
  return data.map((item) => ({
    id: item.id,
    author: item.author || item.id.split('/')[0] || 'huggingface',
    description: (item.description || '').slice(0, 180),
    tags: (item.tags ?? []).slice(0, 4),
    downloads: item.downloads ?? 0,
    likes: item.likes ?? 0,
    gated: Boolean(item.gated),
    url: `https://huggingface.co/datasets/${item.id}`,
  }));
}

export async function fetchHuggingFaceDatasetFiles(
  datasetId: string,
): Promise<Array<{ path: string; size: number; url: string }>> {
  const res = await fetch(`https://huggingface.co/api/datasets/${datasetId}/tree/main`);
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error('This dataset is gated or requires authentication on Hugging Face.');
    }
    throw new Error(`Unable to list files (${res.status}).`);
  }
  const rows = (await res.json()) as Array<{ type: string; path: string; size?: number }>;
  return rows
    .filter(
      (r) =>
        r.type === 'file' &&
        (r.path.endsWith('.csv') || r.path.endsWith('.json') || r.path.endsWith('.xlsx')),
    )
    .map((r) => ({
      path: r.path,
      size: r.size ?? 0,
      url: `https://huggingface.co/datasets/${datasetId}/resolve/main/${r.path}`,
    }));
}

export async function searchKaggleDatasets(query: string): Promise<{
  results: KaggleDatasetResult[];
  authNotice: string | null;
  searchUrl: string;
}> {
  const q = query.trim();
  const searchUrl = q
    ? `https://www.kaggle.com/datasets?search=${encodeURIComponent(q)}`
    : 'https://www.kaggle.com/datasets';

  try {
    const params = new URLSearchParams();
    if (q) params.set('search', q);
    const res = await fetch(`https://www.kaggle.com/api/v1/datasets/list?${params.toString()}`);
    if (!res.ok) {
      return {
        results: [],
        authNotice:
          'Kaggle API requires authentication for direct browser queries. Use the official Kaggle link below to browse and download datasets, then import them locally.',
        searchUrl,
      };
    }
    const data = (await res.json()) as Array<{
      ref: string;
      title: string;
      subtitle?: string;
      totalBytes?: number;
      downloadCount?: number;
      usabilityRating?: number;
      tags?: Array<{ name: string }>;
    }>;
    return {
      results: data.slice(0, 12).map((d) => ({
        ref: d.ref,
        title: d.title,
        subtitle: d.subtitle || '',
        totalBytes: d.totalBytes,
        downloadCount: d.downloadCount,
        usabilityRating: d.usabilityRating,
        tags: (d.tags ?? []).slice(0, 4).map((t) => t.name),
        url: `https://www.kaggle.com/datasets/${d.ref}`,
      })),
      authNotice: null,
      searchUrl,
    };
  } catch {
    return {
      results: [],
      authNotice:
        'Direct browser requests to Kaggle are blocked by CORS/authentication. Open Kaggle directly, download your CSV/JSON/XLSX file, and import it into ML Flow.',
      searchUrl,
    };
  }
}
