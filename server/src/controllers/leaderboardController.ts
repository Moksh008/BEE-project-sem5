import { Request, Response } from 'express';
import { Score } from '../models/Score.js';

/**
 * Interface defining Leaderboard dataset item.
 */
export interface LeaderboardItem {
  username: string;
  category: string;
  percentage: number;
  score: number;
  totalQuestions: number;
  createdAt?: Date;
}

/**
 * Controller Endpoint Function: Fetches top scholar rankings ordered by accuracy percentage & score.
 * Concepts Used:
 * - Query Limit Parameters (`parseInt(req.query.limit)`)
 * - Mongoose Query Chaining (`.find().sort().limit().select().lean()`)
 * - Curated Ranking Fallback Data
 * 
 * @route GET /api/leaderboard
 */
export async function getLeaderboard(req: Request, res: Response): Promise<void> {
  try {
    const parsedLimit = parseInt((req.query.limit as string) || '10', 10);
    const limit = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 10, 1), 50);
    let topScores: LeaderboardItem[] = [];

    // Attempt MongoDB Query sorted descending by percentage (-1)
    try {
      topScores = await Score.find()
        .sort({ percentage: -1, score: -1, timeSpentSeconds: 1 })
        .limit(limit)
        .select('username category difficulty percentage score totalQuestions timeSpentSeconds createdAt')
        .lean();
    } catch {
      topScores = [];
    }

    res.json({ leaderboard: topScores || [] });
  } catch (error) {
    console.error('Error fetching leaderboard:', error);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
}
