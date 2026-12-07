import { useEffect, useState } from 'react';
import type { NavigationPage, Project } from '../../types';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { EmptyState } from '../../components/StateComponents';
import { Modal } from '../../components/Modal';
import { useAuth } from '../../components/Auth/AuthContext';
import { formatBytes, parseDatasetFile, type ParsedDatasetResult } from '../../services/datasetParser';
import {
  attachDatasetToProject,
  listProjectDatasets,
  listUserDatasets,
  removeDatasetFromProject,
  type DatasetRecord,
} from '../../services/datasets';
import { browserDatasetStorage } from '../../services/datasetStorage';
import type { ProjectUpdateInput } from '../../services/projects';
import './ProjectDetail.css';

interface ProjectDetailProps {
  project: Project;
  onNavigate: (id: NavigationPage) => void;
  onOpenWorkspace: (project: Project) => void;
  onBack: () => void;
  onUpdateProject?: (projectId: string, updates: ProjectUpdateInput) => Promise<Project>;
  onDeleteProject?: (projectId: string) => Promise<void>;
}

export function ProjectDetail({
  project,
  onNavigate,
  onOpenWorkspace,
  onBack,
  onUpdateProject,
  onDeleteProject,
}: ProjectDetailProps) {
  const [activeTab, setActiveTab] = useState<
    'Overview' | 'README' | 'Datasets' | 'EDA' | 'ML' | 'DL' | 'Runs'
  >('Overview');

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState<{
    name: string;
    description: string;
    type: Project['type'];
    status: Project['status'];
  }>({
    name: project.name,
    description: project.description,
    type: project.type,
    status: project.status,
  });

  // README state
  const [isEditingReadme, setIsEditingReadme] = useState(false);
  const [readmeDraft, setReadmeDraft] = useState(project.readme || '');
  const [readmeError, setReadmeError] = useState('');
  const [readmeSaving, setReadmeSaving] = useState(false);

  // Datasets tab state
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const [projectDatasets, setProjectDatasets] = useState<DatasetRecord[]>([]);
  const [allDatasets, setAllDatasets] = useState<DatasetRecord[]>([]);
  const [datasetsLoading, setDatasetsLoading] = useState(false);
  const [selectedAttachId, setSelectedAttachId] = useState('');
  const [datasetError, setDatasetError] = useState('');
  const [previewDs, setPreviewDs] = useState<DatasetRecord | null>(null);
  const [previewParsed, setPreviewParsed] = useState<ParsedDatasetResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    if (!userId || !project.id) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setDatasetsLoading(true);
      try {
        const [projDs, userDs] = await Promise.all([
          listProjectDatasets(project.id, userId),
          listUserDatasets(userId),
        ]);
        if (!active) return;
        setProjectDatasets(projDs);
        setAllDatasets(userDs);
      } catch (err) {
        if (active) {
          setDatasetError(err instanceof Error ? err.message : 'Unable to load project datasets.');
        }
      } finally {
        if (active) setDatasetsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [project.id, userId]);

  const handleAttachDataset = async () => {
    if (!selectedAttachId || !userId) return;
    setDatasetError('');
    try {
      await attachDatasetToProject(project.id, selectedAttachId, userId);
      const added = allDatasets.find((d) => d.id === selectedAttachId);
      if (added && !projectDatasets.some((d) => d.id === added.id)) {
        setProjectDatasets((prev) => [added, ...prev]);
      }
      setSelectedAttachId('');
    } catch (err) {
      setDatasetError(err instanceof Error ? err.message : 'Unable to attach dataset.');
    }
  };

  const handleDetachDataset = async (datasetId: string) => {
    if (!userId) return;
    setDatasetError('');
    try {
      await removeDatasetFromProject(project.id, datasetId, userId);
      setProjectDatasets((prev) => prev.filter((d) => d.id !== datasetId));
    } catch (err) {
      setDatasetError(err instanceof Error ? err.message : 'Unable to detach dataset.');
    }
  };

  const handlePreviewDataset = async (ds: DatasetRecord) => {
    setPreviewDs(ds);
    setPreviewParsed(null);
    setPreviewError('');
    setPreviewLoading(true);
    try {
      const key = ds.metadata?.local_file_key || ds.id;
      const blob = await browserDatasetStorage.getFile(key);
      if (!blob) {
        setPreviewError('Local file not found in IndexedDB on this browser.');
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

  const openEditModal = () => {
    setEditForm({
      name: project.name,
      description: project.description,
      type: project.type,
      status: project.status,
    });
    setIsEditOpen(true);
  };

  const handleSave = async () => {
    if (!onUpdateProject || !editForm.name.trim() || saving) return;
    setSaving(true);
    try {
      await onUpdateProject(project.id, editForm);
      setIsEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDeleteProject || saving) return;
    if (deleteConfirmText.trim() !== project.name.trim()) return;
    setSaving(true);
    setDeleteError('');
    try {
      await onDeleteProject(project.id);
      setIsDeleteOpen(false);
      setDeleteConfirmText('');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Unable to delete project.';
      setDeleteError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReadme = async () => {
    if (!onUpdateProject || readmeSaving) return;
    setReadmeSaving(true);
    setReadmeError('');
    try {
      await onUpdateProject(project.id, { readme: readmeDraft.trim() || null });
      setIsEditingReadme(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Unable to save README.';
      setReadmeError(msg);
    } finally {
      setReadmeSaving(false);
    }
  };

  const handleDeleteReadme = async () => {
    if (!onUpdateProject || readmeSaving) return;
    setReadmeSaving(true);
    setReadmeError('');
    try {
      await onUpdateProject(project.id, { readme: null });
      setReadmeDraft('');
      setIsEditingReadme(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Unable to delete README.';
      setReadmeError(msg);
    } finally {
      setReadmeSaving(false);
    }
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'Overview':
        return (
          <div className="project-detail__overview">
            <div className="project-detail__stats">
              <StatCard title="Total Nodes" value={project.nodesCount} icon={<span>⚡</span>} />
              <StatCard title="Dataset" value={project.datasetName.split('.')[0]} icon={<span>📊</span>} />
              <StatCard title="Last Modified" value={project.lastModified} icon={<span>🕒</span>} />
              <StatCard title="Status" value={project.status} icon={<span>✓</span>} />
              <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>

            <div className="project-detail__section">
              <h3>Recent Activity</h3>
              <EmptyState
                title="No recent activity"
                description="This project doesn't have any recent runs or modifications."
              />
              <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
            <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
        );
      case 'README':
        return (
          <div className="project-detail__section project-readme">
            <div className="project-readme__header">
              <div>
                <h3>Project README & Notes</h3>
                <p className="project-readme__sub">
                  Document goals, dataset notes, hyperparameters, and experiment findings for this project.
                </p>
                <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
              {onUpdateProject && !isEditingReadme && (
                <div className="project-readme__actions">
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setReadmeDraft(project.readme || '');
                      setReadmeError('');
                      setIsEditingReadme(true);
                    }}
                  >
                    {project.readme ? '✎ Edit README' : '+ Add README'}
                  </button>
                  {project.readme && (
                    <button
                      className="btn-danger"
                      disabled={readmeSaving}
                      onClick={() => void handleDeleteReadme()}
                    >
                      🗑 Delete README
                    </button>
                  )}
                  <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
              )}
              <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>

            {readmeError && (
              <p className="projects-form-error" role="alert">
                {readmeError}
              </p>
            )}

            {isEditingReadme ? (
              <div className="project-readme__editor">
                <textarea
                  className="form-input project-readme__textarea"
                  rows={12}
                  placeholder="# Project Overview&#10;Write your project documentation, experiment notes, or setup instructions..."
                  value={readmeDraft}
                  onChange={(e) => setReadmeDraft(e.target.value)}
                />
                <div className="project-readme__editor-actions">
                  <button
                    className="btn-secondary"
                    onClick={() => setIsEditingReadme(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn-primary"
                    disabled={readmeSaving}
                    onClick={() => void handleSaveReadme()}
                  >
                    {readmeSaving ? 'Saving...' : 'Save README'}
                  </button>
                  <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
                <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
            ) : project.readme ? (
              <div className="project-readme__content">{project.readme}</div>
            ) : (
              <EmptyState
                title="No README yet"
                description="Add documentation, experiment notes, or architecture details for this project."
                action={
                  onUpdateProject ? (
                    <button
                      className="btn-primary"
                      onClick={() => {
                        setReadmeDraft('');
                        setIsEditingReadme(true);
                      }}
                    >
                      + Add README
                    </button>
                  ) : undefined
                }
              />
            )}
            <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
        );
      case 'Datasets': {
        const unattached = allDatasets.filter(
          (d) => !projectDatasets.some((pd) => pd.id === d.id),
        );
        return (
          <div className="project-detail__section" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0 }}>Project Datasets ({projectDatasets.length})</h3>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-tertiary)' }}>
                  Attach datasets from your Data Hub, preview rows, or detach them without deleting the original file.
                </p>
                <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <select
                  className="form-input"
                  style={{ minWidth: '210px' }}
                  value={selectedAttachId}
                  onChange={(e) => setSelectedAttachId(e.target.value)}
                >
                  <option value="">Select dataset to attach...</option>
                  {unattached.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.file_format.toUpperCase()})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!selectedAttachId}
                  onClick={() => void handleAttachDataset()}
                >
                  + Attach
                </button>
                <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
              <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>

            {datasetError && <p className="projects-form-error" role="alert">{datasetError}</p>}

            {datasetsLoading ? (
              <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Loading datasets...</p>
            ) : projectDatasets.length === 0 ? (
              <EmptyState
                title="No datasets attached"
                description="Attach a dataset above or import one in the Datasets & Data Hub page."
                action={
                  <button className="btn-primary" onClick={() => onNavigate('datasets')}>
                    Go to Datasets Hub
                  </button>
                }
              />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                {projectDatasets.map((ds) => (
                  <div
                    key={ds.id}
                    style={{
                      padding: '1rem',
                      background: 'var(--color-bg-primary)',
                      border: '1px solid var(--color-surface-border)',
                      borderRadius: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.65rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: '#fff', fontSize: '0.95rem' }}>{ds.name}</strong>
                      <span style={{ fontSize: '0.72rem', color: 'var(--color-accent)', fontWeight: 600 }}>
                        {ds.file_format.toUpperCase()}
                      </span>
                      <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                      <span>{ds.row_count.toLocaleString()} rows</span>
                      <span>•</span>
                      <span>{ds.column_count} cols</span>
                      <span>•</span>
                      <span>{formatBytes(ds.file_size_bytes)}</span>
                      <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => void handlePreviewDataset(ds)}
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => onOpenWorkspace(project)}
                      >
                        Use in Workspace
                      </button>
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={() => void handleDetachDataset(ds.id)}
                      >
                        Detach
                      </button>
                      <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
                    <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
                ))}
                <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
            )}
            <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
        );
      }
      case 'EDA':
      case 'ML':
      case 'DL':
      case 'Runs':
      default:
        return (
          <div className="project-detail__section">
            <EmptyState
              title={`${activeTab} Not Found`}
              description={`The ${activeTab.toLowerCase()} section is currently empty or hasn't been configured yet.`}
              action={
                <button
                  className="btn-primary"
                  onClick={() => onNavigate(activeTab.toLowerCase() as NavigationPage)}
                >
                  Go to {activeTab}
                </button>
              }
            />
            <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
        );
    }
  };

  return (
    <div className="project-detail">
      <PageHeader
        title={project.name}
        description={project.description || 'No description added.'}
        breadcrumbs={[
          { label: 'Projects', onClick: onBack },
          { label: project.name },
        ]}
        actions={
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            {onUpdateProject && (
              <button className="btn-secondary" onClick={openEditModal}>
                ✎ Edit Info
              </button>
            )}
            {onDeleteProject && (
              <button
                className="btn-danger"
                onClick={() => {
                  setDeleteConfirmText('');
                  setDeleteError('');
                  setIsDeleteOpen(true);
                }}
              >
                🗑 Delete
              </button>
            )}
            <button className="btn-primary" onClick={() => onOpenWorkspace(project)}>
              Open Workspace
            </button>
            <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
        }
      />

      <div className="project-detail__tabs">
        {(['Overview', 'README', 'Datasets', 'EDA', 'ML', 'DL', 'Runs'] as const).map((tab) => (
          <button
            key={tab}
            className={`project-detail__tab ${activeTab === tab ? 'project-detail__tab--active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
        <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>

      <div className="project-detail__content">{renderTabContent()}</div>

      <Modal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title="Edit Project Info"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setIsEditOpen(false)}>Cancel</button>
            <button
              className="btn-primary"
              onClick={() => void handleSave()}
              disabled={!editForm.name.trim() || saving}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label htmlFor="detailName">Project Name</label>
          <input
            id="detailName"
            type="text"
            className="form-input"
            value={editForm.name}
            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
          />
          <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
        <div className="form-group">
          <label htmlFor="detailDesc">Description</label>
          <textarea
            id="detailDesc"
            className="form-input"
            rows={3}
            value={editForm.description}
            onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
          />
          <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
        <div className="form-group">
          <label htmlFor="detailType">Project Type</label>
          <select
            id="detailType"
            className="form-input"
            value={editForm.type}
            onChange={(e) => setEditForm({ ...editForm, type: e.target.value as Project['type'] })}
          >
            <option value="EDA">EDA</option>
            <option value="ML">ML</option>
            <option value="DL">DL</option>
          </select>
          <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
        <div className="form-group">
          <label htmlFor="detailStatus">Status</label>
          <select
            id="detailStatus"
            className="form-input"
            value={editForm.status}
            onChange={(e) => setEditForm({ ...editForm, status: e.target.value as Project['status'] })}
          >
            <option value="Draft">Draft</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
          <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
      </Modal>

      <Modal
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeleteConfirmText('');
          setDeleteError('');
        }}
        title="Delete Project"
        footer={
          <>
            <button
              className="btn-secondary"
              onClick={() => {
                setIsDeleteOpen(false);
                setDeleteConfirmText('');
                setDeleteError('');
              }}
            >
              Cancel
            </button>
            <button
              className="btn-danger"
              onClick={() => void handleDelete()}
              disabled={saving || deleteConfirmText.trim() !== project.name.trim()}
            >
              {saving ? 'Deleting...' : 'Delete Project'}
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem', margin: 0 }}>
            This action cannot be undone. Type <strong>{project.name}</strong> to confirm deletion.
          </p>
          <input
            type="text"
            className="form-input"
            placeholder={project.name}
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            autoFocus
          />
          {deleteError && <p className="projects-form-error" role="alert">{deleteError}</p>}
          <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
      </Modal>
      <Modal
        isOpen={Boolean(previewDs)}
        onClose={() => setPreviewDs(null)}
        title={previewDs ? `Preview: ${previewDs.name}` : 'Dataset Preview'}
      >
        {previewLoading ? (
          <p style={{ color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>Reading local file...</p>
        ) : previewError ? (
          <p className="projects-form-error">{previewError}</p>
        ) : previewParsed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {previewParsed.columns.map((c) => (
                <span key={c.name} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(232,168,92,0.12)', color: 'var(--color-accent)' }}>
                  {c.name} ({c.type})
                </span>
              ))}
            </div>
            <div style={{ maxHeight: '300px', overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr>
                    {previewParsed.columns.map((c) => (
                      <th key={c.name} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--color-accent)' }}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewParsed.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={idx}>
                      {previewParsed.columns.map((c) => (
                        <td key={c.name} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          {String(row[c.name] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
