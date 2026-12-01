import { Request, Response } from 'express';
import { Question } from '../models/Question.js';
import { Score } from '../models/Score.js';
import { User } from '../models/User.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { seedQuestions } from '../data/questionBank.js';

/**
 * Controller Endpoint Function: Fetches quiz questions by category and difficulty.
 * Concepts Used:
 * - Query Parameter Extraction (`req.query.category`, `req.query.count`)
 * - Mongoose Database Queries (`Question.find()`)
 * - Array Filtering & Fallback Mode
 * 
 * @route GET /api/quizzes/questions
 */
export async function getQuestions(req: Request, res: Response): Promise<void> {
  try {
    // 1. Extract and normalize HTTP GET query parameters
    const rawCategory = ((req.query.category as string) || 'dsa').toLowerCase().trim();
    const category = rawCategory === 'cs' ? 'dsa' : rawCategory;
    const difficulty = ((req.query.difficulty as string) || 'medium').toLowerCase().trim();
    const parsedCount = parseInt((req.query.count as string) || '10', 10);
    const count = Math.min(Math.max(Number.isFinite(parsedCount) ? parsedCount : 10, 1), 20);

    // 2. Attempt MongoDB Atlas Query — exact difficulty first, then same-category fallback
    const uniqueByText = (list: any[]) => {
      const seen = new Set<string>();
      return list.filter((q: any) => {
        const key = String(q.question || '').trim().toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    let questions: any[] = [];
    try {
      questions = await Question.aggregate([
        { $match: { category, difficulty } },
        { $sample: { size: count } },
      ]);
      if (questions.length < count) {
        const otherDifficulty = await Question.aggregate([
          { $match: { category, difficulty: { $ne: difficulty } } },
          { $sample: { size: count - questions.length } },
        ]);
        questions = uniqueByText([...questions, ...otherDifficulty]);
      }
    } catch {
      try {
        questions = await Question.find({ category, difficulty } as any).limit(count).lean();
      } catch {
        questions = [];
      }
    }

    questions = uniqueByText(questions);

    // 3. Curated fallback restricted to this exact category, so a topic never borrows
    // another subject's questions.
    const curatedForCategory = seedQuestions.filter((q) => q.category === category);

    if (questions.length === 0) {
      const ordered = [
        ...curatedForCategory.filter((q) => q.difficulty === difficulty),
        ...curatedForCategory.filter((q) => q.difficulty !== difficulty),
      ];

      if (ordered.length === 0) {
        // Unknown topic with nothing stored yet: the client requests AI-written questions for it.
        res.json({ source: 'none', questions: [] });
        return;
      }

      res.json({
        source: 'curated-fallback',
        questions: ordered.slice(0, count).map((item, i) => ({
          id: `q-${i + 1}`,
          category: item.category,
          difficulty: item.difficulty,
          question: item.question,
          correctAnswer: item.correctAnswer,
          incorrectAnswers: item.incorrectAnswers,
          explanation: item.explanation,
          source: item.source,
        })),
      });
      return;
    }

    // 3b. On-topic top-up from the curated bank: same category only and never duplicated.
    if (questions.length < count) {
      const seen = new Set(questions.map((q: any) => String(q.question).trim().toLowerCase()));
      const filler = [
        ...curatedForCategory.filter(
          (q) => q.difficulty === difficulty && !seen.has(q.question.trim().toLowerCase())
        ),
        ...curatedForCategory.filter(
          (q) => q.difficulty !== difficulty && !seen.has(q.question.trim().toLowerCase())
        ),
      ];

      for (const item of filler) {
        if (questions.length >= count) break;
        questions.push({ id: `seed-${item.category}-${questions.length + 1}`, ...item });
      }
    }

    res.json({ source: 'database', questions });
  } catch (error) {
    console.error('Error fetching questions:', error);
    res.status(500).json({ error: 'Failed to fetch questions' });
  }
}

/**
 * Controller Endpoint Function: Submits and records student quiz score results.
 * Concepts Used:
 * - Express Request Body Parsing (`req.body`)
 * - Mathematical Percentage Calculation (`Math.round((score / total) * 100)`)
 * - Database Persistence (`Score.create()`, `User.findOneAndUpdate`)
 * - Dynamic Grade Assignment (Ternary operators)
 * 
 * @route POST /api/quizzes/submit
 */
export async function submitQuiz(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    // 1. Destructure quiz performance fields from HTTP POST body
    const { username, category, difficulty, score, totalQuestions, timeSpentSeconds } = req.body;

    const safeUsername = String(username || req.user?.name || 'Player Scholar').trim().slice(0, 40) || 'Player Scholar';
    const safeTotal = Math.max(1, Number(totalQuestions) || 10);
    const safeScore = Math.max(0, Math.min(safeTotal, Number(score) || 0));
    const safeTimeSpent = Math.max(0, Number(timeSpentSeconds) || 0);
    const percentage = Math.round((safeScore / safeTotal) * 100);

    let scoreDoc;
    // 2. Store score in MongoDB
    try {
      scoreDoc = await Score.create({
        userUid: req.user?.uid,
        username: safeUsername,
        category: category || 'General',
        difficulty: difficulty || 'Medium',
        score: safeScore,
        totalQuestions: safeTotal,
        percentage,
        timeSpentSeconds: safeTimeSpent,
      });

      if (req.user?.uid && req.user.uid !== 'guest-player-uid') {
        const [agg] = await Score.aggregate([
          { $match: { userUid: req.user.uid } },
          {
            $group: {
              _id: null,
              quizzesTaken: { $sum: 1 },
              totalScore: { $sum: '$score' },
              averagePercentage: { $avg: '$percentage' },
            },
          },
        ]);

        await User.findOneAndUpdate(
          { firebaseUid: req.user.uid },
          {
            $set: {
              email: req.user.email || `${req.user.uid}@bee-pro.edu`,
              displayName: req.user.name || safeUsername,
              quizzesTaken: agg?.quizzesTaken ?? 1,
              totalScore: agg?.totalScore ?? safeScore,
              averagePercentage: Math.round(agg?.averagePercentage ?? percentage),
            },
          },
          { upsert: true }
        );
      }
    } catch {
      scoreDoc = {
        id: `score-${Date.now()}`,
        username: safeUsername,
        category,
        percentage,
        score: safeScore,
      };
    }

    // 3. Return performance evaluation payload
    res.json({
      message: 'Quiz result recorded successfully!',
      result: {
        username: safeUsername,
        score: safeScore,
        totalQuestions: safeTotal,
        percentage,
        timeSpentSeconds: safeTimeSpent,
        grade:
          percentage >= 90
            ? 'Master Scholar (A+)'
            : percentage >= 75
              ? 'Proficient (A)'
              : percentage >= 50
                ? 'Passing (C)'
                : 'Needs Review (D)',
      },
    });
  } catch (error) {
    console.error('Error submitting quiz score:', error);
    res.status(500).json({ error: 'Failed to submit quiz score' });
  }
}
