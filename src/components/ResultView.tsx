"use client";

import { useId, useState } from "react";
import type { NuanceResponse } from "@/lib/backend";

export const RISK_STYLES: Record<string, { label: string; className: string }> = {
  SAFE: { label: "안전", className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  CAUTION: { label: "주의", className: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  DANGER: { label: "위험", className: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400" },
};

export const CATEGORY_LABELS: Record<string, string> = {
  EMAIL: "비즈니스 메일",
  INTERVIEW: "면접",
  MEETING: "회의",
  INTERNAL_CHAT: "사내 채팅",
  CASUAL: "일상 대화",
};

/** 맨 위 판 아래의 칸. 같은 상자가 여섯 번 반복되지 않게 상자 대신 구분선으로 나눈다. */
const SECTION = "border-t border-black/10 pt-6 dark:border-white/15";

/** 개선 표현의 정중도 단계. 백엔드는 "standard" 또는 "highest" 를 준다. */
export const SUGGESTION_LEVEL_LABELS: Record<string, string> = {
  standard: "기본",
  highest: "가장 정중",
};

/** 추천 답장의 상황. 모델이 영어로 준다(SmartReplyDTO). */
export const REPLY_SCENARIO_LABELS: Record<string, string> = {
  clarification: "확인 질문",
  "soft acceptance": "부드러운 수락",
  "counter-proposal": "대안 제시",
};

/** 추천 답장의 어조. */
export const REPLY_TONE_LABELS: Record<string, string> = {
  standard: "보통",
  soft: "부드럽게",
  firm: "단호하게",
};

/**
 * 모델이 준 영어 값을 화면 이름으로 바꾼다. 대소문자와 앞뒤 공백은 가리지 않는다.
 * 모르는 값이면 받은 그대로 보여 준다(빈칸보다 낫다).
 */
export function displayLabel(labels: Record<string, string>, value: string): string {
  return labels[value.trim().toLowerCase()] ?? value;
}

/** 배점: 정중도 40 / 간접성 30 / 에티켓 30 */
const METRIC_MAX = { politeness: 40, indirectness: 30, etiquette: 30 } as const;

/**
 * 받은 메시지를 읽는지, 내가 보낼 메시지를 다듬는지. 화면 배치만 바꾸고 서버에는 보내지 않는다.
 * 이력처럼 어느 쪽인지 모르면 넘기지 않는다(전부 펼쳐 보인다).
 */
export type MessageDirection = "received" | "sent";

export default function ResultView({
  result,
  sample = false,
  direction,
}: {
  result: NuanceResponse;
  /** 예시 데이터 표시 */
  sample?: boolean;
  direction?: MessageDirection;
}) {
  const risk = RISK_STYLES[result.riskAnalysis?.riskLevel ?? "SAFE"] ?? RISK_STYLES.SAFE;
  const sent = direction === "sent";
  const received = direction === "received";
  const honne = result.sentiment?.honne;

  const badges = (
    <div className="flex items-center gap-2">
      {sample && (
        <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1
                         text-xs font-medium text-amber-800 dark:text-amber-200">
          샘플
        </span>
      )}
      {result.category && (
        <span className="rounded-full border border-black/10 px-3 py-1 text-xs dark:border-white/15">
          {CATEGORY_LABELS[result.category] ?? result.category}
        </span>
      )}
      <span className={`rounded-full border px-3 py-1 text-xs font-medium ${risk.className}`}>
        리스크 {risk.label}
      </span>
    </div>
  );

  const score = (
    <div>
      {/* 위험도가 아니라 표현이 얼마나 정중한지다. 돌려 말할수록 오르므로 이름을 붙여 둔다 */}
      <div className="mb-1 text-xs font-medium opacity-60">표현의 정중함</div>
      <div className="flex items-baseline gap-3">
        <span className="text-5xl font-semibold tabular-nums">{result.totalScore ?? 0}</span>
        <span className="text-lg opacity-40">/ 100</span>
      </div>
    </div>
  );

  const metrics = (
    <>
      <div className="mt-8 space-y-3">
        <MetricBar label="정중도 (敬語)" value={result.metrics?.politeness ?? 0} max={METRIC_MAX.politeness} />
        <MetricBar label="간접성 (曖昧語)" value={result.metrics?.indirectness ?? 0} max={METRIC_MAX.indirectness} />
        <MetricBar label="에티켓 (쿠션어)" value={result.metrics?.etiquette ?? 0} max={METRIC_MAX.etiquette} />
      </div>

      {result.scoreAdjustments && result.scoreAdjustments.length > 0 && (
        <ScoreAdjustments adjustments={result.scoreAdjustments} />
      )}

      {result.evaluation?.summary && (
        <p className="mt-6 border-t border-black/10 pt-4 text-sm leading-relaxed dark:border-white/15">
          {result.evaluation.summary}
        </p>
      )}
    </>
  );

  // 보낼 글이면 本音은 '상대에게 이렇게 읽힌다'이고, 권장 행동(받은 쪽이 할 일)은 맞지 않는다
  const honneBlock = honne && (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold">本音 / 建前</h2>
      <HonneBlock
        label={sent ? "本音 — 상대에게 이렇게 읽힐 수 있어요" : "本音 — 이렇게 읽힐 수 있어요"}
        body={honne.trueIntent}
        lead
      />
      <p className="pl-4 text-xs leading-relaxed opacity-60">
        진짜 뜻은 쓴 사람만 압니다. 이 표현이 보통 이렇게 읽힌다는 뜻입니다.
      </p>
      <HonneBlock label="建前 — 표면적 의미" body={honne.tatemae} />
      {!sent && honne.actionItem && (
        <p className="rounded-lg bg-black/[0.03] px-4 py-3 text-sm dark:bg-white/5">
          <span className="font-medium">권장 행동 </span>
          {honne.actionItem}
        </p>
      )}
    </div>
  );

  const redFlags = result.riskAnalysis?.redFlags ?? [];
  // 대응 전략은 받은 글에 어떻게 답할지다. 보낼 글에는 빼고 걸리는 점만 남긴다
  const coping = sent ? undefined : result.riskAnalysis?.copingStrategy;
  const riskSection = (redFlags.length > 0 || coping) && (
    <section className={SECTION}>
      <h2 className="mb-4 text-sm font-semibold">리스크 분석</h2>
      {redFlags.length > 0 && (
        <ul className="mb-4 space-y-1.5">
          {redFlags.map((flag) => (
            <li key={flag} className="flex gap-2 text-sm">
              <span aria-hidden className="opacity-40">•</span>
              <span>{flag}</span>
            </li>
          ))}
        </ul>
      )}
      {coping && <p className="text-sm leading-relaxed opacity-80">{coping}</p>}
    </section>
  );

  const repliesSection = !sent && result.smartReplies && result.smartReplies.length > 0 && (
    <section className={SECTION}>
      <h2 className="mb-1 text-sm font-semibold">추천 답장</h2>
      {/* 모델은 원문에 없는 사정이나 제안을 지어낼 수 있다. 날짜·기한만 따로 강조된다 */}
      <p className="mb-4 text-xs leading-relaxed opacity-70">
        답장은 예시입니다. 사정과 제안이 실제와 맞는지 확인하세요.
      </p>
      <div className="space-y-4">
        {result.smartReplies.map((reply, index) => (
          <SmartReplyCard key={`${reply.scenario}-${index}`} reply={reply} />
        ))}
      </div>
    </section>
  );

  const suggestionsSection = result.suggestions && result.suggestions.length > 0 && (
    <section className={SECTION}>
      <h2 className="mb-4 text-sm font-semibold">개선된 표현</h2>
      <ul className="space-y-3">
        {result.suggestions.map((suggestion, index) => (
          <li key={`${suggestion.text}-${index}`} className="flex flex-wrap items-baseline gap-2">
            {suggestion.level && (
              // 모르는 값이 오면 원문 그대로. 대문자로 바꾸지 않는다
              <span className="rounded border border-black/10 px-1.5 py-0.5 text-xs opacity-60 dark:border-white/15">
                {displayLabel(SUGGESTION_LEVEL_LABELS, suggestion.level)}
              </span>
            )}
            <span lang="ja" className="text-sm">
              <MarkedText text={suggestion.text} marks={suggestion.unsourced} />
            </span>
            <UnsourcedNote details={suggestion.unsourced} className="basis-full" />
          </li>
        ))}
      </ul>
    </section>
  );

  const feedbackSection = result.feedback && (result.feedback.issues?.length || result.feedback.cultural_nuance) && (
    <section className={SECTION}>
      <h2 className="mb-4 text-sm font-semibold">피드백</h2>
      {result.feedback.issues && result.feedback.issues.length > 0 && (
        <ul className="mb-4 space-y-1.5">
          {result.feedback.issues.map((issue) => (
            <li key={issue} className="flex gap-2 text-sm">
              <span aria-hidden className="opacity-40">•</span>
              <span>{issue}</span>
            </li>
          ))}
        </ul>
      )}
      {result.feedback.cultural_nuance && (
        <p className="text-sm leading-relaxed opacity-80">{result.feedback.cultural_nuance}</p>
      )}
    </section>
  );

  const readingNote = <ReadingNote reading={result.riskAnalysis?.reading} shown={result.riskAnalysis?.riskLevel} />;

  if (received) {
    // 받은 글: 위험도와 本音, 답장이 먼저. 상대 글의 점수와 고쳐 쓰기는 접어 둔다
    return (
      <div className="result-enter space-y-6">
        <section className="rounded-2xl border border-black/10 p-6 sm:p-8 dark:border-white/15">
          <div className="flex flex-wrap items-center justify-end gap-4">{badges}</div>
          {readingNote}
          {honneBlock && <div className="mt-8">{honneBlock}</div>}
        </section>
        {riskSection}
        {repliesSection}
        <details className={SECTION}>
          <summary className="cursor-pointer text-sm font-semibold">
            표현 점수와 개선 표현 <span className="font-normal tabular-nums opacity-60">({result.totalScore ?? 0} / 100)</span>
          </summary>
          <div className="mt-6 space-y-6">
            <div>
              {score}
              {metrics}
            </div>
            {suggestionsSection}
            {feedbackSection}
          </div>
        </details>
      </div>
    );
  }

  if (sent) {
    // 보낼 글: 점수와 고쳐 쓰기가 먼저. 本音은 상대에게 어떻게 읽히는지로 보이고, 답장은 없다
    return (
      <div className="result-enter space-y-6">
        <section className="rounded-2xl border border-black/10 p-6 sm:p-8 dark:border-white/15">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {score}
            {badges}
          </div>
          {readingNote}
          {metrics}
        </section>
        {suggestionsSection}
        {feedbackSection}
        {honneBlock && <section className={SECTION}>{honneBlock}</section>}
        {riskSection}
      </div>
    );
  }

  return (
    <div className="result-enter space-y-6">
      <section className="rounded-2xl border border-black/10 p-6 sm:p-8 dark:border-white/15">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {score}
          {badges}
        </div>
        {readingNote}
        {honneBlock && <div className="mt-8">{honneBlock}</div>}
        {metrics}
      </section>
      {riskSection}
      {repliesSection}
      {suggestionsSection}
      {feedbackSection}
    </div>
  );
}

const ADJUSTED_LABELS: Record<string, string> = {
  politeness: "정중도",
  indirectness: "간접성",
  etiquette: "에티켓",
  riskLevel: "리스크",
};

/** 규칙이 모델 점수를 바꾼 내역. 점수가 모델 판단인지 규칙 감점인지 보이게 한다. */
function ScoreAdjustments({
  adjustments,
}: {
  adjustments: NonNullable<NuanceResponse["scoreAdjustments"]>;
}) {
  return (
    <details className="mt-6 border-t border-black/10 pt-4 dark:border-white/15">
      <summary className="cursor-pointer text-xs opacity-60 transition hover:opacity-100">
        이 점수가 나온 과정 ({adjustments.length}건 조정됨)
      </summary>
      <ul className="mt-3 space-y-2">
        {adjustments.map((adjustment, index) => (
          <li key={index} className="text-xs leading-relaxed">
            <span className="font-medium">
              {ADJUSTED_LABELS[adjustment.metric ?? ""] ?? adjustment.metric}
            </span>{" "}
            <span className="tabular-nums opacity-60">
              {adjustment.before} → {adjustment.after}
            </span>
            <span className="block opacity-70">{adjustment.reason}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs opacity-50">
        자동 분석 결과이며 완전하지 않습니다. 위험도는 거절을 놓치지 않는 쪽으로 판단하므로
        실제보다 <strong className="font-medium">엄격하게</strong> 표시될 수 있습니다.
      </p>
    </details>
  );
}

function MetricBar({ label, value, max }: { label: string; value: number; max: number }) {
  const ratio = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-xs">
        <span className="opacity-70">{label}</span>
        <span className="tabular-nums opacity-50">
          {value} / {max}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
        <div className="meter-fill h-full rounded-full bg-foreground" style={{ width: `${ratio}%` }} />
      </div>
    </div>
  );
}

/** 本音 은 크게(lead), 建前 은 작고 흐리게. 판 안에 상자를 또 넣지 않으려고 왼쪽 선만 긋는다. */
function HonneBlock({ label, body, lead }: { label: string; body?: string; lead?: boolean }) {
  return (
    <div className={`border-l-2 pl-4 ${lead ? "border-foreground" : "border-black/15 dark:border-white/20"}`}>
      <div className="mb-1 text-xs font-medium opacity-60">{label}</div>
      <p className={lead ? "text-lg font-medium leading-relaxed" : "text-sm leading-relaxed opacity-70"}>{body ?? "—"}</p>
    </div>
  );
}

const UNSOURCED_MARK = "rounded-sm bg-amber-500/20 px-0.5 text-inherit underline decoration-amber-600/70 decoration-dotted underline-offset-4 dark:decoration-amber-400/70";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 문장 속 표현을 강조한다. 백엔드가 준 그대로의 글자를 찾으므로 순서와 상관없이 긴 것부터 맞춘다.
 * marks 가 없으면(이 필드가 생기기 전의 이력) 문장만 그대로 보여 준다.
 */
export function MarkedText({ text, marks }: { text?: string; marks?: string[] }) {
  if (!text) return null;
  const targets = [...new Set(marks ?? [])].filter(Boolean).sort((a, b) => b.length - a.length);
  if (targets.length === 0) return <>{text}</>;

  const pattern = new RegExp(`(${targets.map(escapeRegExp).join("|")})`);
  return (
    <>
      {text.split(pattern).map((part, index) =>
        targets.includes(part) ? (
          <mark key={index} className={UNSOURCED_MARK}>
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

function riskLabel(level?: string): string {
  return (level && RISK_STYLES[level]?.label) ?? level ?? "";
}

const SEVERITY: Record<string, number> = { SAFE: 0, CAUTION: 1, DANGER: 2 };

/** 백엔드가 모델이 지어낸 등급("HIGH" 등)이나 빈 값을 남기는 값 (kotona-analyzer #163). */
const UNKNOWN_READING = "UNKNOWN";

/** word 뒤에 붙일 조사. 받침을 보고 고르고, 한글이 아니면 둘 다 적는다. 「안전으로」「주의로」, 「위험을」「주의를」 */
export function particleAfter(word: string, particle: "으로" | "을"): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (Number.isNaN(code) || code < 0 || code > 11171) return particle === "으로" ? "(으)로" : "을(를)";
  const final = code % 28;
  if (particle === "으로") return final === 0 || final === 8 ? "로" : "으로";
  return final === 0 ? "를" : "을";
}

/**
 * 모델과 규칙이 위험도를 다르게 읽었을 때. 화면 등급은 더 위험한 쪽이라 등급만으로는 갈린 줄 모른다.
 * 색만이 아니라 글로 두 판정을 적는다.
 *
 * 本音과 대응 전략은 모델이 쓴 글이라 모델의 등급을 따른다. 규칙이 등급을 올렸으면 그 해석이 더 낮은 등급을
 * 기준으로 쓴 것이라고 밝힌다("위험" 옆에 긍정적인 해석이 붙을 수 있다). 모델 등급을 읽지 못했으면 그렇다고 말한다.
 */
function ReadingNote({
  reading,
  shown,
}: {
  reading?: NonNullable<NuanceResponse["riskAnalysis"]>["reading"];
  shown?: string;
}) {
  if (!reading?.uncertain) return null;
  const model = riskLabel(reading.model);
  const rules = riskLabel(reading.rules);
  const display = riskLabel(shown);
  const rulesRaised =
    reading.model !== undefined &&
    reading.rules !== undefined &&
    (SEVERITY[reading.rules] ?? -1) > (SEVERITY[reading.model] ?? Number.MAX_SAFE_INTEGER);

  let body: React.ReactNode;
  if (reading.model === UNKNOWN_READING) {
    body = (
      <>
        AI의 위험도 판정을 읽지 못해 규칙 판정 &apos;{display}&apos;{particleAfter(display, "을")} 보여 줍니다. 중요한
        일이면 상대에게 확인한 뒤 움직이세요.
      </>
    );
  } else if (rulesRaised) {
    body = (
      <>
        AI는 &apos;{model}&apos;, 규칙은 &apos;{rules}&apos;{particleAfter(rules, "으로")} 읽어 더 조심스러운 &apos;
        {display}&apos;{particleAfter(display, "을")} 보여 줍니다. 아래 本音과 대응 전략은 AI의 &apos;{model}&apos; 판정을
        기준으로 쓴 것입니다. 중요한 일이면 상대에게 확인한 뒤 움직이세요.
      </>
    );
  } else {
    body = (
      <>
        AI는 &apos;{model}&apos;, 규칙은 &apos;{rules}&apos;{particleAfter(rules, "으로")} 읽어 더 조심스러운 &apos;
        {display}&apos;{particleAfter(display, "을")} 보여 줍니다. 本音을 읽고, 중요한 일이면 상대에게 확인한 뒤
        움직이세요.
      </>
    );
  }

  return (
    <p
      role="note"
      className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed
                 text-amber-800 dark:text-amber-200"
    >
      <span className="font-medium">판단이 애매합니다. </span>
      {body}
    </p>
  );
}

/** 강조만으로는 화면 낭독기에 뜻이 전해지지 않아 같은 내용을 글로도 적는다. */
function UnsourcedNote({ details, className = "" }: { details?: string[]; className?: string }) {
  if (!details || details.length === 0) return null;
  return (
    <p className={`text-xs leading-relaxed text-amber-700 dark:text-amber-400 ${className}`}>
      원문에 없는 날짜·기한이 있습니다:{" "}
      <span lang="ja">{details.join("、")}</span>. 보내기 전에 확인하세요.
    </p>
  );
}

function SmartReplyCard({ reply }: { reply: NonNullable<NuanceResponse["smartReplies"]>[number] }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const scenarioId = useId();

  async function copy() {
    if (!reply.content) return;
    try {
      await navigator.clipboard.writeText(reply.content);
      setCopyFailed(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 클립보드 권한이 없으면 직접 선택해서 복사하라고 알린다
      setCopyFailed(true);
    }
  }

  return (
    <div className="rounded-lg border border-black/10 p-4 dark:border-white/15">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span id={scenarioId} className="text-xs font-medium">
          {reply.scenario && displayLabel(REPLY_SCENARIO_LABELS, reply.scenario)}
        </span>
        {reply.nuanceLevel && (
          <span className="rounded border border-black/10 px-1.5 py-0.5 text-[10px] opacity-60 dark:border-white/15">
            {displayLabel(REPLY_TONE_LABELS, reply.nuanceLevel)}
          </span>
        )}
        <button
          type="button"
          onClick={copy}
          aria-describedby={scenarioId}
          className="touch-target ml-auto rounded px-2 py-1 text-xs opacity-60 transition hover:opacity-100"
        >
          {copied ? "복사됨" : "복사"}
        </button>
      </div>
      <p aria-live="polite" className={copyFailed ? "mb-2 text-xs text-red-600 dark:text-red-400" : "sr-only"}>
        {copyFailed ? "복사하지 못했습니다. 아래 문장을 직접 선택해서 복사해 주세요." : copied ? "답장을 복사했습니다." : ""}
      </p>
      <p lang="ja" className="text-sm leading-relaxed">
        <MarkedText text={reply.content} marks={reply.unsourced} />
      </p>
      <UnsourcedNote details={reply.unsourced} className="mt-2" />
      {reply.description && <p className="mt-2 text-xs leading-relaxed opacity-60">{reply.description}</p>}
    </div>
  );
}
