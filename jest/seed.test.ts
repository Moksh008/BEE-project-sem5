/**
 * @jest-environment node
 *
 * Tests for server/src/config/seed.ts
 * This module was implemented by riyagarg-30 (commit 38221f1).
 * MongoDB and the Question model are mocked so the tests stay offline.
 */

const mockUpdateOne = jest.fn();
const mockCountDocuments = jest.fn();
const mockBulkWrite = jest.fn();

const mockSeedQuestions: any[] = [];

jest.mock('mongoose', () => ({
  __esModule: true,
  default: { connection: { readyState: 1 } },
}));

jest.mock('../server/src/models/Question', () => ({
  __esModule: true,
  Question: {
    updateOne: (...args: any[]) => mockUpdateOne(...args),
    countDocuments: (...args: any[]) => mockCountDocuments(...args),
    bulkWrite: (...args: any[]) => mockBulkWrite(...args),
  },
}));

jest.mock('../server/src/data/questionBank', () => ({
  __esModule: true,
  get seedQuestions() {
    return mockSeedQuestions;
  },
}));

import mongoose from 'mongoose';
import { seedQuestionBank, saveGeneratedQuestions } from '../server/src/config/seed';

function setConnected(connected: boolean) {
  (mongoose as any).connection.readyState = connected ? 1 : 0;
}

let warnSpy: jest.SpyInstance;
let logSpy: jest.SpyInstance;

beforeEach(() => {
  setConnected(true);
  mockUpdateOne.mockReset();
  mockCountDocuments.mockReset();
  mockBulkWrite.mockReset();
  mockSeedQuestions.length = 0;
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  warnSpy.mockRestore();
  logSpy.mockRestore();
});

describe('seedQuestionBank', () => {
  it('does nothing and warns when MongoDB is not connected', async () => {
    setConnected(false);
    mockSeedQuestions.push({ question: 'Q1', correctAnswer: 'A' });

    await seedQuestionBank();

    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('MongoDB is not connected')
    );
  });

  it('upserts every curated question and never inserts duplicates twice', async () => {
    mockSeedQuestions.push(
      { question: 'Q1', correctAnswer: 'A', difficulty: 'easy' },
      { question: 'Q2', correctAnswer: 'B', difficulty: 'hard' }
    );
    mockUpdateOne.mockResolvedValue({ upsertedCount: 0 });
    mockCountDocuments.mockResolvedValue(2);

    await seedQuestionBank();

    expect(mockUpdateOne).toHaveBeenCalledTimes(2);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      { question: 'Q1' },
      { $setOnInsert: expect.objectContaining({ question: 'Q1' }) },
      { upsert: true }
    );
  });

  it('counts only the documents that were really inserted', async () => {
    mockSeedQuestions.push(
      { question: 'Q1', correctAnswer: 'A' },
      { question: 'Q2', correctAnswer: 'B' },
      { question: 'Q3', correctAnswer: 'C' }
    );
    mockUpdateOne
      .mockResolvedValueOnce({ upsertedCount: 1 })
      .mockResolvedValueOnce({ upsertedCount: 0 })
      .mockResolvedValueOnce({ upsertedCount: 1 });
    mockCountDocuments.mockResolvedValue(42);

    await seedQuestionBank();

    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('2 new document(s), 42 total'));
  });

  it('keeps easy and hard and turns any other difficulty into medium', async () => {
    mockSeedQuestions.push(
      { question: 'Q1', correctAnswer: 'A', difficulty: 'EASY' },
      { question: 'Q2', correctAnswer: 'B', difficulty: 'hard' },
      { question: 'Q3', correctAnswer: 'C', difficulty: 'extreme' },
      { question: 'Q4', correctAnswer: 'D' }
    );
    mockUpdateOne.mockResolvedValue({ upsertedCount: 1 });
    mockCountDocuments.mockResolvedValue(4);

    await seedQuestionBank();

    const difficulties = mockUpdateOne.mock.calls.map((call) => call[1].$setOnInsert.difficulty);
    expect(difficulties).toEqual(['easy', 'hard', 'medium', 'medium']);
  });

  it('warns instead of throwing when the upsert fails', async () => {
    mockSeedQuestions.push({ question: 'Q1', correctAnswer: 'A' });
    mockUpdateOne.mockRejectedValue(new Error('boom'));

    await expect(seedQuestionBank()).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Question bank seeding failed'),
      'boom'
    );
  });
});

describe('saveGeneratedQuestions', () => {
  const generated = [
    { question: '  What is a heap?  ', correctAnswer: 'A tree', incorrectAnswers: ['A list'] },
  ];

  it('does nothing when MongoDB is not connected', async () => {
    setConnected(false);

    await saveGeneratedQuestions(generated, 'dsa', 'easy');

    expect(mockBulkWrite).not.toHaveBeenCalled();
  });

  it('does nothing when the question list is empty or not an array', async () => {
    await saveGeneratedQuestions([], 'dsa', 'easy');
    await saveGeneratedQuestions(undefined as any, 'dsa', 'easy');

    expect(mockBulkWrite).not.toHaveBeenCalled();
  });

  it('writes a trimmed, normalised document for each valid question', async () => {
    mockBulkWrite.mockResolvedValue({});

    await saveGeneratedQuestions(generated, 'DSA', 'Impossible', 'opentdb');

    expect(mockBulkWrite).toHaveBeenCalledTimes(1);
    const operations = mockBulkWrite.mock.calls[0][0];

    expect(operations).toHaveLength(1);
    expect(operations[0]).toEqual({
      updateOne: {
        filter: { question: 'What is a heap?' },
        update: {
          $setOnInsert: {
            category: 'dsa',
            difficulty: 'medium',
            question: 'What is a heap?',
            correctAnswer: 'A tree',
            incorrectAnswers: ['A list'],
            explanation: undefined,
            source: 'opentdb',
          },
        },
        upsert: true,
      },
    });
  });

  it('uses the defaults general / ai / medium and an empty answer list', async () => {
    mockBulkWrite.mockResolvedValue({});

    await saveGeneratedQuestions([{ question: 'Q?', correctAnswer: 'A' }] as any, '', 'hard');

    const doc = mockBulkWrite.mock.calls[0][0][0].updateOne.update.$setOnInsert;
    expect(doc.category).toBe('general');
    expect(doc.source).toBe('ai');
    expect(doc.difficulty).toBe('hard');
    expect(doc.incorrectAnswers).toEqual([]);
  });

  it('cuts the category to 60 characters', async () => {
    mockBulkWrite.mockResolvedValue({});

    await saveGeneratedQuestions(generated, 'x'.repeat(100), 'easy');

    const doc = mockBulkWrite.mock.calls[0][0][0].updateOne.update.$setOnInsert;
    expect(doc.category).toHaveLength(60);
  });

  it('drops empty or malformed questions', async () => {
    mockBulkWrite.mockResolvedValue({});

    await saveGeneratedQuestions(
      [
        { question: '   ', correctAnswer: 'A' },
        { question: 'Good question?', correctAnswer: 'A' },
        null as any,
        { correctAnswer: 'A' } as any,
      ],
      'web',
      'easy'
    );

    const operations = mockBulkWrite.mock.calls[0][0];
    expect(operations).toHaveLength(1);
    expect(operations[0].updateOne.filter.question).toBe('Good question?');
  });

  it('skips the database write when nothing is left after filtering', async () => {
    await saveGeneratedQuestions([{ question: '' }] as any, 'web', 'easy');

    expect(mockBulkWrite).not.toHaveBeenCalled();
  });

  it('warns instead of throwing when the bulk write fails', async () => {
    mockBulkWrite.mockRejectedValue(new Error('write failed'));

    await expect(
      saveGeneratedQuestions(generated, 'dsa', 'easy')
    ).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Could not save generated questions'),
      'write failed'
    );
  });
});
