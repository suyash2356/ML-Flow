import React, { useEffect, useState } from 'react';
import { useAuth } from '../Auth/AuthContext';
import { Modal } from '../Modal';
import type { Project } from '../../types';
import {
  createDiscussion,
  createPeerSolution,
  deleteDiscussion,
  deletePeerSolution,
  listDiscussions,
  listPeerSolutions,
  listUserProjects,
  loadSharedProjectForInspect,
  logCommunityInteraction,
  toggleDiscussionVote,
  toggleSolutionVote,
  updateDiscussion,
  updatePeerSolution,
  type DiscussionItem,
  type LearningCategory,
  type PeerSolutionItem,
  type SharedProjectForInspect,
  type UserProjectOption,
} from '../../services/communityHub';
import './CommunityInContext.css';

interface CommunityInContextProps {
  topicTitle: string;
  category: LearningCategory;
  onInspectProject?: (project: Project) => void;
}

function relativeTime(iso: string): string {
  const elapsed = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(elapsed / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object') {
    const e = err as { message?: string; details?: string; hint?: string };
    const parts = [e.message, e.details, e.hint].filter(Boolean);
    if (parts.length > 0) return parts.join(' — ');
  }
  return fallback;
}

export const CommunityInContext: React.FC<CommunityInContextProps> = ({
  topicTitle,
  category,
  onInspectProject,
}) => {
  const { session } = useAuth();
  const currentUserId = session?.user.id ?? '';

  const [comments, setComments] = useState<DiscussionItem[]>([]);
  const [solutions, setSolutions] = useState<PeerSolutionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  // Edit Discussion / Reply state
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');

  // Inspect Flow state
  const [inspectData, setInspectData] = useState<SharedProjectForInspect | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);

  // Share / Edit Solution state
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [editingSolutionId, setEditingSolutionId] = useState<string | null>(null);
  const [userProjects, setUserProjects] = useState<UserProjectOption[]>([]);
  const [shareForm, setShareForm] = useState({
    source_project_id: '',
    title: '',
    algorithm: '',
    metric_label: '',
    tags: '',
  });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      setError(null);
      try {
        const [discData, solData] = await Promise.all([
          listDiscussions(category, currentUserId),
          listPeerSolutions(category, currentUserId),
        ]);
        if (cancelled) return;
        setComments(discData);
        setSolutions(solData);
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err, 'Failed to load community hub.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [category, currentUserId]);

  // ─── Discussion handlers ───

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !currentUserId || submittingComment) return;
    setSubmittingComment(true);
    setError(null);
    try {
      const created = await createDiscussion(
        currentUserId,
        category,
        topicTitle,
        newComment.trim(),
      );
      setComments((prev) => [created, ...prev]);
      setNewComment('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to post tip.'));
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleAddReply = async (parentId: string) => {
    if (!replyText.trim() || !currentUserId) return;
    setError(null);
    try {
      const created = await createDiscussion(
        currentUserId,
        category,
        topicTitle,
        replyText.trim(),
        parentId,
      );
      setComments((prev) =>
        prev.map((c) =>
          c.id === parentId ? { ...c, replies: [...c.replies, created] } : c,
        ),
      );
      setReplyText('');
      setReplyingToId(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to post reply.'));
    }
  };

  const handleVoteComment = async (comment: DiscussionItem) => {
    if (!currentUserId) return;
    const nextVoted = !comment.has_upvoted;
    const delta = nextVoted ? 1 : -1;

    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id
          ? { ...c, has_upvoted: nextVoted, upvotes_count: Math.max(0, c.upvotes_count + delta) }
          : c,
      ),
    );

    try {
      await toggleDiscussionVote(comment.id, currentUserId, category, comment.has_upvoted);
    } catch (err) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id
            ? { ...c, has_upvoted: comment.has_upvoted, upvotes_count: comment.upvotes_count }
            : c,
        ),
      );
      setError(getErrorMessage(err, 'Failed to update vote.'));
    }
  };

  const handleSaveCommentEdit = async (discussionId: string, parentId: string | null) => {
    if (!editingCommentText.trim() || !currentUserId) return;
    setError(null);
    try {
      const updated = await updateDiscussion(
        discussionId,
        currentUserId,
        editingCommentText.trim(),
      );
      if (parentId) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === parentId
              ? {
                  ...c,
                  replies: c.replies.map((r) =>
                    r.id === discussionId ? { ...r, content: updated } : r,
                  ),
                }
              : c,
          ),
        );
      } else {
        setComments((prev) =>
          prev.map((c) => (c.id === discussionId ? { ...c, content: updated } : c)),
        );
      }
      setEditingCommentId(null);
      setEditingCommentText('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update post.'));
    }
  };

  const handleDeleteComment = async (discussionId: string, parentId: string | null) => {
    if (!currentUserId) return;
    setError(null);
    try {
      await deleteDiscussion(discussionId, currentUserId);
      if (parentId) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === parentId
              ? { ...c, replies: c.replies.filter((r) => r.id !== discussionId) }
              : c,
          ),
        );
      } else {
        setComments((prev) => prev.filter((c) => c.id !== discussionId));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete post.'));
    }
  };

  // ─── Solution handlers ───

  const handleVoteSolution = async (sol: PeerSolutionItem) => {
    if (!currentUserId) return;
    const nextVoted = !sol.has_upvoted;
    const delta = nextVoted ? 1 : -1;

    setSolutions((prev) =>
      prev.map((s) =>
        s.id === sol.id
          ? { ...s, has_upvoted: nextVoted, upvotes_count: Math.max(0, s.upvotes_count + delta) }
          : s,
      ),
    );

    try {
      await toggleSolutionVote(sol.id, currentUserId, category, sol.has_upvoted);
    } catch (err) {
      setSolutions((prev) =>
        prev.map((s) =>
          s.id === sol.id
            ? { ...s, has_upvoted: sol.has_upvoted, upvotes_count: sol.upvotes_count }
            : s,
        ),
      );
      setError(getErrorMessage(err, 'Failed to update solution vote.'));
    }
  };

  const handleInspectSolution = async (sol: PeerSolutionItem) => {
    if (currentUserId) {
      void logCommunityInteraction(currentUserId, category, 'solution', sol.id, 'inspect_flow');
    }
    if (onInspectProject) {
      const sharedProj: Project = {
        id: sol.source_project_id,
        name: sol.title,
        type: category,
        description: `${sol.algorithm} · ${sol.metric_label}`,
        datasetName: 'Shared Pipeline',
        lastModified: relativeTime(sol.created_at),
        status: 'Completed',
        nodesCount: 0,
      };
      onInspectProject(sharedProj);
      return;
    }

    setInspectLoading(true);
    setInspectOpen(true);
    setInspectData(null);
    try {
      const data = await loadSharedProjectForInspect(sol.source_project_id);
      setInspectData(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load pipeline flow.'));
      setInspectOpen(false);
    } finally {
      setInspectLoading(false);
    }
  };

  const openShareModal = async (sol?: PeerSolutionItem) => {
    if (sol) {
      setEditingSolutionId(sol.id);
      setShareForm({
        source_project_id: sol.source_project_id,
        title: sol.title,
        algorithm: sol.algorithm,
        metric_label: sol.metric_label,
        tags: sol.tags.join(', '),
      });
    } else {
      setEditingSolutionId(null);
      setShareForm({
        source_project_id: '',
        title: '',
        algorithm: '',
        metric_label: '',
        tags: '',
      });
    }
    setIsShareOpen(true);
    if (currentUserId) {
      try {
        const projects = await listUserProjects(currentUserId);
        setUserProjects(projects);
      } catch {
        setUserProjects([]);
      }
    }
  };

  const handleShareSolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !shareForm.source_project_id || !shareForm.title.trim() || !shareForm.algorithm.trim()) return;
    setError(null);
    try {
      const tags = shareForm.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        title: shareForm.title.trim(),
        algorithm: shareForm.algorithm.trim(),
        metric_label: shareForm.metric_label.trim() || 'Baseline',
        tags,
        source_project_id: shareForm.source_project_id,
      };

      if (editingSolutionId) {
        const updated = await updatePeerSolution(editingSolutionId, currentUserId, payload);
        setSolutions((prev) =>
          prev.map((s) =>
            s.id === editingSolutionId ? { ...updated, has_upvoted: s.has_upvoted } : s,
          ),
        );
      } else {
        const created = await createPeerSolution(currentUserId, category, topicTitle, payload);
        setSolutions((prev) => [created, ...prev]);
      }

      setEditingSolutionId(null);
      setShareForm({ source_project_id: '', title: '', algorithm: '', metric_label: '', tags: '' });
      setIsShareOpen(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save solution.'));
    }
  };

  const handleDeleteSolution = async (solutionId: string) => {
    if (!currentUserId) return;
    setError(null);
    try {
      await deletePeerSolution(solutionId, currentUserId);
      setSolutions((prev) => prev.filter((s) => s.id !== solutionId));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete solution.'));
    }
  };

  // ─── Render ───

  return (
    <div className="community-in-context">
      <div className="community-header">
        <div className="community-title-row">
          <h3>👥 Community Hub & Peer Solutions</h3>
          <span className="community-subtitle">
            Discuss concepts, ask questions, and explore real implementations for {topicTitle}
          </span>
        </div>
      </div>

      {error && (
        <div className="community-error-banner">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>✕</button>
        </div>
      )}

      <div className="community-body-grid">
        {/* Discussion column */}
        <div className="community-discussion-col">
          <div className="discussion-box-header">
            <h4>💡 Discussions & Tips ({comments.length})</h4>
          </div>

          <form onSubmit={(e) => void handleAddComment(e)} className="comment-composer">
            <input
              type="text"
              placeholder="Ask a question or share a tip on this topic..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
            <button
              type="submit"
              disabled={!newComment.trim() || submittingComment}
              className="post-tip-btn"
            >
              {submittingComment ? 'Posting...' : 'Post Tip'}
            </button>
          </form>

          <div className="comments-feed-list">
            {loading ? (
              <p className="community-empty-msg">Loading discussions...</p>
            ) : comments.length === 0 ? (
              <p className="community-empty-msg">No tips yet. Be the first to share one!</p>
            ) : (
              comments.map((comment) => (
                <div key={comment.id} className="comment-card">
                  <div className="comment-top">
                    <div className="comment-meta">
                      <span className="comment-author">
                        {comment.author?.display_name || comment.author?.username || 'Member'}
                      </span>
                      {comment.author?.headline && (
                        <span className="comment-role">{comment.author.headline}</span>
                      )}
                    </div>
                    <span className="comment-time">{relativeTime(comment.created_at)}</span>
                  </div>
                  {editingCommentId === comment.id ? (
                    <div className="comment-edit-box">
                      <input
                        type="text"
                        value={editingCommentText}
                        onChange={(e) => setEditingCommentText(e.target.value)}
                      />
                      <button
                        type="button"
                        className="post-tip-btn"
                        onClick={() => void handleSaveCommentEdit(comment.id, null)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="community-owner-btn"
                        onClick={() => setEditingCommentId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <p className="comment-text">{comment.content}</p>
                  )}
                  <div className="comment-actions">
                    <button
                      type="button"
                      className={`comment-like-btn ${comment.has_upvoted ? 'voted' : ''}`}
                      onClick={() => void handleVoteComment(comment)}
                    >
                      ▲ {comment.upvotes_count}
                    </button>
                    <button
                      type="button"
                      className="comment-reply-btn"
                      onClick={() =>
                        setReplyingToId(replyingToId === comment.id ? null : comment.id)
                      }
                    >
                      Reply {comment.replies.length > 0 ? `(${comment.replies.length})` : ''}
                    </button>
                    {comment.author_id === currentUserId && (
                      <span className="community-owner-actions">
                        <button
                          type="button"
                          className="community-owner-btn"
                          onClick={() => {
                            setEditingCommentId(comment.id);
                            setEditingCommentText(comment.content);
                          }}
                        >
                          ✎ Edit
                        </button>
                        <button
                          type="button"
                          className="community-owner-btn danger"
                          onClick={() => void handleDeleteComment(comment.id, null)}
                        >
                          🗑 Delete
                        </button>
                      </span>
                    )}
                  </div>

                  {replyingToId === comment.id && (
                    <div className="comment-reply-composer">
                      <input
                        type="text"
                        placeholder="Write a reply..."
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                      />
                      <button
                        type="button"
                        className="post-tip-btn"
                        disabled={!replyText.trim()}
                        onClick={() => void handleAddReply(comment.id)}
                      >
                        Send
                      </button>
                    </div>
                  )}

                  {comment.replies.length > 0 && (
                    <div className="comment-replies-list">
                      {comment.replies.map((rep) => (
                        <div key={rep.id} className="comment-reply-item">
                          <div className="comment-top">
                            <span className="comment-author">
                              {rep.author?.display_name || rep.author?.username || 'Member'}
                            </span>
                            <span className="comment-time">{relativeTime(rep.created_at)}</span>
                          </div>
                          {editingCommentId === rep.id ? (
                            <div className="comment-edit-box">
                              <input
                                type="text"
                                value={editingCommentText}
                                onChange={(e) => setEditingCommentText(e.target.value)}
                              />
                              <button
                                type="button"
                                className="post-tip-btn"
                                onClick={() => void handleSaveCommentEdit(rep.id, comment.id)}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className="community-owner-btn"
                                onClick={() => setEditingCommentId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <p className="comment-text">{rep.content}</p>
                          )}
                          {rep.author_id === currentUserId && (
                            <div className="community-owner-actions">
                              <button
                                type="button"
                                className="community-owner-btn"
                                onClick={() => {
                                  setEditingCommentId(rep.id);
                                  setEditingCommentText(rep.content);
                                }}
                              >
                                ✎ Edit
                              </button>
                              <button
                                type="button"
                                className="community-owner-btn danger"
                                onClick={() => void handleDeleteComment(rep.id, comment.id)}
                              >
                                🗑 Delete
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Solutions column */}
        <div className="community-solutions-col">
          <div className="solutions-box-header">
            <h4>🚀 Peer Pipeline Solutions</h4>
            <div className="solutions-header-right">
              <span className="solutions-count">{solutions.length} shared</span>
              <button
                type="button"
                className="sol-share-btn"
                onClick={() => void openShareModal()}
              >
                + Share Pipeline
              </button>
            </div>
          </div>

          <div className="solutions-list">
            {loading ? (
              <p className="community-empty-msg">Loading peer solutions...</p>
            ) : solutions.length === 0 ? (
              <p className="community-empty-msg">No peer solutions shared yet.</p>
            ) : (
              solutions.map((sol) => {
                const authorName =
                  sol.author?.display_name || sol.author?.username || 'ML Member';
                const initials = authorName.slice(0, 2).toUpperCase();
                return (
                  <div key={sol.id} className="solution-card">
                    <div className="solution-card-top">
                      <div className="solution-author-info">
                        {sol.author?.avatar_url ? (
                          <img
                            src={sol.author.avatar_url}
                            alt={authorName}
                            className="solution-avatar"
                          />
                        ) : (
                          <div className="solution-avatar-fallback">{initials}</div>
                        )}
                        <div>
                          <span className="solution-author-name">{authorName}</span>
                          <span className="solution-algo-badge">{sol.algorithm}</span>
                        </div>
                      </div>
                      <span className="solution-metric-badge">{sol.metric_label}</span>
                    </div>

                    <h5 className="solution-title">{sol.title}</h5>

                    <div className="solution-tags">
                      {sol.tags.map((tag, idx) => (
                        <span key={idx} className="solution-tag">
                          #{tag}
                        </span>
                      ))}
                    </div>

                    <div className="solution-footer">
                      <button
                        type="button"
                        className={`sol-upvote-btn ${sol.has_upvoted ? 'voted' : ''}`}
                        onClick={() => void handleVoteSolution(sol)}
                      >
                        ▲ {sol.upvotes_count} {sol.has_upvoted ? 'Upvoted' : 'Upvote'}
                      </button>
                      {sol.author_id === currentUserId && (
                        <span className="community-owner-actions">
                          <button
                            type="button"
                            className="community-owner-btn"
                            onClick={() => void openShareModal(sol)}
                          >
                            ✎ Edit
                          </button>
                          <button
                            type="button"
                            className="community-owner-btn danger"
                            onClick={() => void handleDeleteSolution(sol.id)}
                          >
                            🗑 Delete
                          </button>
                        </span>
                      )}
                      <button
                        type="button"
                        className="sol-inspect-btn"
                        onClick={() => void handleInspectSolution(sol)}
                      >
                        Inspect Flow →
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Inspect Flow Modal — read-only view of the shared pipeline */}
      <Modal
        isOpen={inspectOpen}
        onClose={() => { setInspectOpen(false); setInspectData(null); }}
        title={inspectData ? `🔍 ${inspectData.projectName}` : 'Inspect Flow'}
      >
        {inspectLoading ? (
          <p className="community-empty-msg">Loading pipeline...</p>
        ) : inspectData ? (
          <div className="inspect-flow-body">
            <div className="inspect-flow-meta">
              <span className="solution-algo-badge">{inspectData.projectType.toUpperCase()}</span>
              <span className="inspect-node-count">{inspectData.nodes.length} nodes · {inspectData.connections.length} connections</span>
            </div>

            {inspectData.nodes.length === 0 ? (
              <p className="community-empty-msg">This project has no saved pipeline nodes yet.</p>
            ) : (
              <div className="inspect-pipeline-view">
                {inspectData.nodes.map((node, idx) => {
                  const hasOutgoing = inspectData.connections.some((c) => c.sourceId === node.id);
                  return (
                    <React.Fragment key={node.id}>
                      <div className={`inspect-node inspect-node--${node.type}`}>
                        <div className="inspect-node-header">
                          <span className="inspect-node-type">{node.type.toUpperCase()}</span>
                          <span className="inspect-node-title">{node.title}</span>
                        </div>
                        <span className="inspect-node-subtitle">{node.subtitle}</span>
                        {node.config && Object.keys(node.config).length > 0 && (
                          <div className="inspect-node-config">
                            {Object.entries(node.config).map(([key, val]) => (
                              <span key={key} className="inspect-config-item">
                                {key}: <strong>{String(val)}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      {hasOutgoing && idx < inspectData.nodes.length - 1 && (
                        <div className="inspect-arrow">↓</div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            <div className="inspect-read-only-badge">🔒 Read-only view — this pipeline cannot be edited</div>
          </div>
        ) : (
          <p className="community-empty-msg">Pipeline data could not be loaded.</p>
        )}
      </Modal>

      {/* Share / Edit Solution Modal — pick a project to share */}
      <Modal
        isOpen={isShareOpen}
        onClose={() => {
          setIsShareOpen(false);
          setEditingSolutionId(null);
        }}
        title={
          editingSolutionId
            ? `Edit ${category} Pipeline Solution`
            : `Share ${category} Pipeline Solution`
        }
      >
        <form className="share-solution-form" onSubmit={(e) => void handleShareSolution(e)}>
          <label>
            <span>Source Project *</span>
            <select
              required
              value={shareForm.source_project_id}
              onChange={(e) => setShareForm({ ...shareForm, source_project_id: e.target.value })}
            >
              <option value="">Select one of your projects...</option>
              {userProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.project_type.toUpperCase()})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Title *</span>
            <input
              type="text"
              required
              placeholder="e.g. Optimized Random Forest with Hyperband tuning"
              value={shareForm.title}
              onChange={(e) => setShareForm({ ...shareForm, title: e.target.value })}
            />
          </label>
          <label>
            <span>Algorithm / Architecture *</span>
            <input
              type="text"
              required
              placeholder="e.g. Random Forest, ResNet, XGBoost"
              value={shareForm.algorithm}
              onChange={(e) => setShareForm({ ...shareForm, algorithm: e.target.value })}
            />
          </label>
          <label>
            <span>Metric / Score</span>
            <input
              type="text"
              placeholder="e.g. 0.984 AUC, 94.2% Top-1"
              value={shareForm.metric_label}
              onChange={(e) => setShareForm({ ...shareForm, metric_label: e.target.value })}
            />
          </label>
          <label>
            <span>Tags (comma-separated)</span>
            <input
              type="text"
              placeholder="e.g. SMOTE, Hyperband, Imbalanced Data"
              value={shareForm.tags}
              onChange={(e) => setShareForm({ ...shareForm, tags: e.target.value })}
            />
          </label>
          <div className="share-solution-actions">
            <button
              type="button"
              className="sol-inspect-btn"
              onClick={() => setIsShareOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="post-tip-btn" disabled={!shareForm.source_project_id}>
              {editingSolutionId ? 'Save Changes' : 'Share Solution'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
