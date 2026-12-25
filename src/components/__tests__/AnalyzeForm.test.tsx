import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AnalyzeForm from "@/components/AnalyzeForm";
import { ANALYZE_TEXT_MAX } from "@/lib/limits";
import { pickDemoAnalysis } from "@/lib/demo-data";

/** 분석 화면. 오래 걸리는 요청 중 화면과 실패 시 문구를 본다. */
describe("AnalyzeForm", () => {
  const result = pickDemoAnalysis("検討させていただきます");

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function respondWith(body: unknown, ok = true, status = 200) {
    vi.mocked(fetch).mockResolvedValue({
      ok,
      status,
      json: async () => body,
    } as Response);
  }

  it("빈 입력으로 누르면 요청하지 않고, 이유를 말하고 입력란으로 보낸다", async () => {
    render(<AnalyzeForm />);
    const input = screen.getByLabelText("분석할 일본어 문장");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(screen.getByRole("alert")).toHaveTextContent("분석할 문장을 입력해 주세요.");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/분석할 문장을 입력해 주세요/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("입력을 시작하거나 예시를 고르면 안내가 사라진다", async () => {
    render(<AnalyzeForm />);
    const submit = screen.getByRole("button", { name: "분석하기" });

    await userEvent.click(submit);
    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("분석할 일본어 문장"));
    await userEvent.click(submit);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /ご提案の件/ }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("분석하는 동안에는 다시 누를 수 없다", async () => {
    // 한 번 더 눌리면 쿼터가 두 번 나간다
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
    render(<AnalyzeForm />);
    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");

    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(screen.getByRole("button", { name: "분석 중…" })).toBeDisabled();
  });

  it("공백만 입력해도 분석할 수 없다", async () => {
    // 공백만 보내면 백엔드가 400 을 주지만, 왕복할 이유가 없다
    render(<AnalyzeForm />);
    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(screen.getByRole("alert")).toHaveTextContent("분석할 문장을 입력해 주세요.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("예시 버튼을 누르면 입력란이 채워진다", async () => {
    render(<AnalyzeForm />);

    await userEvent.click(screen.getByRole("button", { name: /ご提案の件/ }));

    expect(screen.getByLabelText("분석할 일본어 문장")).toHaveValue(
      "ご提案の件、社内で検討させていただきます。",
    );
  });

  it("관계를 고른 대로 함께 보낸다", async () => {
    // 관계가 리스크 가중치를 바꾼다. 안 보내면 늘 사내 기준으로 판정된다.
    respondWith(result);
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByText("면접"));
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string);
    expect(body.relationshipType).toBe("INTERVIEW");
    expect(body.text).toBe("検討します");
  });

  it("기본은 받은 메시지이고, 고른 쪽을 함께 보낸다", async () => {
    // 분석은 어느 쪽이든 같다. 이력에 남아서 나중에 같은 배치로 보여 준다
    respondWith(result);
    render(<AnalyzeForm />);

    expect(screen.getByRole("radio", { name: /받은 메시지/ })).toBeChecked();
    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));
    await userEvent.click(screen.getByText("내가 보낼 메시지"));
    expect(screen.getByRole("radio", { name: /내가 보낼 메시지/ })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const bodies = vi.mocked(fetch).mock.calls.map((call) => JSON.parse(call[1]!.body as string));
    expect(bodies.map((body) => body.direction)).toEqual(["RECEIVED", "SENT"]);
    expect(Object.keys(bodies[0]).sort()).toEqual(["direction", "relationshipType", "text"]);
  });

  it("결과가 나온 뒤 바꾸면 다시 분석하지 않고 배치만 바꾼다", async () => {
    respondWith(result);
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));
    expect(await screen.findByRole("heading", { name: "추천 답장" })).toBeInTheDocument();

    await userEvent.click(screen.getByText("내가 보낼 메시지"));

    expect(screen.queryByRole("heading", { name: "추천 답장" })).not.toBeInTheDocument();
    expect(screen.getByText(/상대에게 이렇게 읽힐 수 있어요/)).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("결과가 오면 점수를 보여 준다", async () => {
    respondWith(result);
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(await screen.findByText("76")).toBeInTheDocument();
  });

  it("결과가 오면 화면낭독기에 끝났다고 알린다", async () => {
    // 결과는 20~30초 뒤에 화면 아래쪽에 생겨서, 화면을 보지 않는 사람은 끝난 줄 모른다
    respondWith(result);
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(await screen.findByText(/^분석이 끝났습니다\. 표현의 정중함 76점, 리스크/)).toHaveAttribute("aria-live", "polite");
  });

  it("입력한 글이 저장되고 Gemini로 전송된다고 입력란 가까이에 알린다", () => {
    render(<AnalyzeForm />);

    expect(screen.getByText(/입력한 글은 분석 이력에 저장되고, 분석을 위해 Google Gemini로 전송됩니다/)).toBeInTheDocument();
  });

  it("예시 모드에서는 아무것도 보내지 않으므로 그 안내를 띄우지 않는다", () => {
    render(<AnalyzeForm demo />);

    expect(screen.queryByText(/Google Gemini로 전송됩니다/)).not.toBeInTheDocument();
  });

  it("백엔드가 준 오류 문구를 그대로 읽힌다", async () => {
    // 일반 문구로 덮으면 "왜 안 되는지" 를 알려 주는 400·429 가 쓸모없어진다
    respondWith({ error: "AI API 호출 한도를 초과했습니다. 잠시 후 다시 시도하세요." }, false, 429);
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("한도를 초과했습니다");
  });

  it("오류 본문이 비어 있어도 무언가는 말한다", async () => {
    respondWith({}, false, 500);
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("분석에 실패했습니다");
  });

  it("JSON 이 아닌 오류 페이지가 와도 네트워크 오류라고 하지 않는다", async () => {
    // 호스팅 플랫폼이 시간 초과로 자르면 HTML 이 온다. 응답은 온 것이므로 연결 문제가 아니다.
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 504,
      json: async () => {
        throw new SyntaxError("Unexpected token '<'");
      },
    } as unknown as Response);
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("분석에 실패했습니다");
    expect(alert).toHaveTextContent("504");
    expect(alert).not.toHaveTextContent("네트워크");
  });

  it("네트워크가 끊겨도 화면이 멈추지 않는다", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("offline"));
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("네트워크 오류");
    // 버튼이 "분석 중…" 에 멈춰 있으면 다시 시도할 수 없다
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "분석하기" })).toBeInTheDocument(),
    );
  });

  it("실패한 뒤 다시 시도하면 앞선 오류가 사라진다", async () => {
    respondWith({ error: "일시적인 문제" }, false, 502);
    render(<AnalyzeForm />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    respondWith(result);
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("예시 모드에서는 결과에 샘플 표시가 붙는다", async () => {
    respondWith(result);
    render(<AnalyzeForm demo />);

    await userEvent.type(screen.getByLabelText("분석할 일본어 문장"), "検討します");
    await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

    expect(await screen.findByText("샘플")).toBeInTheDocument();
  });

  describe("길이 한도", () => {
    // 2,000 자를 한 글자씩 치면 느리다. 붙여넣기처럼 한 번에 넣는다.
    function paste(value: string) {
      fireEvent.change(screen.getByLabelText("분석할 일본어 문장"), { target: { value } });
    }

    it("몇 자를 썼는지 보여 준다", () => {
      render(<AnalyzeForm />);

      paste("検討します");

      expect(screen.getByText(`5 / ${ANALYZE_TEXT_MAX.toLocaleString()}`)).toBeInTheDocument();
    });

    it("한도까지는 분석할 수 있다", async () => {
      respondWith(result);
      render(<AnalyzeForm />);

      paste("あ".repeat(ANALYZE_TEXT_MAX));
      await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("넘으면 요청을 보내지 않고 얼마나 줄여야 하는지 말한다", async () => {
      // 25초를 기다린 뒤에 거절당하지 않게 화면에서 먼저 막는다
      render(<AnalyzeForm />);

      paste("あ".repeat(ANALYZE_TEXT_MAX + 3));
      await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

      expect(screen.getByLabelText("분석할 일본어 문장")).toHaveFocus();
      expect(screen.getByText(/3자를 줄여 주세요/)).toBeInTheDocument();
      expect(screen.getByLabelText("분석할 일본어 문장")).toHaveAttribute("aria-invalid", "true");
      expect(fetch).not.toHaveBeenCalled();
    });

    it("붙여넣은 글을 잘라내지 않는다", () => {
      // maxLength 를 쓰면 브라우저가 뒷부분을 잘라 버린다
      render(<AnalyzeForm />);
      const long = "あ".repeat(ANALYZE_TEXT_MAX + 100);

      paste(long);

      expect(screen.getByLabelText("분석할 일본어 문장")).toHaveValue(long);
    });

    it("앞뒤 공백은 세지 않는다", async () => {
      // 백엔드가 세는 것은 공백을 걷어낸 문장이다
      respondWith(result);
      render(<AnalyzeForm />);

      paste(`  ${"あ".repeat(ANALYZE_TEXT_MAX)}  `);
      await userEvent.click(screen.getByRole("button", { name: "분석하기" }));

      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });
});
