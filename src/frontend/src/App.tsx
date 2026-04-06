import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

// ─── Types ───────────────────────────────────────────────────────────────────

type View = "home" | "focus" | "recall" | "dashboard";

interface Session {
  topic: string;
  completedAt: string;
  durationMinutes: number;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const TIMER_DURATION = 25 * 60; // 25 minutes in seconds
const STORAGE_KEY = "focusforge_sessions";
const REVIEWED_KEY = "focusforge_reviewed";

const SAMPLE_ANSWER = `Key points to remember:
• Break complex topics into smaller chunks — your brain absorbs more in short bursts
• Use spaced repetition for long-term retention — revisit after 1, 3, and 7 days
• Active recall is 2× more effective than re-reading — test yourself without looking
• Connect new information to what you already know — build mental "hooks"
• Teaching others is the best way to solidify understanding — the Feynman technique`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session[]) : [];
  } catch {
    return [];
  }
}

function saveSession(session: Session): void {
  const existing = loadSessions();
  localStorage.setItem(STORAGE_KEY, JSON.stringify([session, ...existing]));
}

function loadReviewed(): string[] {
  try {
    const raw = localStorage.getItem(REVIEWED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function markReviewed(completedAt: string): void {
  const existing = loadReviewed();
  if (!existing.includes(completedAt)) {
    localStorage.setItem(
      REVIEWED_KEY,
      JSON.stringify([...existing, completedAt]),
    );
  }
}

function getDueForReview(sessions: Session[], reviewed: string[]): Session[] {
  const oneDayMs = 24 * 60 * 60 * 1000;
  const now = new Date().getTime();
  return sessions.filter(
    (s) =>
      now - new Date(s.completedAt).getTime() >= oneDayMs &&
      !reviewed.includes(s.completedAt),
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function formatStudyTime(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

// ─── Circular Timer SVG ──────────────────────────────────────────────────────

interface TimerRingProps {
  progress: number; // 0 to 1 (1 = full, 0 = empty)
  timeStr: string;
  topic: string;
  isRunning: boolean;
}

function TimerRing({ progress, timeStr, topic, isRunning }: TimerRingProps) {
  const size = 280;
  const strokeWidth = 6;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - progress);

  return (
    <div className="relative flex items-center justify-center">
      {/* Outer glow ring */}
      <div
        className="absolute rounded-full"
        style={{
          width: size + 40,
          height: size + 40,
          background: isRunning
            ? "radial-gradient(circle, oklch(0.82 0.18 195 / 0.12) 0%, transparent 70%)"
            : "transparent",
          transition: "background 0.5s ease",
        }}
      />
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className={isRunning ? "glow-cyan" : ""}
        style={{ transition: "filter 0.5s ease" }}
        aria-label="Study timer progress ring"
        role="img"
      >
        {/* Track ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="oklch(0.28 0.02 230)"
          strokeWidth={strokeWidth}
        />
        {/* Progress ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="oklch(0.82 0.18 195)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 1s linear" }}
        />
      </svg>
      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className="font-sans font-bold text-foreground"
          style={{ fontSize: 56, lineHeight: 1, letterSpacing: "-0.02em" }}
        >
          {timeStr}
        </span>
        {topic && (
          <span className="mt-2 text-sm text-muted-foreground max-w-[180px] text-center truncate">
            {topic}
          </span>
        )}
        {!topic && (
          <span className="mt-2 text-xs text-muted-foreground">
            25:00 focus
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Logo ─────────────────────────────────────────────────────────────────────

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
      >
        <polygon
          points="14,2 26,8 26,20 14,26 2,20 2,8"
          fill="none"
          stroke="oklch(0.82 0.18 195)"
          strokeWidth="1.5"
        />
        <polygon
          points="14,7 21,11 21,19 14,23 7,19 7,11"
          fill="oklch(0.82 0.18 195 / 0.2)"
          stroke="oklch(0.82 0.18 195)"
          strokeWidth="1"
        />
      </svg>
      <span className="text-lg font-bold text-foreground tracking-tight">
        FocusForge
      </span>
    </div>
  );
}

// ─── Revision Reminders Component ────────────────────────────────────────────

interface RevisionRemindersProps {
  dueForReview: Session[];
  onMarkReviewed: (completedAt: string) => void;
  onStartReview: (topic: string) => void;
}

function RevisionReminders({
  dueForReview,
  onMarkReviewed,
  onStartReview,
}: RevisionRemindersProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="card-surface p-5"
      data-ocid="dashboard.reminders.card"
    >
      <div className="flex items-center gap-2 mb-4">
        <h2 className="text-sm font-semibold text-foreground">
          Due for Review
        </h2>
        {dueForReview.length > 0 && (
          <span
            className="inline-flex items-center justify-center rounded-full text-xs font-bold px-2 py-0.5"
            style={{
              background: "oklch(0.82 0.18 195)",
              color: "oklch(0.1 0.02 230)",
              minWidth: 20,
            }}
          >
            {dueForReview.length}
          </span>
        )}
      </div>

      {dueForReview.length === 0 ? (
        <div
          data-ocid="dashboard.reminders.empty_state"
          className="text-center py-4"
        >
          <p className="text-muted-foreground text-sm">
            You&apos;re all caught up! 🎉
          </p>
          <p className="text-muted-foreground text-xs mt-1">
            No topics need reviewing right now.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {dueForReview.map((session, i) => (
              <motion.div
                key={session.completedAt}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8, height: 0, marginBottom: 0 }}
                transition={{ duration: 0.25 }}
                data-ocid={`dashboard.reminders.item.${i + 1}`}
                className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-0"
              >
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-medium text-foreground truncate">
                    {session.topic}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Studied{" "}
                    {new Date(session.completedAt).toLocaleDateString(
                      undefined,
                      {
                        month: "short",
                        day: "numeric",
                      },
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-ocid={`dashboard.reminders.start_review.button.${i + 1}`}
                    onClick={() => onStartReview(session.topic)}
                    className="text-xs font-medium px-3 py-1.5 rounded-full transition-colors"
                    style={{
                      background: "oklch(0.82 0.18 195 / 0.15)",
                      color: "oklch(0.82 0.18 195)",
                    }}
                  >
                    Start Review
                  </button>
                  <button
                    type="button"
                    data-ocid={`dashboard.reminders.mark_reviewed.button.${i + 1}`}
                    onClick={() => onMarkReviewed(session.completedAt)}
                    className="text-xs font-medium px-3 py-1.5 rounded-full transition-colors"
                    style={{
                      background: "oklch(0.28 0.02 230)",
                      color: "oklch(0.65 0.01 220)",
                    }}
                  >
                    Mark Reviewed
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
}

// ─── Home View ───────────────────────────────────────────────────────────────

interface HomeViewProps {
  topic: string;
  setTopic: (v: string) => void;
  timeLeft: number;
  isRunning: boolean;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onGoToDashboard: () => void;
  pendingReviewCount: number;
}

function HomeView({
  topic,
  setTopic,
  timeLeft,
  isRunning,
  onStart,
  onPause,
  onReset,
  onGoToDashboard,
  pendingReviewCount,
}: HomeViewProps) {
  const progress = timeLeft / TIMER_DURATION;
  const timeStr = formatTime(timeLeft);

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden">
      {/* Radial background glow */}
      <div className="radial-glow absolute inset-0 pointer-events-none" />

      {/* Nav */}
      <AnimatePresence>
        {!isRunning && (
          <motion.header
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="sticky top-0 z-10 w-full px-4 py-4"
            style={{
              backdropFilter: "blur(12px)",
              background: "oklch(0.12 0.01 240 / 0.8)",
            }}
          >
            <div className="max-w-md mx-auto flex items-center justify-between">
              <Logo />
              <button
                type="button"
                data-ocid="nav.dashboard.link"
                onClick={onGoToDashboard}
                className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Dashboard
                {pendingReviewCount > 0 && (
                  <span
                    data-ocid="nav.review_badge"
                    className="inline-flex items-center justify-center rounded-full text-xs font-bold ml-1"
                    style={{
                      background: "oklch(0.82 0.18 195)",
                      color: "oklch(0.1 0.02 230)",
                      minWidth: 18,
                      height: 18,
                      padding: "0 5px",
                      fontSize: 11,
                    }}
                  >
                    {pendingReviewCount}
                  </span>
                )}
              </button>
            </div>
          </motion.header>
        )}
      </AnimatePresence>

      {/* Main content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md flex flex-col items-center gap-6">
          {/* Hero text — hidden in focus mode */}
          <AnimatePresence>
            {!isRunning && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="text-center"
              >
                <h1 className="text-4xl font-bold leading-tight tracking-tight text-foreground">
                  Study Deeper.
                  <br />
                  <span style={{ color: "oklch(0.82 0.18 195)" }}>
                    Learn Faster.
                  </span>
                </h1>
                <p className="mt-3 text-sm text-muted-foreground max-w-xs mx-auto">
                  The minimal, distraction-free Pomodoro timer built for
                  students who want to actually remember what they study.
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Timer ring */}
          <motion.div layout className="flex flex-col items-center gap-6">
            <TimerRing
              progress={progress}
              timeStr={timeStr}
              topic={topic}
              isRunning={isRunning}
            />

            {/* Topic input — hidden in focus mode */}
            <AnimatePresence>
              {!isRunning && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="w-full"
                >
                  <Input
                    data-ocid="timer.topic.input"
                    placeholder="What are you studying today?"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full text-center bg-input border-border text-foreground placeholder:text-muted-foreground h-12 text-sm"
                    maxLength={80}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Focus mode label */}
            <AnimatePresence>
              {isRunning && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-muted-foreground animate-pulse-glow tracking-widest uppercase"
                >
                  Deep Focus Mode
                </motion.p>
              )}
            </AnimatePresence>

            {/* Controls */}
            <div className="flex items-center gap-3">
              {!isRunning ? (
                <Button
                  data-ocid="timer.start.button"
                  onClick={onStart}
                  className="h-12 px-8 rounded-full font-semibold text-primary-foreground"
                  style={{
                    background: "oklch(0.82 0.18 195)",
                    color: "oklch(0.1 0.02 230)",
                  }}
                >
                  Start Session
                </Button>
              ) : (
                <Button
                  data-ocid="timer.pause.button"
                  onClick={onPause}
                  className="h-12 px-8 rounded-full font-semibold text-primary-foreground"
                  style={{
                    background: "oklch(0.82 0.18 195)",
                    color: "oklch(0.1 0.02 230)",
                  }}
                >
                  Pause
                </Button>
              )}
              <Button
                data-ocid="timer.reset.button"
                onClick={onReset}
                variant="outline"
                className="h-12 px-6 rounded-full font-semibold border-border text-foreground hover:bg-muted"
              >
                Reset
              </Button>
            </div>
          </motion.div>
        </div>
      </main>

      {/* How it works section — hidden in focus mode */}
      <AnimatePresence>
        {!isRunning && (
          <motion.section
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="px-4 pb-8"
          >
            <div className="max-w-md mx-auto">
              <h2 className="text-center text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-6">
                How FocusForge Works
              </h2>
              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    icon: "⏱",
                    label: "Set Timer",
                    caption: "Enter your topic & start",
                  },
                  {
                    icon: "🧠",
                    label: "Deep Study",
                    caption: "No distractions, pure focus",
                  },
                  {
                    icon: "✍️",
                    label: "Active Recall",
                    caption: "Write what you remember",
                  },
                ].map((step) => (
                  <div
                    key={step.label}
                    className="card-surface p-4 text-center"
                  >
                    <div className="text-2xl mb-2">{step.icon}</div>
                    <div className="text-xs font-semibold text-foreground mb-1">
                      {step.label}
                    </div>
                    <div className="text-xs text-muted-foreground leading-tight">
                      {step.caption}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <Footer />
    </div>
  );
}

// ─── Recall View ─────────────────────────────────────────────────────────────

interface RecallViewProps {
  topic: string;
  onComplete: () => void;
  onStudyAgain: () => void;
}

function RecallView({ topic, onComplete, onStudyAgain }: RecallViewProps) {
  const [answer, setAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-screen flex flex-col relative overflow-hidden"
    >
      <div className="radial-glow absolute inset-0 pointer-events-none" />

      <header
        className="sticky top-0 z-10 w-full px-4 py-4"
        style={{
          backdropFilter: "blur(12px)",
          background: "oklch(0.12 0.01 240 / 0.8)",
        }}
      >
        <div className="max-w-md mx-auto">
          <Logo />
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md flex flex-col gap-6">
          <div className="text-center">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 200 }}
              className="text-5xl mb-4"
            >
              ✓
            </motion.div>
            <h1 className="text-2xl font-bold text-foreground">
              Session Complete!
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              You studied{" "}
              <span
                style={{ color: "oklch(0.82 0.18 195)" }}
                className="font-semibold"
              >
                {topic || "your topic"}
              </span>{" "}
              for 25 minutes.
            </p>
          </div>

          <div className="card-surface p-5">
            <label
              htmlFor="recall-answer"
              className="text-sm font-semibold text-foreground block mb-3"
            >
              Write what you remember about{" "}
              <span style={{ color: "oklch(0.82 0.18 195)" }}>
                {topic || "your topic"}
              </span>
            </label>
            <Textarea
              id="recall-answer"
              data-ocid="recall.answer.textarea"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Start writing everything you can recall — no peeking at notes!"
              className="w-full min-h-[150px] bg-input border-border text-foreground placeholder:text-muted-foreground resize-none text-sm"
            />
          </div>

          <div className="card-surface p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-foreground">
                Sample Key Points
              </span>
              <button
                type="button"
                data-ocid="recall.reveal.button"
                onClick={() => setRevealed((v) => !v)}
                className="text-xs font-medium px-3 py-1.5 rounded-full transition-colors"
                style={
                  revealed
                    ? {
                        background: "oklch(0.28 0.02 230)",
                        color: "oklch(0.65 0.01 220)",
                      }
                    : {
                        background: "oklch(0.82 0.18 195 / 0.15)",
                        color: "oklch(0.82 0.18 195)",
                      }
                }
              >
                {revealed ? "Hide" : "Reveal Answer"}
              </button>
            </div>
            <AnimatePresence>
              {revealed && (
                <motion.pre
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed font-sans overflow-hidden"
                >
                  {SAMPLE_ANSWER}
                </motion.pre>
              )}
            </AnimatePresence>
            {!revealed && (
              <p className="text-xs text-muted-foreground">
                Try to recall as much as possible before revealing.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <Button
              data-ocid="recall.complete.button"
              onClick={onComplete}
              className="h-12 w-full rounded-full font-semibold"
              style={{
                background: "oklch(0.82 0.18 195)",
                color: "oklch(0.1 0.02 230)",
              }}
            >
              Complete Session
            </Button>
            <Button
              data-ocid="recall.study_again.button"
              onClick={onStudyAgain}
              variant="outline"
              className="h-12 w-full rounded-full font-semibold border-border text-foreground hover:bg-muted"
            >
              Study Again
            </Button>
          </div>
        </div>
      </main>

      <Footer />
    </motion.div>
  );
}

// ─── Dashboard View ───────────────────────────────────────────────────────────

interface DashboardViewProps {
  sessions: Session[];
  onStartNew: () => void;
  dueForReview: Session[];
  onMarkReviewed: (completedAt: string) => void;
  onStartReview: (topic: string) => void;
}

function DashboardView({
  sessions,
  onStartNew,
  dueForReview,
  onMarkReviewed,
  onStartReview,
}: DashboardViewProps) {
  const totalMinutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const recent = sessions.slice(0, 5);

  // Weekly bar chart data (last 7 days)
  const weekData = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const dayStr = d.toDateString();
    const mins = sessions
      .filter((s) => new Date(s.completedAt).toDateString() === dayStr)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    return {
      label: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][d.getDay()],
      mins,
    };
  });
  const maxMins = Math.max(...weekData.map((d) => d.mins), 1);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-screen flex flex-col relative overflow-hidden"
    >
      <div className="radial-glow absolute inset-0 pointer-events-none" />

      <header
        className="sticky top-0 z-10 w-full px-4 py-4"
        style={{
          backdropFilter: "blur(12px)",
          background: "oklch(0.12 0.01 240 / 0.8)",
        }}
      >
        <div className="max-w-md mx-auto flex items-center justify-between">
          <Logo />
          <Button
            data-ocid="dashboard.start_new.button"
            onClick={onStartNew}
            className="h-9 px-5 rounded-full text-xs font-semibold"
            style={{
              background: "oklch(0.82 0.18 195)",
              color: "oklch(0.1 0.02 230)",
            }}
          >
            Start Session
          </Button>
        </div>
      </header>

      <main className="flex-1 px-4 py-6">
        <div className="max-w-md mx-auto flex flex-col gap-5">
          <h1 className="text-xl font-bold text-foreground">Your Progress</h1>

          {/* Stats row */}
          <div className="grid grid-cols-2 gap-3">
            <div
              data-ocid="dashboard.sessions.card"
              className="card-surface p-4"
            >
              <p className="text-xs text-muted-foreground mb-1">Sessions</p>
              <p
                className="text-3xl font-bold"
                style={{ color: "oklch(0.82 0.18 195)" }}
              >
                {sessions.length}
              </p>
              <p className="text-xs text-muted-foreground mt-1">completed</p>
            </div>
            <div
              data-ocid="dashboard.study_time.card"
              className="card-surface p-4"
            >
              <p className="text-xs text-muted-foreground mb-1">Study Time</p>
              <p
                className="text-3xl font-bold"
                style={{ color: "oklch(0.82 0.18 195)" }}
              >
                {formatStudyTime(totalMinutes)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">total focus</p>
            </div>
          </div>

          {/* Weekly chart */}
          <div className="card-surface p-5">
            <h2 className="text-sm font-semibold text-foreground mb-4">
              Weekly Focus Minutes
            </h2>
            <div className="flex items-end gap-2 h-24">
              {weekData.map((day) => (
                <div
                  key={day.label}
                  className="flex-1 flex flex-col items-center gap-1"
                >
                  <div
                    className="w-full rounded-t-sm transition-all duration-500"
                    style={{
                      height: `${(day.mins / maxMins) * 80}px`,
                      minHeight: day.mins > 0 ? "4px" : "0",
                      background:
                        day.mins > 0
                          ? "oklch(0.82 0.18 195)"
                          : "oklch(0.28 0.02 230)",
                    }}
                  />
                  <span className="text-xs text-muted-foreground">
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Revision Reminders */}
          <RevisionReminders
            dueForReview={dueForReview}
            onMarkReviewed={onMarkReviewed}
            onStartReview={onStartReview}
          />

          {/* Recent sessions */}
          <div className="card-surface p-5">
            <h2 className="text-sm font-semibold text-foreground mb-4">
              Recent Sessions
            </h2>
            {recent.length === 0 ? (
              <div
                data-ocid="dashboard.sessions.empty_state"
                className="text-center py-6"
              >
                <p className="text-muted-foreground text-sm">
                  No sessions yet.
                </p>
                <p className="text-muted-foreground text-xs mt-1">
                  Complete your first session to see it here.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {recent.map((session, i) => (
                  <div
                    key={session.completedAt}
                    data-ocid={`dashboard.sessions.item.${i + 1}`}
                    className="flex items-center justify-between py-2 border-b border-border last:border-0"
                  >
                    <div className="flex flex-col">
                      <span className="text-sm font-medium text-foreground">
                        {session.topic}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(session.completedAt).toLocaleDateString(
                          undefined,
                          {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </span>
                    </div>
                    <span
                      className="text-xs font-semibold px-2 py-1 rounded-full"
                      style={{
                        background: "oklch(0.82 0.18 195 / 0.12)",
                        color: "oklch(0.82 0.18 195)",
                      }}
                    >
                      {session.durationMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Button
            data-ocid="dashboard.start_new_bottom.button"
            onClick={onStartNew}
            className="h-12 w-full rounded-full font-semibold"
            style={{
              background: "oklch(0.82 0.18 195)",
              color: "oklch(0.1 0.02 230)",
            }}
          >
            Start New Session
          </Button>
        </div>
      </main>

      <Footer />
    </motion.div>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────

function Footer() {
  const year = new Date().getFullYear();
  const utm = encodeURIComponent(
    typeof window !== "undefined" ? window.location.hostname : "",
  );
  return (
    <footer className="w-full px-4 py-5 text-center">
      <p className="text-xs text-muted-foreground">
        © {year}. Built with ❤️ using{" "}
        <a
          href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${utm}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-foreground transition-colors"
        >
          caffeine.ai
        </a>
      </p>
    </footer>
  );
}

// ─── App Root ─────────────────────────────────────────────────────────────────

export default function App() {
  const [view, setView] = useState<View>("home");
  const [topic, setTopic] = useState("");
  const [timeLeft, setTimeLeft] = useState(TIMER_DURATION);
  const [isRunning, setIsRunning] = useState(false);
  const [sessions, setSessions] = useState<Session[]>(() => loadSessions());
  const [reviewed, setReviewed] = useState<string[]>(() => loadReviewed());

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Derived: sessions due for review
  const dueForReview = getDueForReview(sessions, reviewed);

  // Tick
  const tick = useCallback(() => {
    setTimeLeft((prev) => {
      if (prev <= 1) {
        setIsRunning(false);
        setView("recall");
        return 0;
      }
      return prev - 1;
    });
  }, []);

  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(tick, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning, tick]);

  const handleStart = () => {
    setIsRunning(true);
  };

  const handlePause = () => {
    setIsRunning(false);
  };

  const handleReset = () => {
    setIsRunning(false);
    setTimeLeft(TIMER_DURATION);
  };

  const handleCompleteSession = () => {
    const session: Session = {
      topic: topic || "Unnamed Topic",
      completedAt: new Date().toISOString(),
      durationMinutes: 25,
    };
    saveSession(session);
    setSessions(loadSessions());
    setTimeLeft(TIMER_DURATION);
    setTopic("");
    setView("dashboard");
  };

  const handleStudyAgain = () => {
    setTimeLeft(TIMER_DURATION);
    setView("home");
  };

  const handleStartNew = () => {
    setTimeLeft(TIMER_DURATION);
    setIsRunning(false);
    setView("home");
  };

  const handleMarkReviewed = (completedAt: string) => {
    markReviewed(completedAt);
    setReviewed(loadReviewed());
  };

  const handleStartReview = (reviewTopic: string) => {
    setTopic(reviewTopic);
    setTimeLeft(TIMER_DURATION);
    setIsRunning(false);
    setView("home");
  };

  return (
    <div className="font-sans" style={{ background: "oklch(0.12 0.01 240)" }}>
      <AnimatePresence mode="wait">
        {view === "home" && (
          <motion.div
            key="home"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <HomeView
              topic={topic}
              setTopic={setTopic}
              timeLeft={timeLeft}
              isRunning={isRunning}
              onStart={handleStart}
              onPause={handlePause}
              onReset={handleReset}
              onGoToDashboard={() => setView("dashboard")}
              pendingReviewCount={dueForReview.length}
            />
          </motion.div>
        )}
        {view === "recall" && (
          <motion.div
            key="recall"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <RecallView
              topic={topic}
              onComplete={handleCompleteSession}
              onStudyAgain={handleStudyAgain}
            />
          </motion.div>
        )}
        {view === "dashboard" && (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <DashboardView
              sessions={sessions}
              onStartNew={handleStartNew}
              dueForReview={dueForReview}
              onMarkReviewed={handleMarkReviewed}
              onStartReview={handleStartReview}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
