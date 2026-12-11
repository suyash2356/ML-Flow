import { requireSupabase } from './supabase';

export type ContentStatus = 'draft' | 'published' | 'archived';

export interface LearningTrackRow {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: ContentStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface RoadmapStageRow {
  id: string;
  track_id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  display_order: number;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
}

export interface RoadmapLessonRow {
  id: string;
  stage_id: string;
  concept_id: string | null;
  title: string;
  description: string | null;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  estimated_minutes: number;
  display_order: number;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
}

export interface LearningConceptRow {
  id: string;
  track_id: string;
  slug: string;
  title: string;
  short_description: string | null;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  tags: string[];
  display_order: number;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
}

export interface ContentBlock {
  type: 'heading' | 'paragraph' | 'list' | 'code' | 'formula' | 'image' | 'callout' | 'table';
  text?: string;
  items?: string[];
  language?: string;
  url?: string;
  alt?: string;
  variant?: 'info' | 'tip' | 'warning';
  headers?: string[];
  rows?: string[][];
}

export interface ConceptSectionRow {
  id: string;
  concept_id: string;
  section_key: string;
  title: string;
  content_blocks: ContentBlock[];
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface LearningPlaygroundRow {
  id: string;
  track_id: string;
  concept_id: string | null;
  title: string;
  description: string | null;
  component_key: string;
  config: Record<string, unknown>;
  status: ContentStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface LearningDiagramRow {
  id: string;
  track_id: string;
  concept_id: string | null;
  title: string;
  description: string | null;
  diagram_type: string;
  diagram_source: string;
  status: ContentStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface LearningAssessmentRow {
  id: string;
  track_id: string;
  scope_type: 'concept' | 'stage' | 'track';
  concept_id: string | null;
  stage_id: string | null;
  assessment_type: 'quiz' | 'certification' | 'practice';
  title: string;
  description: string | null;
  passing_percentage: number;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
}

export interface AssessmentQuestionRow {
  id: string;
  assessment_id: string;
  question_text: string;
  question_type: string;
  points: number;
  display_order: number;
}

export interface AssessmentOptionRow {
  id: string;
  question_id: string;
  option_text: string;
  display_order: number;
}

export async function fetchPublishedTrackBundle(trackSlug: string) {
  const client = requireSupabase();
  const { data: track, error: trackErr } = await client
    .from('learning_tracks')
    .select('*')
    .eq('slug', trackSlug.toLowerCase())
    .eq('status', 'published')
    .maybeSingle();

  if (trackErr) throw trackErr;
  if (!track) return null;

  const trackRow = track as LearningTrackRow;

  const [stagesRes, conceptsRes, playgroundsRes, diagramsRes, assessmentsRes] =
    await Promise.all([
      client
        .from('roadmap_stages')
        .select('*')
        .eq('track_id', trackRow.id)
        .eq('status', 'published')
        .order('display_order', { ascending: true }),
      client
        .from('learning_concepts')
        .select('*')
        .eq('track_id', trackRow.id)
        .eq('status', 'published')
        .order('display_order', { ascending: true }),
      client
        .from('learning_playgrounds')
        .select('*')
        .eq('track_id', trackRow.id)
        .eq('status', 'published')
        .order('display_order', { ascending: true }),
      client
        .from('learning_diagrams')
        .select('*')
        .eq('track_id', trackRow.id)
        .eq('status', 'published')
        .order('display_order', { ascending: true }),
      client
        .from('learning_assessments')
        .select('*')
        .eq('track_id', trackRow.id)
        .eq('status', 'published'),
    ]);

  if (stagesRes.error) throw stagesRes.error;
  if (conceptsRes.error) throw conceptsRes.error;
  if (playgroundsRes.error) throw playgroundsRes.error;
  if (diagramsRes.error) throw diagramsRes.error;
  if (assessmentsRes.error) throw assessmentsRes.error;

  const stages = (stagesRes.data ?? []) as RoadmapStageRow[];
  const stageIds = stages.map((s) => s.id);
  const lessonsRes =
    stageIds.length > 0
      ? await client
          .from('roadmap_lessons')
          .select('*')
          .in('stage_id', stageIds)
          .eq('status', 'published')
          .order('display_order', { ascending: true })
      : { data: [], error: null };
  if (lessonsRes.error) throw lessonsRes.error;

  return {
    track: trackRow,
    stages,
    lessons: (lessonsRes.data ?? []) as RoadmapLessonRow[],
    concepts: (conceptsRes.data ?? []) as LearningConceptRow[],
    playgrounds: (playgroundsRes.data ?? []) as LearningPlaygroundRow[],
    diagrams: (diagramsRes.data ?? []) as LearningDiagramRow[],
    assessments: (assessmentsRes.data ?? []) as LearningAssessmentRow[],
  };
}

export async function fetchConceptSections(conceptId: string): Promise<ConceptSectionRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('concept_sections')
    .select('*')
    .eq('concept_id', conceptId)
    .order('display_order', { ascending: true });

  if (error) throw error;
  return (data ?? []) as ConceptSectionRow[];
}

export async function fetchUserLessonProgress(userId: string): Promise<Set<string>> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_lesson_progress')
    .select('lesson_id')
    .eq('user_id', userId)
    .eq('completed', true);

  if (error) throw error;
  return new Set((data ?? []).map((r: { lesson_id: string }) => r.lesson_id));
}

export async function markLessonCompleted(
  userId: string,
  lessonId: string,
  completed: boolean,
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('user_lesson_progress').upsert(
    {
      user_id: userId,
      lesson_id: lessonId,
      completed,
      completed_at: completed ? new Date().toISOString() : null,
    },
    { onConflict: 'user_id,lesson_id' },
  );
  if (error) throw error;
}

export async function fetchAssessmentQuestionsForUser(assessmentId: string) {
  const client = requireSupabase();
  const { data: questions, error: qErr } = await client
    .from('assessment_questions')
    .select('id, assessment_id, question_text, question_type, points, display_order')
    .eq('assessment_id', assessmentId)
    .order('display_order', { ascending: true });

  if (qErr) throw qErr;
  const qRows = (questions ?? []) as AssessmentQuestionRow[];
  const qIds = qRows.map((q) => q.id);

  const { data: options, error: oErr } =
    qIds.length > 0
      ? await client
          .from('assessment_options')
          .select('id, question_id, option_text, display_order')
          .in('question_id', qIds)
          .order('display_order', { ascending: true })
      : { data: [], error: null };

  if (oErr) throw oErr;

  return {
    questions: qRows,
    options: (options ?? []) as AssessmentOptionRow[],
  };
}
