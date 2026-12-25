"use client";

import { useRef, useState } from "react";
import type { NuanceResponse, RelationshipType } from "@/lib/backend";
import type { MessageDirection } from "@/lib/message-direction";
import { ANALYZE_TEXT_MAX } from "@/lib/limits";
import { errorMessage, readJson } from "@/lib/read-json";
import ResultView, { RISK_STYLES } from "./ResultView";
import ProgressIndicator from "./ProgressIndicator";

const RELATIONSHIPS: { value: RelationshipType; label: string; hint: string }[] = [
  { value: "INTERNAL", label: "사내", hint: "동료·상사와의 일상 업무 소통" },
  { value: "EXTERNAL", label: "사외 / 고객사", hint: "리스크 판정이 1.2배 엄격해집니다" },
  { value: "INTERVIEW", label: "면접", hint: "리스크 판정이 1.5배 엄격해집니다" },
];

/** 화면 배치를 바꾸고 이력에 남는다. 분석 결과는 어느 쪽이든 같다. */
const DIRECTIONS: { value: MessageDirection; label: string; hint: string }[] = [
  { value: "RECEIVED", label: "받은 메시지", hint: "상대 뜻과 답장을 먼저 봅니다" },
  { value: "SENT", label: "내가 보낼 메시지", hint: "점수와 고친 표현을 먼저 봅니다" },
];

const CHOICE =
  "cursor-pointer rounded-lg border px-4 py-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-black/25 dark:has-[:focus-visible]:ring-white/35";
const CHOICE_ON = "border-black/60 bg-black/[0.03] dark:border-white/60 dark:bg-white/10";
const CHOICE_OFF = "border-black/10 hover:border-black/30 dark:border-white/15 dark:hover:border-white/30";

const SAMPLES = [
  "ご提案の件、社内で検討させていただきます。",
  "お手数ですが、ご確認いただけますでしょうか。",
  "よろしく",
];

export default function AnalyzeForm({ demo = false }: { demo?: boolean }) {
  const [text, setText] = useState("");
  const [relationshipType, setRelationshipType] = useState<RelationshipType>("INTERNAL");
  const [direction, setDirection] = useState<MessageDirection>("RECEIVED");
  const [result, setResult] = useState<NuanceResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // 빈 입력으로 분석을 눌렀을 때만 켠다
  const [missingText, setMissingText] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // 백엔드처럼 앞뒤 공백을 뺀 길이로 센다
  const length = text.trim().length;
  const tooLong = length > ANALYZE_TEXT_MAX;

  function changeText(next: string) {
    setText(next);
    setMissingText(false);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;

    // 버튼을 꺼 두면 왜 안 눌리는지 알 수 없다. 눌리게 두고 이유를 말한 뒤 입력란으로 보낸다.
    if (length === 0 || tooLong) {
      setMissingText(length === 0);
      textRef.current?.focus();
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, relationshipType, direction }),
      });

      // JSON 이 아니어도(플랫폼 시간 초과 페이지 등) 응답은 온 것이다
      const data = await readJson(response);
      if (!response.ok || data === null) {
        setError(errorMessage(data, response.status, "분석에 실패했습니다."));
        return;
      }
      setResult(data as NuanceResponse);
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    // 넓은 화면(1280px 이상)에서는 두 칸: 왼쪽에 입력(스크롤해도 따라옴), 오른쪽에 진행 상황과 결과.
    // 좁은 화면에서는 지금처럼 한 줄로 쌓인다.
    <div className="space-y-8 xl:grid xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:items-start xl:gap-12 xl:space-y-0">
      <form onSubmit={handleSubmit} className="space-y-5 xl:sticky xl:top-6">
        <div>
          <label htmlFor="text" className="mb-2 block text-sm font-medium">
            분석할 일본어 문장
          </label>
          {/*
            maxLength 를 쓰지 않는다. 브라우저는 한도를 넘는 붙여넣기를 말없이 잘라내서,
            긴 메일을 붙여넣으면 뒷부분이 사라진 채로 분석된다. 전부 받아 두고 넘었다고 말한다.
          */}
          <textarea
            ref={textRef}
            id="text"
            name="text"
            lang="ja"
            autoComplete="off"
            value={text}
            onChange={(event) => changeText(event.target.value)}
            aria-describedby={missingText ? "text-missing text-length" : "text-length"}
            aria-invalid={tooLong || missingText}
            rows={4}
            placeholder="例：ご提案の件、社内で検討させていただきます。"
            className="w-full resize-y rounded-lg border border-black/45 bg-white px-4 py-3 text-base
                       outline-none transition focus:border-black/70 focus-visible:ring-2 focus-visible:ring-black/25
                       dark:border-white/40 dark:bg-white/5 dark:focus:border-white/70 dark:focus-visible:ring-white/35"
          />
          {missingText && (
            <p id="text-missing" role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">
              분석할 문장을 입력해 주세요.
            </p>
          )}
          <p
            id="text-length"
            className={`mt-1 text-right text-xs ${
              tooLong ? "font-medium text-red-600 dark:text-red-400" : "opacity-50"
            }`}
          >
            {tooLong
              ? `${ANALYZE_TEXT_MAX.toLocaleString()}자까지 분석할 수 있습니다. ${(
                  length - ANALYZE_TEXT_MAX
                ).toLocaleString()}자를 줄여 주세요.`
              : `${length.toLocaleString()} / ${ANALYZE_TEXT_MAX.toLocaleString()}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="text-xs opacity-60">예시:</span>
            {SAMPLES.map((sample) => (
              <button
                key={sample}
                type="button"
                lang="ja"
                onClick={() => changeText(sample)}
                className="touch-target max-w-full rounded-full border border-black/10 px-3 py-1 text-xs opacity-70
                           transition hover:opacity-100 dark:border-white/15"
              >
                <span className="block truncate">{sample.length > 20 ? `${sample.slice(0, 20)}…` : sample}</span>
              </button>
            ))}
          </div>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">이 메시지는</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {DIRECTIONS.map((option) => (
              <label key={option.value} className={`${CHOICE} ${direction === option.value ? CHOICE_ON : CHOICE_OFF}`}>
                <input
                  type="radio"
                  name="direction"
                  value={option.value}
                  checked={direction === option.value}
                  onChange={() => setDirection(option.value)}
                  className="sr-only"
                />
                <div className="text-sm font-medium">{option.label}</div>
                <div className="mt-0.5 text-xs opacity-60">{option.hint}</div>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">상대와의 관계</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {RELATIONSHIPS.map((option) => (
              <label
                key={option.value}
                className={`${CHOICE} ${relationshipType === option.value ? CHOICE_ON : CHOICE_OFF}`}
              >
                <input
                  type="radio"
                  name="relationshipType"
                  value={option.value}
                  checked={relationshipType === option.value}
                  onChange={() => setRelationshipType(option.value)}
                  className="sr-only"
                />
                <div className="text-sm font-medium">{option.label}</div>
                <div className="mt-0.5 text-xs opacity-60">{option.hint}</div>
              </label>
            ))}
          </div>
        </fieldset>

        {/* 예시 모드는 아무 데도 보내지 않는다. 실제 모드에서는 원문이 이력에 남고 모델 회사로 간다 */}
        {!demo && (
          <p className="text-xs leading-relaxed opacity-60">
            입력한 글은 분석 이력에 저장되고, 분석을 위해 Google Gemini로 전송됩니다.
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-foreground px-6 py-3 font-medium text-background
                     transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading ? "분석 중…" : "분석하기"}
        </button>
      </form>

      <div className="space-y-8">
        {loading && <ProgressIndicator />}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600
                       dark:text-red-400"
          >
            {error}
          </div>
        )}

        {/* 결과는 20~30초 뒤에 나타나므로 화면낭독기에 끝났다는 것만 알린다 */}
        <p aria-live="polite" className="sr-only">
          {result
            ? `분석이 끝났습니다. 표현의 정중함 ${result.totalScore ?? 0}점, 리스크 등급 ${
                (RISK_STYLES[result.riskAnalysis?.riskLevel ?? "SAFE"] ?? RISK_STYLES.SAFE).label
              }.`
            : ""}
        </p>

        {result && <ResultView result={result} sample={demo} direction={direction} />}

        {/* 넓은 화면에서 결과 전에 오른쪽 칸이 비어 보이지 않게 */}
        {!result && !loading && !error && (
          <p className="hidden rounded-2xl border border-dashed border-black/15 p-8 text-sm leading-relaxed opacity-60 xl:block dark:border-white/20">
            문장을 넣고 분석하면 점수와 本音·建前, 추천 답장이 여기에 나옵니다.
          </p>
        )}
      </div>
    </div>
  );
}
