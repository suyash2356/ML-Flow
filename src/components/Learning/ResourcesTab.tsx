import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../Auth/AuthContext';
import { Modal } from '../Modal';
import {
  getResourceSignedUrl,
  listPublishedResources,
  listResourceRatings,
  recordResourceView,
  upsertResourceRating,
  type LearningResourceRow,
  type ResourceRatingRow,
} from '../../services/resources';

export function ResourcesTab({ trackId }: { trackId: string }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [resources, setResources] = useState<LearningResourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [selected, setSelected] = useState<LearningResourceRow | null>(null);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [ratings, setRatings] = useState<ResourceRatingRow[]>([]);
  const [myRating, setMyRating] = useState(5);
  const [myReview, setMyReview] = useState('');
  const [savingRating, setSavingRating] = useState(false);

  useEffect(() => {
    if (!trackId) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError('');
      try {
        const list = await listPublishedResources(trackId);
        if (active) setResources(list);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load resources.');
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [trackId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      const matchesType = typeFilter === 'all' || r.resource_type === typeFilter;
      const matchesQ =
        !q ||
        r.title.toLowerCase().includes(q) ||
        (r.short_description || '').toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q));
      return matchesType && matchesQ;
    });
  }, [resources, search, typeFilter]);

  const openResource = async (res: LearningResourceRow) => {
    setSelected(res);
    setSignedUrl(null);
    setRatings([]);
    if (userId) {
      void recordResourceView(res.id).catch(() => {});
    }
    if (res.storage_path) {
      void getResourceSignedUrl(res.storage_path, res.storage_bucket || 'learning-resources')
        .then(setSignedUrl)
        .catch(() => {});
    }
    void listResourceRatings(res.id)
      .then((list) => {
        setRatings(list);
        const mine = list.find((r) => r.user_id === userId);
        if (mine) {
          setMyRating(mine.rating);
          setMyReview(mine.review || '');
        }
      })
      .catch(() => {});
  };

  const handleSaveRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !userId || savingRating) return;
    setSavingRating(true);
    try {
      const saved = await upsertResourceRating(selected.id, userId, myRating, myReview);
      setRatings((prev) => [saved, ...prev.filter((r) => r.user_id !== userId)]);
    } finally {
      setSavingRating(false);
    }
  };

  if (loading) return <p style={{ color: '#99a2b4', fontSize: '0.85rem' }}>Loading resources...</p>;
  if (error) return <p style={{ color: '#fca5a5', fontSize: '0.85rem' }}>{error}</p>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <input
          type="text"
          className="form-input"
          style={{ flex: 1, minWidth: '220px' }}
          placeholder="Search books, papers, guides, tags..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="form-input"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="all">All Types</option>
          <option value="article">Article</option>
          <option value="paper">Paper</option>
          <option value="book">Book</option>
          <option value="video">Video</option>
          <option value="pdf">PDF</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <p style={{ color: '#7c879b', fontSize: '0.85rem' }}>No published resources for this track yet.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
          {filtered.map((res) => (
            <div
              key={res.id}
              onClick={() => void openResource(res)}
              style={{
                padding: '1rem',
                background: '#141a26',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '10px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.7rem', color: '#e8a85c', fontWeight: 600 }}>
                  {res.resource_type.toUpperCase()}
                </span>
                {res.is_featured && (
                  <span style={{ fontSize: '0.7rem', color: '#34d399', fontWeight: 600 }}>★ Featured</span>
                )}
              </div>
              <strong style={{ color: '#fff', fontSize: '0.95rem' }}>{res.title}</strong>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#99a2b4' }}>
                {res.short_description || 'Click to view details'}
              </p>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {res.tags.slice(0, 3).map((t) => (
                  <span key={t} style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
                    #{t}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || 'Resource Details'}
      >
        {selected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {selected.authors && <small style={{ color: '#99a2b4' }}>Authors: {selected.authors}</small>}
            <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.86rem', lineHeight: 1.5 }}>
              {selected.detailed_description || selected.short_description}
            </p>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              {selected.external_url && (
                <a
                  href={selected.external_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  Open External Resource →
                </a>
              )}
              {signedUrl && (
                <a
                  href={signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                  style={{ textDecoration: 'none' }}
                >
                  Open Attached File →
                </a>
              )}
            </div>

            <form onSubmit={(e) => void handleSaveRating(e)} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <strong style={{ fontSize: '0.85rem', color: '#fff' }}>Rate &amp; Review ({ratings.length})</strong>
              <select className="form-input" value={myRating} onChange={(e) => setMyRating(Number(e.target.value))}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} ★</option>
                ))}
              </select>
              <textarea
                className="form-input"
                rows={2}
                placeholder="Write a review (optional)..."
                value={myReview}
                onChange={(e) => setMyReview(e.target.value)}
              />
              <button type="submit" className="btn-primary" disabled={savingRating}>
                {savingRating ? 'Saving...' : 'Submit Rating'}
              </button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
