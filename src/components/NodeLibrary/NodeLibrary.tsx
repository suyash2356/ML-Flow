import { useMemo, useState } from 'react';
import type { CanvasNodeData } from '../../types';
import './NodeLibrary.css';

type NodeType = CanvasNodeData['type'];

interface LibraryItem {
  name: string;
  description: string;
  type: NodeType;
  category: string;
}

const NODE_CATALOG: LibraryItem[] = [
  // Data / Input
  { category: 'Data Input', name: 'CSV Dataset', description: 'Load tabular data from a CSV file', type: 'input' },
  { category: 'Data Input', name: 'Excel Dataset', description: 'Read sheets from XLSX workbooks', type: 'input' },
  { category: 'Data Input', name: 'JSON Dataset', description: 'Import structured JSON records', type: 'input' },
  { category: 'Data Input', name: 'Database Input', description: 'Query rows from a connected DB', type: 'input' },

  // Preprocessing & Feature Engineering
  { category: 'Preprocessing', name: 'Preprocess', description: 'Clean, normalize & scale values', type: 'preprocessing' },
  { category: 'Preprocessing', name: 'Missing values', description: 'Fill or drop null/empty records', type: 'preprocessing' },
  { category: 'Preprocessing', name: 'Feature builder', description: 'Create & encode new features', type: 'preprocessing' },
  { category: 'Preprocessing', name: 'Train/Test Split', description: 'Split data (e.g. 80/20 stratified)', type: 'preprocessing' },
  { category: 'Preprocessing', name: 'Python step', description: 'Run custom Python transformation', type: 'preprocessing' },

  // ML & DL Models
  { category: 'ML & DL Models', name: 'Random Forest', description: 'Ensemble decision trees for tabular ML', type: 'model' },
  { category: 'ML & DL Models', name: 'XGBoost', description: 'High-accuracy gradient boosted trees', type: 'model' },
  { category: 'ML & DL Models', name: 'SVM', description: 'Support Vector Machine classifier', type: 'model' },
  { category: 'ML & DL Models', name: 'Neural Network', description: 'Configurable dense deep network', type: 'model' },
  { category: 'ML & DL Models', name: 'Conv2D Layer', description: 'Convolutional layer for image tasks', type: 'model' },

  // Evaluation & Output
  { category: 'Evaluation & Output', name: 'Evaluate', description: 'Compute accuracy, F1 & loss metrics', type: 'eval' },
  { category: 'Evaluation & Output', name: 'Confusion Matrix', description: 'Visualize class prediction errors', type: 'eval' },
  { category: 'Evaluation & Output', name: 'Distribution chart', description: 'Inspect feature & target distributions', type: 'eval' },
  { category: 'Evaluation & Output', name: 'Export results', description: 'Save predictions & trained artifacts', type: 'eval' },
];

const STAGE_FILTERS: Array<{ id: 'all' | NodeType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'input', label: 'Data' },
  { id: 'preprocessing', label: 'Prep' },
  { id: 'model', label: 'Model' },
  { id: 'eval', label: 'Eval' },
];

const TYPE_BADGE: Record<NodeType, { icon: string; label: string }> = {
  input: { icon: '📥', label: 'Input' },
  preprocessing: { icon: '🔧', label: 'Prep' },
  model: { icon: '🧠', label: 'Model' },
  eval: { icon: '📊', label: 'Eval' },
};

export function NodeLibrary({
  onAdd,
}: {
  onAdd: (item: { name: string; description: string; type: NodeType }) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | NodeType>('all');

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NODE_CATALOG.filter((item) => {
      const matchesStage = stageFilter === 'all' || item.type === stageFilter;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesStage && matchesQuery;
    });
  }, [query, stageFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, LibraryItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  const handleDragStart = (e: React.DragEvent, item: LibraryItem) => {
    e.dataTransfer.setData(
      'application/mlflow-node',
      JSON.stringify({ name: item.name, description: item.description, type: item.type }),
    );
  };

  if (collapsed) {
    return (
      <aside className="node-library node-library--collapsed" aria-label="Node library">
        <button
          type="button"
          className="node-library__collapse-btn"
          onClick={() => setCollapsed(false)}
          title="Expand Node Library"
        >
          »
        </button>
        <div className="node-library__collapsed-pills">
          {(['input', 'preprocessing', 'model', 'eval'] as NodeType[]).map((t) => (
            <button
              key={t}
              type="button"
              className={`node-library__mini-pill node-library__mini-pill--${t}`}
              title={`Browse ${TYPE_BADGE[t].label} nodes`}
              onClick={() => {
                setStageFilter(t);
                setCollapsed(false);
              }}
            >
              {TYPE_BADGE[t].icon}
            </button>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside className="node-library" aria-label="Node library">
      <div className="node-library__header">
        <div className="node-library__title-wrap">
          <span className="node-library__title">Pipeline Nodes</span>
          <small className="node-library__hint">Click or drag to canvas</small>
        </div>
        <button
          type="button"
          className="node-library__collapse-btn"
          onClick={() => setCollapsed(true)}
          title="Collapse sidebar"
        >
          «
        </button>
      </div>

      <div className="node-library__search-wrap">
        <span className="node-library__search-icon">🔍</span>
        <input
          type="text"
          className="node-library__search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search nodes (e.g. CSV, Split, XGBoost)..."
        />
        {query && (
          <button
            type="button"
            className="node-library__clear-btn"
            onClick={() => setQuery('')}
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
      </div>

      <div className="node-library__filters" role="tablist" aria-label="Filter by stage">
        {STAGE_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={stageFilter === f.id}
            className={`node-library__filter-btn ${
              stageFilter === f.id ? 'active' : ''
            }`}
            onClick={() => setStageFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="node-library__list">
        {grouped.length === 0 ? (
          <p className="node-library__empty">
            No nodes match &ldquo;{query}&rdquo;. Try another keyword.
          </p>
        ) : (
          grouped.map(([category, items]) => (
            <div key={category} className="node-library__group">
              <div className="node-library__group-title">{category}</div>
              <div className="node-library__group-items">
                {items.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    draggable
                    className={`node-library__item node-library__item--${item.type}`}
                    onDragStart={(e) => handleDragStart(e, item)}
                    onClick={() =>
                      onAdd({ name: item.name, description: item.description, type: item.type })
                    }
                    title={`${item.name}: ${item.description}`}
                  >
                    <span className={`node-library__icon node-library__icon--${item.type}`}>
                      {TYPE_BADGE[item.type].icon}
                    </span>
                    <span className="node-library__item-text">
                      <strong>{item.name}</strong>
                      <small>{item.description}</small>
                    </span>
                    <span className="node-library__add-plus">+</span>
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
