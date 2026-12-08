import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';


import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Timer,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Trophy,
  Play,
  BookOpen,
  HelpCircle,
  FileText,
  Brain,
  Award,
  Check,
  ChevronRight,
  Zap,
  BarChart2,
  Upload,
  Cpu,
  Database,
  Network
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiUrl } from '../../lib/api';
import {
  GlobalStyles,
  ChartPatterns,
  PopCard,
  SketchButton
} from '../../components/ui/PaperPop';

/** Category domain options for standard quiz setup */
const categoryOptions = [
  {
    id: 'dsa',
    label: 'Data Structures & Algorithms',
    topics: 'Arrays, Trees, Graphs, Sorting, DP & Complexity',
    icon: Brain,
    color: 'bg-blue-200',
  },
  {
    id: 'dbms',
    label: 'Database Management (DBMS)',
    topics: 'SQL, Normalization (1NF–BCNF), ACID & B+ Trees',
    icon: Database,
    color: 'bg-emerald-200',
  },
  {
    id: 'os_cn',
    label: 'OS & Computer Networks',
    topics: 'CPU Scheduling, Deadlocks, Virtual Memory, TCP/IP & DNS',
    icon: Network,
    color: 'bg-amber-200',
  },
  {
    id: 'web',
    label: 'Web & Backend Engineering',
    topics: 'React, Node.js/Express, REST APIs, JWT & Event Loop',
    icon: BookOpen,
    color: 'bg-pink-200',
  },
  {
    id: 'aiml',
    label: 'AI & Machine Learning',
    topics: 'Supervised/Unsupervised ML, Bias-Variance & Transformers',
    icon: Cpu,
    color: 'bg-purple-200',
  },
  {
    id: 'bee',
    label: 'Basic Electrical Engineering (BEE)',
    topics: 'KCL/KVL, AC Phasors, Transformers, RLC & 3-Phase',
    icon: Zap,
    color: 'bg-yellow-200',
  },
];

/** Every domain the user is allowed to type as a custom subject. */
export type CustomDomain = 'dsa' | 'dbms' | 'os_cn' | 'web' | 'aiml' | 'bee' | (string & { _custom: true });

/** Whitelist of known domains so custom topics can still request a real engine. */
export const KNOWN_DOMAINS: CustomDomain[] = ['dsa', 'dbms', 'os_cn', 'web', 'aiml', 'bee'];

/** Whether this custom string maps to a real built-in engine. */
export function isKnownDomain(domain: string): domain is CustomDomain {
  return KNOWN_DOMAINS.includes(domain as CustomDomain);
}

/** LocalStorage Key for persistable leaderboard data */
const leaderboardKey = 'quiz-master-leaderboard';

/** Interface for raw question payload from OpenTDB / external API */
export interface RawQuestion {
  question: string;
  correct_answer: string;
  incorrect_answers: string[];
  explanation?: string;
}

/** Interface for standardized internal Question structure */
export interface Question {
  id: string;
  text: string;
  correctAnswer: string;
  options: string[];
  explanation?: string;
}

/** Interface for local Leaderboard entry */
export interface LeaderboardEntry {
  name: string;
  score: number;
  total: number;
  percentage: number;
  category?: string;
  date?: string;
}

/**
 * Utility Function: Decodes HTML entities (e.g. &quot;, &#039;, &amp;) returned by external APIs.
 * Concept: Browser DOM Textarea parsing trick for HTML entity decoding.
 * @param html - Encoded HTML string.
 * @returns Clean decoded plain-text string.
 */
function decodeHtml(html: string): string {
  const textarea = document.createElement('textarea');
  textarea.innerHTML = html;
  return textarea.value;
}

/**
 * Utility Function: Formats raw seconds into MM:SS display format.
 * Concept: Arithmetic division, modulo operator (`%`), and string padding (`padStart`).
 * @param seconds - Number of seconds remaining.
 * @returns Formatted string "MM:SS".
 */
function formatTime(seconds: number): string {
  const safeSeconds = Math.max(0, seconds);
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}

/**
 * Utility Function: Shuffles array choices in randomized order.
 * Concept: Array cloning with Spread Operator (`[...]`) and `sort(Math.random() - 0.5)`.
 * @param options - Array of answer choices.
 * @returns Shuffled array of answer choices.
 */
function shuffleOptions(options: string[]): string[] {
  return [...options].sort(() => Math.random() - 0.5);
}

/**
 * Utility Function: Retrieves stored leaderboard scores from localStorage.
 * Concept: LocalStorage Read & JSON.parse deserialization.
 */
function getStoredLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(leaderboardKey);
    return raw ? (JSON.parse(raw) as LeaderboardEntry[]) : [];
  } catch (error) {
    return [];
  }
}

/**
 * Utility Function: Persists updated leaderboard array into localStorage.
 * Concept: LocalStorage Write & JSON.stringify serialization.
 */
function saveLeaderboard(entries: LeaderboardEntry[]): void {
  localStorage.setItem(leaderboardKey, JSON.stringify(entries));
}

/** Curated BEE seed question dataset */
const seedBEEQuestions: Question[] = [
  {
    id: 'bee-1',
    text: "According to Kirchhoff's Current Law (KCL), the algebraic sum of currents entering a node is equal to:",
    correctAnswer: 'Zero',
    options: ['Zero', 'Infinity', 'Sum of Voltages', 'Resistance times Current'],
    explanation: 'KCL states that electrical charge is conserved at any junction, so the total current entering equals the total current leaving (algebraic sum = 0).'
  },
  {
    id: 'bee-2',
    text: 'What is the unit of Electrical Resistance?',
    correctAnswer: 'Ohm (Ω)',
    options: ['Volt (V)', 'Ampere (A)', 'Ohm (Ω)', 'Watt (W)'],
    explanation: 'Resistance is measured in Ohms (Ω), named after Georg Simon Ohm.'
  },
  {
    id: 'bee-3',
    text: 'In an ideal transformer, which property remains constant between primary and secondary windings?',
    correctAnswer: 'Power (Apparent Power kVA)',
    options: ['Current', 'Voltage', 'Power (Apparent Power kVA)', 'Turn count'],
    explanation: 'An ideal transformer assumes 100% efficiency, preserving total apparent power (P1 = P2).'
  },
  {
    id: 'bee-4',
    text: 'What is the phase angle difference between voltage and current in a purely capacitive AC circuit?',
    correctAnswer: 'Current leads Voltage by 90°',
    options: ['Current leads Voltage by 90°', 'Current lags Voltage by 90°', 'In phase (0°)', '180° out of phase'],
    explanation: 'In a purely capacitive circuit, current leads voltage by 90 degrees (ICE mnemonic: In Capacitance, E lags I).'
  },
  {
    id: 'bee-5',
    text: 'The RMS value of a sinusoidal alternating current with peak value I_max is:',
    correctAnswer: 'I_max / √2 (approx 0.707 * I_max)',
    options: ['I_max / √2 (approx 0.707 * I_max)', 'I_max / 2', '2 * I_max', 'I_max * √2'],
    explanation: 'For pure sine waves, RMS effective value is Peak Voltage/Current divided by square root of 2.'
  }
];

/**
 * Interface for custom question data (from own topic or AI generator).
 */
export interface CustomQuestion {
  question: string;
  correctAnswer: string;
  incorrectAnswers: string[];
  explanation?: string;
  category?: string;
}

/**
 * Utility Function: Converts the raw API question payload into internal Question objects.
 */
function toQuestions(rawQuestions: any[]): Question[] {
  return rawQuestions.map((q: any, idx: number) => {
    const correctAnswer = decodeHtml(q.correctAnswer || q.correct_answer || '');
    const incorrect = (q.incorrectAnswers || q.incorrect_answers || []).map((a: string) => decodeHtml(a));
    const opts = shuffleOptions([correctAnswer, ...incorrect].filter((v, i, a) => v && a.indexOf(v) === i));
    return {
      id: q.id || `q-${idx}`,
      text: decodeHtml(q.question),
      correctAnswer,
      options: q.options ? q.options.map((o: string) => decodeHtml(o)) : opts,
      explanation: q.explanation ? decodeHtml(q.explanation) : undefined
    };
  });
}

/**
 * Utility Function: Removes duplicate questions (same wording) so a single quiz never repeats one.
 */
function dedupeQuestions(list: Question[]): Question[] {
  const seen = new Set<string>();
  return list.filter((q) => {
    const key = q.text.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Asynchronous Data Fetching Function: Retrieves curated questions for the exact topic bucket only.
 * Custom topics are mapped to their own `topic/<slug>` bucket so every subject has its own queue.
 */
async function fetchQuestions(category: string, difficulty: string, amount: number): Promise<Question[]> {
  // Custom domain: map to a topic bucket so nothing collides with bee/cs/web/general.
  const bucket = isKnownDomain(category) ? (category as CustomDomain) : `topic/${category.toLowerCase()}`;

  try {
    const res = await fetch(apiUrl(`/api/quizzes/questions?category=${encodeURIComponent(bucket)}&difficulty=${difficulty}&count=${amount}`));
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        return dedupeQuestions(toQuestions(data.questions)).slice(0, amount);
      }
    }
  } catch {
    // Backend API offline, fall through to the local dataset below.
  }

  if (category === 'bee') {
    return dedupeQuestions(seedBEEQuestions.slice(0, amount));
  }

  return [];
}

/**
 * Asynchronous Data Fetching Function: Asks the AI generator for fresh, topic-specific questions.
 * Every returned set is written for the supplied topic only, so a quiz never drifts off-topic.
 */
async function fetchTopicQuestions(topic: string, difficulty: string, amount: number): Promise<Question[]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(apiUrl('/api/ai/generate-quiz'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, difficulty, count: amount, topicOnly: true }),
      signal: controller.signal
    });

    if (!res.ok) return [];

    const data = await res.json();
    // Only trust real AI output; the local template parser is not topic-accurate.
    if (data.source !== 'groq-ai' || !Array.isArray(data.questions)) return [];

    return dedupeQuestions(toQuestions(data.questions)).filter((q) => q.options.length >= 2);
  } catch {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

/** Plays a short subtle tone using Web Audio API when timer warnings are enabled. */
function playTimerTick(): void {
  try {
    const rawSettings = localStorage.getItem('quiz-master-settings');
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings);
      if (parsed.soundWarnings === false) return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
    setTimeout(() => { void ctx.close(); }, 150);
  } catch {
    // Audio playback may be blocked prior to user interaction or unsupported
  }
}

/**
 * Primary React Page Component: Manages Quiz Arena, Timers, Palette Navigation, AI Note Generator & Scoring.
 * Concept: React Hooks (`useState`, `useEffect`, `useMemo`), Event Handling & State Machine.
 */
export default function QuizPageContent(): React.ReactElement {
  const { user, getAuthHeaders, logout } = useAuth();
  const navigate = useNavigate();

  // State Declarations for Form & Quiz Setup
  const [quizMode, setQuizMode] = useState<'standard' | 'ai'>('standard');
  const [playerName, setPlayerName] = useState(user?.username || 'Scholar');
  const [submitNotice, setSubmitNotice] = useState('');
  const [category, setCategory] = useState('dsa');
  const [customTopic, setCustomTopic] = useState('');
  const [activeTopic, setActiveTopic] = useState('');
  const [difficulty, setDifficulty] = useState('medium');
  const [questionCount, setQuestionCount] = useState<number | string>(5);

  // State for AI Generator
  const [notesText, setNotesText] = useState('');
  const [aiTopic, setAiTopic] = useState('');
  const [materialMode, setMaterialMode] = useState<'auto' | 'syllabus' | 'notes'>('auto');
  const [aiError, setAiError] = useState('');

  // State for Active Quiz Gameplay
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<number, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [initialTime, setInitialTime] = useState(0);
  const [isQuizActive, setIsQuizActive] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [startError, setStartError] = useState('');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  // Effect Hook: Initialize leaderboard from localStorage and sync with backend leaderboard
  useEffect(() => {
    setLeaderboard(getStoredLeaderboard());

    fetch(apiUrl('/api/leaderboard?limit=10'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.leaderboard) && data.leaderboard.length > 0) {
          const remoteEntries: LeaderboardEntry[] = data.leaderboard.map((item: any) => ({
            name: item.username || 'Scholar',
            score: Number(item.score) || 0,
            total: Number(item.totalQuestions) || 10,
            percentage: Number(item.percentage) || 0,
            category: item.category || 'General',
            date: item.createdAt ? new Date(item.createdAt).toLocaleDateString() : undefined,
          }));
          setLeaderboard((prev) => (prev.length > 0 ? prev : remoteEntries));
        }
      })
      .catch(() => {});
  }, []);

  // Effect Hook: Countdown Timer Loop running every 1000ms while quiz is active
  useEffect(() => {
    if (!isQuizActive) return undefined;

    const timerId = setInterval(() => {
      setTimeLeft((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => clearInterval(timerId); // Cleanup interval on unmount or pause
  }, [isQuizActive]);

  const currentQuestion = questions[currentIndex];

  /**
   * Memoized Score & Performance Evaluation.
   * Concept: `useMemo` caching to compute score, accuracy %, and letter grade without unnecessary re-renders.
   */
  const scoreData = useMemo(() => {
    if (!questions.length || isQuizActive || !hasStarted) {
      return null;
    }

    const total = questions.length;
    // Higher-Order Function `.reduce()` calculates total correct responses
    const score = questions.reduce((count, question, index) => {
      return count + (selectedAnswers[index] === question.correctAnswer ? 1 : 0);
    }, 0);
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
    const timeSpent = Math.max(0, initialTime - Math.max(0, timeLeft));

    let grade = 'Scholar (B)';
    if (percentage >= 90) grade = 'Master Scholar (A+)';
    else if (percentage >= 75) grade = 'Proficient (A)';
    else if (percentage >= 50) grade = 'Passing (C)';
    else grade = 'Needs Review (D)';

    return { total, score, percentage, grade, timeSpent };
  }, [questions, selectedAnswers, isQuizActive, hasStarted, initialTime, timeLeft]);

  /**
   * Handler Function: Selects an option for the current question index.
   * Concept: Immutable state update using object spread operator.
   */
  function selectOption(option: string) {
    if (!isQuizActive) return;
    setSelectedAnswers((previous) => ({
      ...previous,
      [currentIndex]: option,
    }));
  }

  /**
   * Handler Function: Flags or unflags a question for review in the palette.
   */
  function toggleFlagQuestion(index: number) {
    setFlaggedQuestions((prev) => ({
      ...prev,
      [index]: !prev[index]
    }));
  }

  /**
   * Handler Function: Starts a Standard Category Quiz.
   * Concept: Asynchronous form submission & state reset.
   */
  async function handleStartQuiz(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading) return;
    setIsLoading(true);

    const safeAmount = Math.min(Math.max(Number(questionCount) || 5, 3), 20);
    const safeName = playerName.trim() || 'Scholar';

    // A typed topic always wins over the preset cards, so the quiz follows what the player asked for.
    const ownTopic = customTopic.trim();
    const activeCategory = ownTopic || category;
    const selectedPreset = categoryOptions.find((c) => c.id === category);
    const topicLabel = ownTopic || (selectedPreset ? `${selectedPreset.label} (${selectedPreset.topics})` : category);

    setStartError('');

    try {
      // 1. Curated / previously generated questions that belong to this exact topic bucket.
      const curated = await fetchQuestions(activeCategory, difficulty, safeAmount);

      // 2. Only request AI-generated questions when the bank/curated pool lacks enough items.
      const missingCount = Math.max(0, safeAmount - curated.length);
      const generated =
        missingCount > 0 ? await fetchTopicQuestions(topicLabel, difficulty, missingCount) : [];

      const merged = dedupeQuestions([...curated, ...generated]);
      const onTopic = merged.length > 0 ? merged : activeCategory === 'bee' ? seedBEEQuestions : [];
      // Shuffle first so every attempt draws a different mix of the same topic.
      const finalQuestions = [...onTopic].sort(() => Math.random() - 0.5).slice(0, safeAmount);

      if (finalQuestions.length === 0) {
        setStartError('Could not get questions for this topic right now. Please try again.');
        return;
      }

      const allocatedTime = Math.max(60, finalQuestions.length * 25);

      setQuestions(finalQuestions);
      setCurrentIndex(0);
      setSelectedAnswers({});
      setFlaggedQuestions({});
      setTimeLeft(allocatedTime);
      setInitialTime(allocatedTime);
      setIsQuizActive(true);
      setHasStarted(true);
      setPlayerName(safeName);
      setActiveTopic(activeCategory);
    } catch {
      setStartError('Could not start the quiz. Please check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  }

  /**
   * Handler Function: Sends syllabus notes to Groq Cloud AI API to generate a custom quiz.
   * Concept: HTTP POST request with `fetch()`, JSON payload, and state initialization.
   */
  async function handleGenerateAiQuiz(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading) return;
    if (!notesText.trim()) {
      setAiError('Paste your syllabus or lecture notes first.');
      return;
    }

    setIsLoading(true);
    setAiError('');
    const safeAmount = Math.min(Math.max(Number(questionCount) || 5, 3), 10);
    const safeName = playerName.trim() || 'Scholar';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    try {
      const response = await fetch(apiUrl('/api/ai/generate-quiz'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notesText: notesText.trim(),
          topic: aiTopic.trim() || 'Academic Notes',
          count: safeAmount,
          difficulty,
          materialMode,
        }),
        signal: controller.signal
      });

      const data = await response.json().catch(() => null);

      // Only real AI output is accepted: it has been written from the pasted notes.
      // Anything else (offline, AI outage) is surfaced as an error, never replaced with
      // unrelated built-in questions.
      if (!response.ok || !data || !Array.isArray(data.questions) || data.questions.length === 0) {
        setAiError(
          data?.error ||
            'The AI could not build a quiz from these notes. Please try again in a moment.'
        );
        return;
      }

      const formatted = dedupeQuestions(
        data.questions.map((q: any, idx: number) => {
          const opts = shuffleOptions([q.correctAnswer, ...(q.incorrectAnswers || [])]);
          return {
            id: `ai-${idx}`,
            text: decodeHtml(q.question),
            correctAnswer: decodeHtml(q.correctAnswer),
            options: opts.map((o: string) => decodeHtml(o)),
            explanation: q.explanation ? decodeHtml(q.explanation) : `Derived from AI study notes`
          };
        })
      ).filter((q) => q.options.length >= 2);

      if (formatted.length === 0) {
        setAiError('The AI response was unusable. Please try generating again.');
        return;
      }

      const allocatedTime = Math.max(60, formatted.length * 30);
      setQuestions(formatted);
      setCurrentIndex(0);
      setSelectedAnswers({});
      setFlaggedQuestions({});
      setTimeLeft(allocatedTime);
      setInitialTime(allocatedTime);
      setIsQuizActive(true);
      setHasStarted(true);
      setPlayerName(safeName);
      setActiveTopic(`ai:${aiTopic.trim() || 'Academic Notes'}`);
    } catch (error) {
      console.error('Error generating AI quiz:', error);
      setAiError(
        (error as Error)?.name === 'AbortError'
          ? 'The AI took too long to respond. Please try again.'
          : 'Could not reach the quiz server. Is the backend running?'
      );
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  }

  /**
   * Handler Function: Finishes active quiz, computes final score, saves leaderboard to localStorage & syncs backend.
   * Concept: Array sorting (`.sort`), Array slicing (`.slice`), LocalStorage Persistence & Express POST API call.
   */
  const finishQuiz = useCallback(() => {
    if (!isQuizActive) return;

    const total = questions.length;
    const score = questions.reduce((count, question, index) => {
      return count + (selectedAnswers[index] === question.correctAnswer ? 1 : 0);
    }, 0);
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
    const clampedTimeLeft = Math.max(0, timeLeft);
    const timeSpentSeconds = Math.max(0, initialTime - clampedTimeLeft);

    const newEntry: LeaderboardEntry = {
      name: playerName,
      score,
      total,
      percentage,
      category: quizMode === 'ai'
        ? `AI: ${aiTopic.trim() || 'Academic Notes'}`
        : customTopic.trim()
          ? customTopic.trim()
          : isKnownDomain(category)
            ? categoryOptions.find((c) => c.id === category)?.label || category
            : category,
      date: new Date().toLocaleDateString()
    };

    const updatedEntries = [...leaderboard, newEntry]
      .sort((a, b) => b.percentage - a.percentage || b.score - a.score)
      .slice(0, 10);

    saveLeaderboard(updatedEntries);
    setLeaderboard(updatedEntries);
    setIsQuizActive(false);
    window.dispatchEvent(new Event('quiz-stats-updated'));

    // Sync score with backend using JWT session token (or guest handle header)
    void (async () => {
      try {
        setSubmitNotice('');
        const authHeaders = await getAuthHeaders();
        const response = await fetch(apiUrl('/api/quizzes/submit'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          body: JSON.stringify({
            username: playerName,
            category: quizMode === 'ai'
              ? `AI: ${aiTopic.trim() || 'Academic Notes'}`
              : customTopic.trim() || category,
            difficulty,
            score,
            totalQuestions: total,
            timeSpentSeconds,
          }),
        });
        if (response.status === 401) {
          logout();
          setSubmitNotice(
            'Your session expired or was revoked. You have been signed out; sign in again to save future scores to your account, or continue in guest mode.'
          );
          return;
        }
        window.dispatchEvent(new Event('quiz-stats-updated'));
      } catch {
        // safe fallback
      }
    })();
  }, [
    isQuizActive,
    questions,
    selectedAnswers,
    timeLeft,
    initialTime,
    playerName,
    quizMode,
    aiTopic,
    customTopic,
    category,
    leaderboard,
    getAuthHeaders,
    logout,
    difficulty,
  ]);

  const finishQuizRef = useRef(finishQuiz);
  finishQuizRef.current = finishQuiz;

  // Auto-submit guard when countdown reaches 0, and optional low-time audio warning
  useEffect(() => {
    if (!isQuizActive) return;
    if (timeLeft <= 0) {
      finishQuizRef.current();
      return;
    }
    if (timeLeft <= 10) {
      playTimerTick();
    }
  }, [isQuizActive, timeLeft]);

  return (
    <div className="min-h-screen bg-[#fdfbf7] flex flex-col selection:bg-yellow-300 selection:text-black">
      <GlobalStyles />
      <ChartPatterns />

      {/* Header Bar matching Dashboard theme */}
      <header className="sticky top-0 z-40 flex items-center justify-between px-6 py-4 bg-[#fdfbf7]/90 backdrop-blur-sm border-b-[3px] border-black">
        <div className="flex items-center gap-4">
          <Link to="/dashboard">
            <SketchButton variant="outline" icon={ArrowLeft} className="py-2 text-sm">
              Dashboard
            </SketchButton>
          </Link>
          <div>
            <span className="font-sketch text-xs md:text-sm font-bold text-amber-700 uppercase tracking-widest flex items-center gap-1">
              <Sparkles size={14} /> Interactive Assessment Engine
            </span>
            <h1 className="text-xl md:text-2xl font-black tracking-tight">
              Quiz Master <span className="underline decoration-yellow-400 decoration-wavy">Challenge Arena</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 border-[2px] border-black px-3 py-1 bg-yellow-200 shape-wobble-sm font-sketch font-bold text-sm">
            <Award size={16} /> Player: {playerName}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 flex flex-col gap-8">
        {/* State 1: Quiz Setup Form */}
        {!isQuizActive && !hasStarted && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8"
          >
            {/* Main Setup Card */}
            <div className="lg:col-span-2">
              <PopCard color="bg-yellow-100" className="p-8">
                {/* Mode Selector Tabs */}
                <div className="flex gap-3 mb-6 pb-4 border-b-[2px] border-black">
                  <button
                    type="button"
                    onClick={() => setQuizMode('standard')}
                    className={`flex items-center gap-2 px-4 py-2 border-[2.5px] border-black font-black text-sm shape-wobble-sm shadow-[2px_2px_0px_#000] transition-all ${
                      quizMode === 'standard' ? 'bg-amber-400 scale-105' : 'bg-white hover:bg-yellow-50'
                    }`}
                  >
                    <Zap size={16} /> Standard Quiz Modes
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuizMode('ai')}
                    className={`flex items-center gap-2 px-4 py-2 border-[2.5px] border-black font-black text-sm shape-wobble-sm shadow-[2px_2px_0px_#000] transition-all ${
                      quizMode === 'ai' ? 'bg-purple-300 scale-105 ring-2 ring-purple-600' : 'bg-white hover:bg-purple-50'
                    }`}
                  >
                    <Sparkles size={16} className="text-purple-700" /> AI Notes-to-Quiz (Groq)
                  </button>
                </div>

                {quizMode === 'standard' ? (
                  <form onSubmit={handleStartQuiz} className="space-y-6">
                    <div>
                      <label className="block font-black text-sm uppercase tracking-wider mb-2">
                        Player Identity
                      </label>
                      <input
                        type="text"
                        maxLength={20}
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        className="w-full px-4 py-3 bg-white border-[3px] border-black font-bold shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                        placeholder="Enter your scholar handle"
                        required
                      />
                    </div>

                    <div>
                      <label className="block font-black text-sm uppercase tracking-wider mb-3">
                        Select Subject Domain
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {categoryOptions.map((cat) => {
                          const IconComp = cat.icon;
                          const isSelected = !customTopic.trim() && category === cat.id;
                          return (
                            <div
                              key={cat.id}
                              onClick={() => {
                                setCategory(cat.id);
                                setCustomTopic('');
                              }}
                              className={`cursor-pointer p-4 border-[3px] border-black font-bold shape-wobble-sm transition-all flex items-start gap-3 shadow-[2px_2px_0px_#000] ${
                                isSelected ? 'bg-amber-300 ring-2 ring-black scale-[1.02]' : 'bg-white hover:bg-zinc-50'
                              }`}
                            >
                              <div className={`p-2 border-[2px] border-black rounded-lg shrink-0 ${cat.color}`}>
                                <IconComp className="w-5 h-5 text-black" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-black leading-tight">{cat.label}</div>
                                <div className="font-sketch text-xs text-black/70 mt-1 leading-snug">
                                  {cat.topics}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4">
                        <label className="block font-black text-xs uppercase tracking-wider mb-2 text-black/70">
                          Or type your own topic
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={customTopic}
                          onChange={(e) => setCustomTopic(e.target.value)}
                          className="w-full px-4 py-3 bg-white border-[3px] border-black font-bold shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-black"
                          placeholder="e.g. Digital Signal Processing"
                        />
                        {customTopic.trim() && (
                          <p className="font-sketch text-sm text-black/70 mt-2">
                            Questions will be generated for &ldquo;{customTopic.trim()}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div>
                        <label className="block font-black text-sm uppercase tracking-wider mb-2">
                          Difficulty Level
                        </label>
                        <select
                          value={difficulty}
                          onChange={(e) => setDifficulty(e.target.value)}
                          className="w-full px-4 py-3 bg-white border-[3px] border-black font-bold shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none"
                        >
                          <option value="easy">Easy (Fundamentals)</option>
                          <option value="medium">Medium (Standard)</option>
                          <option value="hard">Hard (Advanced Challenge)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-black text-sm uppercase tracking-wider mb-2">
                          Question Count (3–20)
                        </label>
                        <input
                          type="number"
                          min="3"
                          max="20"
                          value={questionCount}
                          onChange={(e) => setQuestionCount(e.target.value)}
                          className="w-full px-4 py-3 bg-white border-[3px] border-black font-bold shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none"
                          required
                        />
                      </div>
                    </div>

                    <div className="pt-4 flex items-center justify-between border-t-[2px] border-black">
                      <span className="font-sketch text-base font-bold text-black/70">
                        Estimated Duration: ~{Math.max(1, Math.round((Number(questionCount) * 25) / 60))} Mins
                      </span>
                      <SketchButton
                        type="submit"
                        variant="primary"
                        icon={Play}
                        disabled={isLoading}
                        className="text-lg py-3 px-8"
                      >
                        {isLoading ? 'Loading Questions...' : 'Start Quiz Now'}
                      </SketchButton>
                    </div>

                    {startError && (
                      <p className="font-sketch text-sm font-bold text-red-700">{startError}</p>
                    )}
                  </form>
                ) : (
                  /* AI Note-to-Quiz Form */
                  <form onSubmit={handleGenerateAiQuiz} className="space-y-6">
                    <div className="p-4 bg-purple-200 border-[2px] border-black shape-wobble-sm flex items-center gap-3">
                      <Cpu className="w-8 h-8 text-purple-900 shrink-0" />
                      <div>
                        <h3 className="font-black text-base">Groq Cloud AI Exam Generator</h3>
                        <p className="font-sketch text-sm text-purple-950">
                          Paste your course syllabus or lecture notes below. The AI extracts the actual topics & concepts and writes realistic exam MCQs—never word-order trivia.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block font-black text-sm uppercase tracking-wider mb-2">
                        Input Format
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'auto' as const, label: 'Auto-Detect' },
                          { id: 'syllabus' as const, label: 'Course Syllabus' },
                          { id: 'notes' as const, label: 'Lecture Notes' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setMaterialMode(opt.id)}
                            className={`px-3 py-2 border-[2.5px] border-black font-black text-xs sm:text-sm shape-wobble-sm shadow-[2px_2px_0px_#000] transition-all ${
                              materialMode === opt.id ? 'bg-purple-300 ring-2 ring-black' : 'bg-white hover:bg-purple-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block font-black text-sm uppercase tracking-wider mb-2">
                        Course Topic / Subject Name
                      </label>
                      <input
                        type="text"
                        value={aiTopic}
                        onChange={(e) => setAiTopic(e.target.value)}
                        className="w-full px-4 py-3 bg-white border-[3px] border-black font-bold shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none"
                        placeholder="e.g. DBMS / Computer Networks / Operating Systems"
                      />
                    </div>

                    <div>
                      <label className="block font-black text-sm uppercase tracking-wider mb-2">
                        Paste Syllabus / Lecture Notes
                      </label>
                      <textarea
                        rows={7}
                        value={notesText}
                        onChange={(e) => setNotesText(e.target.value)}
                        className="w-full p-4 bg-white border-[3px] border-black font-medium shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none text-sm font-mono"
                        placeholder="e.g. Unit 1: ER Model, Relational Algebra. Unit 2: SQL Joins, Normalization (1NF, 2NF, 3NF, BCNF). Unit 3: Transactions, ACID, 2PL..."
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div>
                        <label className="block font-black text-sm uppercase tracking-wider mb-2">
                          Difficulty Tier
                        </label>
                        <select
                          value={difficulty}
                          onChange={(e) => setDifficulty(e.target.value)}
                          className="w-full px-4 py-3 bg-white border-[3px] border-black font-bold shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none"
                        >
                          <option value="easy">Easy (Conceptual)</option>
                          <option value="medium">Medium (Standard Exam)</option>
                          <option value="hard">Hard (Advanced Challenge)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-black text-sm uppercase tracking-wider mb-2">
                          Question Count (3–10)
                        </label>
                        <input
                          type="number"
                          min="3"
                          max="10"
                          value={questionCount}
                          onChange={(e) => setQuestionCount(e.target.value)}
                          className="w-full px-4 py-3 bg-white border-[3px] border-black font-bold shadow-[2px_2px_0px_#000] shape-wobble-sm focus:outline-none"
                          required
                        />
                      </div>
                    </div>

                    <div className="pt-4 flex items-center justify-between border-t-[2px] border-black">
                      <span className="font-sketch text-base font-bold text-purple-900">
                        ✨ Groq AI builds these questions from your notes
                      </span>
                      <SketchButton
                        type="submit"
                        variant="accent"
                        icon={Sparkles}
                        disabled={isLoading}
                        className="text-lg py-3 px-8 bg-purple-400 hover:bg-purple-500 text-black"
                      >
                        {isLoading ? 'Analyzing notes...' : 'Generate AI Quiz Now'}
                      </SketchButton>
                    </div>

                    {aiError && (
                      <p className="font-sketch text-sm font-bold text-red-700">{aiError}</p>
                    )}
                  </form>
                )}
              </PopCard>
            </div>

            {/* Sidebar Leaderboard & Tips */}
            <div className="space-y-6">
              <PopCard color="bg-blue-100" className="p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Trophy className="w-6 h-6 text-black" />
                  <h3 className="text-xl font-black">Top Scholars</h3>
                </div>
                <div className="space-y-3">
                  {leaderboard.length === 0 ? (
                    <p className="font-sketch text-sm text-zinc-600">No recorded scores yet. Take a quiz to top the leaderboard!</p>
                  ) : (
                    leaderboard.slice(0, 5).map((entry, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-white border-[2px] border-black shape-wobble-sm shadow-[2px_2px_0px_#000]"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm w-6 h-6 rounded-full bg-yellow-300 border-[1.5px] border-black flex items-center justify-center">
                            #{idx + 1}
                          </span>
                          <div>
                            <div className="font-bold text-sm leading-tight">{entry.name}</div>
                            <div className="text-[10px] text-zinc-500 font-sketch">{entry.category || 'General'}</div>
                          </div>
                        </div>
                        <div className="font-black text-sm text-amber-700">
                          {entry.score}/{entry.total} ({entry.percentage}%)
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </PopCard>

              <PopCard color="bg-pink-100" className="p-6">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="w-5 h-5 text-black" />
                  <h4 className="font-black text-base">Pro Tip for BEE & CS Students</h4>
                </div>
                <p className="font-sketch text-base text-black/80">
                  Master KCL, KVL, Transformers, and AC Phasors for BEE. Paste your syllabus notes into the AI tab to generate an instant practice exam!
                </p>
              </PopCard>
            </div>
          </motion.div>
        )}

        {/* State 2: Active Quiz Runner */}
        {isQuizActive && currentQuestion && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col gap-6"
          >
            {/* Top Stats Banner: Progress & Timer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-white border-[3px] border-black shadow-[4px_4px_0px_0px_#000] shape-wobble-sm">
              <div className="flex items-center gap-3">
                <span className="font-black text-lg px-3 py-1 bg-yellow-300 border-[2px] border-black shape-wobble-sm">
                  Q {currentIndex + 1} / {questions.length}
                </span>
                <span className="font-sketch font-bold text-base text-zinc-600">
                  Subject: <span className="uppercase text-black">{quizMode === 'ai' ? aiTopic.trim() || 'AI Notes Quiz' : activeTopic || category}</span>
                </span>
              </div>

              {/* Countdown Timer */}
              <div className={`flex items-center gap-2 px-4 py-2 border-[2px] border-black font-black text-lg shape-wobble-sm shadow-[2px_2px_0px_#000] ${
                timeLeft < 30 ? 'bg-red-400 text-white animate-pulse' : 'bg-amber-300 text-black'
              }`}>
                <Timer className="w-5 h-5 stroke-[2.5]" />
                <span>Time Left: {formatTime(timeLeft)}</span>
              </div>
            </div>

            {/* Question Card & Answer Options */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              <div className="lg:col-span-3">
                <PopCard color="bg-white" className="p-8">
                  <div className="flex items-start justify-between gap-4 mb-6">
                    <span className="font-sketch font-bold text-amber-700 text-sm tracking-wider uppercase flex items-center gap-1">
                      <HelpCircle size={16} /> Multiple Choice Question {quizMode === 'ai' && '• Groq AI Generated'}
                    </span>
                    <button
                      onClick={() => toggleFlagQuestion(currentIndex)}
                      className={`px-3 py-1 text-xs font-bold border-[2px] border-black shape-wobble-sm transition-colors ${
                        flaggedQuestions[currentIndex] ? 'bg-yellow-400 text-black' : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {flaggedQuestions[currentIndex] ? '★ Flagged for Review' : '☆ Flag Question'}
                    </button>
                  </div>

                  <h2 className="text-xl md:text-2xl font-black mb-8 leading-snug">
                    {currentQuestion.text}
                  </h2>

                  {/* Options List */}
                  <div className="space-y-4 mb-8">
                    {currentQuestion.options.map((option, idx) => {
                      const isSelected = selectedAnswers[currentIndex] === option;
                      const optionLabels = ['A', 'B', 'C', 'D'];
                      return (
                        <motion.button
                          key={option}
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={() => selectOption(option)}
                          className={`w-full p-4 border-[3px] border-black text-left font-bold shape-wobble-sm transition-all flex items-center justify-between shadow-[3px_3px_0px_0px_#000] ${
                            isSelected ? 'bg-amber-300 ring-2 ring-black scale-[1.01]' : 'bg-white hover:bg-yellow-50'
                          }`}
                        >
                          <div className="flex items-center gap-4">
                            <span className={`w-8 h-8 border-[2px] border-black rounded-lg flex items-center justify-center font-black text-sm ${
                              isSelected ? 'bg-black text-white' : 'bg-yellow-200 text-black'
                            }`}>
                              {optionLabels[idx] || idx + 1}
                            </span>
                            <span className="text-base md:text-lg">{option}</span>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-6 h-6 text-black stroke-[3]" />
                          )}
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t-[2px] border-black">
                    <SketchButton
                      variant="outline"
                      icon={ArrowLeft}
                      onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                      className={`text-sm py-2 ${currentIndex === 0 ? 'opacity-50 pointer-events-none' : ''}`}
                    >
                      Previous
                    </SketchButton>

                    <div className="flex items-center gap-3">
                      {currentIndex < questions.length - 1 ? (
                        <SketchButton
                          variant="accent"
                          icon={ArrowRight}
                          onClick={() => setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                          className="text-sm py-2"
                        >
                          Next Question
                        </SketchButton>
                      ) : (
                        <SketchButton
                          variant="primary"
                          icon={CheckCircle2}
                          onClick={finishQuiz}
                          className="text-sm py-2 bg-green-500 text-black hover:bg-green-600"
                        >
                          Submit Quiz
                        </SketchButton>
                      )}
                    </div>
                  </div>
                </PopCard>
              </div>

              {/* Question Palette Sidebar */}
              <div className="lg:col-span-1">
                <PopCard color="bg-zinc-100" className="p-5 sticky top-24">
                  <h3 className="font-black text-base mb-4 flex items-center gap-2">
                    <BarChart2 className="w-5 h-5" /> Question Palette
                  </h3>
                  <div className="grid grid-cols-5 gap-2 mb-6">
                    {questions.map((_, idx) => {
                      const isCurrent = idx === currentIndex;
                      const isAnswered = selectedAnswers[idx] !== undefined;
                      const isFlagged = flaggedQuestions[idx];

                      let btnStyle = 'bg-white text-black';
                      if (isCurrent) btnStyle = 'bg-black text-white ring-2 ring-amber-400';
                      else if (isAnswered) btnStyle = 'bg-green-300 text-black';
                      else if (isFlagged) btnStyle = 'bg-yellow-300 text-black';

                      return (
                        <button
                          key={idx}
                          onClick={() => setCurrentIndex(idx)}
                          className={`h-10 border-[2px] border-black font-black text-sm shape-wobble-sm shadow-[1px_1px_0px_#000] flex items-center justify-center relative ${btnStyle}`}
                        >
                          {idx + 1}
                          {isFlagged && (
                            <span className="absolute -top-1 -right-1 text-[10px] text-red-600 font-bold">★</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2 text-xs font-sketch font-bold border-t-[1.5px] border-black pt-3">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 bg-green-300 border border-black rounded-sm" /> Answered
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 bg-white border border-black rounded-sm" /> Unanswered
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 bg-yellow-300 border border-black rounded-sm" /> Flagged
                    </div>
                  </div>
                </PopCard>
              </div>
            </div>
          </motion.div>
        )}

        {/* State 3: Quiz Score Summary & Review */}
        {!isQuizActive && hasStarted && scoreData && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-8"
          >
            {/* Score Banner */}
            <PopCard color="bg-amber-300" className="p-8 text-center shape-wobble">
              <div className="inline-flex items-center justify-center p-4 bg-white border-[3px] border-black rounded-full shadow-[4px_4px_0px_#000] mb-4">
                <Trophy className="w-12 h-12 text-yellow-500" />
              </div>
              <h2 className="text-3xl md:text-4xl font-black mb-2">Quiz Completed!</h2>
              <p className="font-sketch text-xl text-black/80 mb-6">
                Congratulations <span className="font-bold underline">{playerName}</span>, here is your breakdown.
              </p>
              {submitNotice && (
                <div className="mb-6 max-w-2xl mx-auto p-4 bg-red-100 border-[2.5px] border-black shape-wobble-sm text-sm font-bold text-red-900 shadow-[2px_2px_0px_#000]">
                  {submitNotice}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto mb-8">
                <div className="p-4 bg-white border-[3px] border-black shape-wobble-sm shadow-[2px_2px_0px_#000]">
                  <div className="font-sketch text-sm font-bold text-zinc-500">SCORE</div>
                  <div className="text-3xl font-black text-black">{scoreData.score} / {scoreData.total}</div>
                </div>
                <div className="p-4 bg-white border-[3px] border-black shape-wobble-sm shadow-[2px_2px_0px_#000]">
                  <div className="font-sketch text-sm font-bold text-zinc-500">ACCURACY</div>
                  <div className="text-3xl font-black text-amber-600">{scoreData.percentage}%</div>
                </div>
                <div className="p-4 bg-white border-[3px] border-black shape-wobble-sm shadow-[2px_2px_0px_#000]">
                  <div className="font-sketch text-sm font-bold text-zinc-500">PERFORMANCE GRADE</div>
                  <div className="text-xl font-black text-green-700">{scoreData.grade}</div>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-4">
                <SketchButton
                  variant="primary"
                  icon={RotateCcw}
                  onClick={() => {
                    setHasStarted(false);
                    setIsQuizActive(false);
                  }}
                  className="text-lg py-3 px-6"
                >
                  Try Another Quiz
                </SketchButton>
                <Link to="/dashboard">
                  <SketchButton variant="outline" icon={ArrowLeft} className="text-lg py-3 px-6">
                    Return to Dashboard
                  </SketchButton>
                </Link>
              </div>
            </PopCard>

            {/* Answer Breakdown & Academic Review */}
            <div className="space-y-4">
              <h3 className="text-2xl font-black flex items-center gap-2">
                <BookOpen className="w-6 h-6" /> Answer Key & Explanations
              </h3>

              <div className="space-y-4">
                {questions.map((q, idx) => {
                  const userAnswer = selectedAnswers[idx];
                  const isCorrect = userAnswer === q.correctAnswer;
                  return (
                    <PopCard
                      key={idx}
                      color={isCorrect ? 'bg-green-50' : 'bg-red-50'}
                      className="p-6"
                    >
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-base px-2.5 py-0.5 bg-white border-[2px] border-black shape-wobble-sm">
                            Q{idx + 1}
                          </span>
                          <h4 className="font-black text-lg leading-snug">{q.text}</h4>
                        </div>
                        {isCorrect ? (
                          <span className="shrink-0 flex items-center gap-1 font-black text-sm px-3 py-1 bg-green-300 border-[2px] border-black shape-wobble-sm">
                            <CheckCircle2 size={16} /> Correct
                          </span>
                        ) : (
                          <span className="shrink-0 flex items-center gap-1 font-black text-sm px-3 py-1 bg-red-300 text-black border-[2px] border-black shape-wobble-sm">
                            <XCircle size={16} /> Incorrect
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3 font-bold text-sm">
                        <div className="p-3 bg-white border-[2px] border-black rounded-lg">
                          <span className="text-zinc-500 font-sketch block text-xs">YOUR ANSWER</span>
                          <span className={isCorrect ? 'text-green-700' : 'text-red-600'}>
                            {userAnswer || 'No answer selected'}
                          </span>
                        </div>
                        <div className="p-3 bg-white border-[2px] border-black rounded-lg">
                          <span className="text-zinc-500 font-sketch block text-xs">CORRECT ANSWER</span>
                          <span className="text-green-700">{q.correctAnswer}</span>
                        </div>
                      </div>

                      {q.explanation && (
                        <div className="p-3 bg-yellow-100 border-[2px] border-black shape-wobble-sm text-sm font-sketch font-bold text-black/80">
                          <span className="font-black text-black">Explanation: </span>{q.explanation}
                        </div>
                      )}
                    </PopCard>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}
