import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../components/Auth/AuthContext';
import { Modal } from '../../components/Modal';
import { EmptyState } from '../../components/StateComponents';
import { formatBytes, parseDatasetFile, type ParsedDatasetResult } from '../../services/datasetParser';
import {
  searchHuggingFaceDatasets,
  searchKaggleDatasets,
  type HuggingFaceDatasetResult,
  type KaggleDatasetResult,
} from '../../services/datasetProviders';
import {
  attachDatasetToProject,
  createDatasetRecord,
  listDatasetProjectIds,
  listUserDatasets,
  removeDatasetFromProject,
  softDeleteDataset,
  type DatasetRecord,
} from '../../services/datasets';
import { BROWSER_DATASET_MAX_BYTES, browserDatasetStorage } from '../../services/datasetStorage';
import type { DatasetItem, NavigationPage, Project } from '../../types';
import './DatasetsPage.css';

interface DatasetsPageProps {
  projects?: Project[];
  onStartProjectFromDataset: (dataset: DatasetItem, type?: 'EDA' | 'ML' | 'DL') => void;
  onNavigate: (page: NavigationPage) => void;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object') {
    const e = err as { message?: string; details?: string; hint?: string };
    const parts = [e.message, e.details, e.hint].filter(Boolean);
    if (parts.length > 0) return parts.join(' — ');
  }
  return fallback;
}

export function DatasetsPage({
  projects = [],
  onStartProjectFromDataset,
}: DatasetsPageProps) {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search, Filter, Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | 'csv' | 'json' | 'xlsx'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'size' | 'rows'>('newest');

  // Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importName, setImportName] = useState('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [largeFileNotice, setLargeFileNotice] = useState<string | null>(null);

  // Preview Modal
  const [previewDataset, setPreviewDataset] = useState<DatasetRecord | null>(null);
  const [previewParsed, setPreviewParsed] = useState<ParsedDatasetResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');

  // Add to Project Modal
  const [projectModalDataset, setProjectModalDataset] = useState<DatasetRecord | null>(null);
  const [linkedProjectIds, setLinkedProjectIds] = useState<string[]>([]);
  const [projectLinkBusy, setProjectLinkBusy] = useState(false);

  // Delete Confirmation Modal
  const [deletingDataset, setDeletingDataset] = useState<DatasetRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Provider Exploration (Hugging Face & Kaggle)
  const [providerTab, setProviderTab] = useState<'huggingface' | 'kaggle'>('huggingface');
  const [providerQuery, setProviderQuery] = useState('');
  const [hfResults, setHfResults] = useState<HuggingFaceDatasetResult[]>([]);
  const [kgResults, setKgResults] = useState<KaggleDatasetResult[]>([]);
  const [kgNotice, setKgNotice] = useState<string | null>(null);
  const [kgSearchUrl, setKgSearchUrl] = useState('https://www.kaggle.com/datasets');
  const [providerLoading, setProviderLoading] = useState(false);
  const [providerError, setProviderError] = useState('');

  const loadDatasets = useCallback(async () => {
    if (!userId) return;
    await Promise.resolve();
    setLoading(true);
    setError('');
    try {
      const list = await listUserDatasets(userId);
      setDatasets(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load datasets.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      await loadDatasets();
    });
    return () => {
      active = false;
    };
  }, [userId, loadDatasets]);

  const runProviderSearch = useCallback(
    async (tab: 'huggingface' | 'kaggle', q: string) => {
      await Promise.resolve();
      setProviderLoading(true);
      setProviderError('');
      try {
        if (tab === 'huggingface') {
          const res = await searchHuggingFaceDatasets(q, 9);
          setHfResults(res);
        } else {
          const res = await searchKaggleDatasets(q);
          setKgResults(res.results);
          setKgNotice(res.authNotice);
          setKgSearchUrl(res.searchUrl);
        }
      } catch (err) {
        setProviderError(err instanceof Error ? err.message : 'Failed to search datasets.');
      } finally {
        setProviderLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      await runProviderSearch('huggingface', '');
    });
    return () => {
      active = false;
    };
  }, [runProviderSearch]);

  const filteredDatasets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return datasets
      .filter((d) => {
        const matchesFmt = formatFilter === 'all' || d.file_format.toLowerCase() === formatFilter;
        const matchesQ =
          !q ||
          d.name.toLowerCase().includes(q) ||
          d.original_filename.toLowerCase().includes(q);
        return matchesFmt && matchesQ;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'size') return (b.file_size_bytes || 0) - (a.file_size_bytes || 0);
        if (sortBy === 'rows') return (b.row_count || 0) - (a.row_count || 0);
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      });
  }, [datasets, searchQuery, formatFilter, sortBy]);

  const handleFileSelected = (file: File | null) => {
    setImportFile(file);
    setImportError('');
    setLargeFileNotice(null);
    if (!file) return;
    if (!importName.trim()) {
      setImportName(file.name.replace(/\.[^/.]+$/, ''));
    }
    if (file.size >= BROWSER_DATASET_MAX_BYTES) {
      setLargeFileNotice(
        `"${file.name}" is ${formatBytes(file.size)} (50 MB or larger). Local Agent mode (coming soon) is required for files of this size.`,
      );
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile || !userId || importing) return;
    if (!browserDatasetStorage.isAvailable()) {
      setImportError('IndexedDB is not available in this browser.');
      return;
    }

    setImporting(true);
    setImportError('');
    try {
      const parsed = await parseDatasetFile(importFile);
      const duplicate = datasets.find((d) => d.metadata?.fingerprint === parsed.fingerprint);
      if (duplicate) {
        throw new Error(`This file appears to be already imported as "${duplicate.name}".`);
      }

      const datasetId = crypto.randomUUID();
      await browserDatasetStorage.saveFile(datasetId, importFile);

      try {
        const created = await createDatasetRecord(userId, {
          id: datasetId,
          name: importName.trim() || importFile.name,
          original_filename: importFile.name,
          file_format: parsed.format,
          file_size_bytes: importFile.size,
          row_count: parsed.rowCount,
          column_count: parsed.columnCount,
          source: 'upload',
          metadata: {
            storage_mode: 'browser',
            local_provider: 'indexeddb',
            local_file_key: datasetId,
            column_metadata: parsed.columns,
            fingerprint: parsed.fingerprint,
            metadata_version: 1,
          },
        });
        setDatasets((prev) => [created, ...prev]);
        setShowImportModal(false);
        setImportFile(null);
        setImportName('');
      } catch (dbErr) {
        await browserDatasetStorage.deleteFile(datasetId).catch(() => {});
        throw dbErr;
      }
    } catch (err) {
      setImportError(getErrorMessage(err, 'Failed to import dataset.'));
    } finally {
      setImporting(false);
    }
  };

  const handleOpenPreview = async (ds: DatasetRecord) => {
    setPreviewDataset(ds);
    setPreviewParsed(null);
    setPreviewError('');
    setPreviewLoading(true);
    try {
      const key = ds.metadata?.local_file_key || ds.id;
      const blob = await browserDatasetStorage.getFile(key);
      if (!blob) {
        setPreviewError(
          'Local file not found in this browser (IndexedDB). Re-import the file on this device to preview its rows.',
        );
        return;
      }
      const file = new File([blob], ds.original_filename, { type: blob.type });
      const parsed = await parseDatasetFile(file);
      setPreviewParsed(parsed);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Unable to preview dataset.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleOpenProjectModal = async (ds: DatasetRecord) => {
    setProjectModalDataset(ds);
    if (!userId) return;
    try {
      const ids = await listDatasetProjectIds(ds.id, userId);
      setLinkedProjectIds(ids);
    } catch {
      setLinkedProjectIds([]);
    }
  };

  const handleToggleProjectLink = async (projectId: string) => {
    if (!projectModalDataset || !userId || projectLinkBusy) return;
    setProjectLinkBusy(true);
    try {
      const isLinked = linkedProjectIds.includes(projectId);
      if (isLinked) {
        await removeDatasetFromProject(projectId, projectModalDataset.id, userId);
        setLinkedProjectIds((prev) => prev.filter((id) => id !== projectId));
      } else {
        await attachDatasetToProject(projectId, projectModalDataset.id, userId);
        setLinkedProjectIds((prev) => [...prev, projectId]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update project association.');
    } finally {
      setProjectLinkBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDataset || !userId || deleting) return;
    setDeleting(true);
    try {
      await softDeleteDataset(userId, deletingDataset);
      setDatasets((prev) => prev.filter((d) => d.id !== deletingDataset.id));
      setDeletingDataset(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete dataset.');
    } finally {
      setDeleting(false);
    }
  };

  const toDatasetItem = (ds: DatasetRecord): DatasetItem => ({
    id: ds.id,
    name: ds.name,
    rows: ds.row_count,
    columns: ds.column_count,
    size: formatBytes(ds.file_size_bytes),
    uploadedAt: ds.created_at.split('T')[0],
    source: 'Upload',
    format: ds.file_format.toUpperCase() as DatasetItem['format'],
  });

  return (
    <div className="datasets-page">
      {/* Header & Main Import Action */}
      <div className="datasets-header">
        <div>
          <h1 className="datasets-title">Datasets & Data Hub</h1>
          <p className="datasets-subtitle">
            Import local CSV, JSON, or XLSX files (&lt; 50 MB stored in browser IndexedDB) or explore Hugging Face &amp; Kaggle.
          </p>
        </div>
        <button
          className="datasets-import-btn"
          onClick={() => {
            setImportError('');
            setLargeFileNotice(null);
            setImportFile(null);
            setImportName('');
            setShowImportModal(true);
          }}
        >
          📁 Import New Dataset
        </button>
      </div>

      {error && (
        <div className="datasets-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>✕</button>
        </div>
      )}

      {/* Search, Filter & Sort Controls */}
      <div className="datasets-toolbar">
        <input
          type="text"
          className="datasets-search-input"
          placeholder="Search your datasets..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <div className="datasets-toolbar-filters">
          <select
            className="datasets-select"
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as typeof formatFilter)}
          >
            <option value="all">All Formats</option>
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
            <option value="xlsx">XLSX</option>
          </select>
          <select
            className="datasets-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          >
            <option value="newest">Newest First</option>
            <option value="name">Name (A–Z)</option>
            <option value="size">Largest Size</option>
            <option value="rows">Most Rows</option>
          </select>
        </div>
      </div>

      {/* Section 1: Imported Datasets */}
      <section className="datasets-section">
        <h2 className="datasets-section-title">Your Datasets ({filteredDatasets.length})</h2>
        {loading ? (
          <p className="datasets-empty-msg">Loading your datasets...</p>
        ) : filteredDatasets.length === 0 ? (
          <EmptyState
            title="No datasets found"
            description="Import a CSV, JSON, or XLSX file (< 50 MB) to store it locally and attach it to your ML pipelines."
            action={
              <button className="datasets-import-btn" onClick={() => setShowImportModal(true)}>
                📁 Import Dataset
              </button>
            }
          />
        ) : (
          <div className="datasets-grid">
            {filteredDatasets.map((ds) => (
              <div key={ds.id} className="dataset-card">
                <div className="dataset-card__top">
                  <span className="dataset-card__icon">📄</span>
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <span className="dataset-card__source">{ds.file_format.toUpperCase()}</span>
                    <span
                      className={`dataset-availability ${
                        ds.localAvailable ? 'available' : 'missing'
                      }`}
                    >
                      {ds.localAvailable ? 'Local Ready' : 'Missing Local File'}
                    </span>
                  </div>
                </div>

                <h3 className="dataset-card__name">{ds.name}</h3>

                <div className="dataset-card__stats">
                  <div className="stat-pill">
                    <span className="stat-label">Rows</span>
                    <span className="stat-val">{ds.row_count.toLocaleString()}</span>
                  </div>
                  <div className="stat-pill">
                    <span className="stat-label">Cols</span>
                    <span className="stat-val">{ds.column_count}</span>
                  </div>
                  <div className="stat-pill">
                    <span className="stat-label">Size</span>
                    <span className="stat-val">{formatBytes(ds.file_size_bytes)}</span>
                  </div>
                </div>

                <div className="dataset-card__footer">
                  <div className="dataset-card__actions">
                    <button
                      type="button"
                      className="start-from-ds-btn"
                      onClick={() => void handleOpenPreview(ds)}
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      className="start-from-ds-btn"
                      onClick={() => void handleOpenProjectModal(ds)}
                    >
                      + Project
                    </button>
                    <button
                      type="button"
                      className="start-from-ds-btn"
                      onClick={() => onStartProjectFromDataset(toDatasetItem(ds), 'ML')}
                    >
                      Start Flow →
                    </button>
                    <button
                      type="button"
                      className="start-from-ds-btn danger"
                      onClick={() => setDeletingDataset(ds)}
                      title="Delete dataset"
                    >
                      🗑
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Hugging Face & Kaggle Exploration */}
      <section className="datasets-section">
        <div className="datasets-section-header">
          <h2 className="datasets-section-title">Explore Public Datasets</h2>
          <div className="provider-tabs">
            <button
              type="button"
              className={`provider-tab ${providerTab === 'huggingface' ? 'active' : ''}`}
              onClick={() => {
                setProviderTab('huggingface');
                void runProviderSearch('huggingface', providerQuery);
              }}
            >
              🤗 Hugging Face
            </button>
            <button
              type="button"
              className={`provider-tab ${providerTab === 'kaggle' ? 'active' : ''}`}
              onClick={() => {
                setProviderTab('kaggle');
                void runProviderSearch('kaggle', providerQuery);
              }}
            >
              Kaggle
            </button>
          </div>
        </div>

        <form
          className="provider-search-bar"
          onSubmit={(e) => {
            e.preventDefault();
            void runProviderSearch(providerTab, providerQuery);
          }}
        >
          <input
            type="text"
            className="datasets-search-input"
            placeholder={`Search ${providerTab === 'huggingface' ? 'Hugging Face' : 'Kaggle'} datasets...`}
            value={providerQuery}
            onChange={(e) => setProviderQuery(e.target.value)}
          />
          <button type="submit" className="datasets-import-btn" disabled={providerLoading}>
            {providerLoading ? 'Searching...' : 'Search'}
          </button>
        </form>

        {providerError && <p className="datasets-error-banner">{providerError}</p>}

        {providerTab === 'huggingface' ? (
          <div className="kaggle-grid">
            {hfResults.map((hf) => (
              <div key={hf.id} className="kaggle-card">
                <div className="kaggle-card__header">
                  <span className="kaggle-logo">🤗</span>
                  <span className="kaggle-usability">
                    {hf.gated ? '🔒 Gated' : `${hf.downloads.toLocaleString()} downloads`}
                  </span>
                </div>
                <h4 className="kaggle-card__title">{hf.id}</h4>
                {hf.description && <p className="provider-desc">{hf.description}</p>}
                <div className="kaggle-card__tags">
                  {hf.tags.map((t) => (
                    <span key={t} className="kaggle-tag">#{t}</span>
                  ))}
                </div>
                <a
                  href={hf.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="provider-link-btn"
                >
                  Open on Hugging Face →
                </a>
              </div>
            ))}
          </div>
        ) : (
          <div className="kaggle-notice-box">
            {kgNotice && <p>{kgNotice}</p>}
            <a
              href={kgSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="datasets-import-btn"
              style={{ display: 'inline-block', textDecoration: 'none' }}
            >
              Browse &amp; Download on Kaggle →
            </a>
            {kgResults.length > 0 && (
              <div className="kaggle-grid" style={{ marginTop: '1rem' }}>
                {kgResults.map((kg) => (
                  <div key={kg.ref} className="kaggle-card">
                    <h4 className="kaggle-card__title">{kg.title}</h4>
                    <a href={kg.url} target="_blank" rel="noopener noreferrer" className="provider-link-btn">
                      Open on Kaggle →
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Import Dataset Modal */}
      <Modal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        title="Import Local Dataset"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setShowImportModal(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!importFile || Boolean(largeFileNotice) || importing}
              onClick={(e) => void handleImportSubmit(e)}
            >
              {importing ? 'Importing...' : 'Import Dataset'}
            </button>
          </>
        }
      >
        <form onSubmit={(e) => void handleImportSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-group">
            <label htmlFor="dsFile">Select File (CSV, JSON, XLSX — under 50 MB)</label>
            <input
              id="dsFile"
              type="file"
              accept=".csv,.json,.xlsx,.xls"
              className="form-input"
              onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="dsName">Dataset Name</label>
            <input
              id="dsName"
              type="text"
              className="form-input"
              placeholder="e.g. Customer Churn Data"
              value={importName}
              onChange={(e) => setImportName(e.target.value)}
            />
          </div>
          {largeFileNotice && (
            <div className="datasets-error-banner" style={{ background: 'rgba(232,168,92,0.14)', borderColor: 'rgba(232,168,92,0.4)', color: '#f3c68f' }}>
              <span>{largeFileNotice}</span>
            </div>
          )}
          {importError && <p className="datasets-error-banner">{importError}</p>}
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        isOpen={Boolean(previewDataset)}
        onClose={() => setPreviewDataset(null)}
        title={previewDataset ? `Preview: ${previewDataset.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p className="datasets-empty-msg">Reading local file...</p>
        ) : previewError ? (
          <p className="datasets-error-banner">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} className="kaggle-tag">
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div className="preview-table-wrap">
              <table className="preview-table">
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name}>{c.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name}>{String(row[c.name] ?? '')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Add to Project Modal */}
      <Modal
        isOpen={Boolean(projectModalDataset)}
        onClose={() => setProjectModalDataset(null)}
        title={`Link "${projectModalDataset?.name}" to Projects`}
      >
        {projects.length === 0 ? (
          <p className="datasets-empty-msg">You have no projects yet. Create a project first.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {projects.map((p) => {
              const linked = linkedProjectIds.includes(p.id);
              return (
                <div key={p.id} className="project-link-row">
                  <div>
                    <strong>{p.name}</strong>
                    <small style={{ display: 'block', color: 'var(--color-text-tertiary)' }}>{p.type}</small>
                  </div>
                  <button
                    type="button"
                    disabled={projectLinkBusy}
                    className={linked ? 'btn-secondary' : 'btn-primary'}
                    onClick={() => void handleToggleProjectLink(p.id)}
                  >
                    {linked ? '✓ Linked (Remove)' : '+ Add to Project'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingDataset)}
        onClose={() => setDeletingDataset(null)}
        title="Delete Dataset"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setDeletingDataset(null)}>Cancel</button>
            <button
              className="btn-danger"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? 'Deleting...' : 'Delete Dataset'}
            </button>
          </>
        }
      >
        <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>
          Are you sure you want to delete <strong>{deletingDataset?.name}</strong>? This removes the metadata from Supabase and clears the local file from IndexedDB.
        </p>
      </Modal>
    </div>
  );
}
