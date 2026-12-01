import { useState } from 'react';
import type { NavigationPage, Project } from '../../types';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { EmptyState } from '../../components/StateComponents';
import { Modal } from '../../components/Modal';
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
            </div>

            <div className="project-detail__section">
              <h3>Recent Activity</h3>
              <EmptyState
                title="No recent activity"
                description="This project doesn't have any recent runs or modifications."
              />
            </div>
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
                </div>
              )}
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
                </div>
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
          </div>
        );
      case 'Datasets':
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
        </div>
      </Modal>
    </div>
  );
}
