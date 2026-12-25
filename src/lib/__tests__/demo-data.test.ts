import { describe, expect, it } from "vitest";
import {
  DEMO_HISTORY,
  DEMO_HISTORY_SUMMARIES,
  DEMO_PHRASES,
  demoHistoryPage,
  demoPhrasePage,
  findDemoHistory,
  pickDemoAnalysis,
} from "@/lib/demo-data";

/** 데모 모드에서 보여 주는 예시 데이터. */
describe("분석 예시 고르기", () => {
  it("소프트 리젝션 신호가 있으면 그 예시를 고른다", () => {
    const result = pickDemoAnalysis("ご提案の件、社内で検討させていただきます。");

    expect(result.totalScore).toBe(76);
    expect(result.riskAnalysis?.riskLevel).toBe("CAUTION");
  });

  it("정중한 의뢰는 높은 점수 예시를 고른다", () => {
    expect(pickDemoAnalysis("お手数ですが、ご確認いただけますでしょうか。").totalScore).toBe(95);
  });

  it("쿠션어 없는 직접 의뢰는 규칙 조정 내역이 있는 예시를 고른다", () => {
    const result = pickDemoAnalysis("資料をご確認のうえ、ご返信をお願いいたします。");

    expect(result.totalScore).toBe(63);
    expect(result.scoreAdjustments?.map((adjustment) => adjustment.metric)).toEqual(["etiquette", "indirectness"]);
  });

  it("짧은 반말은 낮은 점수 예시를 고른다", () => {
    expect(pickDemoAnalysis("よろしく").totalScore).toBe(25);
  });

  it("어디에도 걸리지 않는 입력에도 결과를 준다", () => {
    // 화면이 비는 것보다는 예시라도 보이는 편이 낫다. 배너가 예시임을 알린다.
    const result = pickDemoAnalysis("本日の議事録を共有いたします。");

    expect(result.totalScore).toBeDefined();
    expect(result.smartReplies).toHaveLength(3);
  });

  it("입력에 따라 서로 다른 결과가 나온다", () => {
    // 무엇을 넣어도 같은 결과면 고장 난 것처럼 보인다
    const scores = ["検討させていただきます", "よろしく", "お手数ですが"].map(
      (text) => pickDemoAnalysis(text).totalScore,
    );

    expect(new Set(scores).size).toBe(3);
  });

  it("모든 예시가 화면이 그리는 항목을 갖추고 있다", () => {
    // 한 곳이라도 비면 결과 화면에 빈 칸이 생긴다
    for (const text of ["検討", "よろしく", "お手数ですが", "ご返信をお願いいたします"]) {
      const result = pickDemoAnalysis(text);

      expect(result.metrics).toBeDefined();
      expect(result.evaluation?.summary).toBeTruthy();
      expect(result.sentiment?.honne?.trueIntent).toBeTruthy();
      expect(result.riskAnalysis?.riskLevel).toBeTruthy();
      expect(result.smartReplies?.length).toBeGreaterThan(0);
      expect(result.suggestions?.length).toBeGreaterThan(0);
    }
  });

  it("원문에 없는 날짜 표시가 백엔드처럼 모든 문장에 붙어 있고, 문장 안에서 찾힌다", () => {
    // 표시는 백엔드 규칙(UnsourcedDetailFinder)을 녹화된 답에 그대로 적용한 값이다.
    // 문장에 없는 표현이 들어가면 화면에서 강조할 곳을 찾지 못한다
    const marked: string[] = [];
    for (const text of ["検討", "よろしく", "お手数ですが", "ご返信をお願いいたします"]) {
      const result = pickDemoAnalysis(text);
      const items = [
        ...(result.suggestions ?? []).map((s) => ({ sentence: s.text, unsourced: s.unsourced })),
        ...(result.smartReplies ?? []).map((r) => ({ sentence: r.content, unsourced: r.unsourced })),
      ];

      for (const { sentence, unsourced } of items) {
        expect(unsourced).toBeDefined();
        for (const detail of unsourced ?? []) {
          expect(sentence).toContain(detail);
          marked.push(detail);
        }
      }
    }
    expect(marked).toEqual(["来週中", "本日中", "来週月曜日"]);
  });

  it("두 판정 기록이 백엔드처럼 붙어 있고, 화면 등급은 둘 중 더 위험한 쪽이다", () => {
    // 규칙 등급은 백엔드 규칙 층으로 확인한 값이다. 네 예시 모두 모델과 규칙이 같다
    const severity: Record<string, number> = { SAFE: 0, CAUTION: 1, DANGER: 2 };
    for (const text of ["検討", "よろしく", "お手数ですが", "ご返信をお願いいたします"]) {
      const risk = pickDemoAnalysis(text).riskAnalysis;
      const reading = risk?.reading;
      expect(reading).toBeDefined();
      const stricter = severity[reading!.model!] >= severity[reading!.rules!] ? reading!.model : reading!.rules;
      expect(risk?.riskLevel).toBe(stricter);
      expect(reading!.uncertain).toBe(reading!.model !== reading!.rules);
    }
  });
});

describe("이력 예시", () => {
  it("목록 요약에는 저장된 분석 결과가 실리지 않는다", () => {
    // 백엔드가 목록에서 뺀 이유와 같다. 예시도 같은 모양이어야 한다.
    for (const summary of DEMO_HISTORY_SUMMARIES) {
      expect(summary).not.toHaveProperty("fullAnalysisJson");
    }
  });

  it("요약과 상세가 같은 값을 가리킨다", () => {
    for (const summary of DEMO_HISTORY_SUMMARIES) {
      const detail = findDemoHistory(summary.id!);

      expect(detail?.userInput).toBe(summary.userInput);
      expect(detail?.totalScore).toBe(summary.totalScore);
      expect(detail?.riskLevel).toBe(summary.riskLevel);
    }
  });

  it("이력 예시는 받은 메시지·보낼 메시지·방향 없는 옛 이력을 하나씩 갖는다", () => {
    // 이력 화면이 세 배치를 모두 보여 줄 수 있어야 한다
    expect(DEMO_HISTORY.map((record) => record.direction ?? null).sort()).toEqual([
      "RECEIVED",
      "SENT",
      null,
    ]);
  });

  it("상세에 담긴 JSON 이 실제로 파싱된다", () => {
    // 화면은 이 문자열을 JSON.parse 한다. 깨져 있으면 "읽을 수 없습니다" 가 뜬다.
    for (const record of DEMO_HISTORY) {
      const parsed = JSON.parse(record.fullAnalysisJson!);

      expect(parsed.totalScore).toBe(record.totalScore);
      expect(parsed.riskAnalysis.riskLevel).toBe(record.riskLevel);
    }
  });

  it("최신순으로 정렬되어 있다", () => {
    const dates = DEMO_HISTORY_SUMMARIES.map((row) => Date.parse(row.createdAt!));

    expect(dates).toEqual([...dates].sort((a, b) => b - a));
  });

  it("없는 id 는 찾지 못한다", () => {
    expect(findDemoHistory(9999)).toBeUndefined();
  });
});

describe("이력 페이지 자르기", () => {
  it("첫 페이지와 다음 페이지가 겹치지 않는다", () => {
    const first = demoHistoryPage(0, 2);
    const second = demoHistoryPage(1, 2);

    expect(first.content).toHaveLength(2);
    expect(first.hasNext).toBe(true);

    const firstIds = first.content!.map((row) => row.id);
    const secondIds = second.content!.map((row) => row.id);
    expect(firstIds.filter((id) => secondIds.includes(id))).toHaveLength(0);
  });

  it("마지막 페이지에서는 다음이 없다고 알린다", () => {
    expect(demoHistoryPage(0, 100).hasNext).toBe(false);
  });

  it("커서가 오면 백엔드처럼 그 id 보다 오래된 행만 준다", () => {
    // 예시 모드에서 "더 보기" 가 백엔드와 다르게 굴면, 배포된 화면만 다르게 동작한다
    const first = demoHistoryPage(0, 1);
    const cursor = first.content!.at(-1)!.id!;

    const next = demoHistoryPage(7, 1, cursor);

    expect(next.page).toBe(0);
    expect(next.content!.map((row) => row.id)).toEqual([cursor - 1]);
    expect(next.content!.every((row) => row.id! < cursor)).toBe(true);
    expect(demoHistoryPage(0, 20, 1).content).toEqual([]);
  });

  it("백엔드와 같은 상한·하한을 적용한다", () => {
    // 백엔드는 size 를 1~100 으로 조인다. 예시가 다르게 굴면 화면 동작이 갈린다.
    expect(demoHistoryPage(0, 9999).size).toBe(100);
    expect(demoHistoryPage(0, 0).size).toBe(1);
    expect(demoHistoryPage(-5, 20).page).toBe(0);
  });

  it("전체 건수와 페이지 수가 맞는다", () => {
    const page = demoHistoryPage(0, 2);

    expect(page.totalElements).toBe(DEMO_HISTORY_SUMMARIES.length);
    expect(page.totalPages).toBe(Math.ceil(DEMO_HISTORY_SUMMARIES.length / 2));
  });

  it("범위를 넘는 페이지는 빈 목록을 준다", () => {
    const page = demoHistoryPage(99, 20);

    expect(page.content).toHaveLength(0);
    expect(page.hasNext).toBe(false);
  });
});

describe("숙어 사전 예시", () => {
  it("모든 항목이 사전 화면이 그리는 값을 갖추고 있다", () => {
    for (const phrase of DEMO_PHRASES) {
      expect(phrase.phrase).toBeTruthy();
      expect(phrase.meaning).toBeTruthy();
      expect(phrase.situation).toBeTruthy();
      expect(phrase.usageExample).toBeTruthy();
      expect(phrase.politenessLevel).toBeGreaterThanOrEqual(1);
      expect(phrase.politenessLevel).toBeLessThanOrEqual(5);
    }
  });

  it("id 가 겹치지 않는다", () => {
    // 화면이 id 를 key 로 쓴다
    const ids = DEMO_PHRASES.map((phrase) => phrase.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("숙어 페이지 자르기", () => {
  it("백엔드와 같은 정렬을 따른다: 정중도 내림차순, 같으면 id 오름차순", () => {
    // 예시가 다르게 정렬되면 백엔드 있을 때와 없을 때 화면 순서가 달라진다
    const rows = demoPhrasePage(undefined, 0, 100).content!;
    const keys = rows.map((row) => [-(row.politenessLevel ?? 0), row.id ?? 0]);

    expect(keys).toEqual([...keys].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
  });

  it("상황으로 거른다", () => {
    const page = demoPhrasePage("CUSHION", 0, 20);

    expect(page.content).toHaveLength(1);
    expect(page.content![0].situation).toBe("CUSHION");
    expect(page.totalElements).toBe(1);
  });

  it("거른 뒤의 건수로 페이지를 센다", () => {
    // 전체 건수로 세면 필터를 건 상태에서 있지도 않은 다음 페이지를 알리게 된다
    const page = demoPhrasePage("EMAIL", 0, 20);

    expect(page.totalElements).toBe(page.content!.length);
    expect(page.hasNext).toBe(false);
  });

  it("페이지가 겹치지 않는다", () => {
    const first = demoPhrasePage(undefined, 0, 3).content!.map((row) => row.id);
    const second = demoPhrasePage(undefined, 1, 3).content!.map((row) => row.id);

    expect(first.filter((id) => second.includes(id))).toHaveLength(0);
  });

  it("커서로 끝까지 걸으면 페이지로 받은 순서와 같다: 백엔드와 같은 규칙", () => {
    // 예시 모드에서 "더 보기" 가 백엔드와 다르게 굴면, 배포된 화면만 다르게 동작한다
    const all = demoPhrasePage(undefined, 0, 100).content!.map((row) => row.id);
    const walked: (number | undefined)[] = [];
    let cursor: { afterId: number; afterLevel?: number } | undefined;
    for (let step = 0; step < 20; step++) {
      const page = demoPhrasePage(undefined, 0, 1, cursor);
      const row = page.content![0];
      if (!row) break;
      walked.push(row.id);
      if (!page.hasNext) break;
      cursor = { afterId: row.id!, afterLevel: row.politenessLevel ?? undefined };
    }

    expect(walked).toEqual(all);
  });

  it("이력 목록과 같은 상한·하한을 적용한다", () => {
    expect(demoPhrasePage(undefined, 0, 9999).size).toBe(100);
    expect(demoPhrasePage(undefined, 0, 0).size).toBe(1);
    expect(demoPhrasePage(undefined, -5, 20).page).toBe(0);
  });
});
