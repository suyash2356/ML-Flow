import { useEffect, useState } from 'react';
import { useAuth } from '../Auth/AuthContext';
import {
  fetchPublishedTrackBundle,
  fetchUserLessonProgress,
  type LearningDiagramRow,
  type LearningPlaygroundRow,
} from '../../services/learning';
import type {
  LearningStage,
  EncyclopediaCardData,
  LearningModuleNode,
  LearningCategory,
  DatasetItem,
  NavigationPage,
  Project,
} from '../../types';
import { MOCK_DATASETS } from '../../config/mockData';
import { LearningHero } from './LearningHero';
import { LearningPathRail } from './LearningPathRail';
import { AlgorithmCard } from './AlgorithmCard';
import { AlgorithmDetailPanel } from './AlgorithmDetailPanel';
import { GuidedProjectWizard } from './GuidedProjectWizard';
import { ResourcesTab } from './ResourcesTab';
import { CommunityInContext } from './CommunityInContext';
import { AssessmentSection } from './AssessmentSection';
import './LearningTemplatePage.css';

interface LearningTemplatePageProps {
  category: LearningCategory;
  pageTitle: string;
  pageSubtitle: string;
  categoryBadge: string;
  levelBadge: string;
  progressPercentage: number;
  stages?: LearningStage[];
  cards?: EncyclopediaCardData[];
  defaultTab?: 'roadmap' | 'encyclopedia' | 'wizard' | 'resources' | 'community' | 'assessment';
  onOpenWorkspace?: (project: Project, options?: { readOnly?: boolean; returnTo?: NavigationPage }) => void;
}

export const LearningTemplatePage: React.FC<LearningTemplatePageProps> = ({
  category,
  pageTitle,
  pageSubtitle,
  categoryBadge,
  levelBadge,
  progressPercentage,
  stages: propStages,
  cards: propCards,
  defaultTab = 'roadmap',
  onOpenWorkspace,
}) => {
  const { session } = useAuth();
  const [liveTrackId, setLiveTrackId] = useState('');
  const [liveStages, setLiveStages] = useState<LearningStage[]>(propStages ?? []);
  const [liveCards, setLiveCards] = useState<EncyclopediaCardData[]>(propCards ?? []);
  const [livePlaygrounds, setLivePlaygrounds] = useState<LearningPlaygroundRow[]>([]);
  const [liveDiagrams, setLiveDiagrams] = useState<LearningDiagramRow[]>([]);
  const [loadingTrack, setLoadingTrack] = useState(!propStages || !propCards);
  const [trackError, setTrackError] = useState('');

  useEffect(() => {
    if (propStages && propCards) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoadingTrack(true);
      setTrackError('');
      try {
        const [bundle, completedLessons] = await Promise.all([
          fetchPublishedTrackBundle(category),
          session?.user.id ? fetchUserLessonProgress(session.user.id) : Promise.resolve(new Set<string>()),
        ]);
        if (!active) return;
        if (!bundle) {
          setLiveTrackId('');
          setLiveStages([]);
          setLiveCards([]);
          return;
        }
        setLiveTrackId(bundle.track.id);
        const mappedStages: LearningStage[] = bundle.stages.map((st) => ({
          id: st.id as LearningStage['id'],
          title: st.title,
          subtitle: st.subtitle || '',
          modules: bundle.lessons
            .filter((l) => l.stage_id === st.id)
            .map((l) => ({
              id: l.id,
              title: l.title,
              category,
              stageId: st.id as LearningStage['id'],
              difficulty: l.difficulty as LearningModuleNode['difficulty'],
              estimatedMinutes: l.estimated_minutes,
              completed: completedLessons.has(l.id),
              locked: false,
              encyclopediaId: l.concept_id ?? '',
            })),
        }));
        const mappedCards: EncyclopediaCardData[] = bundle.concepts.map((c) => ({
          id: c.id,
          stageId: 'stage-1' as EncyclopediaCardData['stageId'],
          icon: '📘',
          title: c.title,
          category,
          difficulty: c.difficulty as EncyclopediaCardData['difficulty'],
          shortSummary: c.short_description || '',
          whenToUse: '',
          intuition: '',
          mathFormula: '',
          mathExplanation: '',
          pros: [],
          cons: [],
          tags: c.tags ?? [],
          codeSnippet: '',
          codeLanguage: 'python',
          interactiveLabType: undefined,
          content: {
            whatItIs: c.short_description || '',
            whyItExists: '',
            howItWorks: { steps: [] },
            whenToUse: { useCases: [], avoidWhen: [], alternatives: [] },
            pitfalls: [],
            playground: { title: '', description: '', params: [], chartType: 'distribution' },
            realProjectCTA: { label: 'Open in Workspace', templateType: category },
          },
        }));
        setLiveStages(mappedStages);
        setLiveCards(mappedCards);
        setLivePlaygrounds(bundle.playgrounds);
        setLiveDiagrams(bundle.diagrams);
      } catch (err) {
        if (active) {
          setTrackError(err instanceof Error ? err.message : 'Unable to load learning content.');
        }
      } finally {
        if (active) setLoadingTrack(false);
      }
    });
    return () => {
      active = false;
    };
  }, [category, propStages, propCards, session?.user.id]);

  const stages = propStages ?? liveStages;
  const cards = propCards ?? liveCards;
  const [activeTab, setActiveTab] = useState<'roadmap' | 'encyclopedia' | 'wizard' | 'resources' | 'community' | 'assessment'>(defaultTab);
  const [selectedModuleId, setSelectedModuleId] = useState<string>('m1');
  const [selectedCard, setSelectedCard] = useState<EncyclopediaCardData | null>(null);

  // Search & Filters for Encyclopedia
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'all' | 'Beginner' | 'Intermediate' | 'Advanced'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Filter categories dynamically from cards
  const categories = ['all', ...Array.from(new Set(cards.map((c) => c.category)))];

  const filteredCards = cards.filter((card) => {
    const matchesSearch =
      card.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      card.shortSummary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      card.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesDiff = selectedDifficulty === 'all' || card.difficulty === selectedDifficulty;
    const matchesCat = selectedCategory === 'all' || card.category === selectedCategory;
    return matchesSearch && matchesDiff && matchesCat;
  });

  const handleSelectModule = (mod: LearningModuleNode) => {
    setSelectedModuleId(mod.id);
    const match = cards.find((c) => c.id.toLowerCase() === mod.id.toLowerCase());
    if (match) {
      setSelectedCard(match);
      setActiveTab('encyclopedia');
    }
  };

  const wizardCategory: LearningCategory = category;

  return (
    <div className="learning-template-page">
      {/* Top Hero Banner */}
      <LearningHero
        category={category}
        title={pageTitle}
        subtitle={pageSubtitle}
        categoryBadge={categoryBadge}
        levelBadge={levelBadge}
        progressPercentage={progressPercentage}
        onResume={() => {
          setActiveTab('encyclopedia');
          if (cards.length > 0) setSelectedCard(cards[0]);
        }}
        onStartGuidedProject={() => {
          setActiveTab('wizard');
        }}
      />

      {/* Main Content Area */}
      <div className="learning-content-layout">
        <main className="learning-main-area">
          {/* Section Navigation Tabs (6 tabs) */}
          <div className="learning-section-tabs">
            <button
              className={`sec-tab-btn ${activeTab === 'roadmap' ? 'active' : ''}`}
              onClick={() => setActiveTab('roadmap')}
            >
              🗺️ Learning Roadmap
            </button>
            <button
              className={`sec-tab-btn ${activeTab === 'encyclopedia' ? 'active' : ''}`}
              onClick={() => setActiveTab('encyclopedia')}
            >
              📚 Encyclopedia ({cards.length})
            </button>
            <button
              className={`sec-tab-btn ${activeTab === 'wizard' ? 'active' : ''}`}
              onClick={() => setActiveTab('wizard')}
            >
              ⚡ Guided Project Builder
            </button>
            <button
              className={`sec-tab-btn ${activeTab === 'resources' ? 'active' : ''}`}
              onClick={() => setActiveTab('resources')}
            >
              📚 Resources
            </button>
            <button
              className={`sec-tab-btn ${activeTab === 'community' ? 'active' : ''}`}
              onClick={() => setActiveTab('community')}
            >
              👥 Community Hub
            </button>
            <button
              className={`sec-tab-btn ${activeTab === 'assessment' ? 'active' : ''}`}
              onClick={() => setActiveTab('assessment')}
            >
              📝 Assessment & Cert
            </button>
          </div>

          {/* TAB 1: LEARNING ROADMAP */}
          {activeTab === 'roadmap' && (
            loadingTrack ? (
              <p style={{ color: '#99a2b4', fontSize: '0.85rem' }}>Loading {category} curriculum...</p>
            ) : trackError ? (
              <p style={{ color: '#fca5a5', fontSize: '0.85rem' }}>{trackError}</p>
            ) : (
              <LearningPathRail
                stages={stages}
                cards={cards}
                activeModuleId={selectedModuleId}
                onSelectModule={handleSelectModule}
              />
            )
          )}

          {/* TAB 1: ENCYCLOPEDIA */}
          {activeTab === 'encyclopedia' && (
            <div className="encyclopedia-view-container">
              {/* Search & Filter Toolbar */}
              <div className="encyclopedia-toolbar">
                <div className="search-box">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search concepts, algorithms, parameters..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button className="clear-search-btn" onClick={() => setSearchQuery('')}>×</button>
                  )}
                </div>

                <div className="filters-group">
                  <div className="filter-item">
                    <label>Difficulty:</label>
                    <select
                      value={selectedDifficulty}
                      onChange={(e) => setSelectedDifficulty(e.target.value as 'all' | 'Beginner' | 'Intermediate' | 'Advanced')}
                    >
                      <option value="all">All Levels</option>
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                    </select>
                  </div>

                  <div className="filter-item">
                    <label>Category:</label>
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat === 'all' ? 'All Categories' : cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Cards Grid */}
              <div className="encyclopedia-grid">
                {filteredCards.length > 0 ? (
                  filteredCards.map((card) => (
                    <AlgorithmCard
                      key={card.id}
                      card={card}
                      onOpenDetail={(c) => setSelectedCard(c)}
                    />
                  ))
                ) : (
                  <div className="encyclopedia-empty">
                    <p>No algorithms or concepts matched "{searchQuery}".</p>
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedDifficulty('all');
                        setSelectedCategory('all');
                      }}
                    >
                      Reset Filters
                    </button>
                  </div>
                )}
              </div>

              {(livePlaygrounds.length > 0 || liveDiagrams.length > 0) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.25rem' }}>
                  {livePlaygrounds.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      <h4 style={{ margin: 0, color: '#edf0f5', fontSize: '0.95rem' }}>🎛️ Interactive Playgrounds</h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem' }}>
                        {livePlaygrounds.map((pg) => (
                          <div key={pg.id} style={{ padding: '0.9rem', background: '#141a26', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px' }}>
                            <strong style={{ color: '#e8a85c', fontSize: '0.88rem' }}>{pg.title}</strong>
                            <p style={{ margin: '0.3rem 0 0', fontSize: '0.78rem', color: '#99a2b4' }}>
                              Component: {pg.component_key}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {liveDiagrams.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      <h4 style={{ margin: 0, color: '#edf0f5', fontSize: '0.95rem' }}>📐 Architecture &amp; Diagrams</h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
                        {liveDiagrams.map((dg) => (
                          <div key={dg.id} style={{ padding: '0.9rem', background: '#141a26', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px' }}>
                            <strong style={{ color: '#e8a85c', fontSize: '0.88rem' }}>{dg.title}</strong>
                            <pre style={{ margin: '0.5rem 0 0', padding: '0.6rem', background: '#0b1018', borderRadius: '6px', color: '#cbd5e1', fontSize: '0.75rem', overflowX: 'auto' }}>
                              {dg.diagram_source}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: GUIDED PROJECT BUILDER */}
          {activeTab === 'wizard' && (
            <GuidedProjectWizard
              category={wizardCategory}
              datasets={MOCK_DATASETS as DatasetItem[]}
              onStartProject={(cfg) => {
                alert(`Exporting "${cfg.name}" using dataset "${cfg.dataset}" to visual canvas workspace!`);
              }}
            />
          )}

          {/* TAB 3: RESOURCES */}
          {activeTab === 'resources' && (
            <ResourcesTab trackId={liveTrackId} />
          )}

          {/* TAB 4: COMMUNITY IN CONTEXT */}
          {activeTab === 'community' && (
            <CommunityInContext
              topicTitle={pageTitle}
              category={category}
              onInspectProject={(proj) =>
                onOpenWorkspace?.(proj, {
                  readOnly: true,
                  returnTo: category.toLowerCase() as NavigationPage,
                })
              }
            />
          )}

          {/* TAB 5: ASSESSMENT & CERTIFICATION */}
          {activeTab === 'assessment' && (
            <AssessmentSection
              moduleTitle={pageTitle}
              stageName={stages[0]?.title || 'Foundation'}
            />
          )}
        </main>
      </div>

      {/* 7-Tab Detail Modal for Encyclopedia Cards */}
      {selectedCard && (
        <AlgorithmDetailPanel
          card={selectedCard}
          onClose={() => setSelectedCard(null)}
          onUseInProject={(c) => {
            alert(`Opening ML Flow workspace template preconfigured for: ${c.title}`);
            setSelectedCard(null);
          }}
        />
      )}
    </div>
  );
};
