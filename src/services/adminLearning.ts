import { requireSupabase } from './supabase';
import type {
  AssessmentOptionRow,
  AssessmentQuestionRow,
  ConceptSectionRow,
  ContentBlock,
  ContentStatus,
  LearningAssessmentRow,
  LearningConceptRow,
  LearningDiagramRow,
  LearningPlaygroundRow,
  LearningTrackRow,
  RoadmapLessonRow,
  RoadmapStageRow,
} from './learning';

export interface AdminOverviewStats {
  tracksCount: number;
  publishedConcepts: number;
  draftConcepts: number;
  stagesCount: number;
  lessonsCount: number;
  playgroundsCount: number;
  diagramsCount: number;
  assessmentsCount: number;
  questionsCount: number;
  lessonCompletions: number;
  conceptCompletions: number;
}

export async function getAdminOverviewStats(): Promise<AdminOverviewStats> {
  const client = requireSupabase();
  const [
    tracks,
    pubConcepts,
    draftConcepts,
    stages,
    lessons,
    playgrounds,
    diagrams,
    assessments,
    questions,
    lessonProg,
    conceptProg,
  ] = await Promise.all([
    client.from('learning_tracks').select('id', { count: 'exact', head: true }),
    client.from('learning_concepts').select('id', { count: 'exact', head: true }).eq('status', 'published'),
    client.from('learning_concepts').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    client.from('roadmap_stages').select('id', { count: 'exact', head: true }),
    client.from('roadmap_lessons').select('id', { count: 'exact', head: true }),
    client.from('learning_playgrounds').select('id', { count: 'exact', head: true }),
    client.from('learning_diagrams').select('id', { count: 'exact', head: true }),
    client.from('learning_assessments').select('id', { count: 'exact', head: true }),
    client.from('assessment_questions').select('id', { count: 'exact', head: true }),
    client.from('user_lesson_progress').select('id', { count: 'exact', head: true }).eq('completed', true),
    client.from('user_concept_progress').select('id', { count: 'exact', head: true }).eq('completed', true),
  ]);

  return {
    tracksCount: tracks.count ?? 0,
    publishedConcepts: pubConcepts.count ?? 0,
    draftConcepts: draftConcepts.count ?? 0,
    stagesCount: stages.count ?? 0,
    lessonsCount: lessons.count ?? 0,
    playgroundsCount: playgrounds.count ?? 0,
    diagramsCount: diagrams.count ?? 0,
    assessmentsCount: assessments.count ?? 0,
    questionsCount: questions.count ?? 0,
    lessonCompletions: lessonProg.count ?? 0,
    conceptCompletions: conceptProg.count ?? 0,
  };
}

// ─────── Learning Tracks ───────
export async function adminListTracks(): Promise<LearningTrackRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('learning_tracks')
    .select('*')
    .order('display_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as LearningTrackRow[];
}

export async function adminUpdateTrack(
  id: string,
  updates: Partial<Pick<LearningTrackRow, 'title' | 'description' | 'status' | 'display_order'>>,
): Promise<LearningTrackRow> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('learning_tracks')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data as LearningTrackRow;
}

// ─────── Roadmap Stages & Lessons ───────
export async function adminListStages(trackId: string): Promise<RoadmapStageRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('roadmap_stages')
    .select('*')
    .eq('track_id', trackId)
    .order('display_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as RoadmapStageRow[];
}

export async function adminSaveStage(
  input: Partial<RoadmapStageRow> & { track_id: string; title: string },
): Promise<RoadmapStageRow> {
  const client = requireSupabase();
  if (input.id) {
    const { data, error } = await client
      .from('roadmap_stages')
      .update({
        title: input.title,
        subtitle: input.subtitle ?? null,
        description: input.description ?? null,
        display_order: input.display_order ?? 0,
        status: input.status ?? 'draft',
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as RoadmapStageRow;
  }
  const { data, error } = await client
    .from('roadmap_stages')
    .insert({
      track_id: input.track_id,
      title: input.title,
      subtitle: input.subtitle ?? null,
      description: input.description ?? null,
      display_order: input.display_order ?? 0,
      status: input.status ?? 'draft',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as RoadmapStageRow;
}

export async function adminDeleteStage(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('roadmap_stages').delete().eq('id', id);
  if (error) throw error;
}

export async function adminListLessons(stageId: string): Promise<RoadmapLessonRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('roadmap_lessons')
    .select('*')
    .eq('stage_id', stageId)
    .order('display_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as RoadmapLessonRow[];
}

export async function adminSaveLesson(
  input: Partial<RoadmapLessonRow> & { stage_id: string; title: string },
): Promise<RoadmapLessonRow> {
  const client = requireSupabase();
  if (input.id) {
    const { data, error } = await client
      .from('roadmap_lessons')
      .update({
        title: input.title,
        description: input.description ?? null,
        difficulty: input.difficulty ?? 'Beginner',
        estimated_minutes: input.estimated_minutes ?? 15,
        display_order: input.display_order ?? 0,
        status: input.status ?? 'draft',
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as RoadmapLessonRow;
  }
  const { data, error } = await client
    .from('roadmap_lessons')
    .insert({
      stage_id: input.stage_id,
      title: input.title,
      description: input.description ?? null,
      difficulty: input.difficulty ?? 'Beginner',
      estimated_minutes: input.estimated_minutes ?? 15,
      display_order: input.display_order ?? 0,
      status: input.status ?? 'draft',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as RoadmapLessonRow;
}

export async function adminDeleteLesson(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('roadmap_lessons').delete().eq('id', id);
  if (error) throw error;
}

// ─────── Concepts & Sections ───────
export async function adminListConcepts(trackId?: string): Promise<LearningConceptRow[]> {
  const client = requireSupabase();
  let req = client
    .from('learning_concepts')
    .select('*')
    .order('display_order', { ascending: true });
  if (trackId) req = req.eq('track_id', trackId);
  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as LearningConceptRow[];
}

export async function adminSaveConcept(
  input: Partial<LearningConceptRow> & { track_id: string; title: string; slug: string },
): Promise<LearningConceptRow> {
  const client = requireSupabase();
  if (input.id) {
    const { data, error } = await client
      .from('learning_concepts')
      .update({
        track_id: input.track_id,
        slug: input.slug,
        title: input.title,
        short_description: input.short_description ?? null,
        difficulty: input.difficulty ?? 'Beginner',
        tags: input.tags ?? [],
        display_order: input.display_order ?? 0,
        status: input.status ?? 'draft',
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as LearningConceptRow;
  }
  const { data, error } = await client
    .from('learning_concepts')
    .insert({
      track_id: input.track_id,
      slug: input.slug,
      title: input.title,
      short_description: input.short_description ?? null,
      difficulty: input.difficulty ?? 'Beginner',
      tags: input.tags ?? [],
      display_order: input.display_order ?? 0,
      status: input.status ?? 'draft',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as LearningConceptRow;
}

export async function adminDeleteConcept(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('learning_concepts').delete().eq('id', id);
  if (error) throw error;
}

export async function adminSaveConceptSection(
  input: Partial<ConceptSectionRow> & {
    concept_id: string;
    section_key: string;
    title: string;
    content_blocks: ContentBlock[];
  },
): Promise<ConceptSectionRow> {
  const client = requireSupabase();
  if (input.id) {
    const { data, error } = await client
      .from('concept_sections')
      .update({
        section_key: input.section_key,
        title: input.title,
        content_blocks: input.content_blocks,
        display_order: input.display_order ?? 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as ConceptSectionRow;
  }
  const { data, error } = await client
    .from('concept_sections')
    .insert({
      concept_id: input.concept_id,
      section_key: input.section_key,
      title: input.title,
      content_blocks: input.content_blocks,
      display_order: input.display_order ?? 0,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as ConceptSectionRow;
}

export async function adminDeleteConceptSection(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('concept_sections').delete().eq('id', id);
  if (error) throw error;
}

// ─────── Playgrounds ───────
export async function adminListPlaygrounds(trackId?: string): Promise<LearningPlaygroundRow[]> {
  const client = requireSupabase();
  let req = client.from('learning_playgrounds').select('*').order('display_order', { ascending: true });
  if (trackId) req = req.eq('track_id', trackId);
  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as LearningPlaygroundRow[];
}

export async function adminSavePlayground(
  input: Partial<LearningPlaygroundRow> & {
    track_id: string;
    title: string;
    component_key: string;
    config: Record<string, unknown>;
  },
): Promise<LearningPlaygroundRow> {
  const client = requireSupabase();
  if (input.id) {
    const { data, error } = await client
      .from('learning_playgrounds')
      .update({
        track_id: input.track_id,
        title: input.title,
        description: input.description ?? null,
        component_key: input.component_key,
        config: input.config,
        status: input.status ?? 'draft',
        display_order: input.display_order ?? 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as LearningPlaygroundRow;
  }
  const { data, error } = await client
    .from('learning_playgrounds')
    .insert({
      track_id: input.track_id,
      title: input.title,
      description: input.description ?? null,
      component_key: input.component_key,
      config: input.config,
      status: input.status ?? 'draft',
      display_order: input.display_order ?? 0,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as LearningPlaygroundRow;
}

export async function adminDeletePlayground(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('learning_playgrounds').delete().eq('id', id);
  if (error) throw error;
}

// ─────── Diagrams ───────
export async function adminListDiagrams(trackId?: string): Promise<LearningDiagramRow[]> {
  const client = requireSupabase();
  let req = client.from('learning_diagrams').select('*').order('display_order', { ascending: true });
  if (trackId) req = req.eq('track_id', trackId);
  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as LearningDiagramRow[];
}

export async function adminSaveDiagram(
  input: Partial<LearningDiagramRow> & {
    track_id: string;
    title: string;
    diagram_type: string;
    diagram_source: string;
  },
): Promise<LearningDiagramRow> {
  const client = requireSupabase();
  if (input.id) {
    const { data, error } = await client
      .from('learning_diagrams')
      .update({
        track_id: input.track_id,
        title: input.title,
        description: input.description ?? null,
        diagram_type: input.diagram_type,
        diagram_source: input.diagram_source,
        status: input.status ?? 'draft',
        display_order: input.display_order ?? 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as LearningDiagramRow;
  }
  const { data, error } = await client
    .from('learning_diagrams')
    .insert({
      track_id: input.track_id,
      title: input.title,
      description: input.description ?? null,
      diagram_type: input.diagram_type,
      diagram_source: input.diagram_source,
      status: input.status ?? 'draft',
      display_order: input.display_order ?? 0,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as LearningDiagramRow;
}

export async function adminDeleteDiagram(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('learning_diagrams').delete().eq('id', id);
  if (error) throw error;
}

// ─────── Assessments ───────
export async function adminListAssessments(trackId?: string): Promise<LearningAssessmentRow[]> {
  const client = requireSupabase();
  let req = client.from('learning_assessments').select('*').order('created_at', { ascending: false });
  if (trackId) req = req.eq('track_id', trackId);
  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as LearningAssessmentRow[];
}

export async function adminSaveAssessment(
  input: Partial<LearningAssessmentRow> & { track_id: string; title: string },
): Promise<LearningAssessmentRow> {
  const client = requireSupabase();
  const payload = {
    track_id: input.track_id,
    scope_type: input.scope_type ?? 'track',
    concept_id: input.scope_type === 'concept' ? input.concept_id ?? null : null,
    stage_id: input.scope_type === 'stage' ? input.stage_id ?? null : null,
    assessment_type: input.assessment_type ?? 'quiz',
    title: input.title.trim(),
    description: input.description ?? null,
    passing_percentage: input.passing_percentage ?? 70,
    status: input.status ?? 'draft',
    updated_at: new Date().toISOString(),
  };

  if (input.id) {
    const { data, error } = await client
      .from('learning_assessments')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as LearningAssessmentRow;
  }
  const { data, error } = await client
    .from('learning_assessments')
    .insert(payload)
    .select('*')
    .single();
  if (error) throw error;
  return data as LearningAssessmentRow;
}

export async function adminDeleteAssessment(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('learning_assessments').delete().eq('id', id);
  if (error) throw error;
}

export async function adminListAssessmentQuestions(
  assessmentId: string,
): Promise<AssessmentQuestionRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('assessment_questions')
    .select('*')
    .eq('assessment_id', assessmentId)
    .order('display_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as AssessmentQuestionRow[];
}

export async function adminSaveQuestionWithOptions(
  assessmentId: string,
  questionText: string,
  points: number,
  options: Array<{ text: string; isCorrect: boolean }>,
): Promise<void> {
  const client = requireSupabase();
  const { data: q, error: qErr } = await client
    .from('assessment_questions')
    .insert({
      assessment_id: assessmentId,
      question_text: questionText,
      question_type: 'multiple_choice',
      points,
      display_order: 0,
    })
    .select('*')
    .single();
  if (qErr) throw qErr;
  const qId = (q as AssessmentQuestionRow).id;

  const { data: opts, error: oErr } = await client
    .from('assessment_options')
    .insert(
      options.map((o, idx) => ({
        question_id: qId,
        option_text: o.text,
        display_order: idx,
      })),
    )
    .select('*');
  if (oErr) throw oErr;

  const correctIdx = options.findIndex((o) => o.isCorrect);
  const correctOpt = (opts as AssessmentOptionRow[])[correctIdx >= 0 ? correctIdx : 0];
  if (correctOpt) {
    const { error: kErr } = await client.from('assessment_answer_keys').insert({
      question_id: qId,
      correct_option_id: correctOpt.id,
    });
    if (kErr) throw kErr;
  }
}

export async function adminDeleteQuestion(questionId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('assessment_questions').delete().eq('id', questionId);
  if (error) throw error;
}

export type { ContentStatus };
