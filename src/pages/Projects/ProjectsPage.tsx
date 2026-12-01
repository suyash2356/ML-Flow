import { useState } from 'react';
import type { Project } from '../../types';
import { PageHeader } from '../../components/PageHeader';
import { Modal } from '../../components/Modal';
import { EmptyState } from '../../components/StateComponents';
import type { NewProject, ProjectUpdateInput } from '../../services/projects';
import './ProjectsPage.css';

interface ProjectsPageProps {
  projects: Project[];
  isLoading: boolean;
  error: string;
  onRetry: () => void;
  onOpenProjectDetail: (project: Project) => void;
  onAddProject: (project: NewProject) => Promise<void>;
  onUpdateProject?: (projectId: string, updates: ProjectUpdateInput) => Promise<Project>;
  onDeleteProject?: (projectId: string) => Promise<void>;
}

export function ProjectsPage({
  projects,
  isLoading,
  error,
  onRetry,
  onOpenProjectDetail,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
}: ProjectsPageProps) {
  const [activeTab, setActiveTab] = useState<'All' | 'EDA' | 'ML' | 'DL'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit Project Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [formState, setFormState] = useState<{
    name: string;
    description: string;
    type: 'EDA' | 'ML' | 'DL';
    status: Project['status'];
  }>({ name: '', description: '', type: 'ML', status: 'Draft' });

  // Delete Confirmation Modal
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredProjects = projects.filter((p) => {
    const matchesTab = activeTab === 'All' || p.type === activeTab;
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.datasetName.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const openCreateModal = () => {
    setEditingProject(null);
    setFormState({ name: '', description: '', type: 'ML', status: 'Draft' });
    setSaveError('');
    setIsModalOpen(true);
  };

  const openEditModal = (project: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingProject(project);
    setFormState({
      name: project.name,
      description: project.description,
      type: project.type,
      status: project.status,
    });
    setSaveError('');
    setIsModalOpen(true);
  };

  const handleSaveProject = async () => {
    if (!formState.name.trim() || isSaving) return;
    setIsSaving(true);
    setSaveError('');
    try {
      if (editingProject && onUpdateProject) {
        await onUpdateProject(editingProject.id, {
          name: formState.name,
          description: formState.description,
          type: formState.type,
          status: formState.status,
        });
      } else {
        await onAddProject({
          name: formState.name,
          description: formState.description,
          type: formState.type,
        });
      }
      setIsModalOpen(false);
      setEditingProject(null);
      setFormState({ name: '', description: '', type: 'ML', status: 'Draft' });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingProject || !onDeleteProject || isDeleting) return;
    if (deleteConfirmText.trim() !== deletingProject.name.trim()) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await onDeleteProject(deletingProject.id);
      setDeletingProject(null);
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
      setIsDeleting(false);
    }
  };

  return (
    <div className="projects-page">
      <PageHeader
        title="Workspaces & Projects"
        description="Manage your visual machine learning pipelines across EDA, Classical ML, and Deep Learning models."
        actions={
          <button className="btn-primary" onClick={openCreateModal}>
            + New Project
          </button>
        }
      />

      {/* Controls Bar: Tabs & Search */}
      <div className="projects-controls">
        <div className="projects-tabs">
          {(['All', 'EDA', 'ML', 'DL'] as const).map((tab) => (
            <button
              key={tab}
              className={`projects-tab ${activeTab === tab ? 'projects-tab--active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab} Projects
              <span className="projects-tab-count">
                {tab === 'All' ? projects.length : projects.filter((p) => p.type === tab).length}
              </span>
            </button>
          ))}
        </div>

        <div className="projects-search-box">
          <input
            type="text"
            placeholder="Search projects..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Projects Grid */}
      {error ? (
        <div className="projects-data-state" role="alert">
          <p>Projects could not be loaded: {error}</p>
          <button className="btn-secondary" onClick={onRetry}>Retry</button>
        </div>
      ) : isLoading ? (
        <p className="projects-data-state" role="status">Loading your projects...</p>
      ) : filteredProjects.length === 0 ? (
        <EmptyState title="No projects yet" description="Create a project to start building a saved ML workflow." />
      ) : (
        <div className="projects-grid">
          {filteredProjects.map((project) => (
            <div key={project.id} className="project-card" onClick={() => onOpenProjectDetail(project)}>
              <div className="project-card__top">
                <div className="project-card__badges">
                  <span className={`project-type-tag project-type-tag--${project.type.toLowerCase()}`}>
                    {project.type}
                  </span>
                  <span className={`project-status-tag project-status-tag--${project.status.toLowerCase().replace(' ', '-')}`}>
                    {project.status}
                  </span>
                </div>
                <div className="project-card__actions">
                  {onUpdateProject && (
                    <button
                      type="button"
                      className="project-card__icon-btn"
                      title="Edit project info"
                      onClick={(e) => openEditModal(project, e)}
                    >
                      ✎
                    </button>
                  )}
                  {onDeleteProject && (
                    <button
                      type="button"
                      className="project-card__icon-btn danger"
                      title="Delete project"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteConfirmText('');
                        setDeleteError('');
                        setDeletingProject(project);
                      }}
                    >
                      🗑
                    </button>
                  )}
                </div>
              </div>

              <h3 className="project-card__title">{project.name}</h3>
              <p className="project-card__desc">{project.description || 'No description added.'}</p>

              <div className="project-card__meta">
                <div className="meta-item">
                  <span className="meta-label">Dataset:</span>
                  <span className="meta-value">{project.datasetName}</span>
                </div>
                <div className="meta-item">
                  <span className="meta-label">Nodes:</span>
                  <span className="meta-value">{project.nodesCount}</span>
                </div>
                {project.accuracy && (
                  <div className="meta-item">
                    <span className="meta-label">Accuracy:</span>
                    <span className="meta-value meta-value--highlight">{project.accuracy}</span>
                  </div>
                )}
              </div>

              <div className="project-card__footer">
                <span className="last-modified">Edited {project.lastModified}</span>
                <span className="open-link">Open Project →</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingProject ? 'Edit Project Info' : 'Create New Project'}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
            <button
              className="btn-primary"
              onClick={() => void handleSaveProject()}
              disabled={!formState.name.trim() || isSaving}
            >
              {isSaving ? 'Saving...' : editingProject ? 'Save Changes' : 'Create Project'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label htmlFor="projectName">Project Name <span style={{ color: 'var(--color-error)' }}>*</span></label>
          <input
            id="projectName"
            type="text"
            className="form-input"
            placeholder="e.g. Customer Churn Prediction"
            value={formState.name}
            onChange={(e) => setFormState({ ...formState, name: e.target.value })}
            autoFocus
          />
        </div>
        {saveError && <p className="projects-form-error" role="alert">{saveError}</p>}
        <div className="form-group">
          <label htmlFor="projectDesc">Description</label>
          <textarea
            id="projectDesc"
            className="form-input"
            placeholder="Briefly describe the goal of this project..."
            value={formState.description}
            onChange={(e) => setFormState({ ...formState, description: e.target.value })}
            rows={3}
          />
        </div>
        <div className="form-group">
          <label htmlFor="projectType">Project Type</label>
          <select
            id="projectType"
            className="form-input"
            value={formState.type}
            onChange={(e) => setFormState({ ...formState, type: e.target.value as 'EDA' | 'ML' | 'DL' })}
          >
            <option value="EDA">Exploratory Data Analysis (EDA)</option>
            <option value="ML">Classical Machine Learning (ML)</option>
            <option value="DL">Deep Learning (DL)</option>
          </select>
        </div>
        {editingProject && (
          <div className="form-group">
            <label htmlFor="projectStatus">Status</label>
            <select
              id="projectStatus"
              className="form-input"
              value={formState.status}
              onChange={(e) => setFormState({ ...formState, status: e.target.value as Project['status'] })}
            >
              <option value="Draft">Draft</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingProject)}
        onClose={() => {
          setDeletingProject(null);
          setDeleteConfirmText('');
          setDeleteError('');
        }}
        title="Delete Project"
        footer={
          <>
            <button
              className="btn-secondary"
              onClick={() => {
                setDeletingProject(null);
                setDeleteConfirmText('');
                setDeleteError('');
              }}
            >
              Cancel
            </button>
            <button
              className="btn-danger"
              onClick={() => void handleConfirmDelete()}
              disabled={
                isDeleting ||
                !deletingProject ||
                deleteConfirmText.trim() !== deletingProject.name.trim()
              }
            >
              {isDeleting ? 'Deleting...' : 'Delete Project'}
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem', margin: 0 }}>
            This action cannot be undone. Type <strong>{deletingProject?.name}</strong> to confirm deletion.
          </p>
          <input
            type="text"
            className="form-input"
            placeholder={deletingProject?.name || 'Type project name'}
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
