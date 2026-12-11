import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../components/Auth/AuthContext';
import { ContentBlockRenderer } from '../../components/Learning/ContentBlockRenderer';
import {
  adminDeleteAssessment,
  adminDeleteConcept,
  adminDeleteDiagram,
  adminDeleteLesson,
  adminDeletePlayground,
  adminDeleteQuestion,
  adminDeleteStage,
  adminListAssessmentQuestions,
  adminListAssessments,
  adminListConcepts,
  adminListDiagrams,
  adminListLessons,
  adminListPlaygrounds,
  adminListStages,
  adminListTracks,
  adminSaveAssessment,
  adminSaveConcept,
  adminSaveConceptSection,
  adminSaveDiagram,
  adminSaveLesson,
  adminSavePlayground,
  adminSaveQuestionWithOptions,
  adminSaveStage,
  adminUpdateTrack,
  getAdminOverviewStats,
  type AdminOverviewStats,
  type ContentStatus,
} from '../../services/adminLearning';
import {
  adminDeleteResource,
  adminListResources,
  adminSaveResource,
  uploadResourceFile,
  type LearningResourceRow,
} from '../../services/resources';
import {
  fetchConceptSections,
  type AssessmentQuestionRow,
  type ConceptSectionRow,
  type ContentBlock,
  type LearningAssessmentRow,
  type LearningConceptRow,
  type LearningDiagramRow,
  type LearningPlaygroundRow,
  type LearningTrackRow,
  type RoadmapLessonRow,
  type RoadmapStageRow,
} from '../../services/learning';
import './AdminStudio.css';

type AdminSection =
  | 'overview'
  | 'tracks'
  | 'roadmap'
  | 'encyclopedia'
  | 'playgrounds'
  | 'diagrams'
  | 'assessments'
  | 'resources'
  | 'import_export'
  | 'analytics'
  | 'settings';

const SIDEBAR_ITEMS: Array<{ id: AdminSection; label: string; icon: string }> = [
  { id: 'overview', label: 'Overview', icon: '📊' },
  { id: 'tracks', label: 'Learning Tracks', icon: '🛤️' },
  { id: 'roadmap', label: 'Roadmap Builder', icon: '🗺️' },
  { id: 'encyclopedia', label: 'Encyclopedia Builder', icon: '📚' },
  { id: 'playgrounds', label: 'Playground Builder', icon: '🎛️' },
  { id: 'diagrams', label: 'Architecture & Diagrams', icon: '📐' },
  { id: 'assessments', label: 'Assessment Builder', icon: '📝' },
  { id: 'resources', label: 'Resources Manager', icon: '📦' },
  { id: 'import_export', label: 'Bulk Import / Export', icon: '⇄' },
  { id: 'analytics', label: 'Learning Analytics', icon: '📈' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
];

const SUPPORTED_PLAYGROUND_TYPES = [
  'slider',
  'select',
  'toggle',
  'chart',
  'distribution',
  'heatmap',
  'data_demo',
] as const;

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object') {
    const e = err as { message?: string; details?: string; hint?: string };
    const parts = [e.message, e.details, e.hint].filter(Boolean);
    if (parts.length > 0) return parts.join(' — ');
  }
  return fallback;
}

export function AdminStudio() {
  const { session, signOut } = useAuth();
  const [section, setSection] = useState<AdminSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [tracks, setTracks] = useState<LearningTrackRow[]>([]);
  const [selectedTrackId, setSelectedTrackId] = useState('');

  // Roadmap state
  const [stages, setStages] = useState<RoadmapStageRow[]>([]);
  const [selectedStageId, setSelectedStageId] = useState('');
  const [lessons, setLessons] = useState<RoadmapLessonRow[]>([]);
  const [newStageTitle, setNewStageTitle] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');

  // Encyclopedia state
  const [concepts, setConcepts] = useState<LearningConceptRow[]>([]);
  const [selectedConcept, setSelectedConcept] = useState<LearningConceptRow | null>(null);
  const [conceptSections, setConceptSections] = useState<ConceptSectionRow[]>([]);
  const [newConceptTitle, setNewConceptTitle] = useState('');
  const [newConceptSummary, setNewConceptSummary] = useState('');
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionText, setNewSectionText] = useState('');

  // Playgrounds state
  const [playgrounds, setPlaygrounds] = useState<LearningPlaygroundRow[]>([]);
  const [pgTitle, setPgTitle] = useState('');
  const [pgType, setPgType] = useState<string>('slider');
  const [pgConfigJson, setPgConfigJson] = useState('{"label": "Learning Rate", "min": 0.001, "max": 0.1, "step": 0.001, "default": 0.01}');

  // Diagrams state
  const [diagrams, setDiagrams] = useState<LearningDiagramRow[]>([]);
  const [diagTitle, setDiagTitle] = useState('');
  const [diagType, setDiagType] = useState('mermaid');
  const [diagSource, setDiagSource] = useState('flowchart LR\n  Input --> Hidden --> Output');

  // Assessments state
  const [assessments, setAssessments] = useState<LearningAssessmentRow[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState('');
  const [questions, setQuestions] = useState<AssessmentQuestionRow[]>([]);
  const [newAssessTitle, setNewAssessTitle] = useState('');
  const [newQText, setNewQText] = useState('');
  const [newQOpt1, setNewQOpt1] = useState('');
  const [newQOpt2, setNewQOpt2] = useState('');

  // Resources state
  const [resources, setResources] = useState<LearningResourceRow[]>([]);
  const [resTitle, setResTitle] = useState('');
  const [resType, setResType] = useState('article');
  const [resUrl, setResUrl] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resFile, setResFile] = useState<File | null>(null);
  const [bulkReport, setBulkReport] = useState('');
  const [bulkJsonText, setBulkJsonText] = useState(
    '{\n  "resources": [\n    {\n      "page": "EDA",\n      "title": "Exploratory Data Analysis Guide",\n      "resource_type": "article",\n      "short_description": "Practical EDA checklist",\n      "external_url": "https://example.com/eda"\n    }\n  ]\n}',
  );

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [overviewData, tracksData] = await Promise.all([
        getAdminOverviewStats(),
        adminListTracks(),
      ]);
      setStats(overviewData);
      setTracks(tracksData);
      if (tracksData.length > 0 && !selectedTrackId) {
        setSelectedTrackId(tracksData[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [selectedTrackId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      await loadInitial();
    });
  return () => {
      active = false;
    };
  }, [loadInitial]);

  useEffect(() => {
    if (!selectedTrackId) return;
    let active = true;
    void Promise.all([
      adminListStages(selectedTrackId),
      adminListConcepts(selectedTrackId),
      adminListPlaygrounds(selectedTrackId),
      adminListDiagrams(selectedTrackId),
      adminListAssessments(selectedTrackId),
      adminListResources(selectedTrackId),
    ])
      .then(([st, co, pg, dg, as, rs]) => {
        if (!active) return;
        setStages(st);
        setConcepts(co);
        setPlaygrounds(pg);
        setDiagrams(dg);
        setAssessments(as);
        setResources(rs);
        if (st.length > 0) setSelectedStageId(st[0].id);
        if (as.length > 0) setSelectedAssessmentId(as[0].id);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load track content.');
      });
  return () => {
      active = false;
    };
  }, [selectedTrackId]);

  useEffect(() => {
    if (!selectedStageId) return;
    void adminListLessons(selectedStageId).then(setLessons).catch(() => {});
  }, [selectedStageId]);

  useEffect(() => {
    if (!selectedConcept) return;
    void fetchConceptSections(selectedConcept.id).then(setConceptSections).catch(() => {});
  }, [selectedConcept]);

  useEffect(() => {
    if (!selectedAssessmentId) return;
    void adminListAssessmentQuestions(selectedAssessmentId).then(setQuestions).catch(() => {});
  }, [selectedAssessmentId]);

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3500);
  };

  const handleTrackStatus = async (track: LearningTrackRow, status: ContentStatus) => {
    try {
      const updated = await adminUpdateTrack(track.id, { status });
      setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
      notify(`Track "${track.title}" set to ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update track.');
    }
  };

  const handleAddStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrackId || !newStageTitle.trim()) return;
    try {
      const created = await adminSaveStage({
        track_id: selectedTrackId,
        title: newStageTitle.trim(),
        display_order: stages.length,
        status: 'published',
      });
      setStages((prev) => [...prev, created]);
      setNewStageTitle('');
      notify('Stage created.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create stage.'));
    }
  };

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStageId || !newLessonTitle.trim()) return;
    try {
      const created = await adminSaveLesson({
        stage_id: selectedStageId,
        title: newLessonTitle.trim(),
        display_order: lessons.length,
        status: 'published',
      });
      setLessons((prev) => [...prev, created]);
      setNewLessonTitle('');
      notify('Lesson created.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create lesson.');
    }
  };

  const handleAddConcept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrackId || !newConceptTitle.trim()) return;
    const slug = newConceptTitle
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    try {
      const created = await adminSaveConcept({
        track_id: selectedTrackId,
        title: newConceptTitle.trim(),
        slug,
        short_description: newConceptSummary.trim() || null,
        display_order: concepts.length,
        status: 'draft',
      });
      setConcepts((prev) => [...prev, created]);
      setNewConceptTitle('');
      setNewConceptSummary('');
      notify('Concept created.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create concept.'));
    }
  };

  const handleAddConceptSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConcept || !newSectionTitle.trim() || !newSectionText.trim()) return;
    const blocks: ContentBlock[] = [{ type: 'paragraph', text: newSectionText.trim() }];
    try {
      const created = await adminSaveConceptSection({
        concept_id: selectedConcept.id,
        section_key: newSectionTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        title: newSectionTitle.trim(),
        content_blocks: blocks,
        display_order: conceptSections.length,
      });
      setConceptSections((prev) => [...prev, created]);
      setNewSectionTitle('');
      setNewSectionText('');
      notify('Concept section added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add section.');
    }
  };

  const handleSavePlayground = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrackId || !pgTitle.trim()) return;
    if (!SUPPORTED_PLAYGROUND_TYPES.includes(pgType as (typeof SUPPORTED_PLAYGROUND_TYPES)[number])) {
      setError(`Unsupported component type: ${pgType}`);
      return;
    }
    try {
      const parsedConfig = JSON.parse(pgConfigJson) as Record<string, unknown>;
      const created = await adminSavePlayground({
        track_id: selectedTrackId,
        title: pgTitle.trim(),
        component_key: pgType,
        config: parsedConfig,
        status: 'published',
        display_order: playgrounds.length,
      });
      setPlaygrounds((prev) => [...prev, created]);
      setPgTitle('');
      notify('Playground saved.');
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid JSON config or save failed.'));
    }
  };

  const handleSaveDiagram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrackId || !diagTitle.trim() || !diagSource.trim()) return;
    try {
      const created = await adminSaveDiagram({
        track_id: selectedTrackId,
        title: diagTitle.trim(),
        diagram_type: diagType,
        diagram_source: diagSource,
        status: 'published',
        display_order: diagrams.length,
      });
      setDiagrams((prev) => [...prev, created]);
      setDiagTitle('');
      notify('Diagram saved.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save diagram.'));
    }
  };

  const handleAddAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrackId || !newAssessTitle.trim()) return;
    try {
      const created = await adminSaveAssessment({
        track_id: selectedTrackId,
        title: newAssessTitle.trim(),
        status: 'draft',
      });
      setAssessments((prev) => [created, ...prev]);
      setSelectedAssessmentId(created.id);
      setNewAssessTitle('');
      notify('Assessment created.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create assessment.'));
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssessmentId || !newQText.trim() || !newQOpt1.trim() || !newQOpt2.trim()) return;
    try {
      await adminSaveQuestionWithOptions(selectedAssessmentId, newQText.trim(), 10, [
        { text: newQOpt1.trim(), isCorrect: true },
        { text: newQOpt2.trim(), isCorrect: false },
      ]);
      const updated = await adminListAssessmentQuestions(selectedAssessmentId);
      setQuestions(updated);
      setNewQText('');
      setNewQOpt1('');
      setNewQOpt2('');
      notify('Question & answer key saved.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save question.'));
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrackId || !resTitle.trim()) return;
    const slug = resTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (resources.some((r) => r.slug === slug)) {
      setError(`Duplicate resource: "${resTitle.trim()}" already exists in this track.`);
      return;
    }
    try {
      let created = await adminSaveResource({
        track_id: selectedTrackId,
        title: resTitle.trim(),
        slug,
        resource_type: resType,
        external_url: resUrl.trim() || null,
        short_description: resDesc.trim() || null,
        status: 'published',
        display_order: resources.length,
      });
      if (resFile) {
        const uploaded = await uploadResourceFile(created.id, resFile);
        created = await adminSaveResource({
          ...created,
          storage_bucket: uploaded.bucket,
          storage_path: uploaded.path,
        });
      }
      setResources((prev) => [created, ...prev]);
      setResTitle('');
      setResUrl('');
      setResDesc('');
      setResFile(null);
      notify('Resource saved.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save resource.'));
    }
  };

  const handleExportResources = () => {
    const payload = {
      schemaVersion: 1,
      trackId: selectedTrackId,
      exportedAt: new Date().toISOString(),
      resources: resources.map((r) => ({
        title: r.title,
        slug: r.slug,
        resource_type: r.resource_type,
        short_description: r.short_description,
        external_url: r.external_url,
        tags: r.tags,
        status: r.status,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mlflow-resources-export.json';
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${resources.length} resources.`);
  };

  const importResourcesFromJson = async (rawJson: string) => {
    if (!selectedTrackId) return;
    try {
      const parsed = JSON.parse(rawJson) as {
        resources?: Array<Partial<LearningResourceRow> & { page?: string }>;
      };
      const list = Array.isArray(parsed.resources)
        ? parsed.resources
        : Array.isArray(parsed)
          ? (parsed as Array<Partial<LearningResourceRow> & { page?: string }>)
          : null;
      if (!list) throw new Error('Invalid JSON: expected { "resources": [...] }.');

      let imported = 0;
      let skipped = 0;
      const existingSlugs = new Set(resources.map((r) => r.slug));

      for (const item of list) {
        if (!item.title) {
          skipped++;
          continue;
        }
        const targetTrack = item.page
          ? tracks.find((t) => t.slug.toLowerCase() === item.page!.trim().toLowerCase())
          : undefined;
        const targetTrackId = targetTrack?.id || selectedTrackId;
        const slug = (item.slug || item.title).toLowerCase().replace(/[^a-z0-9]+/g, '-');
        if (targetTrackId === selectedTrackId && existingSlugs.has(slug)) {
          skipped++;
          continue;
        }
        const created = await adminSaveResource({
          track_id: targetTrackId,
          title: item.title,
          slug,
          resource_type: item.resource_type || 'article',
          short_description: item.short_description ?? null,
          external_url: item.external_url ?? null,
          tags: item.tags ?? [],
          status: item.status ?? 'published',
        });
        if (targetTrackId === selectedTrackId) {
          existingSlugs.add(slug);
          setResources((prev) => [created, ...prev]);
        }
        imported++;
      }
      setBulkReport(`Imported ${imported} resource(s), skipped ${skipped} duplicate/invalid item(s).`);
    } catch (err) {
      setError(getErrorMessage(err, 'Bulk import failed.'));
    }
  };

  const handleBulkImportResources = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await importResourcesFromJson(await file.text());
  };

  return (
    <div className="admin-studio">
      <aside className={`admin-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="admin-sidebar__brand">
          {!sidebarCollapsed && <span>ML Flow Admin</span>}
          <button
            type="button"
            className="admin-icon-btn"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title="Toggle sidebar"
          >
            {sidebarCollapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="admin-sidebar__nav">
          {SIDEBAR_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`admin-nav-btn ${section === item.id ? 'active' : ''}`}
              onClick={() => setSection(item.id)}
              title={item.label}
            >
              <span>{item.icon}</span>
              {!sidebarCollapsed && <span>{item.label}</span>}
            </button>
          ))}
        </nav>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div>
            <h1 className="admin-topbar__title">
              {SIDEBAR_ITEMS.find((i) => i.id === section)?.label}
            </h1>
            <small className="admin-topbar__sub">Signed in as {session?.user.email}</small>
          </div>
          <div className="admin-topbar__actions">
            <select
              className="admin-select"
              value={selectedTrackId}
              onChange={(e) => setSelectedTrackId(e.target.value)}
            >
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  Track: {t.title} ({t.status})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="admin-btn"
              onClick={() => {
                window.history.pushState({}, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
            >
              User App
            </button>
            <button type="button" className="admin-btn danger" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </header>

        <div className="admin-content">
          {error && (
            <div className="admin-banner error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')}>✕</button>
            </div>
          )}
          {feedback && <div className="admin-banner success">{feedback}</div>}
          {loading && <p className="admin-muted">Loading...</p>}

          {section === 'overview' && stats && (
            <div className="admin-stats-grid">
              <div className="admin-stat-card"><span>Learning Tracks</span><strong>{stats.tracksCount}</strong></div>
              <div className="admin-stat-card"><span>Published Concepts</span><strong>{stats.publishedConcepts}</strong></div>
              <div className="admin-stat-card"><span>Draft Concepts</span><strong>{stats.draftConcepts}</strong></div>
              <div className="admin-stat-card"><span>Roadmap Stages</span><strong>{stats.stagesCount}</strong></div>
              <div className="admin-stat-card"><span>Roadmap Lessons</span><strong>{stats.lessonsCount}</strong></div>
              <div className="admin-stat-card"><span>Playgrounds</span><strong>{stats.playgroundsCount}</strong></div>
              <div className="admin-stat-card"><span>Diagrams</span><strong>{stats.diagramsCount}</strong></div>
              <div className="admin-stat-card"><span>Assessments / Qs</span><strong>{stats.assessmentsCount} / {stats.questionsCount}</strong></div>
            </div>
          )}

          {section === 'tracks' && (
            <div className="admin-panel">
              <h3>Learning Tracks</h3>
              <div className="admin-list">
                {tracks.map((t) => (
                  <div key={t.id} className="admin-row">
                    <div>
                      <strong>{t.title}</strong>
                      <small>{t.slug} · {t.description || 'No description'}</small>
                    </div>
                    <div className="admin-row__actions">
                      <span className={`admin-status ${t.status}`}>{t.status}</span>
                      <button type="button" className="admin-btn" onClick={() => void handleTrackStatus(t, 'published')}>Publish</button>
                      <button type="button" className="admin-btn" onClick={() => void handleTrackStatus(t, 'draft')}>Draft</button>
                      <button type="button" className="admin-btn" onClick={() => void handleTrackStatus(t, 'archived')}>Archive</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'roadmap' && (
            <div className="admin-two-col">
              <div className="admin-panel">
                <h3>Stages</h3>
                <form className="admin-inline-form" onSubmit={(e) => void handleAddStage(e)}>
                  <input className="admin-input" placeholder="New stage title..." value={newStageTitle} onChange={(e) => setNewStageTitle(e.target.value)} />
                  <button className="admin-btn primary" type="submit">+ Add Stage</button>
                </form>
                <div className="admin-list">
                  {stages.map((s) => (
                    <div key={s.id} className={`admin-row ${selectedStageId === s.id ? 'selected' : ''}`} onClick={() => setSelectedStageId(s.id)}>
                      <div><strong>{s.title}</strong><small>{s.status}</small></div>
                      <button type="button" className="admin-btn danger" onClick={(e) => { e.stopPropagation(); void adminDeleteStage(s.id).then(() => setStages((p) => p.filter((x) => x.id !== s.id))); }}>Delete</button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="admin-panel">
                <h3>Lessons in Selected Stage</h3>
                <form className="admin-inline-form" onSubmit={(e) => void handleAddLesson(e)}>
                  <input className="admin-input" placeholder="New lesson title..." value={newLessonTitle} onChange={(e) => setNewLessonTitle(e.target.value)} />
                  <button className="admin-btn primary" type="submit">+ Add Lesson</button>
                </form>
                <div className="admin-list">
                  {lessons.map((l) => (
                    <div key={l.id} className="admin-row">
                      <div><strong>{l.title}</strong><small>{l.difficulty} · {l.estimated_minutes}m</small></div>
                      <button type="button" className="admin-btn danger" onClick={() => void adminDeleteLesson(l.id).then(() => setLessons((p) => p.filter((x) => x.id !== l.id)))}>Delete</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'encyclopedia' && (
            <div className="admin-two-col">
              <div className="admin-panel">
                <h3>Concepts</h3>
                <form className="admin-form" onSubmit={(e) => void handleAddConcept(e)}>
                  <input className="admin-input" placeholder="Concept title..." value={newConceptTitle} onChange={(e) => setNewConceptTitle(e.target.value)} />
                  <input className="admin-input" placeholder="Short summary..." value={newConceptSummary} onChange={(e) => setNewConceptSummary(e.target.value)} />
                  <button className="admin-btn primary" type="submit">+ Create Concept</button>
                </form>
                <div className="admin-list">
                  {concepts.map((c) => (
                    <div key={c.id} className={`admin-row ${selectedConcept?.id === c.id ? 'selected' : ''}`} onClick={() => setSelectedConcept(c)}>
                      <div><strong>{c.title}</strong><small>{c.status} · {c.difficulty}</small></div>
                      <div className="admin-row__actions">
                        <button type="button" className="admin-btn" onClick={(e) => { e.stopPropagation(); void adminSaveConcept({ ...c, status: c.status === 'published' ? 'draft' : 'published' }).then((u) => setConcepts((p) => p.map((x) => (x.id === u.id ? u : x)))); }}>
                          {c.status === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button type="button" className="admin-btn danger" onClick={(e) => { e.stopPropagation(); void adminDeleteConcept(c.id).then(() => setConcepts((p) => p.filter((x) => x.id !== c.id))); }}>Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="admin-panel">
                <h3>{selectedConcept ? `Sections: ${selectedConcept.title}` : 'Select a Concept'}</h3>
                {selectedConcept && (
                  <>
                    <form className="admin-form" onSubmit={(e) => void handleAddConceptSection(e)}>
                      <input className="admin-input" placeholder="Section title (e.g. How It Works)..." value={newSectionTitle} onChange={(e) => setNewSectionTitle(e.target.value)} />
                      <textarea className="admin-input" rows={3} placeholder="Section content..." value={newSectionText} onChange={(e) => setNewSectionText(e.target.value)} />
                      <button className="admin-btn primary" type="submit">+ Add Section</button>
                    </form>
                    <div className="admin-list">
                      {conceptSections.map((sec) => (
                        <div key={sec.id} className="admin-section-preview">
                          <strong>{sec.title}</strong>
                          <ContentBlockRenderer blocks={sec.content_blocks} />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {section === 'playgrounds' && (
            <div className="admin-two-col">
              <div className="admin-panel">
                <h3>Interactive Playground Builder</h3>
                <form className="admin-form" onSubmit={(e) => void handleSavePlayground(e)}>
                  <input className="admin-input" placeholder="Playground title..." value={pgTitle} onChange={(e) => setPgTitle(e.target.value)} />
                  <select className="admin-select" value={pgType} onChange={(e) => setPgType(e.target.value)}>
                    {SUPPORTED_PLAYGROUND_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <textarea className="admin-input" rows={5} value={pgConfigJson} onChange={(e) => setPgConfigJson(e.target.value)} />
                  <button className="admin-btn primary" type="submit">Save Playground</button>
                </form>
              </div>
              <div className="admin-panel">
                <h3>Saved Playgrounds ({playgrounds.length})</h3>
                <div className="admin-list">
                  {playgrounds.map((pg) => (
                    <div key={pg.id} className="admin-row">
                      <div><strong>{pg.title}</strong><small>{pg.component_key} · {pg.status}</small></div>
                      <button type="button" className="admin-btn danger" onClick={() => void adminDeletePlayground(pg.id).then(() => setPlaygrounds((p) => p.filter((x) => x.id !== pg.id)))}>Delete</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'diagrams' && (
            <div className="admin-two-col">
              <div className="admin-panel">
                <h3>Architecture & Diagrams</h3>
                <form className="admin-form" onSubmit={(e) => void handleSaveDiagram(e)}>
                  <input className="admin-input" placeholder="Diagram title..." value={diagTitle} onChange={(e) => setDiagTitle(e.target.value)} />
                  <select className="admin-select" value={diagType} onChange={(e) => setDiagType(e.target.value)}>
                    <option value="mermaid">Mermaid</option>
                    <option value="architecture_json">Architecture JSON</option>
                  </select>
                  <textarea className="admin-input" rows={6} value={diagSource} onChange={(e) => setDiagSource(e.target.value)} />
                  <button className="admin-btn primary" type="submit">Save Diagram</button>
                </form>
              </div>
              <div className="admin-panel">
                <h3>Saved Diagrams ({diagrams.length})</h3>
                <div className="admin-list">
                  {diagrams.map((d) => (
                    <div key={d.id} className="admin-row">
                      <div><strong>{d.title}</strong><small>{d.diagram_type} · {d.status}</small></div>
                      <button type="button" className="admin-btn danger" onClick={() => void adminDeleteDiagram(d.id).then(() => setDiagrams((p) => p.filter((x) => x.id !== d.id)))}>Delete</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'assessments' && (
            <div className="admin-two-col">
              <div className="admin-panel">
                <h3>Assessments</h3>
                <form className="admin-inline-form" onSubmit={(e) => void handleAddAssessment(e)}>
                  <input className="admin-input" placeholder="New assessment title..." value={newAssessTitle} onChange={(e) => setNewAssessTitle(e.target.value)} />
                  <button className="admin-btn primary" type="submit">+ Create</button>
                </form>
                <div className="admin-list">
                  {assessments.map((a) => (
                    <div key={a.id} className={`admin-row ${selectedAssessmentId === a.id ? 'selected' : ''}`} onClick={() => setSelectedAssessmentId(a.id)}>
                      <div><strong>{a.title}</strong><small>{a.status} · Pass: {a.passing_percentage}%</small></div>
                      <button type="button" className="admin-btn danger" onClick={(e) => { e.stopPropagation(); void adminDeleteAssessment(a.id).then(() => setAssessments((p) => p.filter((x) => x.id !== a.id))); }}>Delete</button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="admin-panel">
                <h3>Questions ({questions.length})</h3>
                {selectedAssessmentId && (
                  <form className="admin-form" onSubmit={(e) => void handleAddQuestion(e)}>
                    <input className="admin-input" placeholder="Question text..." value={newQText} onChange={(e) => setNewQText(e.target.value)} />
                    <input className="admin-input" placeholder="Correct option..." value={newQOpt1} onChange={(e) => setNewQOpt1(e.target.value)} />
                    <input className="admin-input" placeholder="Distractor option..." value={newQOpt2} onChange={(e) => setNewQOpt2(e.target.value)} />
                    <button className="admin-btn primary" type="submit">+ Add Question</button>
                  </form>
                )}
                <div className="admin-list">
                  {questions.map((q) => (
                    <div key={q.id} className="admin-row">
                      <div><strong>{q.question_text}</strong><small>{q.points} pts</small></div>
                      <button type="button" className="admin-btn danger" onClick={() => void adminDeleteQuestion(q.id).then(() => setQuestions((p) => p.filter((x) => x.id !== q.id)))}>Delete</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'resources' && (
            <div className="admin-two-col">
              <div className="admin-panel">
                <h3>Add Learning Resource</h3>
                <form className="admin-form" onSubmit={(e) => void handleAddResource(e)}>
                  <input className="admin-input" placeholder="Resource title *" value={resTitle} onChange={(e) => setResTitle(e.target.value)} required />
                  <select className="admin-select" value={resType} onChange={(e) => setResType(e.target.value)}>
                    <option value="article">Article</option>
                    <option value="paper">Paper</option>
                    <option value="book">Book</option>
                    <option value="video">Video</option>
                    <option value="pdf">PDF</option>
                  </select>
                  <input className="admin-input" placeholder="External URL (optional)" value={resUrl} onChange={(e) => setResUrl(e.target.value)} />
                  <textarea className="admin-input" rows={3} placeholder="Short description..." value={resDesc} onChange={(e) => setResDesc(e.target.value)} />
                  <input type="file" className="admin-input" onChange={(e) => setResFile(e.target.files?.[0] ?? null)} />
                  <button className="admin-btn primary" type="submit">+ Save Resource</button>
                </form>
              </div>
              <div className="admin-panel">
                <h3>Track Resources ({resources.length})</h3>
                <div className="admin-list">
                  {resources.map((r) => (
                    <div key={r.id} className="admin-row">
                      <div><strong>{r.title}</strong><small>{r.resource_type} · {r.status}</small></div>
                      <button type="button" className="admin-btn danger" onClick={() => void adminDeleteResource(r).then(() => setResources((p) => p.filter((x) => x.id !== r.id)))}>Delete</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'import_export' && (
            <div className="admin-panel">
              <h3>Bulk Import &amp; Export Resources</h3>
              <p className="admin-muted">
                Include <code>&quot;page&quot;: &quot;EDA&quot; | &quot;ML&quot; | &quot;DL&quot;</code> in each resource to route it to its specific page.
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className="admin-btn primary" onClick={handleExportResources}>
                  Export Track Resources (JSON)
                </button>
                <label className="admin-btn" style={{ cursor: 'pointer' }}>
                  Choose JSON File
                  <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={(e) => void handleBulkImportResources(e)} />
                </label>
              </div>
              <textarea
                className="admin-input"
                rows={10}
                value={bulkJsonText}
                onChange={(e) => setBulkJsonText(e.target.value)}
              />
              <div>
                <button
                  type="button"
                  className="admin-btn primary"
                  onClick={() => void importResourcesFromJson(bulkJsonText)}
                >
                  Import from JSON Code
                </button>
              </div>
              {bulkReport && <p className="admin-banner success">{bulkReport}</p>}
            </div>
          )}

          {section === 'analytics' && stats && (
            <div className="admin-panel">
              <h3>Learning Analytics</h3>
              <div className="admin-stats-grid">
                <div className="admin-stat-card"><span>Lesson Completions</span><strong>{stats.lessonCompletions}</strong></div>
                <div className="admin-stat-card"><span>Concept Completions</span><strong>{stats.conceptCompletions}</strong></div>
              </div>
            </div>
          )}

          {section === 'settings' && (
            <div className="admin-panel">
              <h3>Admin Studio Settings</h3>
              <p className="admin-muted">Administrator: {session?.user.email}</p>
              <p className="admin-muted">Authorization: Verified via Supabase `is_admin()` RPC against `private.admin_users`.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
