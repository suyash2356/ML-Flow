import { requireSupabase } from './supabase';

export type LearningCategory = 'EDA' | 'ML' | 'DL';

export interface DiscussionAuthor {
  id: string;
  username: string;
  display_name: string;
  headline: string | null;
  avatar_url: string | null;
}

export interface DiscussionItem {
  id: string;
  author_id: string;
  category: LearningCategory;
  topic_title: string;
  parent_id: string | null;
  content: string;
  upvotes_count: number;
  created_at: string;
  author: DiscussionAuthor | null;
  has_upvoted: boolean;
  replies: DiscussionItem[];
}

export interface PeerSolutionItem {
  id: string;
  author_id: string;
  category: LearningCategory;
  topic_title: string;
  title: string;
  algorithm: string;
  metric_label: string;
  tags: string[];
  source_project_id: string;
  upvotes_count: number;
  created_at: string;
  author: DiscussionAuthor | null;
  has_upvoted: boolean;
}

export interface SharedProjectForInspect {
  projectName: string;
  projectType: string;
  nodes: Array<{
    id: string;
    title: string;
    subtitle: string;
    type: string;
    x: number;
    y: number;
    status?: string;
    config?: Record<string, string | number>;
  }>;
  connections: Array<{
    id: string;
    sourceId: string;
    targetId: string;
  }>;
}

export interface UserProjectOption {
  id: string;
  name: string;
  project_type: string;
}

interface AuthorJoin {
  id: string;
  username: string;
  display_name: string;
  headline: string | null;
  avatar_url: string | null;
}

interface RawDiscussionRow {
  id: string;
  author_id: string;
  category: LearningCategory;
  topic_title: string;
  parent_id: string | null;
  content: string;
  upvotes_count: number;
  created_at: string;
  author: AuthorJoin | AuthorJoin[] | null;
}

interface RawSolutionRow {
  id: string;
  author_id: string;
  category: LearningCategory;
  topic_title: string;
  title: string;
  algorithm: string;
  metric_label: string;
  tags: string[] | null;
  source_project_id: string;
  upvotes_count: number;
  created_at: string;
  author: AuthorJoin | AuthorJoin[] | null;
}

function unwrapAuthor(
  author: AuthorJoin | AuthorJoin[] | null | undefined,
): DiscussionAuthor | null {
  if (!author) return null;
  return Array.isArray(author) ? author[0] ?? null : author;
}

// ─────── Interaction Logging (for feed recommendation model) ───────
export async function logCommunityInteraction(
  userId: string,
  category: LearningCategory,
  targetType: 'discussion' | 'solution',
  targetId: string,
  eventType: 'upvote' | 'reply' | 'inspect_flow' | 'create_discussion' | 'create_solution',
  metadata: Record<string, unknown> = {},
): Promise<void> {
  if (!userId) return;
  const client = requireSupabase();
  await client.from('community_interactions').insert({
    user_id: userId,
    category,
    target_type: targetType,
    target_id: targetId,
    event_type: eventType,
    metadata,
  });
}

// ─────── Discussions ───────
export async function listDiscussions(
  category: LearningCategory,
  currentUserId?: string,
): Promise<DiscussionItem[]> {
  const client = requireSupabase();

  const { data, error } = await client
    .from('learning_discussions')
    .select(
      'id, author_id, category, topic_title, parent_id, content, upvotes_count, created_at, author:profiles!author_id(id, username, display_name, headline, avatar_url)',
    )
    .eq('category', category)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const rows = (data ?? []) as RawDiscussionRow[];
  const ids = rows.map((r) => r.id);

  let votedSet = new Set<string>();
  if (currentUserId && ids.length > 0) {
    const { data: votes } = await client
      .from('learning_discussion_votes')
      .select('discussion_id')
      .eq('user_id', currentUserId)
      .in('discussion_id', ids);
    votedSet = new Set((votes ?? []).map((v: { discussion_id: string }) => v.discussion_id));
  }

  const byId = new Map<string, DiscussionItem>();
  const topLevel: DiscussionItem[] = [];

  for (const row of rows) {
    const item: DiscussionItem = {
      id: row.id,
      author_id: row.author_id,
      category: row.category,
      topic_title: row.topic_title,
      parent_id: row.parent_id,
      content: row.content,
      upvotes_count: row.upvotes_count ?? 0,
      created_at: row.created_at,
      author: unwrapAuthor(row.author),
      has_upvoted: votedSet.has(row.id),
      replies: [],
    };
    byId.set(item.id, item);
  }

  for (const item of byId.values()) {
    if (item.parent_id && byId.has(item.parent_id)) {
      byId.get(item.parent_id)!.replies.push(item);
    } else if (!item.parent_id) {
      topLevel.push(item);
    }
  }

  for (const item of topLevel) {
    item.replies.sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }

  return topLevel;
}

export async function createDiscussion(
  userId: string,
  category: LearningCategory,
  topicTitle: string,
  content: string,
  parentId: string | null = null,
): Promise<DiscussionItem> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('learning_discussions')
    .insert({
      author_id: userId,
      category,
      topic_title: topicTitle,
      parent_id: parentId,
      content,
    })
    .select(
      'id, author_id, category, topic_title, parent_id, content, upvotes_count, created_at, author:profiles!author_id(id, username, display_name, headline, avatar_url)',
    )
    .single();

  if (error) throw error;
  const row = data as RawDiscussionRow;

  void logCommunityInteraction(
    userId,
    category,
    'discussion',
    row.id,
    parentId ? 'reply' : 'create_discussion',
  );

  return {
    id: row.id,
    author_id: row.author_id,
    category: row.category,
    topic_title: row.topic_title,
    parent_id: row.parent_id,
    content: row.content,
    upvotes_count: row.upvotes_count ?? 0,
    created_at: row.created_at,
    author: unwrapAuthor(row.author),
    has_upvoted: false,
    replies: [],
  };
}

export async function toggleDiscussionVote(
  discussionId: string,
  userId: string,
  category: LearningCategory,
  currentlyVoted: boolean,
): Promise<boolean> {
  const client = requireSupabase();
  if (currentlyVoted) {
    const { error } = await client
      .from('learning_discussion_votes')
      .delete()
      .eq('discussion_id', discussionId)
      .eq('user_id', userId);
    if (error) throw error;
    return false;
  }

  const { error } = await client
    .from('learning_discussion_votes')
    .insert({ discussion_id: discussionId, user_id: userId });
  if (error) throw error;

  void logCommunityInteraction(userId, category, 'discussion', discussionId, 'upvote');
  return true;
}

export async function updateDiscussion(
  discussionId: string,
  authorId: string,
  content: string,
): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('learning_discussions')
    .update({ content, updated_at: new Date().toISOString() })
    .eq('id', discussionId)
    .eq('author_id', authorId)
    .select('content')
    .single();

  if (error) throw error;
  return (data as { content: string }).content;
}

export async function deleteDiscussion(
  discussionId: string,
  authorId: string,
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('learning_discussions')
    .delete()
    .eq('id', discussionId)
    .eq('author_id', authorId);

  if (error) throw error;
}

// ─────── Peer Solutions ───────
export async function listUserProjects(userId: string): Promise<UserProjectOption[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('projects')
    .select('id, name, project_type')
    .eq('owner_id', userId)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as UserProjectOption[];
}

export async function listPeerSolutions(
  category: LearningCategory,
  currentUserId?: string,
): Promise<PeerSolutionItem[]> {
  const client = requireSupabase();

  const { data, error } = await client
    .from('peer_solutions')
    .select(
      'id, author_id, category, topic_title, title, algorithm, metric_label, tags, source_project_id, upvotes_count, created_at, author:profiles!author_id(id, username, display_name, headline, avatar_url)',
    )
    .eq('category', category)
    .order('upvotes_count', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  const rows = (data ?? []) as RawSolutionRow[];
  const ids = rows.map((r) => r.id);

  let votedSet = new Set<string>();
  if (currentUserId && ids.length > 0) {
    const { data: votes } = await client
      .from('peer_solution_votes')
      .select('solution_id')
      .eq('user_id', currentUserId)
      .in('solution_id', ids);
    votedSet = new Set((votes ?? []).map((v: { solution_id: string }) => v.solution_id));
  }

  return rows.map((row) => ({
    id: row.id,
    author_id: row.author_id,
    category: row.category,
    topic_title: row.topic_title,
    title: row.title,
    algorithm: row.algorithm,
    metric_label: row.metric_label,
    tags: row.tags ?? [],
    source_project_id: row.source_project_id,
    upvotes_count: row.upvotes_count ?? 0,
    created_at: row.created_at,
    author: unwrapAuthor(row.author),
    has_upvoted: votedSet.has(row.id),
  }));
}

export interface CreatePeerSolutionInput {
  title: string;
  algorithm: string;
  metric_label: string;
  tags: string[];
  source_project_id: string;
}

export async function createPeerSolution(
  userId: string,
  category: LearningCategory,
  topicTitle: string,
  input: CreatePeerSolutionInput,
): Promise<PeerSolutionItem> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('peer_solutions')
    .insert({
      author_id: userId,
      category,
      topic_title: topicTitle,
      title: input.title,
      algorithm: input.algorithm,
      metric_label: input.metric_label,
      tags: input.tags,
      source_project_id: input.source_project_id,
    })
    .select(
      'id, author_id, category, topic_title, title, algorithm, metric_label, tags, source_project_id, upvotes_count, created_at, author:profiles!author_id(id, username, display_name, headline, avatar_url)',
    )
    .single();

  if (error) throw error;
  const row = data as RawSolutionRow;

  void logCommunityInteraction(userId, category, 'solution', row.id, 'create_solution');

  return {
    id: row.id,
    author_id: row.author_id,
    category: row.category,
    topic_title: row.topic_title,
    title: row.title,
    algorithm: row.algorithm,
    metric_label: row.metric_label,
    tags: row.tags ?? [],
    source_project_id: row.source_project_id,
    upvotes_count: row.upvotes_count ?? 0,
    created_at: row.created_at,
    author: unwrapAuthor(row.author),
    has_upvoted: false,
  };
}

export async function toggleSolutionVote(
  solutionId: string,
  userId: string,
  category: LearningCategory,
  currentlyVoted: boolean,
): Promise<boolean> {
  const client = requireSupabase();
  if (currentlyVoted) {
    const { error } = await client
      .from('peer_solution_votes')
      .delete()
      .eq('solution_id', solutionId)
      .eq('user_id', userId);
    if (error) throw error;
    return false;
  }

  const { error } = await client
    .from('peer_solution_votes')
    .insert({ solution_id: solutionId, user_id: userId });
  if (error) throw error;

  void logCommunityInteraction(userId, category, 'solution', solutionId, 'upvote');
  return true;
}

export async function updatePeerSolution(
  solutionId: string,
  authorId: string,
  input: CreatePeerSolutionInput,
): Promise<PeerSolutionItem> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('peer_solutions')
    .update({
      title: input.title,
      algorithm: input.algorithm,
      metric_label: input.metric_label,
      tags: input.tags,
      source_project_id: input.source_project_id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', solutionId)
    .eq('author_id', authorId)
    .select(
      'id, author_id, category, topic_title, title, algorithm, metric_label, tags, source_project_id, upvotes_count, created_at, author:profiles!author_id(id, username, display_name, headline, avatar_url)',
    )
    .single();

  if (error) throw error;
  const row = data as RawSolutionRow;
  return {
    id: row.id,
    author_id: row.author_id,
    category: row.category,
    topic_title: row.topic_title,
    title: row.title,
    algorithm: row.algorithm,
    metric_label: row.metric_label,
    tags: row.tags ?? [],
    source_project_id: row.source_project_id,
    upvotes_count: row.upvotes_count ?? 0,
    created_at: row.created_at,
    author: unwrapAuthor(row.author),
    has_upvoted: false,
  };
}

export async function deletePeerSolution(
  solutionId: string,
  authorId: string,
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('peer_solutions')
    .delete()
    .eq('id', solutionId)
    .eq('author_id', authorId);

  if (error) throw error;
}

// ─────── Inspect Flow: load another user's project pipeline (read-only) ───────
export async function loadSharedProjectForInspect(
  projectId: string,
): Promise<SharedProjectForInspect | null> {
  const client = requireSupabase();

  const { data: proj, error: projError } = await client
    .from('projects')
    .select('name, project_type')
    .eq('id', projectId)
    .is('deleted_at', null)
    .maybeSingle();

  if (projError) throw projError;
  if (!proj) return null;

  const { data: wf, error: wfError } = await client
    .from('project_workflows')
    .select('definition')
    .eq('project_id', projectId)
    .maybeSingle();

  if (wfError) throw wfError;

  const def = wf?.definition as { nodes?: unknown[]; connections?: unknown[] } | null;

  return {
    projectName: (proj as { name: string }).name,
    projectType: (proj as { project_type: string }).project_type,
    nodes: Array.isArray(def?.nodes) ? def.nodes as SharedProjectForInspect['nodes'] : [],
    connections: Array.isArray(def?.connections) ? def.connections as SharedProjectForInspect['connections'] : [],
  };
}
