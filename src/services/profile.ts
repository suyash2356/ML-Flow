import { requireSupabase } from './supabase';

export interface ProfileRecord {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  location: string | null;
  website_url: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ProfileUpdateInput {
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
  headline?: string | null;
  bio?: string | null;
  location?: string | null;
  website_url?: string | null;
}

export interface SkillRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface EducationRecord {
  id: string;
  user_id: string;
  institution: string;
  degree: string | null;
  field_of_study: string | null;
  start_date: string | null;
  end_date: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface EducationInput {
  institution: string;
  degree: string | null;
  field_of_study: string | null;
  start_date: string | null;
  end_date: string | null;
  description: string | null;
}

export interface ExperienceRecord {
  id: string;
  user_id: string;
  organization: string;
  role: string;
  employment_type: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExperienceInput {
  organization: string;
  role: string;
  employment_type: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  description: string | null;
}

export interface FollowUserSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  headline: string | null;
}

export interface FollowCounts {
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
}

export interface ProfileStats {
  completedProjects: number;
  totalModelsTrained: number;
  topAccuracy: string;
}

const PROFILE_COLUMNS =
  'id, username, display_name, avatar_url, headline, bio, location, website_url, status, created_at, updated_at';

export async function getProfileById(userId: string): Promise<ProfileRecord | null> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data as ProfileRecord | null;
}

export async function searchProfiles(query: string, limit = 10): Promise<FollowUserSummary[]> {
  const client = requireSupabase();
  let req = client
    .from('profiles')
    .select('id, username, display_name, avatar_url, headline')
    .eq('status', 'active')
    .limit(limit);

  const trimmed = query.trim();
  if (trimmed) {
    req = req.or(`username.ilike.%${trimmed}%,display_name.ilike.%${trimmed}%`);
  }

  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as FollowUserSummary[];
}

export async function updateOwnProfile(
  userId: string,
  updates: ProfileUpdateInput,
): Promise<ProfileRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single();

  if (error) throw error;
  return data as ProfileRecord;
}

export async function listAllSkills(): Promise<SkillRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('skills')
    .select('id, name, slug, description')
    .order('name', { ascending: true });

  if (error) throw error;
  return (data ?? []) as SkillRecord[];
}

export async function getUserSkills(userId: string): Promise<SkillRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_skills')
    .select('skill_id, skills(id, name, slug, description)')
    .eq('user_id', userId);

  if (error) throw error;
  const rows = (data ?? []) as Array<{ skills: SkillRecord | SkillRecord[] | null }>;
  return rows
    .map((row) => (Array.isArray(row.skills) ? row.skills[0] : row.skills))
    .filter((s): s is SkillRecord => Boolean(s));
}

export async function addUserSkill(userId: string, skillId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('user_skills')
    .insert({ user_id: userId, skill_id: skillId });

  if (error) throw error;
}

export async function removeUserSkill(userId: string, skillId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('user_skills')
    .delete()
    .eq('user_id', userId)
    .eq('skill_id', skillId);

  if (error) throw error;
}

export async function getUserEducation(userId: string): Promise<EducationRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_education')
    .select('id, user_id, institution, degree, field_of_study, start_date, end_date, description, created_at, updated_at')
    .eq('user_id', userId)
    .order('start_date', { ascending: false, nullsFirst: false });

  if (error) throw error;
  return (data ?? []) as EducationRecord[];
}

export async function createEducation(
  userId: string,
  input: EducationInput,
): Promise<EducationRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_education')
    .insert({ user_id: userId, ...input })
    .select('id, user_id, institution, degree, field_of_study, start_date, end_date, description, created_at, updated_at')
    .single();

  if (error) throw error;
  return data as EducationRecord;
}

export async function updateEducation(
  userId: string,
  id: string,
  input: EducationInput,
): Promise<EducationRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_education')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .select('id, user_id, institution, degree, field_of_study, start_date, end_date, description, created_at, updated_at')
    .single();

  if (error) throw error;
  return data as EducationRecord;
}

export async function deleteEducation(userId: string, id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('user_education')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function getUserExperience(userId: string): Promise<ExperienceRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_experience')
    .select('id, user_id, organization, role, employment_type, start_date, end_date, is_current, description, created_at, updated_at')
    .eq('user_id', userId)
    .order('is_current', { ascending: false })
    .order('start_date', { ascending: false, nullsFirst: false });

  if (error) throw error;
  return (data ?? []) as ExperienceRecord[];
}

export async function createExperience(
  userId: string,
  input: ExperienceInput,
): Promise<ExperienceRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_experience')
    .insert({ user_id: userId, ...input })
    .select('id, user_id, organization, role, employment_type, start_date, end_date, is_current, description, created_at, updated_at')
    .single();

  if (error) throw error;
  return data as ExperienceRecord;
}

export async function updateExperience(
  userId: string,
  id: string,
  input: ExperienceInput,
): Promise<ExperienceRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_experience')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .select('id, user_id, organization, role, employment_type, start_date, end_date, is_current, description, created_at, updated_at')
    .single();

  if (error) throw error;
  return data as ExperienceRecord;
}

export async function deleteExperience(userId: string, id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('user_experience')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function getFollowCounts(
  targetUserId: string,
  currentUserId?: string,
): Promise<FollowCounts> {
  const client = requireSupabase();

  const [followersRes, followingRes, isFollowingRes] = await Promise.all([
    client
      .from('follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('following_id', targetUserId),
    client
      .from('follows')
      .select('following_id', { count: 'exact', head: true })
      .eq('follower_id', targetUserId),
    currentUserId && currentUserId !== targetUserId
      ? client
          .from('follows')
          .select('follower_id')
          .eq('follower_id', currentUserId)
          .eq('following_id', targetUserId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (followersRes.error) throw followersRes.error;
  if (followingRes.error) throw followingRes.error;
  if (isFollowingRes.error) throw isFollowingRes.error;

  return {
    followersCount: followersRes.count ?? 0,
    followingCount: followingRes.count ?? 0,
    isFollowing: Boolean(isFollowingRes.data),
  };
}

export async function getFollowers(targetUserId: string): Promise<FollowUserSummary[]> {
  const client = requireSupabase();
  const { data: followRows, error: followError } = await client
    .from('follows')
    .select('follower_id')
    .eq('following_id', targetUserId);

  if (followError) throw followError;
  const ids = (followRows ?? []).map((r: { follower_id: string }) => r.follower_id);
  if (ids.length === 0) return [];

  const { data: profiles, error: profilesError } = await client
    .from('profiles')
    .select('id, username, display_name, avatar_url, headline')
    .in('id', ids)
    .eq('status', 'active');

  if (profilesError) throw profilesError;
  return (profiles ?? []) as FollowUserSummary[];
}

export async function getFollowing(targetUserId: string): Promise<FollowUserSummary[]> {
  const client = requireSupabase();
  const { data: followRows, error: followError } = await client
    .from('follows')
    .select('following_id')
    .eq('follower_id', targetUserId);

  if (followError) throw followError;
  const ids = (followRows ?? []).map((r: { following_id: string }) => r.following_id);
  if (ids.length === 0) return [];

  const { data: profiles, error: profilesError } = await client
    .from('profiles')
    .select('id, username, display_name, avatar_url, headline')
    .in('id', ids)
    .eq('status', 'active');

  if (profilesError) throw profilesError;
  return (profiles ?? []) as FollowUserSummary[];
}

export async function followUser(followerId: string, followingId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('follows')
    .insert({ follower_id: followerId, following_id: followingId });

  if (error) throw error;
}

export async function unfollowUser(followerId: string, followingId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('following_id', followingId);

  if (error) throw error;
}

export async function getProfileStats(
  userId: string,
  isOwnProfile: boolean,
): Promise<ProfileStats> {
  const client = requireSupabase();

  if (!isOwnProfile) {
    const { count, error } = await client
      .from('project_showcases')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId)
      .is('deleted_at', null);

    if (error) throw error;
    return {
      completedProjects: count ?? 0,
      totalModelsTrained: 0,
      topAccuracy: '—',
    };
  }

  const [projectsRes, runsRes] = await Promise.all([
    client
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId)
      .eq('status', 'completed')
      .is('deleted_at', null),
    client
      .from('training_runs')
      .select('metrics')
      .eq('owner_id', userId),
  ]);

  if (projectsRes.error) throw projectsRes.error;
  if (runsRes.error) throw runsRes.error;

  const runs = (runsRes.data ?? []) as Array<{ metrics: Record<string, unknown> | null }>;
  let bestAcc = 0;
  for (const run of runs) {
    const acc = Number(run.metrics?.accuracy ?? run.metrics?.val_accuracy ?? 0);
    if (!Number.isNaN(acc) && acc > bestAcc) {
      bestAcc = acc;
    }
  }

  return {
    completedProjects: projectsRes.count ?? 0,
    totalModelsTrained: runs.length,
    topAccuracy: bestAcc > 0 ? `${(bestAcc <= 1 ? bestAcc * 100 : bestAcc).toFixed(1)}%` : '—',
  };
}

export interface ProfilePostItem {
  id: string;
  author_id: string;
  post_type: string;
  content: string | null;
  visibility: string;
  created_at: string;
  author_name?: string;
  author_username?: string;
}

export async function getUserPostsCount(userId: string): Promise<number> {
  const client = requireSupabase();
  const { count, error } = await client
    .from('posts')
    .select('id', { count: 'exact', head: true })
    .eq('author_id', userId)
    .is('deleted_at', null);

  if (error) throw error;
  return count ?? 0;
}

export async function listUserPosts(userId: string): Promise<ProfilePostItem[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('posts')
    .select('id, author_id, post_type, content, visibility, created_at')
    .eq('author_id', userId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as ProfilePostItem[];
}

export async function listSavedPosts(userId: string): Promise<ProfilePostItem[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('bookmarks')
    .select(
      'post_id, created_at, posts(id, author_id, post_type, content, visibility, created_at, deleted_at, profiles!author_id(display_name, username))',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  type BookmarkRow = {
    post_id: string;
    posts:
      | (ProfilePostItem & {
          deleted_at: string | null;
          profiles?: { display_name?: string; username?: string } | Array<{ display_name?: string; username?: string }> | null;
        })
      | null;
  };

  const rows = (data ?? []) as unknown as BookmarkRow[];
  const result: ProfilePostItem[] = [];
  for (const row of rows) {
    const p = row.posts;
    if (!p || p.deleted_at) continue;
    const author = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles;
    result.push({
      id: p.id,
      author_id: p.author_id,
      post_type: p.post_type,
      content: p.content,
      visibility: p.visibility,
      created_at: p.created_at,
      author_name: author?.display_name,
      author_username: author?.username,
    });
  }
  return result;
}

export async function updateOwnPost(
  postId: string,
  authorId: string,
  content: string,
): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('posts')
    .update({ content, updated_at: new Date().toISOString() })
    .eq('id', postId)
    .eq('author_id', authorId)
    .select('content')
    .single();

  if (error) throw error;
  return (data as { content: string }).content;
}

export async function deleteOwnPost(postId: string, authorId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('author_id', authorId);

  if (error) throw error;
}

export async function unsavePost(userId: string, postId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('bookmarks')
    .delete()
    .eq('user_id', userId)
    .eq('post_id', postId);

  if (error) throw error;
}
