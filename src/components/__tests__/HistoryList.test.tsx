import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import HistoryList from "@/components/HistoryList";
import { DEMO_HISTORY, DEMO_HISTORY_SUMMARIES } from "@/lib/demo-data";

/** 이력 화면. 목록에는 분석 결과가 없고, 행을 펼칠 때 따로 가져온다. */
describe("HistoryList", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** 경로에 따라 목록·상세·삭제를 나눠 응답한다. */
  function routeFetch(overrides: { list?: unknown; detail?: unknown; deleteOk?: boolean } = {}) {
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "DELETE") {
        return { ok: overrides.deleteOk ?? true, status: 204, json: async () => ({}) } as Response;
      }
      if (/\/api\/history\/\d+/.test(url)) {
        return {
          ok: true,
          status: 200,
          json: async () => overrides.detail ?? DEMO_HISTORY[0],
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () =>
          overrides.list ?? {
            content: DEMO_HISTORY_SUMMARIES,
            page: 0,
            size: 20,
            totalElements: DEMO_HISTORY_SUMMARIES.length,
            totalPages: 1,
            hasNext: false,
          },
      } as Response;
    });
  }

  it("목록을 최신순으로 보여 준다", async () => {
    routeFetch();
    render(<HistoryList />);

    expect(await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!)).toBeInTheDocument();
    expect(screen.getByText(/전체 3건 중 3건 표시/)).toBeInTheDocument();
  });

  it("이력이 없으면 분석하러 가라고 안내한다", async () => {
    routeFetch({ list: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false } });
    render(<HistoryList />);

    expect(await screen.findByText(/아직 분석 이력이 없습니다/)).toBeInTheDocument();
  });

  it("펼치기 전에는 상세를 부르지 않는다", async () => {
    // 대부분의 행은 펼쳐지지 않는다. 미리 받으면 목록을 나눈 의미가 없다.
    routeFetch();
    render(<HistoryList />);
    await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!);

    const detailCalls = vi.mocked(fetch).mock.calls.filter((call) =>
      /\/api\/history\/\d+/.test(String(call[0])),
    );
    expect(detailCalls).toHaveLength(0);
  });

  it("행을 펼치면 그 행의 분석 결과를 가져와 보여 준다", async () => {
    routeFetch();
    render(<HistoryList />);

    await userEvent.click(await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!));

    // 저장된 JSON 안의 값이 화면에 나와야 한다
    expect(await screen.findByText("76")).toBeInTheDocument();
  });

  describe("분석할 때 고른 방향대로 보여 준다", () => {
    const detailOf = (direction?: "RECEIVED" | "SENT") => ({ ...DEMO_HISTORY[0], direction });

    async function openFirstRow() {
      render(<HistoryList />);
      await userEvent.click(await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!));
      await screen.findByText("76");
    }

    it("보낼 메시지였으면 답장을 빼고 점수를 펼쳐 둔다", async () => {
      routeFetch({ detail: detailOf("SENT") });
      await openFirstRow();

      expect(screen.queryByRole("heading", { name: "추천 답장" })).not.toBeInTheDocument();
      expect(screen.getByText(/상대에게 이렇게 읽힐 수 있어요/)).toBeInTheDocument();
    });

    it("받은 메시지였으면 점수와 개선 표현을 접어 둔다", async () => {
      routeFetch({ detail: detailOf("RECEIVED") });
      await openFirstRow();

      expect(screen.getByRole("heading", { name: "추천 답장" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "개선된 표현" }).closest("details")).not.toBeNull();
    });

    it("방향이 없는 옛 이력은 전부 펼쳐 보여 준다", async () => {
      routeFetch({ detail: detailOf(undefined) });
      await openFirstRow();

      expect(screen.getByRole("heading", { name: "추천 답장" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "개선된 표현" }).closest("details")).toBeNull();
    });
  });

  it("접었다 다시 펴도 상세를 다시 부르지 않는다", async () => {
    routeFetch();
    render(<HistoryList />);
    const row = await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!);

    await userEvent.click(row);
    await screen.findByText("76");
    await userEvent.click(row);
    await userEvent.click(row);

    const detailCalls = vi.mocked(fetch).mock.calls.filter((call) =>
      /\/api\/history\/\d+/.test(String(call[0])),
    );
    expect(detailCalls).toHaveLength(1);
  });

  it("상세를 못 읽으면 그렇다고 말한다", async () => {
    // 조용히 빈칸을 보여 주면 분석 결과가 없는 것처럼 보인다
    routeFetch({ detail: { fullAnalysisJson: "이건 JSON 이 아니다" } });
    render(<HistoryList />);

    await userEvent.click(await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!));

    expect(await screen.findByText(/읽을 수 없습니다/)).toBeInTheDocument();
  });

  it("삭제는 한 번 더 눌러야 한다", async () => {
    // 첫 클릭에 지워지면 실수로 이력을 날린다
    routeFetch();
    render(<HistoryList />);
    await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!);

    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);

    expect(screen.getByRole("button", { name: "삭제 확인" })).toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.filter((c) => c[1]?.method === "DELETE")).toHaveLength(0);
  });

  it("확인하면 목록에서 사라지고 건수도 줄어든다", async () => {
    routeFetch();
    render(<HistoryList />);
    const target = DEMO_HISTORY_SUMMARIES[0].userInput!;
    await screen.findByText(target);

    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "삭제 확인" }));

    await waitFor(() => expect(screen.queryByText(target)).not.toBeInTheDocument());
    expect(screen.getByText(/전체 2건 중 2건 표시/)).toBeInTheDocument();
  });

  it("삭제가 실패하면 목록을 그대로 두고 알린다", async () => {
    // 낙관적으로 지워 버리면 실패했는데 사라진 것처럼 보인다
    routeFetch({ deleteOk: false });
    render(<HistoryList />);
    const target = DEMO_HISTORY_SUMMARIES[0].userInput!;
    await screen.findByText(target);

    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "삭제 확인" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(target)).toBeInTheDocument();
  });

  it("삭제 확인을 취소하면 아무것도 지우지 않는다", async () => {
    routeFetch();
    render(<HistoryList />);
    await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!);

    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "취소" }));

    expect(vi.mocked(fetch).mock.calls.some((call) => call[1]?.method === "DELETE")).toBe(false);
    expect(screen.getByText(DEMO_HISTORY_SUMMARIES[0].userInput!)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "삭제" })[0]).toBeInTheDocument();
  });

  it("삭제 중 연결이 끊기면 목록을 그대로 두고 알린다", async () => {
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (init?.method === "DELETE") throw new TypeError("fetch failed");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          content: DEMO_HISTORY_SUMMARIES,
          page: 0,
          size: 20,
          totalElements: DEMO_HISTORY_SUMMARIES.length,
          totalPages: 1,
          hasNext: false,
        }),
      } as Response;
    });
    render(<HistoryList />);
    await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!);

    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "삭제 확인" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("네트워크 오류");
    // 지워진 것처럼 보이면 사용자는 지워진 줄 안다
    expect(screen.getByText(DEMO_HISTORY_SUMMARIES[0].userInput!)).toBeInTheDocument();
  });

  it("상세를 가져오다 연결이 끊겨도 행은 펼쳐진 채로 알린다", async () => {
    vi.mocked(fetch).mockImplementation(async (input) => {
      if (/\/api\/history\/\d+/.test(String(input))) throw new TypeError("fetch failed");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          content: DEMO_HISTORY_SUMMARIES,
          page: 0,
          size: 20,
          totalElements: DEMO_HISTORY_SUMMARIES.length,
          totalPages: 1,
          hasNext: false,
        }),
      } as Response;
    });
    render(<HistoryList />);

    await userEvent.click(await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!));

    // 상세 파싱 실패와 같은 안내를 보여 준다
    expect(await screen.findByText(/읽을 수 없습니다/)).toBeInTheDocument();
  });

  it("다음 페이지가 있을 때만 더 보기를 보여 준다", async () => {
    routeFetch();
    const { unmount } = render(<HistoryList />);
    await screen.findByText(DEMO_HISTORY_SUMMARIES[0].userInput!);
    expect(screen.queryByRole("button", { name: "더 보기" })).not.toBeInTheDocument();
    unmount();

    routeFetch({
      list: {
        content: [DEMO_HISTORY_SUMMARIES[0]],
        page: 0,
        size: 1,
        totalElements: 3,
        totalPages: 3,
        hasNext: true,
      },
    });
    render(<HistoryList />);

    expect(await screen.findByRole("button", { name: "더 보기" })).toBeInTheDocument();
  });

  it("한 건을 지운 뒤 더 보기를 눌러도 건너뛰는 행이 없다", async () => {
    // 페이지 번호로 받으면 3 을 지운 뒤 1 이 건너뛰어진다. 마지막 id 다음부터 받으면 괜찮다.
    const [newest, middle, oldest] = DEMO_HISTORY_SUMMARIES;
    const requested: string[] = [];
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const url = String(input);
      requested.push(url);
      if (init?.method === "DELETE") {
        return { ok: true, status: 204, json: async () => ({}) } as Response;
      }
      const before = new URL(url, "http://localhost").searchParams.get("before");
      const content = before === null ? [newest, middle] : [oldest];
      return {
        ok: true,
        status: 200,
        json: async () => ({ content, page: 0, size: 2, totalElements: before === null ? 3 : 1, totalPages: 2, hasNext: before === null }),
      } as Response;
    });
    render(<HistoryList />);
    await screen.findByText(newest.userInput!);

    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "삭제 확인" }));
    await waitFor(() => expect(screen.queryByText(newest.userInput!)).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "더 보기" }));

    expect(await screen.findByText(oldest.userInput!)).toBeInTheDocument();
    expect(requested.at(-1)).toContain(`before=${middle.id}`);
    expect(requested.at(-1)).not.toContain("page=");
    // 전체 건수 = 첫 페이지의 3 - 삭제 1. 커서 뒤 응답의 남은 건수로 덮지 않는다.
    expect(screen.getByText(/전체 2건 중 2건 표시/)).toBeInTheDocument();
  });

  it("이미 보이는 행이 다음 응답에 다시 와도 한 번만 보여 준다", async () => {
    const [newest, middle, oldest] = DEMO_HISTORY_SUMMARIES;
    vi.mocked(fetch).mockImplementation(async (input) => {
      const before = new URL(String(input), "http://localhost").searchParams.get("before");
      const content = before === null ? [newest, middle] : [middle, oldest];
      return {
        ok: true,
        status: 200,
        json: async () => ({ content, page: 0, size: 2, totalElements: 3, totalPages: 2, hasNext: before === null }),
      } as Response;
    });
    render(<HistoryList />);
    await screen.findByText(newest.userInput!);

    await userEvent.click(screen.getByRole("button", { name: "더 보기" }));

    await screen.findByText(oldest.userInput!);
    expect(screen.getAllByText(middle.userInput!)).toHaveLength(1);
  });
});
