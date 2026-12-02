import { useState } from 'react';
import { ProjectMenu } from '../ProjectMenu/ProjectMenu';
import type { NavigationPage, Project } from '../../types';
import './ProjectHeader.css';

interface Props {
  project?: Project;
  name: string;
  readOnly?: boolean;
  onCopyProject?: () => void;
  isCopying?: boolean;
  onNameChange: (name: string) => void;
  onRunNode: () => void;
  onRunFlow: () => void;
  canRunNode: boolean;
  onAction: (action: string) => void;
  onNavigate?: (page: NavigationPage) => void;
  onNameSave: () => void;
  saveStatus?: 'saved' | 'saving' | 'error';
}

export function ProjectHeader({
  project,
  name,
  readOnly = false,
  onCopyProject,
  isCopying = false,
  onNameChange,
  onRunNode,
  onRunFlow,
  canRunNode,
  onAction,
  onNavigate,
  onNameSave,
  saveStatus = 'saved',
}: Props) {
  const [editing, setEditing] = useState(false);

  return (
    <header className="project-header">
      <div className="project-header__crumbs">
        <button
          type="button"
          className="project-header__crumb-link"
          onClick={() => onNavigate?.('dashboard')}
          title="Go to Home Dashboard"
        >
          ML Flow
        </button>
        <i>/</i>
        <button
          type="button"
          className="project-header__crumb-link"
          onClick={() => onNavigate?.('projects')}
          title="Go to Projects Page"
        >
          Pipeline Builder Workspace
        </button>
        <i>/</i>
        {editing && !readOnly ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            onBlur={() => { setEditing(false); onNameSave(); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setEditing(false);
                onNameSave();
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="project-header__name"
            onDoubleClick={() => { if (!readOnly) setEditing(true); }}
            onClick={() => { if (!readOnly) setEditing(true); }}
            title={readOnly ? name : 'Click to rename project'}
          >
            {name}
          </button>
        )}
        <small
          className="project-header__dataset-link"
          onClick={() => onNavigate?.('datasets')}
          title="View Datasets"
        >
          {project?.datasetName || 'No dataset attached'}
        </small>
      </div>

      <div className="project-header__right">
        {!readOnly && (
          <span className={`project-header__save-status project-header__save-status--${saveStatus}`} role="status">
            {saveStatus === 'saved' ? 'Saved' : saveStatus === 'saving' ? 'Saving...' : 'Save failed'}
          </span>
        )}
        <button className="project-btn" disabled={!canRunNode} onClick={onRunNode}>
          Run current node
        </button>
        <button className="project-btn project-btn--primary" onClick={onRunFlow}>
          Run complete flow
        </button>
        {readOnly ? (
          onCopyProject && (
            <button
              className="project-btn"
              disabled={isCopying}
              onClick={onCopyProject}
              title="Save a copy of this pipeline to your projects"
            >
              {isCopying ? 'Copying...' : '📋 Copy Project'}
            </button>
          )
        ) : (
          <ProjectMenu onAction={onAction} />
        )}
      </div>
    </header>
  );
}

