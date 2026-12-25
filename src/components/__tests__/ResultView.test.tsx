import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ResultView, { particleAfter } from "@/components/ResultView";
import type { NuanceResponse } from "@/lib/backend";
import { pickDemoAnalysis } from "@/lib/demo-data";

/** 결과 화면. 생성된 타입은 모든 필드가 선택이라 일부만 있는 응답도 그려야 한다. */
describe("ResultView", () => {
  const full = pickDemoAnalysis("検討させていただきます");

  it("점수와 리스크 등급을 보여 준다", () => {
    render(<ResultView result={full} />);

    expect(screen.getByText("76")).toBeInTheDocument();
    expect(screen.getByText(/리스크 주의/)).toBeInTheDocument();
  });

  it("점수가 무엇을 재는지 이름을 붙인다", () => {
    // 돌려 말할수록 간접성 점수는 오르는데 위험도는 그 애매함을 경고한다. 점수는 표현의 정중함이다
    render(<ResultView result={full} />);

    expect(screen.getByText("표현의 정중함")).toBeInTheDocument();
  });

  it("지표를 배점과 함께 보여 준다", () => {
    // 35/40 을 35 로만 쓰면 얼마나 좋은 점수인지 알 수 없다
    render(<ResultView result={full} />);

    expect(screen.getByText("38 / 40")).toBeInTheDocument();
    expect(screen.getByText("20 / 30")).toBeInTheDocument();
  });

  it("本音과 建前를 나란히 보여 준다", () => {
    render(<ResultView result={full} />);

    expect(screen.getByText(/建前 — 표면적 의미/)).toBeInTheDocument();
    expect(screen.getByText(/本音 — 이렇게 읽힐 수 있어요/)).toBeInTheDocument();
    expect(screen.getByText(full.sentiment!.honne!.trueIntent!)).toBeInTheDocument();
  });

  it("本音은 읽기일 뿐이라는 것을 늘 밝힌다", () => {
    // 속마음은 쓴 사람만 안다. 접힌 칸이 아니라 本音 바로 아래에 둔다
    render(<ResultView result={full} />);

    expect(screen.getByText(/진짜 뜻은 쓴 사람만 압니다/)).toBeInTheDocument();
  });

  it("추천 답장이 예시라는 것을 밝힌다", () => {
    // 모델은 원문에 없는 사정이나 제안을 지어낼 수 있다. 날짜만 강조되고 나머지는 그대로 복사된다
    render(<ResultView result={full} />);

    const section = within(screen.getByRole("heading", { name: "추천 답장" }).closest("section")!);
    expect(section.getByText(/답장은 예시입니다\. 사정과 제안이 실제와 맞는지 확인하세요/)).toBeInTheDocument();
  });

  it("추천 답장을 전부 보여 준다", () => {
    render(<ResultView result={full} />);

    for (const reply of full.smartReplies!) {
      expect(screen.getByText(reply.content!)).toBeInTheDocument();
    }
  });

  it("예시일 때만 샘플 표시를 붙인다", () => {
    // 결과 카드만 잘려 공유돼도 알아볼 수 있어야 한다
    const { unmount } = render(<ResultView result={full} sample />);
    expect(screen.getByText("샘플")).toBeInTheDocument();
    unmount();

    render(<ResultView result={full} />);
    expect(screen.queryByText("샘플")).not.toBeInTheDocument();
  });

  it("필드가 비어 있어도 그린다", () => {
    // 타입상 전부 선택이므로, 모델이 일부만 답해도 화면이 죽으면 안 된다
    const sparse: NuanceResponse = { totalScore: 50 };

    expect(() => render(<ResultView result={sparse} />)).not.toThrow();
    expect(screen.getByText("50")).toBeInTheDocument();
  });

  it("아무것도 없는 응답에도 0 점으로 버틴다", () => {
    expect(() => render(<ResultView result={{}} />)).not.toThrow();
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("빈 목록은 섹션째 감춘다", () => {
    // 제목만 있고 내용이 없는 빈 상자를 보여 주지 않는다
    render(<ResultView result={{ totalScore: 50, smartReplies: [], suggestions: [] }} />);

    expect(screen.queryByText("추천 답장")).not.toBeInTheDocument();
    expect(screen.queryByText("개선된 표현")).not.toBeInTheDocument();
  });

  it("개선 표현의 정중도 단계를 한국어로 보여 준다", () => {
    // 영어 원문(STANDARD, HIGHEST)이 대문자로 나오던 것
    render(
      <ResultView
        result={{
          ...full,
          suggestions: [
            { text: "よろしくお願いいたします。", level: "standard" },
            { text: "何卒よろしくお願い申し上げます。", level: "highest" },
            { text: "承知しました。", level: "casual" },
          ],
        }}
      />,
    );

    // 추천 답장에도 영어 어조 표시가 있으므로 개선 표현 칸 안에서만 본다
    const section = within(screen.getByRole("heading", { name: "개선된 표현" }).closest("section")!);
    expect(section.getByText("기본")).toBeInTheDocument();
    expect(section.getByText("가장 정중")).toBeInTheDocument();
    expect(section.queryByText(/standard|highest/i)).not.toBeInTheDocument();
    // 모르는 값은 원문 그대로, 대문자로 바꾸지 않는다
    expect(screen.getByText("casual")).not.toHaveClass("uppercase");
  });

  it("추천 답장의 상황과 어조를 한국어로 보여 준다", () => {
    // 모델은 Clarification, Soft 처럼 영어로 준다
    render(<ResultView result={full} />);

    for (const label of ["확인 질문", "부드러운 수락", "대안 제시", "보통", "부드럽게", "단호하게"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    for (const english of ["Clarification", "Soft Acceptance", "Counter-proposal", "Standard", "Soft", "Firm"]) {
      expect(screen.queryByText(english)).not.toBeInTheDocument();
    }
  });

  it("영어 값의 대소문자와 공백이 달라도 맞추고, 모르는 값은 그대로 둔다", () => {
    render(
      <ResultView
        result={{
          ...full,
          smartReplies: [
            { scenario: " soft acceptance ", content: "承知いたしました。", nuanceLevel: "FIRM" },
            { scenario: "Follow-up", content: "よろしくお願いいたします。", nuanceLevel: "Gentle" },
          ],
        }}
      />,
    );

    expect(screen.getByText("부드러운 수락")).toBeInTheDocument();
    expect(screen.getByText("단호하게")).toBeInTheDocument();
    expect(screen.getByText("Follow-up")).toBeInTheDocument();
    expect(screen.getByText("Gentle")).toBeInTheDocument();
  });

  it("모르는 리스크 등급이 와도 안전 쪽으로 그린다", () => {
    // 백엔드가 등급을 늘리면 여기서 undefined 를 읽다 죽을 수 있다
    expect(() =>
      render(<ResultView result={{ totalScore: 50, riskAnalysis: { riskLevel: "UNKNOWN" } }} />),
    ).not.toThrow();
  });

  describe("추천 답장 복사", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    /** jsdom 에는 클립보드가 없다. 쓰기 결과만 바꿔 끼운다. */
    function stubClipboard(writeText: () => Promise<void>) {
      vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: vi.fn(writeText) } });
    }

    it("복사를 누르면 답장 본문이 클립보드로 간다", async () => {
      // 답장은 그대로 붙여 넣으라고 만든 것이다. 손으로 옮겨 적으면 오타가 난다.
      stubClipboard(async () => {});
      render(<ResultView result={full} />);

      await userEvent.click(screen.getAllByRole("button", { name: "복사" })[0]);

      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(full.smartReplies?.[0]?.content);
      expect(await screen.findByRole("button", { name: "복사됨" })).toBeInTheDocument();
    });

    it("강조된 표현이 있어도 문장 전체를 그대로 복사한다", async () => {
      stubClipboard(async () => {});
      const content = "取り急ぎ本日中に改めてご連絡申し上げます。";
      render(
        <ResultView
          result={{ ...full, suggestions: [], smartReplies: [{ scenario: "Soft Acceptance", content, unsourced: ["本日中"] }] }}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "복사" }));

      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(content);
    });

    it("클립보드 권한이 없으면 직접 복사하라고 알린다", async () => {
      // 실패해도 본문은 보여야 하고, 복사된 줄 알고 붙여 넣지 않게 실패를 말해야 한다
      stubClipboard(async () => {
        throw new Error("NotAllowedError");
      });
      render(<ResultView result={full} />);

      await userEvent.click(screen.getAllByRole("button", { name: "복사" })[0]);

      await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalled());
      expect(screen.getAllByRole("button", { name: "복사" })[0]).toBeInTheDocument();
      expect(screen.getByText(String(full.smartReplies?.[0]?.content))).toBeInTheDocument();
      expect(await screen.findByText(/복사하지 못했습니다/)).toHaveAttribute("aria-live", "polite");
    });
  });

  describe("받은 메시지와 보낼 메시지", () => {
    const heading = (name: string) => screen.getByRole("heading", { name });
    const before = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    it("받은 메시지면 위험도와 本音을 먼저, 답장을 그 아래에 두고 점수와 개선 표현은 접어 둔다", () => {
      // 받은 글을 읽는 사람에게 필요한 것은 상대 뜻과 답장이다. 상대 글의 정중도 점수는 덜 급하다
      render(<ResultView result={full} direction="received" />);

      expect(before(heading("本音 / 建前"), heading("추천 답장"))).toBe(true);
      expect(screen.getByText(/권장 행동/)).toBeInTheDocument();
      expect(screen.getByText(full.riskAnalysis!.copingStrategy!)).toBeInTheDocument();

      const folded = screen.getByText("38 / 40").closest("details");
      expect(folded).not.toBeNull();
      expect(folded!.open).toBe(false);
      expect(heading("개선된 표현").closest("details")).toBe(folded);
      expect(before(heading("추천 답장"), folded!)).toBe(true);
    });

    it("보낼 메시지면 점수와 개선 표현을 먼저 두고, 本音은 상대에게 읽히는 모습으로 보이며, 답장은 뺀다", () => {
      // 내가 보낼 글에 '추천 답장'과 '대응 전략'은 맞지 않는다
      render(<ResultView result={full} direction="sent" />);

      expect(screen.getByText("38 / 40").closest("details")).toBeNull();
      expect(before(heading("개선된 표현"), heading("本音 / 建前"))).toBe(true);
      expect(screen.getByText(/상대에게 이렇게 읽힐 수 있어요/)).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "추천 답장" })).not.toBeInTheDocument();
      expect(screen.queryByText(/권장 행동/)).not.toBeInTheDocument();
      expect(screen.queryByText(full.riskAnalysis!.copingStrategy!)).not.toBeInTheDocument();
      expect(screen.getByText(full.riskAnalysis!.redFlags![0])).toBeInTheDocument();
    });

    it("어느 쪽인지 모르는 이력은 지금처럼 전부 펼쳐 보여 준다", () => {
      render(<ResultView result={full} />);

      expect(screen.getByText("38 / 40").closest("details")).toBeNull();
      expect(heading("추천 답장")).toBeInTheDocument();
      expect(screen.getByText(/本音 — 이렇게 읽힐 수 있어요/)).toBeInTheDocument();
    });
  });

  describe("판단이 애매할 때", () => {
    const split = (model: string, rules: string, riskLevel: string): NuanceResponse => ({
      ...full,
      riskAnalysis: { ...full.riskAnalysis, riskLevel, reading: { model, rules, uncertain: true } },
    });

    it("모델과 규칙이 갈리면 두 판정과 확인하라는 안내를 글로 보여 준다", () => {
      // 화면 등급은 더 위험한 쪽이라 등급만 보면 갈린 줄 모른다
      render(<ResultView result={split("DANGER", "SAFE", "DANGER")} />);

      const note = screen.getByRole("note");
      expect(note).toHaveTextContent("판단이 애매합니다");
      expect(note).toHaveTextContent("AI는 '위험', 규칙은 '안전'으로 읽어 더 조심스러운 '위험'을 보여 줍니다");
      expect(note).toHaveTextContent("本音");
    });

    it("규칙이 더 엄격하면, 아래 해석이 AI의 낮은 판정을 기준으로 쓴 것이라고 밝힌다", () => {
      // 本音과 대응 전략은 AI가 '안전'으로 읽고 쓴 그대로라 '주의' 옆에서 앞뒤가 안 맞을 수 있다
      render(<ResultView result={split("SAFE", "CAUTION", "CAUTION")} />);

      const note = screen.getByRole("note");
      expect(note).toHaveTextContent("AI는 '안전', 규칙은 '주의'로 읽어 더 조심스러운 '주의'를 보여 줍니다");
      expect(note).toHaveTextContent("아래 本音과 대응 전략은 AI의 '안전' 판정을 기준으로 쓴 것입니다");
      expect(note).not.toHaveTextContent("本音을 읽고");
    });

    it("모델이 더 엄격하면 그 해석을 읽으라고 한다", () => {
      render(<ResultView result={split("DANGER", "CAUTION", "DANGER")} />);

      expect(screen.getByRole("note")).toHaveTextContent("本音을 읽고");
      expect(screen.getByRole("note")).not.toHaveTextContent("기준으로 쓴 것입니다");
    });

    it("AI 등급을 읽지 못했으면 'AI는 안전' 이라고 하지 않고 규칙 판정을 보여 준다고 말한다", () => {
      // 백엔드는 모델이 지어낸 등급("HIGH" 등)을 UNKNOWN 으로 남긴다
      render(<ResultView result={split("UNKNOWN", "CAUTION", "CAUTION")} />);

      const note = screen.getByRole("note");
      expect(note).toHaveTextContent("AI의 위험도 판정을 읽지 못해 규칙 판정 '주의'를 보여 줍니다");
      expect(note).not.toHaveTextContent("AI는");
    });

    it("두 판정이 같거나, 기록이 없는 옛 이력이면 아무것도 붙이지 않는다", () => {
      const agreed = { ...full, riskAnalysis: { ...full.riskAnalysis, reading: { model: "CAUTION", rules: "CAUTION", uncertain: false } } };
      const { unmount } = render(<ResultView result={agreed} />);
      expect(screen.queryByText(/판단이 애매합니다/)).not.toBeInTheDocument();
      unmount();

      const legacy = { ...full, riskAnalysis: { ...full.riskAnalysis, reading: undefined } };
      render(<ResultView result={legacy} />);
      expect(screen.queryByText(/판단이 애매합니다/)).not.toBeInTheDocument();
    });

    it("모르는 등급 값은 받은 그대로 적는다", () => {
      render(<ResultView result={split("HIGH", "SAFE", "SAFE")} />);

      expect(screen.getByRole("note")).toHaveTextContent("AI는 'HIGH', 규칙은 '안전'으로");
    });
  });

  it.each([
    ["안전", "으로", "으로"],
    ["주의", "으로", "로"],
    ["서울", "으로", "로"],
    ["위험", "을", "을"],
    ["주의", "을", "를"],
    ["HIGH", "으로", "(으)로"],
    ["", "을", "을(를)"],
  ] as const)("「%s」 뒤의 %s 는 「%s」", (word, particle, expected) => {
    expect(particleAfter(word, particle)).toBe(expected);
  });

  describe("원문에 없는 날짜·기한", () => {
    const reply = {
      scenario: "Soft Acceptance",
      content: "資料を受領いたしました。取り急ぎ本日中に改めてご連絡申し上げます。",
      nuanceLevel: "Soft",
      unsourced: ["本日中"],
    };

    it("답장 속 표현을 강조하고, 확인하라는 안내를 글로도 붙인다", () => {
      // 강조만으로는 화면 낭독기에 전해지지 않는다
      render(<ResultView result={{ ...full, suggestions: [], smartReplies: [reply] }} />);

      const mark = screen.getByText("本日中", { selector: "mark" });
      expect(mark.closest("p")).toHaveTextContent(reply.content);
      expect(screen.getByText(/원문에 없는 날짜·기한이 있습니다/)).toHaveTextContent("本日中");
      expect(screen.getByText(/원문에 없는 날짜·기한이 있습니다/)).toHaveTextContent("보내기 전에 확인하세요");
    });

    it("개선 표현에도 같은 표시를 붙인다", () => {
      render(
        <ResultView
          result={{
            ...full,
            smartReplies: [],
            suggestions: [{ text: "来週中を目処にご連絡いたします。", level: "standard", unsourced: ["来週中"] }],
          }}
        />,
      );

      const section = within(screen.getByRole("heading", { name: "개선된 표현" }).closest("section")!);
      expect(section.getByText("来週中", { selector: "mark" })).toBeInTheDocument();
      expect(section.getByText(/원문에 없는 날짜·기한이 있습니다/)).toBeInTheDocument();
    });

    it("여러 표현을 모두 강조하고, 겹치면 긴 쪽을 쓴다", () => {
      render(
        <ResultView
          result={{
            ...full,
            suggestions: [],
            smartReplies: [
              { ...reply, content: "来週月曜日の15時に伺います。来週中にお送りします。", unsourced: ["来週", "来週月曜日", "15時"] },
            ],
          }}
        />,
      );

      const marks = screen.getAllByText(/./, { selector: "mark" }).map((m) => m.textContent);
      expect(marks).toEqual(["来週月曜日", "15時", "来週"]);
    });

    it("표시가 없거나 빈 목록이면 문장만 그대로 보여 준다", () => {
      // 이 필드가 생기기 전에 저장된 이력에는 unsourced 가 없다
      const legacy = { scenario: reply.scenario, content: reply.content, nuanceLevel: reply.nuanceLevel };
      render(
        <ResultView
          result={{
            ...full,
            suggestions: [{ text: "承知いたしました。", level: "standard" }],
            smartReplies: [legacy, { ...reply, content: "承知いたしました。", unsourced: [] }],
          }}
        />,
      );

      expect(screen.getByText(legacy.content)).toBeInTheDocument();
      expect(document.querySelector("mark")).toBeNull();
      expect(screen.queryByText(/원문에 없는 날짜·기한/)).not.toBeInTheDocument();
    });
  });

  describe("점수가 나온 과정", () => {
    const adjusted = {
      ...full,
      scoreAdjustments: [
        { metric: "etiquette", before: "25", after: "15", reason: "쿠션어가 쓰이지 않아 감점했습니다." },
        { metric: "riskLevel", before: "SAFE", after: "DANGER", reason: "거절 신호를 찾았습니다: '어렵다(難しい)' 시그널 감지" },
      ],
    };

    it("규칙이 고친 내역을 항목·전후·이유와 함께 보여 준다", async () => {
      // 모델 점수인지 규칙 감점인지 보여야 한다
      render(<ResultView result={adjusted} />);

      await userEvent.click(screen.getByText(/이 점수가 나온 과정/));

      expect(screen.getByText("에티켓")).toBeInTheDocument();
      expect(screen.getByText("25 → 15")).toBeInTheDocument();
      expect(screen.getByText(/쿠션어가 쓰이지 않아/)).toBeInTheDocument();
      expect(screen.getByText("SAFE → DANGER")).toBeInTheDocument();
    });

    it("몇 건이 조정됐는지 펼치기 전에 알려 준다", () => {
      render(<ResultView result={adjusted} />);

      expect(screen.getByText(/2건 조정됨/)).toBeInTheDocument();
    });

    it("규칙이 손대지 않았으면 이 영역을 아예 보여 주지 않는다", () => {
      // 조정이 없는데 "조정 0건" 을 띄우면 읽을 것도 없는 접힘만 늘어난다
      render(<ResultView result={{ ...full, scoreAdjustments: [] }} />);

      expect(screen.queryByText(/이 점수가 나온 과정/)).not.toBeInTheDocument();
    });

    it("규칙이 보는 범위가 한정적이라는 것을 함께 밝힌다", async () => {
      render(<ResultView result={adjusted} />);

      await userEvent.click(screen.getByText(/이 점수가 나온 과정/));

      expect(screen.getByText(/완전하지 않습니다/)).toBeInTheDocument();
    });

    // 위험도가 실제보다 엄격하게 나올 수 있다는 것을 알려야 한다
    it("위험도가 엄격한 쪽으로 기운다는 것을 밝힌다", async () => {
      render(<ResultView result={adjusted} />);

      await userEvent.click(screen.getByText(/이 점수가 나온 과정/));

      expect(screen.getByText(/거절을 놓치지 않는 쪽으로 판단/)).toBeInTheDocument();
    });
  });
});
