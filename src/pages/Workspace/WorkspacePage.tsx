import { useEffect, useMemo, useRef, useState } from 'react';
import { NodeLibrary } from '../../components/NodeLibrary/NodeLibrary';
import { NodeInspector } from '../../components/NodeInspector/NodeInspector';
import { OutputPanel } from '../../components/OutputPanel/OutputPanel';
import { PipelineCanvas } from '../../components/PipelineCanvas/PipelineCanvas';
import { ProjectHeader } from '../../components/ProjectHeader/ProjectHeader';
import { ZoomControls } from '../../components/ZoomControls/ZoomControls';
import { Modal } from '../../components/Modal';
import { useAuth } from '../../components/Auth/AuthContext';
import { INITIAL_TRAINING_RUNS } from '../../config/constants';
import { loadProjectWorkflow, saveProjectWorkflow } from '../../services/workflows';
import {
  attachDatasetToProject,
  listUserDatasets,
  type DatasetRecord,
} from '../../services/datasets';
import { MOCK_STARTER_NODES } from '../../config/mockData';
import type { CanvasConnection, CanvasNodeData, NavigationPage, Project, TrainingRun } from '../../types';
import { updateProjectName, type NewProject, type ProjectUpdateInput } from '../../services/projects';
import './WorkspacePage.css';

interface WorkspacePageProps {
  project?: Project;
  readOnly?: boolean;
  onBack?: () => void;
  onNavigate?: (page: NavigationPage) => void;
  onProjectUpdated?: (project: Project) => void;
  onCreateProject?: (project: NewProject) => Promise<Project>;
  onUpdateProject?: (projectId: string, updates: ProjectUpdateInput) => Promise<Project>;
}

type LibraryItem = { name: string; description: string; type: CanvasNodeData['type'] };

export function WorkspacePage({
  project,
  readOnly = false,
  onBack,
  onNavigate,
  onProjectUpdated,
  onCreateProject,
  onUpdateProject,
}: WorkspacePageProps) {
  const { session } = useAuth();
  const mode = project?.type || 'ML';
  const starter = useMemo(
    () =>
      MOCK_STARTER_NODES[mode].map((n) => ({
        ...n,
        status: n.status === 'selected' ? 'idle' : n.status || 'idle',
      })),
    [mode]
  );

  const [nodes, setNodes] = useState<CanvasNodeData[]>(starter);
  const [connections, setConnections] = useState<CanvasConnection[]>(() =>
    starter.slice(0, -1).map((node, index) => ({
      id: `link-${node.id}-${starter[index + 1].id}`,
      sourceId: node.id,
      targetId: starter[index + 1].id,
    }))
  );
  const [selectedId, setSelectedId] = useState<string>();
  const [connectingSourceId, setConnectingSourceId] = useState<string>();
  const [zoom, setZoom] = useState(0.85);
  const [runs, setRuns] = useState<TrainingRun[]>(INITIAL_TRAINING_RUNS);
  const [logs, setLogs] = useState<string[]>([
    '> ML Flow workspace ready.',
    `> Loaded ${starter.length} pipeline nodes.`,
  ]);
  const [panelHeight, setPanelHeight] = useState(190);
  const [name, setName] = useState(project?.name || 'Customer Churn Prediction v3.1');
  const [workflowLoadedProjectId, setWorkflowLoadedProjectId] = useState<string>();
  const [workflowError, setWorkflowError] = useState('');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [workflowRetry, setWorkflowRetry] = useState(0);

  const importInputRef = useRef<HTMLInputElement>(null);
  const [isSaveAsOpen, setIsSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsForm, setSettingsForm] = useState<{
    name: string;
    description: string;
    status: Project['status'];
  }>({
    name: project?.name || '',
    description: project?.description || '',
    status: project?.status || 'Draft',
  });
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [modalBusy, setModalBusy] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const [availableDatasets, setAvailableDatasets] = useState<DatasetRecord[]>([]);

  useEffect(() => {
    if (readOnly || !session?.user.id) return;
    let active = true;
    void listUserDatasets(session.user.id)
      .then((list) => {
        if (active) setAvailableDatasets(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [readOnly, session?.user.id]);

  const handleSelectNodeDataset = (nodeId: string, datasetId: string) => {
    if (readOnly) return;
    const ds = availableDatasets.find((d) => d.id === datasetId);
    if (!ds) return;
    setNodes((list) =>
      list.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              subtitle: ds.name,
              config: { ...(n.config ?? {}), datasetId: ds.id },
            }
          : n,
      ),
    );
    if (project?.id && session?.user.id) {
      void attachDatasetToProject(project.id, ds.id, session.user.id).catch(() => {});
    }
    setLogs((l) => [...l, `> Attached dataset "${ds.name}" to node.`]);
  };

  useEffect(() => {
    if (!project?.id || workflowLoadedProjectId === project.id) return;
    let active = true;

    void loadProjectWorkflow(project.id)
      .then((savedWorkflow) => {
        if (!active) return;
        const nextNodes = savedWorkflow?.nodes ?? starter;
        const nextConnections = savedWorkflow?.connections ?? starter.slice(0, -1).map((node, index) => ({
          id: `link-${node.id}-${starter[index + 1].id}`,
          sourceId: node.id,
          targetId: starter[index + 1].id,
        }));
        setNodes(nextNodes);
        setConnections(nextConnections);
        setSelectedId(undefined);
        setConnectingSourceId(undefined);
        setName(project.name || 'Customer Churn Prediction v3.1');
        setWorkflowError('');
        setWorkflowLoadedProjectId(project.id);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setWorkflowError(error instanceof Error ? error.message : 'Unable to load saved workflow.');
        setSaveStatus('error');
      });

    return () => { active = false; };
  }, [project?.id, project?.name, starter, workflowRetry, workflowLoadedProjectId]);

  useEffect(() => {
    if (readOnly || !project?.id || workflowLoadedProjectId !== project.id) return;

    const timer = window.setTimeout(() => {
      setSaveStatus('saving');
      void saveProjectWorkflow(project.id, session.user.id, { nodes, connections })
        .then(() => {
          setWorkflowError('');
          setSaveStatus('saved');
        })
        .catch((error: unknown) => {
          setWorkflowError(error instanceof Error ? error.message : 'Unable to save workflow.');
          setSaveStatus('error');
        });
    }, 700);

    return () => window.clearTimeout(timer);
  }, [readOnly, project?.id, session.user.id, workflowLoadedProjectId, nodes, connections]);

  const selected = nodes.find((n) => n.id === selectedId);

  const saveProjectName = () => {
    if (readOnly) return;
    const trimmedName = name.trim();
    if (!project || !trimmedName || trimmedName === project.name) return;
    setSaveStatus('saving');
    void updateProjectName(session.user.id, project.id, trimmedName)
      .then((updatedProject) => {
        onProjectUpdated?.(updatedProject);
        setName(updatedProject.name);
        setSaveStatus('saved');
      })
      .catch((error: unknown) => {
        setWorkflowError(error instanceof Error ? error.message : 'Unable to rename project.');
        setSaveStatus('error');
      });
  };

  const move = (id: string, x: number, y: number) => {
    if (readOnly) return;
    setNodes((list) => list.map((n) => (n.id === id ? { ...n, x, y } : n)));
  };

  const add = (
    item: LibraryItem,
    x = 130 + nodes.length * 25,
    y = 140 + nodes.length * 18
  ) => {
    if (readOnly) return;
    const id = `node-${Date.now()}`;
    setNodes((list) => [
      ...list,
      { id, title: item.name, subtitle: item.description, type: item.type, x, y, status: 'idle' },
    ]);
    setSelectedId(id);
    setLogs((l) => [...l, `> Added ${item.name} to canvas.`]);
  };

  const connect = (nodeAId: string, nodeBId: string) => {
    if (readOnly || nodeAId === nodeBId) return;
    const nodeA = nodes.find((n) => n.id === nodeAId);
    const nodeB = nodes.find((n) => n.id === nodeBId);
    if (!nodeA || !nodeB) return;

    // Topology rank mapping: input (0) -> preprocessing (1) -> model (2) -> eval (3)
    const rankMap: Record<CanvasNodeData['type'], number> = {
      input: 0,
      preprocessing: 1,
      model: 2,
      eval: 3,
    };

    let sourceId = nodeAId;
    let targetId = nodeBId;

    if (rankMap[nodeA.type] > rankMap[nodeB.type]) {
      sourceId = nodeBId;
      targetId = nodeAId;
    } else if (rankMap[nodeA.type] === rankMap[nodeB.type] && nodeA.x > nodeB.x) {
      sourceId = nodeBId;
      targetId = nodeAId;
    }

    const sourceNode = nodes.find((n) => n.id === sourceId);
    const targetNode = nodes.find((n) => n.id === targetId);

    setConnections((list) => {
      const exists = list.some(
        (c) =>
          (c.sourceId === sourceId && c.targetId === targetId) ||
          (c.sourceId === targetId && c.targetId === sourceId)
      );
      if (exists) {
        setLogs((l) => [...l, `! Connection between ${sourceNode?.title} and ${targetNode?.title} already exists.`]);
        return list;
      }
      setLogs((l) => [...l, `> Connected ${sourceNode?.title} → ${targetNode?.title}`]);
      return [...list, { id: `link-${sourceId}-${targetId}`, sourceId, targetId }];
    });
  };

  const connectNearest = (nodeId: string, count = 2) => {
    const targetNode = nodes.find((n) => n.id === nodeId);
    if (!targetNode) return;

    const candidateNodes = nodes.filter((n) => n.id !== nodeId);
    if (candidateNodes.length === 0) {
      setLogs((l) => [...l, '! No other nodes available on canvas.']);
      return;
    }

    const unconnectedCandidates = candidateNodes.filter(
      (cand) =>
        !connections.some(
          (c) =>
            (c.sourceId === nodeId && c.targetId === cand.id) ||
            (c.sourceId === cand.id && c.targetId === nodeId)
        )
    );

    if (unconnectedCandidates.length === 0) {
      setLogs((l) => [...l, `! ${targetNode.title} is already connected to all available nodes.`]);
      return;
    }

    const sorted = [...unconnectedCandidates].sort((a, b) => {
      const distA = Math.hypot(a.x - targetNode.x, a.y - targetNode.y);
      const distB = Math.hypot(b.x - targetNode.x, b.y - targetNode.y);
      return distA - distB;
    });

    const targetsToConnect = sorted.slice(0, count);
    targetsToConnect.forEach((target) => {
      connect(nodeId, target.id);
    });

    setLogs((l) => [
      ...l,
      `⚡ Auto-connected ${targetNode.title} with nearest ${targetsToConnect.length} node${targetsToConnect.length > 1 ? 's' : ''
      }.`,
    ]);
  };

  const removeNode = (nodeId: string) => {
    if (readOnly) return;
    const nodeToRemove = nodes.find((n) => n.id === nodeId);
    setNodes((list) => list.filter((node) => node.id !== nodeId));
    setConnections((list) =>
      list.filter((connection) => connection.sourceId !== nodeId && connection.targetId !== nodeId)
    );
    if (selectedId === nodeId) setSelectedId(undefined);
    if (connectingSourceId === nodeId) setConnectingSourceId(undefined);
    if (nodeToRemove) setLogs((log) => [...log, `> Removed ${nodeToRemove.title}.`]);
  };

  const disconnectNode = (nodeId: string) => {
    if (readOnly) return;
    const nodeToDisconnect = nodes.find((n) => n.id === nodeId);
    setConnections((list) =>
      list.filter((connection) => connection.sourceId !== nodeId && connection.targetId !== nodeId)
    );
    if (nodeToDisconnect) setLogs((log) => [...log, `> Disconnected ${nodeToDisconnect.title}.`]);
  };

  const execute = async (flow: boolean) => {
    const ordered: string[] = [];
    const visit = (id: string, seen = new Set<string>()) => {
      if (seen.has(id)) return;
      seen.add(id);
      connections.filter((c) => c.targetId === id).forEach((c) => visit(c.sourceId, seen));
      if (!ordered.includes(id)) ordered.push(id);
    };
    if (flow) nodes.forEach((n) => visit(n.id));
    else if (selectedId) visit(selectedId);
    const queue = ordered;
    if (!queue.length) {
      setLogs((l) => [...l, '! Select a node to run it.']);
      return;
    }
    setLogs((l) => [...l, `> ${flow ? 'Running complete flow' : 'Running current node and upstream dependencies'}…`]);
    for (const id of queue) {
      setNodes((list) => list.map((n) => (n.id === id ? { ...n, status: 'running' } : n)));
      setLogs((l) => [...l, `  • ${nodes.find((n) => n.id === id)?.title || id}: running`]);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 420));
      setNodes((list) => list.map((n) => (n.id === id ? { ...n, status: 'success' } : n)));
      setLogs((l) => [...l, `  ✓ ${nodes.find((n) => n.id === id)?.title || id}: complete`]);
    }
    const model = selected?.title || nodes.find((n) => n.type === 'model')?.title || 'Pipeline';
    setRuns((list) => [
      {
        id: `Run #${112 + list.length}`,
        model,
        accuracy: 0.87,
        f1Score: 0.84,
        trainingTime: `${Math.max(1, Math.round(queue.length * 0.4))}s`,
        status: 'Completed',
      },
      ...list,
    ]);
    setLogs((l) => [...l, `> Run complete — ${queue.length} node${queue.length === 1 ? '' : 's'} succeeded.`]);
  };

  const menuAction = async (action: string) => {
    if (readOnly && action !== 'Export' && action !== 'Keyboard shortcuts') {
      setLogs((l) => [...l, '! Read-only mode: editing actions are disabled.']);
      return;
    }

    switch (action) {
      case 'Save': {
        if (!project?.id) {
          setSaveAsName(name || 'Untitled Pipeline');
          setIsSaveAsOpen(true);
          return;
        }
        setSaveStatus('saving');
        try {
          await saveProjectWorkflow(project.id, session.user.id, { nodes, connections });
          setWorkflowError('');
          setSaveStatus('saved');
          setLogs((l) => [...l, '> Workflow saved to database.']);
        } catch (err) {
          setWorkflowError(err instanceof Error ? err.message : 'Unable to save workflow.');
          setSaveStatus('error');
        }
        break;
      }
      case 'Save As': {
        setSaveAsName(`${name || 'Pipeline'} (Copy)`);
        setIsSaveAsOpen(true);
        break;
      }
      case 'Import': {
        importInputRef.current?.click();
        break;
      }
      case 'Export': {
        const payload = {
          schemaVersion: 1,
          projectName: name,
          projectType: mode,
          nodes,
          connections,
          exportedAt: new Date().toISOString(),
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(name || 'pipeline').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mlflow.json`;
        a.click();
        URL.revokeObjectURL(url);
        setLogs((l) => [...l, `> Exported ${nodes.length} nodes to JSON.`]);
        break;
      }
      case 'Duplicate': {
        if (!onCreateProject) return;
        try {
          const dup = await onCreateProject({
            name: `${name} (Copy)`,
            description: project?.description || `Duplicated from ${name}`,
            type: mode,
          });
          await saveProjectWorkflow(dup.id, session.user.id, { nodes, connections });
          setWorkflowLoadedProjectId(dup.id);
          setName(dup.name);
          setLogs((l) => [...l, `> Duplicated project as "${dup.name}".`]);
        } catch (err) {
          setWorkflowError(err instanceof Error ? err.message : 'Unable to duplicate project.');
        }
        break;
      }
      case 'Project settings': {
        setSettingsForm({
          name: project?.name || name,
          description: project?.description || '',
          status: project?.status || 'Draft',
        });
        setIsSettingsOpen(true);
        break;
      }
      case 'Keyboard shortcuts': {
        setIsShortcutsOpen(true);
        break;
      }
      case 'Reset workspace': {
        setNodes([]);
        setConnections([]);
        setSelectedId(undefined);
        setConnectingSourceId(undefined);
        setLogs((l) => [...l, '> Workspace cleared.']);
        break;
      }
      default:
        setLogs((l) => [...l, `> ${action} requested.`]);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          nodes?: CanvasNodeData[];
          connections?: CanvasConnection[];
        };
        if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.connections)) {
          throw new Error('Invalid pipeline JSON format.');
        }
        setNodes(parsed.nodes);
        setConnections(parsed.connections);
        setSelectedId(undefined);
        setConnectingSourceId(undefined);
        setLogs((l) => [...l, `> Imported ${parsed.nodes!.length} nodes from ${file.name}.`]);
      } catch (err) {
        setWorkflowError(err instanceof Error ? err.message : 'Failed to import pipeline JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleCopyProject = async () => {
    if (!onCreateProject || isCopying) return;
    setIsCopying(true);
    try {
      const copied = await onCreateProject({
        name: `${name || project?.name || 'Pipeline'} (Copy)`,
        description: project?.description || `Copied from ${name}`,
        type: mode,
      });
      await saveProjectWorkflow(copied.id, session.user.id, { nodes, connections });
      setWorkflowLoadedProjectId(copied.id);
      setName(copied.name);
      setLogs((l) => [...l, `> Copied project "${copied.name}" to your workspace.`]);
    } catch (err) {
      setWorkflowError(err instanceof Error ? err.message : 'Unable to copy project.');
    } finally {
      setIsCopying(false);
    }
  };

  const handleSaveAsSubmit = async () => {
    if (!onCreateProject || !saveAsName.trim() || modalBusy) return;
    setModalBusy(true);
    try {
      const created = await onCreateProject({
        name: saveAsName.trim(),
        description: project?.description || `Saved from ${name}`,
        type: mode,
      });
      await saveProjectWorkflow(created.id, session.user.id, { nodes, connections });
      setWorkflowLoadedProjectId(created.id);
      setName(created.name);
      setIsSaveAsOpen(false);
      setLogs((l) => [...l, `> Saved as "${created.name}".`]);
    } catch (err) {
      setWorkflowError(err instanceof Error ? err.message : 'Unable to save project copy.');
    } finally {
      setModalBusy(false);
    }
  };

  const handleSettingsSubmit = async () => {
    if (!project?.id || !onUpdateProject || !settingsForm.name.trim() || modalBusy) return;
    setModalBusy(true);
    try {
      const updated = await onUpdateProject(project.id, settingsForm);
      setName(updated.name);
      setIsSettingsOpen(false);
      setLogs((l) => [...l, '> Project settings updated.']);
    } catch (err) {
      setWorkflowError(err instanceof Error ? err.message : 'Unable to update project settings.');
    } finally {
      setModalBusy(false);
    }
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selected) {
        e.preventDefault();
        add({ name: `${selected.title} copy`, description: selected.subtitle, type: selected.type }, selected.x + 36, selected.y + 36);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected && !(e.target instanceof HTMLInputElement)) {
        removeNode(selected.id);
      }
      if (e.key === 'Escape') {
        setConnectingSourceId(undefined);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void execute(true);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, nodes, connections]);

  return (
    <div className="workspace-page">
      <ProjectHeader
        project={project}
        name={name}
        readOnly={readOnly}
        onCopyProject={() => void handleCopyProject()}
        isCopying={isCopying}
        onNameChange={setName}
        onRunNode={() => execute(false)}
        onRunFlow={() => execute(true)}
        canRunNode={Boolean(selected)}
        onAction={(action) => void menuAction(action)}
        onNavigate={onNavigate}
        onNameSave={saveProjectName}
        saveStatus={workflowLoadedProjectId === project?.id ? saveStatus : 'saving'}
      />

      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleImportFile}
      />

      {readOnly && (
        <div
          className="workspace-page__save-error"
          style={{ background: 'rgba(232, 168, 92, 0.14)', borderColor: 'rgba(232, 168, 92, 0.35)', color: '#f3c68f', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span>🔒 Read-only Inspect Mode — viewing shared pipeline (editing & saving disabled)</span>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.16)', color: '#fff', borderRadius: '6px', padding: '4px 10px', cursor: 'pointer', fontSize: '0.78rem' }}
            >
              ← Back to Community Hub
            </button>
          )}
        </div>
      )}

      {workflowError && <p className="workspace-page__save-error" role="alert">{workflowError}</p>}

      <div className="workspace-page__body">
        {project && workflowLoadedProjectId !== project.id && (
          <div className="workspace-page__workflow-loading" role={workflowError ? 'alert' : 'status'}>
            {workflowError ? (
              <><span>Saved workflow could not be loaded. Nothing has been overwritten.</span><button type="button" onClick={() => setWorkflowRetry((value) => value + 1)}>Retry</button></>
            ) : 'Loading saved workflow...'}
          </div>
        )}
        {!readOnly && <NodeLibrary onAdd={(item) => add(item)} />}
        <section className="workspace-page__canvas">
          <PipelineCanvas
            nodes={nodes}
            connections={connections}
            selectedId={selectedId}
            connectingSourceId={connectingSourceId}
            zoom={zoom}
            onSelect={setSelectedId}
            onMove={move}
            onAdd={add}
            onConnect={connect}
            onDisconnect={(id) => {
              if (readOnly) return;
              setConnections((list) => list.filter((connection) => connection.id !== id));
              setLogs((log) => [...log, '> Connection removed.']);
            }}
            onDisconnectNode={disconnectNode}
            onDeleteNode={removeNode}
            onConnectNearest={(id) => connectNearest(id, 2)}
            onCancelTargetConnect={() => setConnectingSourceId(undefined)}
            onZoom={setZoom}
          />
          <NodeInspector
            node={selected}
            allNodes={nodes}
            availableDatasets={availableDatasets}
            onSelectNodeDataset={handleSelectNodeDataset}
            readOnly={readOnly}
            isTargeting={selected ? connectingSourceId === selected.id : false}
            onClose={() => setSelectedId(undefined)}
            onRun={() => execute(false)}
            onDelete={() => selected && removeNode(selected.id)}
            onDisconnect={() => selected && disconnectNode(selected.id)}
            onConnectNearest={readOnly ? undefined : () => selected && connectNearest(selected.id, 2)}
            onConnectTarget={readOnly ? undefined : (targetId) => selected && connect(selected.id, targetId)}
            onStartTargetConnect={
              readOnly
                ? undefined
                : () =>
                    selected &&
                    setConnectingSourceId((prev) => (prev === selected.id ? undefined : selected.id))
            }
          />
          <ZoomControls zoom={zoom} onChange={setZoom} onFit={() => setZoom(0.85)} />
        </section>
      </div>
      <OutputPanel nodes={nodes} runs={runs} logs={logs} height={panelHeight} onResize={setPanelHeight} />

      {/* Save As Modal */}
      <Modal
        isOpen={isSaveAsOpen}
        onClose={() => setIsSaveAsOpen(false)}
        title="Save Pipeline As New Project"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setIsSaveAsOpen(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!saveAsName.trim() || modalBusy}
              onClick={() => void handleSaveAsSubmit()}
            >
              {modalBusy ? 'Saving...' : 'Save As'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label htmlFor="saveAsName">New Project Name</label>
          <input
            id="saveAsName"
            type="text"
            className="form-input"
            value={saveAsName}
            onChange={(e) => setSaveAsName(e.target.value)}
            autoFocus
          />
        </div>
      </Modal>

      {/* Project Settings Modal */}
      <Modal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title="Project Settings"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setIsSettingsOpen(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!settingsForm.name.trim() || modalBusy}
              onClick={() => void handleSettingsSubmit()}
            >
              {modalBusy ? 'Saving...' : 'Save Settings'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label htmlFor="wsSettingsName">Project Name</label>
          <input
            id="wsSettingsName"
            type="text"
            className="form-input"
            value={settingsForm.name}
            onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label htmlFor="wsSettingsDesc">Description</label>
          <textarea
            id="wsSettingsDesc"
            className="form-input"
            rows={3}
            value={settingsForm.description}
            onChange={(e) => setSettingsForm({ ...settingsForm, description: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label htmlFor="wsSettingsStatus">Status</label>
          <select
            id="wsSettingsStatus"
            className="form-input"
            value={settingsForm.status}
            onChange={(e) => setSettingsForm({ ...settingsForm, status: e.target.value as Project['status'] })}
          >
            <option value="Draft">Draft</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
        </div>
      </Modal>

      {/* Keyboard Shortcuts Modal */}
      <Modal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
        title="Workspace Keyboard Shortcuts"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Duplicate selected node</span>
            <code>Ctrl / Cmd + D</code>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Delete selected node</span>
            <code>Delete / Backspace</code>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Cancel connection mode</span>
            <code>Escape</code>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Run complete flow</span>
            <code>Ctrl / Cmd + Enter</code>
          </div>
        </div>
      </Modal>
    </div>
  );
}

