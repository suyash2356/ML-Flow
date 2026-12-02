import { useEffect, useState } from 'react';
import { useAuth } from '../../components/Auth/AuthContext';
import { Modal } from '../../components/Modal';
import { PostCard } from '../../components/Dashboard/PostCard';
import {
  addPostComment,
  loadPostComments,
  togglePostBookmark,
  togglePostLike,
} from '../../services/dashboard';
import {
  addUserSkill,
  createEducation,
  createExperience,
  deleteEducation,
  deleteExperience,
  deleteOwnPost,
  followUser,
  getFollowCounts,
  getFollowers,
  getFollowing,
  getProfileById,
  getProfileStats,
  getUserEducation,
  getUserExperience,
  getUserPostsCount,
  getUserSkills,
  listAllSkills,
  listSavedPosts,
  listUserPosts,
  removeUserSkill,
  searchProfiles,
  unfollowUser,
  updateEducation,
  updateExperience,
  updateOwnPost,
  updateOwnProfile,
  type EducationInput,
  type EducationRecord,
  type ExperienceInput,
  type ExperienceRecord,
  type FollowCounts,
  type FollowUserSummary,
  type ProfilePostItem,
  type ProfileRecord,
  type ProfileStats,
  type SkillRecord,
} from '../../services/profile';
import type { NavigationPage, PostComment, PostItem } from '../../types';
import './ProfilePage.css';

interface ProfilePageProps {
  onNavigate?: (page: NavigationPage) => void;
  initialUserId?: string;
}

type FollowModalKind = 'followers' | 'following' | null;

function getInitials(name: string | null | undefined, username: string | null | undefined): string {
  const source = (name || username || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return 'Present';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function formatJoinedDate(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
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

export function ProfilePage({ initialUserId }: ProfilePageProps) {
  const { session } = useAuth();
  const currentUserId = session?.user.id ?? '';

  const [selectedUserId, setSelectedUserId] = useState<string | null>(initialUserId ?? null);
  const viewingUserId = selectedUserId || currentUserId;
  const setViewingUserId = (id: string) => setSelectedUserId(id);
  const isOwnProfile = Boolean(currentUserId && viewingUserId === currentUserId);

  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [skills, setSkills] = useState<SkillRecord[]>([]);
  const [allSkills, setAllSkills] = useState<SkillRecord[]>([]);
  const [education, setEducation] = useState<EducationRecord[]>([]);
  const [experience, setExperience] = useState<ExperienceRecord[]>([]);
  const [followCounts, setFollowCounts] = useState<FollowCounts>({
    followersCount: 0,
    followingCount: 0,
    isFollowing: false,
  });
  const [stats, setStats] = useState<ProfileStats>({
    completedProjects: 0,
    totalModelsTrained: 0,
    topAccuracy: '—',
  });
  const [postsCount, setPostsCount] = useState(0);
  const [userPosts, setUserPosts] = useState<ProfilePostItem[]>([]);
  const [savedPosts, setSavedPosts] = useState<ProfilePostItem[]>([]);
  const [postsTab, setPostsTab] = useState<'my_posts' | 'saved_posts'>('my_posts');
  const [activeView, setActiveView] = useState<'profile' | 'posts'>('profile');
  const [postsSearch, setPostsSearch] = useState('');
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [loadedComments, setLoadedComments] = useState<Record<string, boolean>>({});
  const [loadingComments, setLoadingComments] = useState<Record<string, boolean>>({});
  const [pendingPostIds, setPendingPostIds] = useState<Record<string, boolean>>({});
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingPostContent, setEditingPostContent] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit Profile Modal
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    display_name: '',
    username: '',
    headline: '',
    bio: '',
    location: '',
    website_url: '',
    avatar_url: '',
  });

  // Add Skill
  const [selectedSkillId, setSelectedSkillId] = useState('');

  // Experience Modal
  const [isExpModalOpen, setIsExpModalOpen] = useState(false);
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [expForm, setExpForm] = useState<ExperienceInput>({
    organization: '',
    role: '',
    employment_type: '',
    start_date: '',
    end_date: '',
    is_current: false,
    description: '',
  });

  // Education Modal
  const [isEduModalOpen, setIsEduModalOpen] = useState(false);
  const [editingEduId, setEditingEduId] = useState<string | null>(null);
  const [eduForm, setEduForm] = useState<EducationInput>({
    institution: '',
    degree: '',
    field_of_study: '',
    start_date: '',
    end_date: '',
    description: '',
  });

  // Followers / Following Modal
  const [followModalKind, setFollowModalKind] = useState<FollowModalKind>(null);
  const [followList, setFollowList] = useState<FollowUserSummary[]>([]);
  const [followListLoading, setFollowListLoading] = useState(false);

  // Discover People Modal
  const [isDiscoverOpen, setIsDiscoverOpen] = useState(false);
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [discoverResults, setDiscoverResults] = useState<FollowUserSummary[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);

  useEffect(() => {
    if (!viewingUserId) return;
    let cancelled = false;

    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      setError(null);
      try {
        const [
          profileData,
          userSkillsData,
          eduData,
          expData,
          countsData,
          statsData,
          availableSkills,
          pCount,
          pList,
          sList,
        ] = await Promise.all([
          getProfileById(viewingUserId),
          getUserSkills(viewingUserId),
          getUserEducation(viewingUserId),
          getUserExperience(viewingUserId),
          getFollowCounts(viewingUserId, currentUserId),
          getProfileStats(viewingUserId, viewingUserId === currentUserId),
          viewingUserId === currentUserId ? listAllSkills() : Promise.resolve([]),
          getUserPostsCount(viewingUserId),
          listUserPosts(viewingUserId),
          viewingUserId === currentUserId ? listSavedPosts(viewingUserId) : Promise.resolve([]),
        ]);

        if (cancelled) return;
        setProfile(profileData);
        setSkills(userSkillsData);
        setEducation(eduData);
        setExperience(expData);
        setFollowCounts(countsData);
        setStats(statsData);
        setAllSkills(availableSkills);
        setPostsCount(pCount);
        setUserPosts(pList);
        setSavedPosts(sList);
        if (viewingUserId !== currentUserId) {
          setPostsTab('my_posts');
        }
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err, 'Failed to load profile.'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [viewingUserId, currentUserId]);

  const openEditProfile = () => {
    if (!profile || !isOwnProfile) return;
    setProfileForm({
      display_name: profile.display_name || '',
      username: profile.username || '',
      headline: profile.headline || '',
      bio: profile.bio || '',
      location: profile.location || '',
      website_url: profile.website_url || '',
      avatar_url: profile.avatar_url || '',
    });
    setIsEditProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnProfile || !currentUserId) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateOwnProfile(currentUserId, {
        display_name: profileForm.display_name.trim(),
        username: profileForm.username.trim(),
        headline: profileForm.headline.trim() || null,
        bio: profileForm.bio.trim() || null,
        location: profileForm.location.trim() || null,
        website_url: profileForm.website_url.trim() || null,
        avatar_url: profileForm.avatar_url.trim() || null,
      });
      setProfile(updated);
      setIsEditProfileOpen(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFollow = async () => {
    if (isOwnProfile || !currentUserId || !viewingUserId) return;
    try {
      if (followCounts.isFollowing) {
        await unfollowUser(currentUserId, viewingUserId);
        setFollowCounts((prev) => ({
          ...prev,
          isFollowing: false,
          followersCount: Math.max(0, prev.followersCount - 1),
        }));
      } else {
        await followUser(currentUserId, viewingUserId);
        setFollowCounts((prev) => ({
          ...prev,
          isFollowing: true,
          followersCount: prev.followersCount + 1,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update follow status.');
    }
  };

  const openFollowModal = async (kind: 'followers' | 'following') => {
    if (!viewingUserId) return;
    setFollowModalKind(kind);
    setFollowListLoading(true);
    try {
      const list =
        kind === 'followers'
          ? await getFollowers(viewingUserId)
          : await getFollowing(viewingUserId);
      setFollowList(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to load ${kind}.`);
    } finally {
      setFollowListLoading(false);
    }
  };

  const handleAddSkill = async () => {
    if (!isOwnProfile || !currentUserId || !selectedSkillId) return;
    try {
      await addUserSkill(currentUserId, selectedSkillId);
      const added = allSkills.find((s) => s.id === selectedSkillId);
      if (added) {
        setSkills((prev) => [...prev, added]);
      }
      setSelectedSkillId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add skill.');
    }
  };

  const handleRemoveSkill = async (skillId: string) => {
    if (!isOwnProfile || !currentUserId) return;
    try {
      await removeUserSkill(currentUserId, skillId);
      setSkills((prev) => prev.filter((s) => s.id !== skillId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove skill.');
    }
  };

  const openExpModal = (item?: ExperienceRecord) => {
    if (!isOwnProfile) return;
    if (item) {
      setEditingExpId(item.id);
      setExpForm({
        organization: item.organization,
        role: item.role,
        employment_type: item.employment_type || '',
        start_date: item.start_date || '',
        end_date: item.end_date || '',
        is_current: item.is_current,
        description: item.description || '',
      });
    } else {
      setEditingExpId(null);
      setExpForm({
        organization: '',
        role: '',
        employment_type: '',
        start_date: '',
        end_date: '',
        is_current: false,
        description: '',
      });
    }
    setIsExpModalOpen(true);
  };

  const handleSaveExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnProfile || !currentUserId) return;
    setSaving(true);
    try {
      const payload: ExperienceInput = {
        organization: expForm.organization.trim(),
        role: expForm.role.trim(),
        employment_type: expForm.employment_type?.trim() || null,
        start_date: expForm.start_date || null,
        end_date: expForm.is_current ? null : expForm.end_date || null,
        is_current: expForm.is_current,
        description: expForm.description?.trim() || null,
      };
      if (editingExpId) {
        const updated = await updateExperience(currentUserId, editingExpId, payload);
        setExperience((prev) => prev.map((item) => (item.id === editingExpId ? updated : item)));
      } else {
        const created = await createExperience(currentUserId, payload);
        setExperience((prev) => [created, ...prev]);
      }
      setIsExpModalOpen(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save experience.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExperience = async (id: string) => {
    if (!isOwnProfile || !currentUserId) return;
    try {
      await deleteExperience(currentUserId, id);
      setExperience((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete experience.');
    }
  };

  const openEduModal = (item?: EducationRecord) => {
    if (!isOwnProfile) return;
    if (item) {
      setEditingEduId(item.id);
      setEduForm({
        institution: item.institution,
        degree: item.degree || '',
        field_of_study: item.field_of_study || '',
        start_date: item.start_date || '',
        end_date: item.end_date || '',
        description: item.description || '',
      });
    } else {
      setEditingEduId(null);
      setEduForm({
        institution: '',
        degree: '',
        field_of_study: '',
        start_date: '',
        end_date: '',
        description: '',
      });
    }
    setIsEduModalOpen(true);
  };

  const handleSaveEducation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnProfile || !currentUserId) return;
    setSaving(true);
    try {
      const payload: EducationInput = {
        institution: eduForm.institution.trim(),
        degree: eduForm.degree?.trim() || null,
        field_of_study: eduForm.field_of_study?.trim() || null,
        start_date: eduForm.start_date || null,
        end_date: eduForm.end_date || null,
        description: eduForm.description?.trim() || null,
      };
      if (editingEduId) {
        const updated = await updateEducation(currentUserId, editingEduId, payload);
        setEducation((prev) => prev.map((item) => (item.id === editingEduId ? updated : item)));
      } else {
        const created = await createEducation(currentUserId, payload);
        setEducation((prev) => [created, ...prev]);
      }
      setIsEduModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save education.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEducation = async (id: string) => {
    if (!isOwnProfile || !currentUserId) return;
    try {
      await deleteEducation(currentUserId, id);
      setEducation((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete education.');
    }
  };

  const handleSearchPeople = async (query: string) => {
    setDiscoverQuery(query);
    setDiscoverLoading(true);
    try {
      const results = await searchProfiles(query, 12);
      setDiscoverResults(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to search profiles.');
    } finally {
      setDiscoverLoading(false);
    }
  };

  const openDiscoverModal = () => {
    setIsDiscoverOpen(true);
    void handleSearchPeople('');
  };

  const handleSavePostEdit = async (postId: string) => {
    if (!isOwnProfile || !currentUserId || !editingPostContent.trim()) return;
    try {
      const updated = await updateOwnPost(postId, currentUserId, editingPostContent.trim());
      setUserPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, content: updated } : p)));
      setEditingPostId(null);
      setEditingPostContent('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update post.'));
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!isOwnProfile || !currentUserId) return;
    try {
      await deleteOwnPost(postId, currentUserId);
      setUserPosts((prev) => prev.filter((p) => p.id !== postId));
      setPostsCount((c) => Math.max(0, c - 1));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete post.'));
    }
  };


  const toPostItem = (p: ProfilePostItem): PostItem => ({
    id: p.id,
    authorId: p.author_id,
    authorName:
      p.author_name ||
      (p.author_id === profile?.id
        ? profile.display_name || profile.username
        : p.author_username || 'Member'),
    authorHandle: `@${p.author_username ||
      (p.author_id === profile?.id ? profile.username : 'member')
      }`,
    authorAvatar: getInitials(
      p.author_name || (p.author_id === profile?.id ? profile.display_name : 'U'),
      p.author_username || (p.author_id === profile?.id ? profile.username : 'U'),
    ),
    authorRole: p.author_id === profile?.id ? profile.headline || 'ML Practitioner' : 'ML Practitioner',
    authorCountry: '',
    timestamp: formatJoinedDate(p.created_at),
    mode: (p.post_type === 'resource' || p.post_type === 'question' || p.post_type === 'project'
      ? p.post_type
      : 'thought') as PostItem['mode'],
    textContent: p.content || '',
    tags: [],
    likesCount: 0,
    commentsCount: 0,
    liked: false,
    saved: postsTab === 'saved_posts',
  });

  const handleLoadPostComments = async (postId: string) => {
    setLoadingComments((prev) => ({ ...prev, [postId]: true }));
    try {
      const list = await loadPostComments(postId);
      setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
      setLoadedComments((prev) => ({ ...prev, [postId]: true }));
    } finally {
      setLoadingComments((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleAddPostComment = async (postId: string, content: string) => {
    if (!currentUserId) return;
    await addPostComment(currentUserId, postId, content);
    await handleLoadPostComments(postId);
  };

  const handleTogglePostLike = async (postId: string) => {
    if (!currentUserId) return;
    setPendingPostIds((prev) => ({ ...prev, [postId]: true }));
    try {
      await togglePostLike(currentUserId, postId, false);
    } finally {
      setPendingPostIds((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleTogglePostSave = async (postId: string, currentlySaved: boolean) => {
    if (!currentUserId) return;
    setPendingPostIds((prev) => ({ ...prev, [postId]: true }));
    try {
      await togglePostBookmark(currentUserId, postId, currentlySaved);
      if (currentlySaved) {
        setSavedPosts((prev) => prev.filter((p) => p.id !== postId));
      }
    } finally {
      setPendingPostIds((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const availableSkillsToAdd = allSkills.filter(
    (s) => !skills.some((userSkill) => userSkill.id === s.id),
  );

  if (loading) {
    if (activeView === 'posts') {
      const activeList = postsTab === 'saved_posts' && isOwnProfile ? savedPosts : userPosts;
      const q = postsSearch.trim().toLowerCase();
      const filtered = q
        ? activeList.filter(
          (p) =>
            (p.content || '').toLowerCase().includes(q) ||
            p.post_type.toLowerCase().includes(q) ||
            (p.author_name || '').toLowerCase().includes(q),
        )
        : activeList;

      return (
        <div className="profile-page">
          <div className="profile-top-actions" style={{ justifyContent: 'space-between' }}>
            <button
              type="button"
              className="profile-secondary-btn"
              onClick={() => {
                setActiveView('profile');
                setEditingPostId(null);
              }}
            >
              ← Back to Profile
            </button>
            <input
              type="text"
              className="profile-input profile-posts-search"
              placeholder="Search posts..."
              value={postsSearch}
              onChange={(e) => setPostsSearch(e.target.value)}
            />
          </div>

          <div className="profile-posts-tabs">
            <div className="profile-posts-tab-buttons">
              <button
                type="button"
                className={`profile-tab-btn ${postsTab === 'my_posts' ? 'active' : ''}`}
                onClick={() => setPostsTab('my_posts')}
              >
                {isOwnProfile ? `My Posts (${userPosts.length})` : `Posts (${userPosts.length})`}
              </button>
              {isOwnProfile && (
                <button
                  type="button"
                  className={`profile-tab-btn ${postsTab === 'saved_posts' ? 'active' : ''}`}
                  onClick={() => setPostsTab('saved_posts')}
                >
                  Saved Posts ({savedPosts.length})
                </button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="profile-section">
              <p className="profile-empty-text">
                {postsTab === 'saved_posts' ? 'No saved posts yet.' : 'No posts published yet.'}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {filtered.map((post) => (
                <div key={post.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {isOwnProfile && postsTab === 'my_posts' && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="profile-icon-btn"
                        onClick={() => {
                          setEditingPostId(post.id);
                          setEditingPostContent(post.content || '');
                        }}
                      >
                        ✎ Edit Post
                      </button>
                    </div>
                  )}

                  {editingPostId === post.id ? (
                    <div className="profile-section" style={{ gap: '0.65rem' }}>
                      <textarea
                        className="profile-input profile-textarea"
                        rows={4}
                        value={editingPostContent}
                        onChange={(e) => setEditingPostContent(e.target.value)}
                      />
                      <div className="profile-post-card__actions">
                        <button
                          type="button"
                          className="profile-secondary-btn"
                          onClick={() => setEditingPostId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="profile-primary-btn"
                          onClick={() => void handleSavePostEdit(post.id)}
                        >
                          Save Changes
                        </button>
                      </div>
                    </div>
                  ) : (
                    <PostCard
                      post={toPostItem(post)}
                      comments={commentsByPost[post.id] ?? []}
                      commentsLoaded={Boolean(loadedComments[post.id])}
                      commentsLoading={Boolean(loadingComments[post.id])}
                      isPending={Boolean(pendingPostIds[post.id])}
                      isOwnPost={post.author_id === currentUserId}
                      onToggleLike={() => handleTogglePostLike(post.id)}
                      onToggleSave={() => handleTogglePostSave(post.id, postsTab === 'saved_posts')}
                      onLoadComments={() => handleLoadPostComments(post.id)}
                      onAddComment={(content) => handleAddPostComment(post.id, content)}
                      onDelete={() => handleDeletePost(post.id)}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="profile-page">
        <div className="profile-section">
          <p className="profile-empty-text">Loading profile...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    if (activeView === 'posts') {
      const activeList = postsTab === 'saved_posts' && isOwnProfile ? savedPosts : userPosts;
      const q = postsSearch.trim().toLowerCase();
      const filtered = q
        ? activeList.filter(
          (p) =>
            (p.content || '').toLowerCase().includes(q) ||
            p.post_type.toLowerCase().includes(q) ||
            (p.author_name || '').toLowerCase().includes(q),
        )
        : activeList;

      return (
        <div className="profile-page">
          <div className="profile-top-actions" style={{ justifyContent: 'space-between' }}>
            <button
              type="button"
              className="profile-secondary-btn"
              onClick={() => {
                setActiveView('profile');
                setEditingPostId(null);
              }}
            >
              ← Back to Profile
            </button>
            <input
              type="text"
              className="profile-input profile-posts-search"
              placeholder="Search posts..."
              value={postsSearch}
              onChange={(e) => setPostsSearch(e.target.value)}
            />
          </div>

          <div className="profile-posts-tabs">
            <div className="profile-posts-tab-buttons">
              <button
                type="button"
                className={`profile-tab-btn ${postsTab === 'my_posts' ? 'active' : ''}`}
                onClick={() => setPostsTab('my_posts')}
              >
                {isOwnProfile ? `My Posts (${userPosts.length})` : `Posts (${userPosts.length})`}
              </button>
              {isOwnProfile && (
                <button
                  type="button"
                  className={`profile-tab-btn ${postsTab === 'saved_posts' ? 'active' : ''}`}
                  onClick={() => setPostsTab('saved_posts')}
                >
                  Saved Posts ({savedPosts.length})
                </button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="profile-section">
              <p className="profile-empty-text">
                {postsTab === 'saved_posts' ? 'No saved posts yet.' : 'No posts published yet.'}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {filtered.map((post) => (
                <div key={post.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {isOwnProfile && postsTab === 'my_posts' && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="profile-icon-btn"
                        onClick={() => {
                          setEditingPostId(post.id);
                          setEditingPostContent(post.content || '');
                        }}
                      >
                        ✎ Edit Post
                      </button>
                    </div>
                  )}

                  {editingPostId === post.id ? (
                    <div className="profile-section" style={{ gap: '0.65rem' }}>
                      <textarea
                        className="profile-input profile-textarea"
                        rows={4}
                        value={editingPostContent}
                        onChange={(e) => setEditingPostContent(e.target.value)}
                      />
                      <div className="profile-post-card__actions">
                        <button
                          type="button"
                          className="profile-secondary-btn"
                          onClick={() => setEditingPostId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="profile-primary-btn"
                          onClick={() => void handleSavePostEdit(post.id)}
                        >
                          Save Changes
                        </button>
                      </div>
                    </div>
                  ) : (
                    <PostCard
                      post={toPostItem(post)}
                      comments={commentsByPost[post.id] ?? []}
                      commentsLoaded={Boolean(loadedComments[post.id])}
                      commentsLoading={Boolean(loadingComments[post.id])}
                      isPending={Boolean(pendingPostIds[post.id])}
                      isOwnPost={post.author_id === currentUserId}
                      onToggleLike={() => handleTogglePostLike(post.id)}
                      onToggleSave={() => handleTogglePostSave(post.id, postsTab === 'saved_posts')}
                      onLoadComments={() => handleLoadPostComments(post.id)}
                      onAddComment={(content) => handleAddPostComment(post.id, content)}
                      onDelete={() => handleDeletePost(post.id)}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="profile-page">
        <div className="profile-section">
          <p className="profile-empty-text">
            {error || 'Profile not found or is no longer active.'}
          </p>
          {!isOwnProfile && currentUserId && (
            <button
              className="profile-edit-btn"
              onClick={() => setViewingUserId(currentUserId)}
            >
              Back to My Profile
            </button>
          )}
        </div>
      </div>
    );
  }

  if (activeView === 'posts') {
    const activeList = postsTab === 'saved_posts' && isOwnProfile ? savedPosts : userPosts;
    const q = postsSearch.trim().toLowerCase();
    const filtered = q
      ? activeList.filter(
        (p) =>
          (p.content || '').toLowerCase().includes(q) ||
          p.post_type.toLowerCase().includes(q) ||
          (p.author_name || '').toLowerCase().includes(q),
      )
      : activeList;

    return (
      <div className="profile-page">
        <div className="profile-top-actions" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="profile-secondary-btn"
            onClick={() => {
              setActiveView('profile');
              setEditingPostId(null);
            }}
          >
            ← Back to Profile
          </button>
          <input
            type="text"
            className="profile-input profile-posts-search"
            placeholder="Search posts..."
            value={postsSearch}
            onChange={(e) => setPostsSearch(e.target.value)}
          />
        </div>

        <div className="profile-posts-tabs">
          <div className="profile-posts-tab-buttons">
            <button
              type="button"
              className={`profile-tab-btn ${postsTab === 'my_posts' ? 'active' : ''}`}
              onClick={() => setPostsTab('my_posts')}
            >
              {isOwnProfile ? `My Posts (${userPosts.length})` : `Posts (${userPosts.length})`}
            </button>
            {isOwnProfile && (
              <button
                type="button"
                className={`profile-tab-btn ${postsTab === 'saved_posts' ? 'active' : ''}`}
                onClick={() => setPostsTab('saved_posts')}
              >
                Saved Posts ({savedPosts.length})
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="profile-section">
            <p className="profile-empty-text">
              {postsTab === 'saved_posts' ? 'No saved posts yet.' : 'No posts published yet.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {filtered.map((post) => (
              <div key={post.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {isOwnProfile && postsTab === 'my_posts' && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="profile-icon-btn"
                      onClick={() => {
                        setEditingPostId(post.id);
                        setEditingPostContent(post.content || '');
                      }}
                    >
                      ✎ Edit Post
                    </button>
                  </div>
                )}

                {editingPostId === post.id ? (
                  <div className="profile-section" style={{ gap: '0.65rem' }}>
                    <textarea
                      className="profile-input profile-textarea"
                      rows={4}
                      value={editingPostContent}
                      onChange={(e) => setEditingPostContent(e.target.value)}
                    />
                    <div className="profile-post-card__actions">
                      <button
                        type="button"
                        className="profile-secondary-btn"
                        onClick={() => setEditingPostId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="profile-primary-btn"
                        onClick={() => void handleSavePostEdit(post.id)}
                      >
                        Save Changes
                      </button>
                    </div>
                  </div>
                ) : (
                  <PostCard
                    post={toPostItem(post)}
                    comments={commentsByPost[post.id] ?? []}
                    commentsLoaded={Boolean(loadedComments[post.id])}
                    commentsLoading={Boolean(loadingComments[post.id])}
                    isPending={Boolean(pendingPostIds[post.id])}
                    isOwnPost={post.author_id === currentUserId}
                    onToggleLike={() => handleTogglePostLike(post.id)}
                    onToggleSave={() => handleTogglePostSave(post.id, postsTab === 'saved_posts')}
                    onLoadComments={() => handleLoadPostComments(post.id)}
                    onAddComment={(content) => handleAddPostComment(post.id, content)}
                    onDelete={() => handleDeletePost(post.id)}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="profile-page">
      {error && (
        <div className="profile-error-banner">
          <span>{error}</span>
          <button onClick={() => setError(null)}>✕</button>
        </div>
      )}

      {/* Top Navigation Bar for Profile Switching & Posts */}
      <div className="profile-top-actions">
        {!isOwnProfile && currentUserId && (
          <button
            className="profile-secondary-btn"
            onClick={() => setViewingUserId(currentUserId)}
          >
            ← Back to My Profile
          </button>
        )}
        <button
          className="profile-secondary-btn"
          onClick={() => {
            setPostsTab('my_posts');
            setPostsSearch('');
            setActiveView('posts');
          }}
        >
          📝 {isOwnProfile ? `My Posts (${userPosts.length})` : `Posts (${userPosts.length})`}
        </button>
        {isOwnProfile && (
          <button
            className="profile-secondary-btn"
            onClick={() => {
              setPostsTab('saved_posts');
              setPostsSearch('');
              setActiveView('posts');
            }}
          >
            🔖 Saved Posts ({savedPosts.length})
          </button>
        )}
        <button className="profile-secondary-btn" onClick={openDiscoverModal}>
          🔍 Discover People
        </button>
      </div>

      {/* Profile Header Banner */}
      <div className="profile-header-card">
        <div className="profile-avatar-box">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.display_name}
              className="profile-avatar-img"
            />
          ) : (
            getInitials(profile.display_name, profile.username)
          )}
        </div>
        <div className="profile-info">
          <div className="profile-name-row">
            <h1 className="profile-name">{profile.display_name || profile.username}</h1>
            <span className="profile-handle">@{profile.username}</span>
          </div>
          {profile.headline && <p className="profile-role">{profile.headline}</p>}
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          <div className="profile-meta-row">
            {profile.location && (
              <>
                <span>📍 {profile.location}</span>
                <span>•</span>
              </>
            )}
            {profile.website_url && (
              <>
                <a
                  href={profile.website_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="profile-website-link"
                >
                  🔗 {profile.website_url}
                </a>
                <span>•</span>
              </>
            )}
            <span>📅 Member since {formatJoinedDate(profile.created_at)}</span>
          </div>

          <div className="profile-follow-row">
            <button
              type="button"
              className="profile-follow-stat"
              onClick={() => void openFollowModal('followers')}
            >
              <strong>{followCounts.followersCount}</strong> Followers
            </button>
            <button
              type="button"
              className="profile-follow-stat"
              onClick={() => void openFollowModal('following')}
            >
              <strong>{followCounts.followingCount}</strong> Following
            </button>
          </div>
        </div>

        {isOwnProfile ? (
          <button className="profile-edit-btn" onClick={openEditProfile}>
            ⚙ Edit Profile
          </button>
        ) : (
          <button
            className={`profile-edit-btn ${followCounts.isFollowing ? 'is-following' : 'is-follow-primary'}`}
            onClick={() => void handleToggleFollow()}
          >
            {followCounts.isFollowing ? 'Following' : '+ Follow'}
          </button>
        )}
      </div>

      {/* Stats Counter Cards */}
      <div className="profile-stats-grid">
        <div className="stat-card">
          <span className="stat-card__val">{stats.completedProjects}</span>
          <span className="stat-card__lbl">
            {isOwnProfile ? 'Completed Workspaces' : 'Public Showcases'}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-card__val">{stats.totalModelsTrained}</span>
          <span className="stat-card__lbl">Models Trained</span>
        </div>
        <div className="stat-card">
          <span className="stat-card__val">{stats.topAccuracy}</span>
          <span className="stat-card__lbl">Top Accuracy Record</span>
        </div>
        <div className="stat-card">
          <span className="stat-card__val">{postsCount}</span>
          <span className="stat-card__lbl">Posts</span>
        </div>
      </div>

      {/* Two Column Grid: Skills & Experience/Education */}
      <div className="profile-two-col">
        {/* Skills Section */}
        <section className="profile-section">
          <div className="profile-section-header">
            <h3 className="profile-section-title">ML & Data Science Skills</h3>
          </div>

          {isOwnProfile && (
            <div className="profile-skill-add-row">
              <select
                className="profile-input"
                value={selectedSkillId}
                onChange={(e) => setSelectedSkillId(e.target.value)}
              >
                <option value="">Select a skill to add...</option>
                {availableSkillsToAdd.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="profile-primary-btn"
                disabled={!selectedSkillId}
                onClick={() => void handleAddSkill()}
              >
                + Add
              </button>
            </div>
          )}

          {skills.length === 0 ? (
            <p className="profile-empty-text">No skills added yet.</p>
          ) : (
            <div className="profile-skills-chips">
              {skills.map((skill) => (
                <div key={skill.id} className="profile-skill-chip">
                  <span>{skill.name}</span>
                  {isOwnProfile && (
                    <button
                      type="button"
                      className="profile-chip-remove"
                      onClick={() => void handleRemoveSkill(skill.id)}
                      title="Remove skill"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Experience Section */}
        <section className="profile-section">
          <div className="profile-section-header">
            <h3 className="profile-section-title">Experience</h3>
            {isOwnProfile && (
              <button
                type="button"
                className="profile-secondary-btn"
                onClick={() => openExpModal()}
              >
                + Add Experience
              </button>
            )}
          </div>

          {experience.length === 0 ? (
            <p className="profile-empty-text">No experience added yet.</p>
          ) : (
            <div className="achievements-list">
              {experience.map((exp) => (
                <div key={exp.id} className="achievement-card profile-record-card">
                  <div className="achievement-details" style={{ flex: 1 }}>
                    <h4>{exp.role}</h4>
                    <p>
                      {exp.organization}
                      {exp.employment_type ? ` • ${exp.employment_type}` : ''}
                    </p>
                    <span className="achievement-date">
                      {formatDate(exp.start_date)} –{' '}
                      {exp.is_current ? 'Present' : formatDate(exp.end_date)}
                    </span>
                    {exp.description && <p className="profile-record-desc">{exp.description}</p>}
                  </div>
                  {isOwnProfile && (
                    <div className="profile-record-actions">
                      <button
                        type="button"
                        className="profile-icon-btn"
                        onClick={() => openExpModal(exp)}
                        title="Edit"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="profile-icon-btn danger"
                        onClick={() => void handleDeleteExperience(exp.id)}
                        title="Delete"
                      >
                        🗑
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Education Section */}
      <section className="profile-section">
        <div className="profile-section-header">
          <h3 className="profile-section-title">Education</h3>
          {isOwnProfile && (
            <button
              type="button"
              className="profile-secondary-btn"
              onClick={() => openEduModal()}
            >
              + Add Education
            </button>
          )}
        </div>

        {education.length === 0 ? (
          <p className="profile-empty-text">No education added yet.</p>
        ) : (
          <div className="achievements-list">
            {education.map((edu) => (
              <div key={edu.id} className="achievement-card profile-record-card">
                <div className="achievement-details" style={{ flex: 1 }}>
                  <h4>{edu.institution}</h4>
                  {(edu.degree || edu.field_of_study) && (
                    <p>
                      {[edu.degree, edu.field_of_study].filter(Boolean).join(' • ')}
                    </p>
                  )}
                  <span className="achievement-date">
                    {formatDate(edu.start_date)} – {formatDate(edu.end_date)}
                  </span>
                  {edu.description && <p className="profile-record-desc">{edu.description}</p>}
                </div>
                {isOwnProfile && (
                  <div className="profile-record-actions">
                    <button
                      type="button"
                      className="profile-icon-btn"
                      onClick={() => openEduModal(edu)}
                      title="Edit"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="profile-icon-btn danger"
                      onClick={() => void handleDeleteEducation(edu.id)}
                      title="Delete"
                    >
                      🗑
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Edit Profile Modal */}
      <Modal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        title="Edit Profile"
      >
        <form className="profile-modal-form" onSubmit={(e) => void handleSaveProfile(e)}>
          <label className="profile-form-field">
            <span>Display Name *</span>
            <input
              type="text"
              className="profile-input"
              required
              value={profileForm.display_name}
              onChange={(e) => setProfileForm({ ...profileForm, display_name: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Username *</span>
            <input
              type="text"
              className="profile-input"
              required
              value={profileForm.username}
              onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Headline</span>
            <input
              type="text"
              className="profile-input"
              placeholder="e.g. ML Engineer & Data Scientist"
              value={profileForm.headline}
              onChange={(e) => setProfileForm({ ...profileForm, headline: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Bio</span>
            <textarea
              className="profile-input profile-textarea"
              rows={3}
              value={profileForm.bio}
              onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Location</span>
            <input
              type="text"
              className="profile-input"
              placeholder="e.g. San Francisco, CA"
              value={profileForm.location}
              onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Website URL</span>
            <input
              type="url"
              className="profile-input"
              placeholder="https://..."
              value={profileForm.website_url}
              onChange={(e) => setProfileForm({ ...profileForm, website_url: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Avatar URL</span>
            <input
              type="url"
              className="profile-input"
              placeholder="https://..."
              value={profileForm.avatar_url}
              onChange={(e) => setProfileForm({ ...profileForm, avatar_url: e.target.value })}
            />
          </label>
          <div className="profile-modal-actions">
            <button
              type="button"
              className="profile-secondary-btn"
              onClick={() => setIsEditProfileOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="profile-primary-btn" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Experience Modal */}
      <Modal
        isOpen={isExpModalOpen}
        onClose={() => setIsExpModalOpen(false)}
        title={editingExpId ? 'Edit Experience' : 'Add Experience'}
      >
        <form className="profile-modal-form" onSubmit={(e) => void handleSaveExperience(e)}>
          <label className="profile-form-field">
            <span>Role / Title *</span>
            <input
              type="text"
              className="profile-input"
              required
              value={expForm.role}
              onChange={(e) => setExpForm({ ...expForm, role: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Organization *</span>
            <input
              type="text"
              className="profile-input"
              required
              value={expForm.organization}
              onChange={(e) => setExpForm({ ...expForm, organization: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Employment Type</span>
            <select
              className="profile-input"
              value={expForm.employment_type || ''}
              onChange={(e) => setExpForm({ ...expForm, employment_type: e.target.value })}
            >
              <option value="">Select type (optional)</option>
              <option value="full_time">Full-time</option>
              <option value="part_time">Part-time</option>
              <option value="internship">Internship</option>
              <option value="contract">Contract</option>
              <option value="freelance">Freelance</option>
            </select>
          </label>
          <div className="profile-form-row">
            <label className="profile-form-field">
              <span>Start Date</span>
              <input
                type="date"
                className="profile-input"
                value={expForm.start_date || ''}
                onChange={(e) => setExpForm({ ...expForm, start_date: e.target.value })}
              />
            </label>
            <label className="profile-form-field">
              <span>End Date</span>
              <input
                type="date"
                className="profile-input"
                disabled={expForm.is_current}
                value={expForm.end_date || ''}
                onChange={(e) => setExpForm({ ...expForm, end_date: e.target.value })}
              />
            </label>
          </div>
          <label className="profile-checkbox-field">
            <input
              type="checkbox"
              checked={expForm.is_current}
              onChange={(e) => setExpForm({ ...expForm, is_current: e.target.checked })}
            />
            <span>I currently work here</span>
          </label>
          <label className="profile-form-field">
            <span>Description</span>
            <textarea
              className="profile-input profile-textarea"
              rows={3}
              value={expForm.description || ''}
              onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
            />
          </label>
          <div className="profile-modal-actions">
            <button
              type="button"
              className="profile-secondary-btn"
              onClick={() => setIsExpModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="profile-primary-btn" disabled={saving}>
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Education Modal */}
      <Modal
        isOpen={isEduModalOpen}
        onClose={() => setIsEduModalOpen(false)}
        title={editingEduId ? 'Edit Education' : 'Add Education'}
      >
        <form className="profile-modal-form" onSubmit={(e) => void handleSaveEducation(e)}>
          <label className="profile-form-field">
            <span>Institution *</span>
            <input
              type="text"
              className="profile-input"
              required
              value={eduForm.institution}
              onChange={(e) => setEduForm({ ...eduForm, institution: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Degree</span>
            <input
              type="text"
              className="profile-input"
              placeholder="e.g. B.Tech, M.S., Ph.D."
              value={eduForm.degree || ''}
              onChange={(e) => setEduForm({ ...eduForm, degree: e.target.value })}
            />
          </label>
          <label className="profile-form-field">
            <span>Field of Study</span>
            <input
              type="text"
              className="profile-input"
              placeholder="e.g. Computer Science, Machine Learning"
              value={eduForm.field_of_study || ''}
              onChange={(e) => setEduForm({ ...eduForm, field_of_study: e.target.value })}
            />
          </label>
          <div className="profile-form-row">
            <label className="profile-form-field">
              <span>Start Date</span>
              <input
                type="date"
                className="profile-input"
                value={eduForm.start_date || ''}
                onChange={(e) => setEduForm({ ...eduForm, start_date: e.target.value })}
              />
            </label>
            <label className="profile-form-field">
              <span>End Date</span>
              <input
                type="date"
                className="profile-input"
                value={eduForm.end_date || ''}
                onChange={(e) => setEduForm({ ...eduForm, end_date: e.target.value })}
              />
            </label>
          </div>
          <label className="profile-form-field">
            <span>Description</span>
            <textarea
              className="profile-input profile-textarea"
              rows={3}
              value={eduForm.description || ''}
              onChange={(e) => setEduForm({ ...eduForm, description: e.target.value })}
            />
          </label>
          <div className="profile-modal-actions">
            <button
              type="button"
              className="profile-secondary-btn"
              onClick={() => setIsEduModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="profile-primary-btn" disabled={saving}>
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Followers / Following Modal */}
      <Modal
        isOpen={Boolean(followModalKind)}
        onClose={() => setFollowModalKind(null)}
        title={followModalKind === 'followers' ? 'Followers' : 'Following'}
      >
        {followListLoading ? (
          <p className="profile-empty-text">Loading...</p>
        ) : followList.length === 0 ? (
          <p className="profile-empty-text">
            {followModalKind === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
          </p>
        ) : (
          <div className="profile-user-list">
            {followList.map((u) => (
              <button
                key={u.id}
                type="button"
                className="profile-user-list-item"
                onClick={() => {
                  setFollowModalKind(null);
                  setViewingUserId(u.id);
                }}
              >
                <div className="profile-mini-avatar">
                  {getInitials(u.display_name, u.username)}
                </div>
                <div className="profile-user-list-info">
                  <strong>{u.display_name || u.username}</strong>
                  <span>@{u.username}</span>
                  {u.headline && <small>{u.headline}</small>}
                </div>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {/* Discover People Modal */}
      <Modal
        isOpen={isDiscoverOpen}
        onClose={() => setIsDiscoverOpen(false)}
        title="Discover People"
      >
        <div className="profile-discover-box">
          <input
            type="text"
            className="profile-input"
            placeholder="Search by name or username..."
            value={discoverQuery}
            onChange={(e) => void handleSearchPeople(e.target.value)}
          />
          {discoverLoading ? (
            <p className="profile-empty-text">Searching...</p>
          ) : discoverResults.length === 0 ? (
            <p className="profile-empty-text">No users found.</p>
          ) : (
            <div className="profile-user-list">
              {discoverResults.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="profile-user-list-item"
                  onClick={() => {
                    setIsDiscoverOpen(false);
                    setViewingUserId(u.id);
                  }}
                >
                  <div className="profile-mini-avatar">
                    {getInitials(u.display_name, u.username)}
                  </div>
                  <div className="profile-user-list-info">
                    <strong>{u.display_name || u.username}</strong>
                    <span>@{u.username}</span>
                    {u.headline && <small>{u.headline}</small>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
