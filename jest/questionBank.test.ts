/**
 * @jest-environment node
 *
 * Tests for server/src/data/questionBank.ts
 * The curated question bank was implemented by riyagarg-30 (commit 38221f1).
 */

import { seedQuestions } from '../server/src/data/questionBank';

const ALLOWED_CATEGORIES = ['aiml', 'bee', 'dbms', 'dsa', 'os_cn', 'web'];
const ALLOWED_DIFFICULTIES = ['easy', 'medium', 'hard'];

describe('curated question bank', () => {
  it('contains a usable number of questions', () => {
    expect(Array.isArray(seedQuestions)).toBe(true);
    expect(seedQuestions.length).toBeGreaterThanOrEqual(40);
  });

  it('covers every subject category', () => {
    const categories = new Set(seedQuestions.map((q) => q.category));

    ALLOWED_CATEGORIES.forEach((category) => {
      expect(categories).toContain(category);
    });
  });

  it('uses only valid categories, difficulties and sources', () => {
    seedQuestions.forEach((q) => {
      expect(ALLOWED_CATEGORIES).toContain(q.category);
      expect(ALLOWED_DIFFICULTIES).toContain(q.difficulty);
      expect(['curated', 'ai', 'opentdb']).toContain(q.source);
    });
  });

  it('gives every question a text, a correct answer and an explanation', () => {
    seedQuestions.forEach((q) => {
      expect(typeof q.question).toBe('string');
      expect(q.question.trim().length).toBeGreaterThan(5);
      expect(typeof q.correctAnswer).toBe('string');
      expect(q.correctAnswer.trim().length).toBeGreaterThan(0);
      expect(typeof q.explanation).toBe('string');
      expect(q.explanation.trim().length).toBeGreaterThan(0);
    });
  });

  it('gives every question exactly three wrong answers', () => {
    seedQuestions.forEach((q) => {
      expect(Array.isArray(q.incorrectAnswers)).toBe(true);
      expect(q.incorrectAnswers).toHaveLength(3);
      q.incorrectAnswers.forEach((answer) => {
        expect(typeof answer).toBe('string');
        expect(answer.trim().length).toBeGreaterThan(0);
      });
    });
  });

  it('never repeats the correct answer inside the wrong answers', () => {
    seedQuestions.forEach((q) => {
      expect(q.incorrectAnswers).not.toContain(q.correctAnswer);
      expect(new Set(q.incorrectAnswers).size).toBe(q.incorrectAnswers.length);
    });
  });

  it('has a unique question text for each entry', () => {
    const texts = seedQuestions.map((q) => q.question.trim().toLowerCase());
    expect(new Set(texts).size).toBe(texts.length);
  });
});
