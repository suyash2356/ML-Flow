import type { EncyclopediaCardData, LearningModuleNode, LearningStage } from '../../types';
import './LearningPathRail.css';

interface LearningPathRailProps {
  stages: LearningStage[];
  cards?: EncyclopediaCardData[];
  activeModuleId?: string;
  onSelectModule: (module: LearningModuleNode) => void;
}

export function LearningPathRail({
  stages,
  cards = [],
  activeModuleId,
  onSelectModule,
}: LearningPathRailProps) {
  const totalModules = stages.reduce((sum, s) => sum + s.modules.length, 0);
  const completedModules = stages.reduce(
    (sum, s) => sum + s.modules.filter((m) => m.completed).length,
    0,
  );
  const totalMinutes = stages.reduce(
    (sum, s) => sum + s.modules.reduce((mSum, m) => mSum + m.estimatedMinutes, 0),
    0,
  );

  return (
    <section className="learning-path-rail">
      <div className="learning-path-rail__header">
        <div>
          <h3 className="learning-path-rail__title">🗺️ Learning Path Roadmap</h3>
          <span className="learning-path-rail__subtitle">
            Sequential Curriculum · Step-by-step mastery path
          </span>
        </div>
        <div className="learning-path-rail__summary">
          <span className="roadmap-pill">{stages.length} Stages</span>
          <span className="roadmap-pill">
            {completedModules}/{totalModules} Completed
          </span>
          <span className="roadmap-pill">⏱️ ~{Math.round(totalMinutes / 60)}h {totalMinutes % 60}m total</span>
        </div>
      </div>

      <div className="learning-path-rail__stages">
        {stages.map((stage, sIdx) => {
          const stageDone = stage.modules.filter((m) => m.completed).length;
          return (
            <div key={stage.id} className="learning-path-stage">
              <div className="learning-path-stage__header">
                <span className="learning-path-stage__number">{sIdx + 1}</span>
                <div className="learning-path-stage__titles">
                  <strong>{stage.title}</strong>
                  <small>{stage.subtitle}</small>
                </div>
                <span className="learning-path-stage__progress">
                  {stageDone}/{stage.modules.length} done
                </span>
              </div>

              <div className="learning-path-stage__nodes">
                {stage.modules.map((mod) => {
                  const isActive =
                    activeModuleId === mod.id || activeModuleId === mod.encyclopediaId;
                  const linkedCard = cards.find(
                    (c) =>
                      c.id.toLowerCase() === mod.id.toLowerCase() ||
                      (mod.encyclopediaId &&
                        c.id.toLowerCase() === mod.encyclopediaId.toLowerCase()),
                  );

                  return (
                    <button
                      key={mod.id}
                      type="button"
                      className={`learning-path-node ${
                        isActive ? 'learning-path-node--active' : ''
                      } ${mod.completed ? 'learning-path-node--completed' : ''} ${
                        mod.locked ? 'learning-path-node--locked' : ''
                      }`}
                      onClick={() => onSelectModule(mod)}
                      disabled={mod.locked}
                    >
                      <div className="learning-path-node__status-icon">
                        {mod.completed ? '✓' : mod.locked ? '🔒' : '○'}
                      </div>

                      <div className="learning-path-node__info">
                        <div className="learning-path-node__top-row">
                          <span className="learning-path-node__title">{mod.title}</span>
                          <span className="learning-path-node__cta">
                            {mod.locked ? 'Locked' : mod.completed ? 'Review →' : 'Start →'}
                          </span>
                        </div>
                        {linkedCard?.shortSummary && (
                          <p className="learning-path-node__desc">{linkedCard.shortSummary}</p>
                        )}
                        <div className="learning-path-node__meta">
                          <span>⏱️ {mod.estimatedMinutes} min</span>
                          <span>•</span>
                          <span
                            className={`learning-path-node__diff learning-path-node__diff--${mod.difficulty.toLowerCase()}`}
                          >
                            {mod.difficulty}
                          </span>
                          {mod.completed && (
                            <>
                              <span>•</span>
                              <span className="learning-path-node__done-tag">Completed</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
