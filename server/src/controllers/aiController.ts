import { Request, Response } from 'express';
import { saveGeneratedQuestions } from '../config/seed.js';

/** Removes markdown code fences some models wrap around JSON. */
function stripCodeFences(text: string): string {
  return text.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
}

/** Rejects meta-questions about text ordering, word position, or syllabus layout. */
function isMetaTextQuestion(question: string): boolean {
  return /\b(comes?\s+(?:after|before|next)|(?:next|previous|following|preceding)\s+(?:word|term|topic|line)|which\s+(?:unit|module|chapter|section|line|paragraph)\s+(?:covers|contains|lists|mentions|discusses|includes)|in\s+(?:the|your)\s+syllabus\b|according\s+to\s+the\s+syllabus|order\s+in\s+(?:the|your)\s+(?:syllabus|notes)|word\s+(?:follows|precedes))\b/i.test(
    question
  );
}

/**
 * Heuristic detector: distinguishes a course syllabus / topic outline from detailed prose notes.
 * Syllabi usually list unit/module headers, comma-separated concepts, or short bulleted phrases.
 */
function looksLikeSyllabus(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;

  const hasSyllabusMarkers =
    /\b(unit\s*[-:#]?\s*\d+|module\s*[-:#]?\s*\d+|chapter\s*[-:#]?\s*\d+|syllabus|course\s+outcomes?|co\s*\d+|topics?\s+covered|curriculum)\b/i.test(
      normalized
    );

  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const avgLineLength =
    lines.length > 0 ? lines.reduce((sum, l) => sum + l.length, 0) / lines.length : normalized.length;

  const sentences = normalized.split(/[.!?]+/).filter((s) => s.trim().length > 25);
  const commaCount = (normalized.match(/,/g) || []).length;

  if (hasSyllabusMarkers && sentences.length < 6) return true;
  if (normalized.length < 1500 && sentences.length <= 3) return true;
  if (lines.length >= 3 && avgLineLength < 90 && sentences.length <= Math.max(2, lines.length / 2)) {
    return true;
  }
  if (commaCount >= 4 && sentences.length <= 2) return true;

  return false;
}

/**
 * Validates and normalizes question objects returned by the LLM.
 * Drops malformed, duplicate, and meta-document/word-order trivia questions.
 */
function sanitizeQuestions(raw: unknown, count: number): any[] {
  if (!Array.isArray(raw)) return [];

  const seen = new Set<string>();
  const cleaned: any[] = [];

  for (const item of raw) {
    const question = typeof item?.question === 'string' ? item.question.trim() : '';
    const correctAnswer = typeof item?.correctAnswer === 'string' ? item.correctAnswer.trim() : '';
    const distractors = Array.isArray(item?.incorrectAnswers)
      ? Array.from(
          new Set(
            item.incorrectAnswers
              .filter((a: unknown): a is string => typeof a === 'string')
              .map((a: string) => a.trim())
              .filter((a: string) => a.length > 0 && a.toLowerCase() !== correctAnswer.toLowerCase())
          )
        )
      : [];

    if (!question || !correctAnswer || distractors.length < 2) continue;
    if (isMetaTextQuestion(question)) continue;

    const key = question.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);

    cleaned.push({
      question,
      correctAnswer,
      incorrectAnswers: distractors.slice(0, 3),
      explanation:
        typeof item?.explanation === 'string' && item.explanation.trim().length > 0
          ? item.explanation.trim()
          : undefined,
    });

    if (cleaned.length >= count) break;
  }

  return cleaned;
}

function buildSyllabusPrompt(
  syllabusText: string,
  topicLabel: string,
  requestedCount: number,
  difficulty: string
): string {
  return `
You are a university professor writing a realistic multiple-choice exam for students.

Course / Subject Label: "${topicLabel || 'Course Syllabus'}"

The student pasted a COURSE SYLLABUS / TOPIC OUTLINE below:
"""
${syllabusText.substring(0, 10000)}
"""

YOUR TASK:
1. Read the syllabus to identify the actual technical subjects, concepts, theorems, algorithms, protocols, formulas, and technologies listed in it.
2. Using your subject-matter expertise, write ${requestedCount} REAL academic exam questions that test conceptual understanding, application, trade-offs, calculations, or debugging on the topics named in that syllabus.
3. Spread the questions across DIFFERENT topics/units in the syllabus so the quiz covers the curriculum broadly.
4. Difficulty: "${difficulty}".
   - easy = core definitions & fundamental principles of those syllabus topics
   - medium = standard university exam conceptual/applied questions
   - hard = deep edge cases, multi-step reasoning, or analytical comparisons
5. Each question must have 1 unambiguously correct answer and 3 plausible, realistic distractors of similar length and technical style.

STRICTLY FORBIDDEN (NEVER DO THESE):
- NEVER ask meta-questions about the syllabus document itself.
- NEVER ask which word or topic comes before/after another in the text (e.g., "Which topic comes after X?").
- NEVER ask which unit, module, or chapter number covers a topic (e.g., "In which unit is X taught?").
- NEVER ask what is "mentioned" or "listed" in the syllabus. Every question must be a standalone subject exam question that makes complete sense even without seeing the syllabus text.

Return ONLY a valid JSON object (no markdown fences, no extra prose) matching this schema:
{
  "questions": [
    {
      "question": "Standalone conceptual or applied exam question on a syllabus topic",
      "correctAnswer": "The exact correct technical answer",
      "incorrectAnswers": ["Plausible wrong option 1", "Plausible wrong option 2", "Plausible wrong option 3"],
      "explanation": "One or two clear sentences explaining the underlying concept and why the correct answer holds."
    }
  ]
}
`;
}

function buildNotesPrompt(
  notesText: string,
  topicLabel: string,
  requestedCount: number,
  difficulty: string
): string {
  return `
You are a university professor creating a conceptual multiple-choice exam from a student's study notes.

Course / Subject Label: "${topicLabel || 'Academic Notes'}"

STUDY NOTES:
"""
${notesText.substring(0, 10000)}
"""

YOUR TASK:
1. Identify the key concepts, mechanisms, formulas, comparisons, and principles taught in the study notes.
2. Write ${requestedCount} UNIQUE multiple-choice questions testing genuine conceptual comprehension, cause-and-effect, and practical application of those concepts (not rote text matching).
3. If the notes name a concept briefly without spelling out every detail, use accurate standard academic knowledge about that concept so every question feels like a real exam question.
4. Difficulty: "${difficulty}". Include 1 unambiguous correct answer and 3 plausible, domain-accurate distractors of similar length.

STRICTLY FORBIDDEN (NEVER DO THESE):
- NEVER ask word-order or reading-position trivia (e.g., "Which word comes after X?", "What is mentioned in line 2?", "Which unit lists Y?").
- NEVER ask trivial fill-in-the-blank questions about sentence phrasing. Every question must test real subject understanding.

Return ONLY a valid JSON object (no markdown fences, no extra prose) matching this schema:
{
  "questions": [
    {
      "question": "Clear conceptual or applied exam question",
      "correctAnswer": "The correct answer",
      "incorrectAnswers": ["Plausible wrong option 1", "Plausible wrong option 2", "Plausible wrong option 3"],
      "explanation": "One or two sentences explaining the concept behind the answer."
    }
  ]
}
`;
}

function buildTopicPrompt(topicLabel: string, requestedCount: number, difficulty: string): string {
  return `
You are a university professor writing a realistic multiple-choice exam.
Subject: "${topicLabel}"

RULES:
1. Every question must test core concepts, definitions, formulas, protocols, or real-world engineering applications of "${topicLabel}".
2. Never drift to unrelated subjects or trivia.
3. Write exactly ${requestedCount} UNIQUE questions, each covering a different subtopic.
4. Difficulty: "${difficulty}" (easy = fundamentals, medium = standard exam, hard = analytical/edge-case).
5. Each question needs 1 unambiguously correct answer and 3 plausible, technically realistic distractors of similar length.

Return ONLY a valid JSON object (no markdown fences, no extra prose) matching this schema:
{
  "questions": [
    {
      "question": "Clear, realistic exam question",
      "correctAnswer": "The correct choice",
      "incorrectAnswers": ["Distinct wrong choice 1", "Distinct wrong choice 2", "Distinct wrong choice 3"],
      "explanation": "One or two sentences explaining why the correct answer is right."
    }
  ]
}
`;
}

/**
 * Generates interactive multiple-choice questions from a syllabus, lecture notes, or topic.
 * @route POST /api/ai/generate-quiz
 */
export async function generateQuizFromNotes(req: Request, res: Response): Promise<void> {
  try {
    const {
      notesText,
      topic = 'General Academic',
      count = 5,
      difficulty = 'medium',
      topicOnly = false,
      materialMode = 'auto',
    } = req.body;

    const safeNotes = typeof notesText === 'string' ? notesText.trim() : '';
    const safeTopic = typeof topic === 'string' ? topic.trim() : '';

    if (!safeNotes && !(topicOnly && safeTopic)) {
      res.status(400).json({ error: 'Please provide notesText (syllabus, lecture notes, or topic text).' });
      return;
    }

    const maxCount = topicOnly ? 20 : 10;
    const requestedCount = Math.min(Math.max(Number(count) || 5, 3), maxCount);
    const apiKey = process.env.GROQ_API_KEY;

    const isSyllabusMode =
      !topicOnly &&
      Boolean(safeNotes) &&
      (materialMode === 'syllabus' || (materialMode !== 'notes' && looksLikeSyllabus(safeNotes)));

    const saveCategory = topicOnly
      ? `topic/${safeTopic.toLowerCase()}`
      : `${isSyllabusMode ? 'syllabus' : 'notes'}/${(safeTopic || 'academic').toLowerCase().slice(0, 40)}`;

    if (apiKey && apiKey.startsWith('gsk_')) {
      const prompt = !safeNotes
        ? buildTopicPrompt(safeTopic, requestedCount, difficulty)
        : isSyllabusMode
          ? buildSyllabusPrompt(safeNotes, safeTopic, requestedCount, difficulty)
          : buildNotesPrompt(safeNotes, safeTopic, requestedCount, difficulty);

      const pinnedModel = (process.env.GROQ_MODEL || '').trim();
      const supportedModels = [
        'openai/gpt-oss-120b',
        'llama-3.3-70b-versatile',
        'openai/gpt-oss-20b',
        'llama-3.1-8b-instant',
      ];
      const groqModels = pinnedModel
        ? [pinnedModel, ...supportedModels.filter((m) => m !== pinnedModel)]
        : supportedModels;

      for (const modelName of groqModels) {
        try {
          const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: modelName,
              messages: [
                {
                  role: 'system',
                  content:
                    'You are a university exam-writing JSON API. Output only valid JSON containing conceptual, exam-grade multiple-choice questions. Never write meta-questions about text ordering, unit numbers, or word positions.',
                },
                {
                  role: 'user',
                  content: prompt,
                },
              ],
              response_format: { type: 'json_object' },
              temperature: safeNotes ? 0.35 : 0.45,
            }),
          });

          if (groqResponse.ok) {
            const groqData = (await groqResponse.json()) as any;
            const content = groqData.choices?.[0]?.message?.content;

            if (content) {
              const parsed = JSON.parse(stripCodeFences(content));
              const rawQuestions = parsed.questions || (Array.isArray(parsed) ? parsed : null);
              const questionsArray = sanitizeQuestions(rawQuestions, requestedCount);

              if (questionsArray.length > 0) {
                console.log(
                  `✅ Groq AI Quiz generated (${isSyllabusMode ? 'syllabus' : topicOnly ? 'topic' : 'notes'}) using ${modelName}`
                );
                void saveGeneratedQuestions(questionsArray, saveCategory, difficulty, 'ai');
                res.json({
                  source: 'groq-ai',
                  mode: isSyllabusMode ? 'syllabus' : topicOnly ? 'topic' : 'notes',
                  model: modelName,
                  topic: safeTopic,
                  difficulty,
                  count: questionsArray.length,
                  questions: questionsArray,
                });
                return;
              }
            }
          } else {
            const errText = await groqResponse.text();
            console.warn(`Groq API model ${modelName} warning:`, errText);
          }
        } catch (groqErr) {
          console.warn(`Groq API exception for ${modelName}:`, groqErr);
        }
      }
    }

    res.status(503).json({
      source: 'unavailable',
      error: safeNotes
        ? 'The AI could not build a quiz from these notes right now. Please try again in a moment.'
        : 'AI question generation is unavailable right now.',
    });
  } catch (error) {
    console.error('Error generating quiz from Groq AI notes:', error);
    res.status(500).json({ error: 'Failed to generate quiz from AI notes.' });
  }
}
