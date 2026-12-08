import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Layout, PieChart, Users, Settings, MessageSquare, X, PenTool, User,
  LucideIcon, Zap, Plus, Trophy, Award, Activity, Clock, Send, Check, ShieldCheck
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "../../context/AuthContext";
import { apiUrl } from "../../lib/api";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from "recharts";

// --- Styles & Fonts ---
export function GlobalStyles() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;700;900&family=Patrick+Hand&display=swap');

      body {
        background-color: #fdfbf7;
        background-image: radial-gradient(#cbd5e1 1px, transparent 1px);
        background-size: 24px 24px;
        color: #1e1e1e;
        font-family: 'Outfit', sans-serif;
      }

      .font-sketch {
        font-family: 'Patrick Hand', cursive;
      }

      /* The "Wobbly" Border Radius Class */
      .shape-wobble {
        border-radius: 255px 15px 225px 15px / 15px 225px 15px 255px;
      }
      
      .shape-wobble-sm {
        border-radius: 50px 5px 40px 5px / 5px 40px 5px 50px;
      }

      /* Custom Scrollbar */
      ::-webkit-scrollbar { width: 8px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: #000; border-radius: 10px; border: 2px solid #fdfbf7; }
    `}</style>
  );
}

export const timeRanges = ["Daily", "Monthly", "Yearly"];

export const teamMembers = [
  {
    id: 1,
    name: "Riya Yadav",
    role: "Registration, Email OTP & Admin Panel",
    initials: "RY",
    color: "bg-yellow-200",
    modules: "Register, Welcome & OTP Email, /admin Manage Users",
  },
  {
    id: 2,
    name: "Moksh Kulshrestha",
    role: "Backend Architecture & Quiz Engine",
    initials: "MK",
    color: "bg-blue-200",
    modules: "Express API, MongoDB Models, /quiz Timer & Scoring",
  },
  {
    id: 3,
    name: "Riddhi",
    role: "AI Quiz Generator & Question Bank",
    initials: "RI",
    color: "bg-purple-200",
    modules: "Groq AI Notes-to-Quiz, Topic Generator & Seeding",
  },
  {
    id: 4,
    name: "Riya G.",
    role: "Dashboard, Analytics & Deployment",
    initials: "RG",
    color: "bg-green-200",
    modules: "/dashboard Charts, Live Leaderboard, /profile & Hosting",
  },
];

// --- Components ---

export function PopCard({ children, className, color = "bg-white" }: { children: React.ReactNode; className?: string; color?: string }) {
  return (
    <motion.div
      whileHover={{ scale: 1.01, rotate: 0.5 }}
      className={cn(
        "relative border-[3px] border-black p-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all shape-wobble",
        color,
        className
      )}
    >
      {children}
    </motion.div>
  );
}

export function SketchButton({
  children,
  onClick,
  variant = "primary",
  className,
  icon: Icon,
  type = "button",
  disabled = false,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: string;
  className?: string;
  icon?: LucideIcon;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
}) {
  const variants = {
    primary: "bg-black text-white hover:bg-zinc-800",
    accent: "bg-[#fdba74] text-black hover:bg-[#fb923c]", // Orange
    outline: "bg-white text-black hover:bg-zinc-50",
    ghost: "bg-transparent border-transparent shadow-none hover:bg-black/5"
  };

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.95 }}
      className={cn(
        "flex items-center justify-center gap-2 border-[3px] border-black px-5 py-2.5 font-bold shadow-[2px_2px_0px_0px_#000] transition-colors shape-wobble-sm disabled:opacity-50 disabled:cursor-not-allowed",
        variants[variant as keyof typeof variants],
        className
      )}
    >
      {Icon && <Icon className="w-5 h-5 stroke-[2.5px]" />}
      {children}
    </motion.button>
  );
}

export function Scribble() {
  return (
    <svg className="absolute -bottom-2 left-0 w-full h-3 text-yellow-400 -z-10" viewBox="0 0 100 10" preserveAspectRatio="none">
      <path d="M0 5 Q 50 10 100 5" stroke="currentColor" strokeWidth="8" fill="none" />
    </svg>
  );
}

export function ChartPatterns() {
  return (
    <svg height="0" width="0">
      <defs>
        <pattern id="lines" patternUnits="userSpaceOnUse" width="10" height="10" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="10" stroke="currentColor" strokeWidth="4" />
        </pattern>
        <linearGradient id="colorSketch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor="#c084fc" stopOpacity={0.5} />
          <stop offset="95%" stopColor="#c084fc" stopOpacity={0} />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function TimeToggle({ active, onChange }: { active: string; onChange: (val: string) => void }) {
  return (
    <div className="flex gap-2">
      {timeRanges.map(t => (
        <button
          key={t}
          onClick={() => onChange(t)}
          className={cn(
            "px-4 py-1.5 font-bold border-[3px] border-black shadow-[2px_2px_0px_#000] shape-wobble-sm transition-all",
            active === t ? "bg-yellow-300 scale-105" : "bg-white hover:bg-zinc-50"
          )}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

// --- Navigation ---
export function Sidebar({ active, setActive, isOpen, setIsOpen }: { active: string; setActive: (active: string) => void; isOpen: boolean; setIsOpen: (isOpen: boolean) => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const displayName = user?.username || "Scholar";
  const initial = displayName.trim().charAt(0).toUpperCase() || "S";
  const items = [
    { id: "Dashboard", icon: Layout },
    { id: "Analytics", icon: PieChart },
    { id: "Leaderboard", icon: Users },
    { id: "Messages", icon: MessageSquare },
    { id: "Settings", icon: Settings },
  ];

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      <aside className={cn(
        "fixed lg:static top-0 left-0 z-50 h-screen w-72 bg-[#fdfbf7] border-r-[3px] border-black p-6 transition-transform lg:translate-x-0 flex flex-col gap-6",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex items-center gap-3 px-2">
          <div className="w-12 h-12 bg-purple-400 border-[3px] border-black rounded-full flex items-center justify-center shadow-[2px_2px_0px_#000]">
            <PenTool className="w-6 h-6 text-white" />
          </div>
          <span className="font-sketch text-3xl font-bold">QuizMaster</span>
          <button onClick={() => setIsOpen(false)} className="lg:hidden ml-auto">
            <X className="w-6 h-6" />
          </button>
        </div>

        <nav className="flex flex-col gap-2">
          {items.map((item) => {
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setActive(item.id); setIsOpen(false); }}
                className={cn(
                  "group relative flex items-center gap-4 px-4 py-3 font-bold text-lg transition-all shape-wobble-sm border-[3px] border-transparent hover:border-black/10",
                  isActive ? "bg-yellow-300 border-black shadow-[3px_3px_0px_#000]" : "text-zinc-500 hover:bg-white"
                )}
              >
                <item.icon className={cn("w-6 h-6 stroke-[2.5px]", isActive ? "text-black" : "text-zinc-400 group-hover:text-black")} />
                {item.id}
              </button>
            );
          })}

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => { setIsOpen(false); navigate('/admin'); }}
              className="group relative flex items-center gap-4 px-4 py-3 font-bold text-lg transition-all shape-wobble-sm border-[3px] border-black bg-amber-200 hover:bg-amber-300 shadow-[3px_3px_0px_#000] mt-2"
            >
              <ShieldCheck className="w-6 h-6 stroke-[2.5px] text-black" />
              Admin Panel
            </button>
          )}
        </nav>

        <div className="mt-auto">
          <PopCard color="bg-blue-100" className="flex flex-col items-center text-center py-6">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              aria-label="Open profile"
              className="w-16 h-16 bg-yellow-300 border-[3px] border-black rounded-full mb-3 flex items-center justify-center text-2xl font-black cursor-pointer hover:scale-105 transition-transform shadow-[2px_2px_0px_#000]"
            >
              {initial}
            </button>
            <h4 className="font-bold text-lg truncate max-w-full px-2">Hey, {displayName}!</h4>
            <p className="font-sketch text-zinc-600 mb-4">
              {user?.role === 'admin'
                ? 'Administrator Account'
                : user?.provider === 'otp'
                  ? 'Email OTP Verified'
                  : 'Registered Student'}
            </p>
            <SketchButton variant="outline" className="w-full text-sm py-1" onClick={() => navigate('/profile')} icon={User}>View Profile</SketchButton>
          </PopCard>
        </div>
      </aside>
    </>
  );
}

// --- Views ---

export interface RealtimeAttempt {
  name: string;
  score: number;
  total: number;
  percentage: number;
  category?: string;
  date?: string;
}

export interface LeaderboardRow {
  username?: string;
  name?: string;
  category?: string;
  difficulty?: string;
  percentage?: number;
  score?: number;
  totalQuestions?: number;
  total?: number;
  createdAt?: string;
}

/**
 * Custom React Hook: `useRealtimeStats()`
 * Syncs local quiz attempts (`localStorage`) with backend `/api/leaderboard` and `/api/auth/me`.
 */
export function useRealtimeStats() {
  const { user, getAuthHeaders, logout } = useAuth();
  const [stats, setStats] = useState({
    completedCount: 0,
    avgScore: 0,
    bestScore: 0,
    recentAttempts: [] as RealtimeAttempt[],
    leaderboardList: [] as LeaderboardRow[],
  });

  useEffect(() => {
    let isMounted = true;

    async function refreshStats() {
      let localScores: RealtimeAttempt[] = [];
      try {
        const raw = localStorage.getItem('quiz-master-leaderboard');
        if (raw) localScores = JSON.parse(raw);
      } catch {
        localScores = [];
      }

      let count = localScores.length;
      let totalPerc = 0;
      let highest = 0;
      localScores.forEach((item) => {
        const p = Number(item.percentage) || 0;
        totalPerc += p;
        if (p > highest) highest = p;
      });
      let avg = count > 0 ? Math.round(totalPerc / count) : 0;
      let mergedAttempts = localScores;

      // Fetch backend user profile stats for signed-in users
      if (user?.idToken) {
        try {
          const authHeaders = await getAuthHeaders();
          const meRes = await fetch(apiUrl('/api/auth/me'), { headers: authHeaders });
          if (meRes.status === 401) {
            if (isMounted) logout();
            return;
          }
          if (meRes.ok) {
            const meData = await meRes.json();
            if (Array.isArray(meData?.recentScores) && meData.recentScores.length > 0) {
              const remoteAttempts: RealtimeAttempt[] = meData.recentScores.map((s: any) => ({
                name: s.username || user.username,
                score: Number(s.score) || 0,
                total: Number(s.totalQuestions) || 10,
                percentage: Number(s.percentage) || 0,
                category: s.category || 'Quiz',
                date: s.createdAt ? new Date(s.createdAt).toLocaleDateString() : undefined,
              }));
              count = Number(meData.quizzesTaken) || remoteAttempts.length;
              avg = Number(meData.averagePercentage) || avg;
              highest = Number(meData.bestPercentage) || highest;
              mergedAttempts = remoteAttempts;
            }
          }
        } catch {
          // Keep local stats if backend is unreachable
        }
      }

      // Fetch global leaderboard from backend
      let remoteLeaderboard: LeaderboardRow[] = [];
      try {
        const lbRes = await fetch(apiUrl('/api/leaderboard?limit=15'));
        if (lbRes.ok) {
          const lbData = await lbRes.json();
          if (Array.isArray(lbData?.leaderboard)) {
            remoteLeaderboard = lbData.leaderboard;
          }
        }
      } catch {
        // Fallback below
      }

      if (!isMounted) return;
      setStats((prev) => ({
        completedCount: count,
        avgScore: avg,
        bestScore: highest,
        recentAttempts: mergedAttempts,
        leaderboardList:
          remoteLeaderboard.length > 0
            ? remoteLeaderboard
            : prev.leaderboardList.length > 0
              ? prev.leaderboardList
              : localScores,
      }));
    }

    void refreshStats();
    const timer = setInterval(() => {
      void refreshStats();
    }, 5000);
    window.addEventListener('storage', refreshStats);
    window.addEventListener('quiz-stats-updated', refreshStats);

    return () => {
      isMounted = false;
      clearInterval(timer);
      window.removeEventListener('storage', refreshStats);
      window.removeEventListener('quiz-stats-updated', refreshStats);
    };
  }, [user?.idToken, user?.username, getAuthHeaders, logout]);

  return stats;
}

/** Aggregates quiz attempts or leaderboard rows into chart-ready category averages. */
function buildCategoryChartData(
  attempts: RealtimeAttempt[],
  leaderboard: LeaderboardRow[]
): Array<{ name: string; val: number }> {
  const source =
    attempts.length > 0
      ? attempts.map((a) => ({ category: a.category || 'General', pct: Number(a.percentage) || 0 }))
      : leaderboard.map((l) => ({ category: l.category || 'General', pct: Number(l.percentage) || 0 }));

  if (source.length === 0) {
    return [
      { name: 'BEE', val: 0 },
      { name: 'CS', val: 0 },
      { name: 'Web', val: 0 },
      { name: 'General', val: 0 },
    ];
  }

  const buckets = new Map<string, { sum: number; count: number }>();
  source.forEach(({ category, pct }) => {
    const shortName = category.length > 14 ? `${category.slice(0, 12)}…` : category;
    const prev = buckets.get(shortName) || { sum: 0, count: 0 };
    buckets.set(shortName, { sum: prev.sum + pct, count: prev.count + 1 });
  });

  return Array.from(buckets.entries())
    .slice(0, 6)
    .map(([name, agg]) => ({
      name,
      val: Math.round(agg.sum / agg.count),
    }));
}

// --- Views ---

export function OverviewView({ timeRange }: { timeRange: string }) {
  const navigate = useNavigate();
  const realtime = useRealtimeStats();

  const trendSeries = useMemo(() => {
    const items =
      realtime.recentAttempts.length > 0
        ? realtime.recentAttempts.slice(0, 10).reverse()
        : realtime.leaderboardList.slice(0, 8);

    if (items.length === 0) {
      return [{ name: 'No Data', val: 0 }];
    }

    return items.map((item, idx) => ({
      name: `#${idx + 1}`,
      val: Number(item.percentage) || 0,
    }));
  }, [realtime.recentAttempts, realtime.leaderboardList]);

  const categorySeries = useMemo(
    () => buildCategoryChartData(realtime.recentAttempts, realtime.leaderboardList),
    [realtime.recentAttempts, realtime.leaderboardList]
  );

  const liveStats = [
    {
      label: "Live Quizzes Completed",
      val: String(realtime.completedCount),
      color: "bg-[#a5b4fc]",
      icon: Zap
    },
    {
      label: "Live Average Accuracy",
      val: realtime.avgScore > 0 ? `${realtime.avgScore}%` : "—",
      color: "bg-[#fca5a5]",
      icon: Trophy
    },
    {
      label: "Best Scholar Score",
      val: realtime.bestScore > 0 ? `${realtime.bestScore}%` : "—",
      color: "bg-[#86efac]",
      icon: Award
    }
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-20">
      {/* Live Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {liveStats.map((stat, i) => (
          <PopCard key={i} color={stat.color} className="flex flex-col justify-between h-40">
            <div className="flex justify-between items-start">
              <span className="font-sketch text-xl font-bold">{stat.label}</span>
              <div className="bg-black/10 p-2 rounded-lg border-2 border-black/10">
                <stat.icon className="w-6 h-6 text-black" />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-5xl font-black tracking-tight">{stat.val}</h2>
              <span className="font-sketch text-sm font-bold text-black/70 flex items-center gap-1">
                <Activity size={14} className="animate-pulse text-green-600" /> Live Sync
              </span>
            </div>
          </PopCard>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Chart */}
        <PopCard className="lg:col-span-2 min-h-[400px] bg-white" color="bg-white">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-2xl font-black">Student Accuracy Trend ({timeRange})</h3>
              <p className="font-sketch text-zinc-500 text-lg">
                {realtime.recentAttempts.length > 0
                  ? 'Your recent quiz accuracy percentages over sessions'
                  : 'Global leaderboard accuracy snapshot (take a quiz to track your own trend!)'}
              </p>
            </div>
            <div className="flex items-center gap-1 text-xs font-bold px-3 py-1 bg-green-200 border-[2px] border-black shape-wobble-sm">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-ping" /> Realtime Active
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis
                  dataKey="name"
                  tick={{ fontFamily: 'Patrick Hand', fontSize: 18, fill: '#000' }}
                  axisLine={{ stroke: '#000', strokeWidth: 2 }}
                  tickLine={false}
                  dy={10}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontFamily: 'Patrick Hand', fontSize: 18, fill: '#000' }}
                  axisLine={{ stroke: '#000', strokeWidth: 2 }}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: any) => [`${value}%`, 'Accuracy']}
                  contentStyle={{
                    borderRadius: '15px',
                    border: '3px solid black',
                    boxShadow: '4px 4px 0px #000',
                    fontFamily: 'Outfit',
                    fontWeight: 'bold'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="val"
                  stroke="#000"
                  strokeWidth={4}
                  fill="url(#colorSketch)"
                  dot={{ r: 6, strokeWidth: 3, fill: '#fff', stroke: '#000' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </PopCard>

        {/* Live Recent Activity Log */}
        <PopCard className="bg-[#fde047] flex flex-col" color="bg-[#fde047]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-2xl font-black">Recent Quiz Sessions</h3>
            <div className="bg-black text-white px-2 py-1 font-bold rounded text-xs -rotate-3 flex items-center gap-1">
              <Clock size={12} /> LIVE
            </div>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto max-h-[320px] pr-1">
            {realtime.recentAttempts.length === 0 ? (
              <div className="bg-white p-5 border-2 border-black rounded-xl text-center space-y-3">
                <p className="font-sketch text-lg text-zinc-700">
                  No quiz sessions recorded yet for your account.
                </p>
                <SketchButton variant="primary" onClick={() => navigate('/quiz')} className="w-full text-sm py-2">
                  Start Your First Quiz
                </SketchButton>
              </div>
            ) : (
              realtime.recentAttempts.map((attempt, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between bg-white p-3 border-2 border-black rounded-xl shadow-[2px_2px_0px_#000]"
                >
                  <div>
                    <div className="font-black text-sm">{attempt.name}</div>
                    <div className="font-sketch text-xs text-zinc-600">{attempt.category || 'Quiz Challenge'}</div>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-amber-600 text-sm">
                      {attempt.score}/{attempt.total} ({attempt.percentage}%)
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </PopCard>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <PopCard className="bg-white" color="bg-white">
          <h3 className="text-xl font-black mb-4">Quiz Category Average (%)</h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categorySeries}>
                <XAxis dataKey="name" tick={{ fontFamily: 'Patrick Hand' }} />
                <YAxis domain={[0, 100]} tick={{ fontFamily: 'Patrick Hand' }} />
                <Tooltip formatter={(value: any) => [`${value}%`, 'Avg Accuracy']} />
                <Bar dataKey="val" stroke="#000" strokeWidth={2} radius={[6, 6, 0, 0]}>
                  {categorySeries.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index % 2 === 0 ? "#fca5a5" : "url(#lines)"} className="text-pink-300" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </PopCard>

        <div className="relative">
          <div className="absolute -top-4 left-1/2 -translate-x-1/2 w-32 h-8 bg-white/40 border-l border-r border-white/80 backdrop-blur-sm rotate-2 z-10 shadow-sm" />

          <PopCard color="bg-cyan-200" className="h-full flex flex-col items-center justify-center text-center">
            <div className="w-20 h-20 bg-white border-[3px] border-black rounded-full flex items-center justify-center mb-4 shadow-[4px_4px_0px_#000]">
              <Zap className="w-10 h-10 text-yellow-400 fill-yellow-400 stroke-black stroke-2" />
            </div>
            <h3 className="text-2xl font-black">QuizMaster Live Sync Active</h3>
            <p className="font-sketch text-lg mb-6 max-w-xs">Every completed quiz on the Quiz page automatically updates your dashboard stats!</p>
            <SketchButton variant="primary" onClick={() => navigate('/quiz')} icon={Zap} className="w-full">Take Quiz Now</SketchButton>
          </PopCard>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsView({ timeRange }: { timeRange: string }) {
  const realtime = useRealtimeStats();
  const categorySeries = useMemo(
    () => buildCategoryChartData(realtime.recentAttempts, realtime.leaderboardList),
    [realtime.recentAttempts, realtime.leaderboardList]
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-20">
      <PopCard className="min-h-[500px]" color="bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div>
            <h3 className="text-2xl font-black">Quiz Performance Matrix ({timeRange})</h3>
            <p className="font-sketch text-lg text-zinc-500">
              Average accuracy percentage grouped by quiz category
            </p>
          </div>
          <span className="px-3 py-1 bg-yellow-200 border-[2px] border-black shape-wobble-sm font-sketch font-bold text-sm">
            {realtime.recentAttempts.length > 0
              ? `${realtime.recentAttempts.length} personal attempt(s)`
              : `${realtime.leaderboardList.length} leaderboard record(s)`}
          </span>
        </div>
        <div className="h-[400px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categorySeries}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontFamily: 'Patrick Hand', fontSize: 18 }} axisLine={{ stroke: '#000', strokeWidth: 2 }} tickLine={false} />
              <YAxis domain={[0, 100]} axisLine={{ stroke: '#000', strokeWidth: 2 }} tickLine={false} tick={{ fontFamily: 'Patrick Hand', fontSize: 18 }} />
              <Tooltip
                formatter={(value: any) => [`${value}%`, 'Avg Accuracy']}
                contentStyle={{
                  backgroundColor: '#fff',
                  borderRadius: '16px',
                  border: '3px solid black',
                  boxShadow: '4px 4px 0px black',
                  fontFamily: 'Outfit',
                  fontWeight: 'bold'
                }}
              />
              <Bar dataKey="val" fill="#c084fc" stroke="black" strokeWidth={3} radius={[8, 8, 8, 8]} barSize={48}>
                {categorySeries.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={index % 2 === 0 ? "#fca5a5" : "url(#lines)"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </PopCard>
    </div>
  );
}

export function TeamView() {
  const realtime = useRealtimeStats();
  const [copied, setCopied] = useState(false);

  async function handleCopyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h3 className="text-3xl font-black flex items-center gap-2">
          <Trophy className="w-8 h-8 text-amber-500" /> Live Global Leaderboard
        </h3>
        <span className="px-3 py-1 bg-green-200 border-[2px] border-black shape-wobble-sm font-sketch font-bold text-sm">
          Synced with MongoDB Atlas
        </span>
      </div>

      <PopCard color="bg-white" className="p-6">
        {realtime.leaderboardList.length === 0 ? (
          <p className="font-sketch text-lg text-zinc-600 text-center py-8">
            No scores recorded yet. Complete a quiz to claim #1 on the leaderboard!
          </p>
        ) : (
          <div className="space-y-3">
            {realtime.leaderboardList.map((entry, idx) => {
              const player = entry.username || entry.name || 'Scholar';
              const score = entry.score ?? 0;
              const total = entry.totalQuestions ?? entry.total ?? 10;
              const pct = entry.percentage ?? 0;
              return (
                <div
                  key={`${player}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 bg-[#fdfbf7] border-[2.5px] border-black rounded-xl shadow-[3px_3px_0px_#000]"
                >
                  <div className="flex items-center gap-4">
                    <span className={cn(
                      "w-10 h-10 rounded-full border-[2.5px] border-black flex items-center justify-center font-black text-base",
                      idx === 0 ? "bg-yellow-300" : idx === 1 ? "bg-zinc-200" : idx === 2 ? "bg-amber-200" : "bg-white"
                    )}>
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="font-black text-lg leading-tight">{player}</div>
                      <div className="font-sketch text-sm text-zinc-600">
                        {entry.category || 'General'}{entry.difficulty ? ` • ${entry.difficulty}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1 bg-yellow-200 border-[2px] border-black shape-wobble-sm font-black text-sm">
                      {score} / {total}
                    </span>
                    <span className="font-black text-xl text-amber-700 min-w-[3.5rem] text-right">
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </PopCard>

      <PopCard color="bg-[#fde047]" className="flex flex-col sm:flex-row items-center justify-between gap-4 p-8 border-dashed">
        <div>
          <h4 className="text-2xl font-black">Invite Study Partners</h4>
          <p className="font-sketch text-lg">Share this QuizMaster link to study together and compete on the live leaderboard.</p>
        </div>
        <SketchButton icon={copied ? Check : Plus} variant="primary" onClick={handleCopyInvite}>
          {copied ? 'Link Copied!' : 'Copy Invite Link'}
        </SketchButton>
      </PopCard>
    </div>
  );
}

interface ForumMessage {
  id: string;
  author: string;
  text: string;
  time: string;
}

const forumStorageKey = 'quiz-master-forum-messages';

export function MessagesView() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ForumMessage[]>(() => {
    try {
      const raw = localStorage.getItem(forumStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [draft, setDraft] = useState('');

  function handlePost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    const next: ForumMessage = {
      id: `msg-${Date.now()}`,
      author: user?.username || 'Scholar',
      text: trimmed,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const updated = [next, ...messages].slice(0, 20);
    setMessages(updated);
    localStorage.setItem(forumStorageKey, JSON.stringify(updated));
    setDraft('');
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      <h3 className="text-3xl font-black mb-6 flex items-center gap-2"><MessageSquare className="w-8 h-8" /> Study Discussion Board</h3>

      <PopCard color="bg-yellow-100" className="p-6">
        <form onSubmit={handlePost} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            maxLength={240}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Share a study tip or ask a question..."
            className="flex-1 px-4 py-3 bg-white border-[3px] border-black font-bold shape-wobble-sm shadow-[2px_2px_0px_#000] focus:outline-none"
          />
          <SketchButton type="submit" variant="primary" icon={Send} className="shrink-0">
            Post Note
          </SketchButton>
        </form>
      </PopCard>

      {messages.length === 0 ? (
        <PopCard color="bg-white" className="text-center py-10">
          <p className="font-sketch text-xl text-zinc-600">
            No study notes posted yet. Share the first note above!
          </p>
        </PopCard>
      ) : (
        messages.map((msg) => (
          <PopCard key={msg.id} color="bg-white" className="flex gap-4">
            <div className="w-16 h-16 bg-pink-200 border-[3px] border-black rounded-full shrink-0 shadow-[2px_2px_0px_#000] flex items-center justify-center font-black text-2xl">
              {msg.author.trim().charAt(0).toUpperCase() || 'S'}
            </div>
            <div className="flex-1">
              <div className="flex justify-between items-center mb-2">
                <h4 className="font-bold text-xl">{msg.author}</h4>
                <span className="font-sketch text-zinc-500">{msg.time}</span>
              </div>
              <p className="font-sketch text-lg p-4 bg-zinc-100 border-[3px] border-black shape-wobble-sm shadow-[2px_2px_0px_#000]">
                {msg.text}
              </p>
            </div>
          </PopCard>
        ))
      )}
    </div>
  );
}

const settingsStorageKey = 'quiz-master-settings';

export function SettingsView() {
  const [soundWarnings, setSoundWarnings] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(settingsStorageKey);
      return raw ? JSON.parse(raw).soundWarnings !== false : true;
    } catch {
      return true;
    }
  });
  const [paperTheme, setPaperTheme] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(settingsStorageKey);
      return raw ? JSON.parse(raw).paperTheme !== false : true;
    } catch {
      return true;
    }
  });
  const [savedNotice, setSavedNotice] = useState(false);

  function handleSave() {
    localStorage.setItem(
      settingsStorageKey,
      JSON.stringify({ soundWarnings, paperTheme })
    );
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      <h3 className="text-3xl font-black mb-6 flex items-center gap-2"><Settings className="w-8 h-8" /> Quiz Preference Settings</h3>
      <PopCard color="bg-white" className="space-y-6">
        <label className="flex items-center justify-between border-b-2 border-black/10 pb-4 border-dashed cursor-pointer">
          <div>
            <h4 className="font-bold text-xl">Enable Quiz Countdown Sound Warnings</h4>
            <p className="font-sketch text-lg text-zinc-600">Play subtle audio alert when timer drops under 10 seconds.</p>
          </div>
          <input
            type="checkbox"
            className="w-6 h-6 accent-green-400"
            checked={soundWarnings}
            onChange={(e) => setSoundWarnings(e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between border-b-2 border-black/10 pb-4 border-dashed cursor-pointer">
          <div>
            <h4 className="font-bold text-xl">Show Hand-Drawn Paper Animation Theme</h4>
            <p className="font-sketch text-lg text-zinc-600">Forces PaperPop & HandDrawn styles across all pages.</p>
          </div>
          <input
            type="checkbox"
            className="w-6 h-6 accent-blue-400"
            checked={paperTheme}
            onChange={(e) => setPaperTheme(e.target.checked)}
          />
        </label>
        <div className="flex items-center gap-4">
          <SketchButton variant="accent" onClick={handleSave} icon={savedNotice ? Check : undefined}>
            {savedNotice ? 'Preferences Saved!' : 'Save Quiz Preferences'}
          </SketchButton>
          {savedNotice && (
            <span className="font-sketch text-base font-bold text-green-700">
              Settings stored in browser preferences.
            </span>
          )}
        </div>
      </PopCard>
    </div>
  );
}
