"use client";

import { useEffect, useState } from "react";

/**
 * 분석 진행 단계 표시. 서버가 진행 상황을 보내지 않으므로 실측 시간 기준의 추정이다.
 * 마지막 단계는 응답이 올 때까지 유지된다.
 */
const STAGES = [
  { at: 0, label: "문장을 읽는 중" },
  { at: 2, label: "AI가 경어·간접표현을 평가하는 중" },
  { at: 10, label: "本音(속마음)과 리스크를 추출하는 중" },
  { at: 18, label: "상황별 추천 답장을 작성하는 중" },
];

export default function ProgressIndicator() {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 250);
    return () => clearInterval(timer);
  }, []);

  const currentIndex = STAGES.reduce(
    (latest, stage, index) => (elapsed >= stage.at ? index : latest),
    0,
  );

  return (
    <div className="fade-in rounded-lg border border-black/10 bg-black/[0.02] p-5 dark:border-white/15 dark:bg-white/5">
      <div className="mb-4 flex items-baseline justify-between">
        <span className="text-sm font-medium">분석 중</span>
        <span className="font-mono text-xs opacity-50">{elapsed}초</span>
      </div>

      <ol className="space-y-2.5">
        {STAGES.map((stage, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;

          return (
            <li key={stage.label} className="flex items-center gap-3 text-sm">
              <span
                aria-hidden
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] transition-colors duration-200 ${
                  done
                    ? "bg-foreground text-background"
                    : active
                      ? "animate-pulse bg-foreground/30 motion-reduce:animate-none"
                      : "bg-black/10 dark:bg-white/10"
                }`}
              >
                {done ? <span className="pop-in">✓</span> : ""}
              </span>
              <span className={done || active ? "" : "opacity-40"}>{stage.label}</span>
            </li>
          );
        })}
      </ol>

      {/* 경과 초는 매초 바뀌므로 알리지 않고, 단계가 바뀔 때만 알린다 */}
      <p aria-live="polite" className="sr-only">
        {STAGES[currentIndex].label}
      </p>

      <p className="mt-4 text-xs opacity-50">
        보통 25초 안팎, 길면 1분 넘게 걸립니다. 답장 3종을 일본어로 생성하느라 시간이 소요됩니다.
      </p>
    </div>
  );
}
