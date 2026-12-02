import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PhraseDictionary from "@/components/PhraseDictionary";
import { DEMO_PHRASES } from "@/lib/demo-data";

/**
 * Next 라우터 대신 주소창을 그대로 읽는다. Next 처럼 pushState 와 뒤로 가기를 따라간다.
 * 실제 라우터와의 연결은 e2e 가 본다.
 */
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (notify: () => void) => {
    window.addEventListener("popstate", notify);
    return () => window.removeEventListener("popstate", notify);
  };
  return {
    useSearchParams: () =>
      new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  };
});

/** 사전 화면. 필터는 서버에 다시 요청한다. */
describe("PhraseDictionary", () => {
  const pushState = window.history.pushState.bind(window.history);

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    window.history.replaceState(null, "", "/phrases");
    vi.spyOn(window.history, "pushState").mockImplementation((...args) => {
      pushState(...args);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function pageOf(rows: typeof DEMO_PHRASES, hasNext = false) {
    return {
      content: rows,
      page: 0,
      size: 20,
      totalElements: rows.length,
      totalPages: 1,
      hasNext,
    };
  }

  /** situation 쿼리에 따라 걸러서 응답한다 (백엔드와 같은 방식) */
  function routeFetch(options: { writeOk?: boolean; writeError?: string } = {}) {
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const url = new URL(String(input), "http://localhost");

      if (init?.method && init.method !== "GET") {
        return {
          ok: options.writeOk ?? true,
          status: options.writeOk === false ? 409 : 200,
          json: async () => (options.writeError ? { error: options.writeError } : DEMO_PHRASES[0]),
        } as Response;
      }

      const situation = url.searchParams.get("situation");
      const rows = situation
        ? DEMO_PHRASES.filter((phrase) => phrase.situation === situation)
        : DEMO_PHRASES;
      return { ok: true, status: 200, json: async () => pageOf(rows) } as Response;
    });
  }

  it("표현과 뜻을 보여 준다", async () => {
    routeFetch();
    render(<PhraseDictionary />);

    expect(await screen.findByText("承知いたしました")).toBeInTheDocument();
    expect(screen.getByText(/전체 7건 중 7건 표시/)).toBeInTheDocument();
  });

  it("상황을 고르면 서버에 다시 묻는다", async () => {
    // 받아 온 것만 화면에서 거르면, 다음 페이지에 있는 표현이 통째로 빠진다
    routeFetch();
    render(<PhraseDictionary />);
    await screen.findByText("承知いたしました");

    await userEvent.click(screen.getByRole("button", { name: "쿠션어" }));

    await waitFor(() =>
      expect(
        vi.mocked(fetch).mock.calls.some((call) => String(call[0]).includes("situation=CUSHION")),
      ).toBe(true),
    );
    expect(await screen.findByText("恐縮でございますが")).toBeInTheDocument();
  });

  it("필터를 건 상태의 건수를 보여 준다", async () => {
    routeFetch();
    render(<PhraseDictionary />);
    await screen.findByText("承知いたしました");

    await userEvent.click(screen.getByRole("button", { name: "쿠션어" }));

    expect(await screen.findByText(/쿠션어 1건 중 1건 표시/)).toBeInTheDocument();
  });

  describe("주소에 남는 필터", () => {
    it("상황을 고르면 주소에 남고, 전체로 돌리면 지워진다", async () => {
      routeFetch();
      render(<PhraseDictionary />);
      await screen.findByText("承知いたしました");

      await userEvent.click(screen.getByRole("button", { name: "쿠션어" }));
      expect(window.location.search).toBe("?situation=CUSHION");

      await userEvent.click(screen.getByRole("button", { name: "전체" }));
      expect(window.location.search).toBe("");
    });

    it("주소에 적힌 필터로 열리고, 전체 목록은 요청하지 않는다", async () => {
      // 새로고침하거나 공유받은 링크로 들어온 경우
      window.history.replaceState(null, "", "/phrases?situation=CUSHION");
      routeFetch();
      render(<PhraseDictionary />);

      expect(await screen.findByText(/쿠션어 1건 중 1건 표시/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "쿠션어" })).toHaveAttribute("aria-pressed", "true");
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("모르는 값이면 전체를 보여 준다", async () => {
      // 그대로 백엔드에 보내면 400 이 와서 빈 화면이 된다
      window.history.replaceState(null, "", "/phrases?situation=abc");
      routeFetch();
      render(<PhraseDictionary />);

      expect(await screen.findByText(/전체 7건 중 7건 표시/)).toBeInTheDocument();
      expect(String(vi.mocked(fetch).mock.calls[0][0])).not.toContain("situation");
    });

    it("주소가 되돌아가면 목록도 되돌아간다", async () => {
      window.history.replaceState(null, "", "/phrases?situation=CUSHION");
      routeFetch();
      render(<PhraseDictionary />);
      await screen.findByText(/쿠션어 1건 중 1건 표시/);

      act(() => {
        window.history.replaceState(null, "", "/phrases");
        window.dispatchEvent(new PopStateEvent("popstate"));
      });

      expect(await screen.findByText(/전체 7건 중 7건 표시/)).toBeInTheDocument();
    });

    it("같은 필터를 다시 눌러도 방문 기록을 쌓지 않는다", async () => {
      routeFetch();
      render(<PhraseDictionary />);
      await screen.findByText("承知いたしました");

      await userEvent.click(screen.getByRole("button", { name: "쿠션어" }));
      await userEvent.click(screen.getByRole("button", { name: "쿠션어" }));

      expect(window.history.pushState).toHaveBeenCalledTimes(1);
    });
  });

  it("한 필터에서 난 오류는 다른 필터를 불러오면 사라진다", async () => {
    vi.mocked(fetch).mockImplementation(async (input) => {
      if (String(input).includes("situation=CUSHION")) {
        return { ok: false, status: 503, json: async () => ({ error: "백엔드에 연결할 수 없습니다." }) } as Response;
      }
      return { ok: true, status: 200, json: async () => pageOf(DEMO_PHRASES) } as Response;
    });
    render(<PhraseDictionary />);
    await screen.findByText("承知いたしました");
    await userEvent.click(screen.getByRole("button", { name: "쿠션어" }));
    await screen.findByRole("alert");

    await userEvent.click(screen.getByRole("button", { name: "전체" }));

    await screen.findByText("承知いたしました");
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("필터를 빠르게 바꾸면 늦게 도착한 이전 필터의 답은 버린다", async () => {
    // 쿠션어 응답을 늦게 돌려줘도 화면은 마지막에 누른 메일이어야 한다
    let releaseCushion: () => void = () => {};
    vi.mocked(fetch).mockImplementation(async (input) => {
      const situation = new URL(String(input), "http://localhost").searchParams.get("situation");
      const rows = situation
        ? DEMO_PHRASES.filter((phrase) => phrase.situation === situation)
        : DEMO_PHRASES;
      if (situation === "CUSHION") {
        await new Promise<void>((resolve) => {
          releaseCushion = resolve;
        });
      }
      return { ok: true, status: 200, json: async () => pageOf(rows) } as Response;
    });
    render(<PhraseDictionary />);
    await screen.findByText("承知いたしました");

    await userEvent.click(screen.getByRole("button", { name: "쿠션어" }));
    await userEvent.click(screen.getByRole("button", { name: "메일" }));
    expect(await screen.findByText(/메일 1건 중 1건 표시/)).toBeInTheDocument();

    releaseCushion();

    await waitFor(() => expect(screen.queryByText("恐縮でございますが")).not.toBeInTheDocument());
    expect(screen.getByText("承知いたしました")).toBeInTheDocument();
    expect(screen.getByText(/메일 1건 중 1건 표시/)).toBeInTheDocument();
  });

  it("해당 상황에 표현이 없으면 그렇다고 말한다", async () => {
    routeFetch();
    render(<PhraseDictionary />);
    await screen.findByText("承知いたしました");

    await userEvent.click(screen.getByRole("button", { name: "면접" }));

    expect(await screen.findByText(/등록된 표현이 없습니다/)).toBeInTheDocument();
  });

  it("추가 폼은 버튼을 눌러야 열린다", async () => {
    routeFetch();
    render(<PhraseDictionary />);
    await screen.findByText("承知いたしました");

    expect(screen.queryByRole("button", { name: "저장" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "+ 표현 추가" }));

    expect(screen.getByRole("button", { name: "저장" })).toBeInTheDocument();
  });

  it("백엔드가 준 409 문구를 폼에 그대로 보여 준다", async () => {
    // "저장 실패" 로 덮으면 왜 안 됐는지(이미 있는 표현) 를 알 수 없다
    routeFetch({ writeOk: false, writeError: "이미 등록된 표현입니다: 承知いたしました" });
    render(<PhraseDictionary />);
    await screen.findByText("承知いたしました");

    await userEvent.click(screen.getByRole("button", { name: "+ 표현 추가" }));
    await userEvent.type(screen.getByLabelText(/표현/), "承知いたしました");
    await userEvent.type(screen.getByLabelText(/뜻/), "알겠습니다");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText(/이미 등록된 표현입니다/)).toBeInTheDocument();
  });

  it("저장에 실패하면 폼을 닫지 않는다", async () => {
    // 닫아 버리면 사용자가 입력한 내용이 사라진다
    routeFetch({ writeOk: false, writeError: "이미 등록된 표현입니다" });
    render(<PhraseDictionary />);
    await screen.findByText("承知いたしました");

    await userEvent.click(screen.getByRole("button", { name: "+ 표현 추가" }));
    await userEvent.type(screen.getByLabelText(/표현/), "テスト");
    await userEvent.type(screen.getByLabelText(/뜻/), "테스트");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));

    await screen.findByText(/이미 등록된 표현입니다/);
    expect(screen.getByRole("button", { name: "저장" })).toBeInTheDocument();
  });

  it("다음 페이지가 있을 때만 더 보기를 보여 준다", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ...pageOf([DEMO_PHRASES[0]]), totalElements: 7, hasNext: true }),
    } as Response);
    render(<PhraseDictionary />);

    expect(await screen.findByRole("button", { name: "더 보기" })).toBeInTheDocument();
  });

  it("더 보기를 누르면 다음 페이지를 이어 붙인다", async () => {
    // 이어 붙이지 않고 갈아 끼우면, 누를 때마다 앞의 표현들이 사라진다
    const requested: URLSearchParams[] = [];
    vi.mocked(fetch).mockImplementation(async (input) => {
      const params = new URL(String(input), "http://localhost").searchParams;
      requested.push(params);
      const first = !params.has("afterId");
      const rows = first ? [DEMO_PHRASES[0]] : [DEMO_PHRASES[1]];
      return {
        ok: true,
        status: 200,
        json: async () => ({ ...pageOf(rows), totalElements: first ? 2 : 1, hasNext: first }),
      } as Response;
    });
    render(<PhraseDictionary />);
    await screen.findByText(DEMO_PHRASES[0].phrase!);

    await userEvent.click(screen.getByRole("button", { name: "더 보기" }));

    expect(await screen.findByText(DEMO_PHRASES[1].phrase!)).toBeInTheDocument();
    // 페이지 번호가 아니라 마지막으로 받은 행의 (id, 정중도) 다음부터 묻는다
    expect(requested.at(-1)?.get("afterId")).toBe(String(DEMO_PHRASES[0].id));
    expect(requested.at(-1)?.get("afterLevel")).toBe(String(DEMO_PHRASES[0].politenessLevel));
    expect(requested.at(-1)?.has("page")).toBe(false);
    expect(screen.getByText(DEMO_PHRASES[0].phrase!)).toBeInTheDocument();
    expect(screen.getByText(/2건 중 2건 표시/)).toBeInTheDocument();
    // 마지막 페이지까지 왔으면 버튼은 사라진다
    expect(screen.queryByRole("button", { name: "더 보기" })).not.toBeInTheDocument();
  });

  it("수정은 그 표현의 id 로 PUT 을 보낸다", async () => {
    routeFetch();
    render(<PhraseDictionary />);
    await screen.findByText(DEMO_PHRASES[0].phrase!);

    await userEvent.click(screen.getAllByRole("button", { name: "수정" })[0]);
    // 수정 폼은 기존 값을 채우고 열린다
    expect(screen.getByLabelText(/표현/)).toHaveValue(DEMO_PHRASES[0].phrase!);
    await userEvent.clear(screen.getByLabelText(/뜻/));
    await userEvent.type(screen.getByLabelText(/뜻/), "고친 뜻");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      const put = vi.mocked(fetch).mock.calls.find((call) => call[1]?.method === "PUT");
      expect(put?.[0]).toBe(`/api/phrases/${DEMO_PHRASES[0].id!}`);
      expect(JSON.parse(String(put?.[1]?.body)).meaning).toBe("고친 뜻");
    });
  });

  it("삭제는 확인을 한 번 더 받고, 지운 뒤 목록을 다시 받는다", async () => {
    // 한 번 눌러 지워지면 잘못 누른 것을 되돌릴 방법이 없다
    routeFetch();
    render(<PhraseDictionary />);
    await screen.findByText(DEMO_PHRASES[0].phrase!);
    const before = vi.mocked(fetch).mock.calls.length;

    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    expect(vi.mocked(fetch).mock.calls.some((call) => call[1]?.method === "DELETE")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "삭제 확인" }));

    await waitFor(() => {
      const del = vi.mocked(fetch).mock.calls.find((call) => call[1]?.method === "DELETE");
      expect(del?.[0]).toBe(`/api/phrases/${DEMO_PHRASES[0].id!}`);
    });
    // 정렬은 백엔드가 한다. 화면에서 지우는 대신 다시 받아야 순서가 맞는다.
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThan(before + 1));
  });

  it("삭제에 실패하면 이유를 보여 주고 표현은 남는다", async () => {
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (init?.method === "DELETE") {
        return {
          ok: false,
          status: 403,
          json: async () => ({ error: "예시를 보여 주는 중이라 변경할 수 없습니다." }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => pageOf(DEMO_PHRASES) } as Response;
    });
    render(<PhraseDictionary />);
    await screen.findByText(DEMO_PHRASES[0].phrase!);

    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "삭제 확인" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("변경할 수 없습니다");
    expect(screen.getByText(DEMO_PHRASES[0].phrase!)).toBeInTheDocument();
    // 다시 시도할 수 있어야 한다
    expect(screen.getAllByRole("button", { name: "삭제" })[0]).toBeInTheDocument();
  });

  it("필터에 걸리지 않는 표현을 저장하면 전체 목록으로 돌아간다", async () => {
    // 저장은 됐는데 화면에 안 보이면 사용자는 실패한 줄 안다
    routeFetch();
    render(<PhraseDictionary />);
    await screen.findByText(DEMO_PHRASES[0].phrase!);
    await userEvent.click(screen.getByRole("button", { name: "쿠션어" }));
    await screen.findByText("恐縮でございますが");

    await userEvent.click(screen.getByRole("button", { name: "+ 표현 추가" }));
    await userEvent.type(screen.getByLabelText(/표현/), "ご査収ください");
    await userEvent.type(screen.getByLabelText(/뜻/), "확인해 주십시오");
    // /상황/ 은 필터 그룹의 "상황별 필터" 까지 잡는다
    await userEvent.selectOptions(screen.getByLabelText("상황"), "EMAIL");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "전체" })).toHaveAttribute("aria-pressed", "true"),
    );
  });

  it("저장이 네트워크에서 끊기면 폼에 그렇게 알린다", async () => {
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (init?.method && init.method !== "GET") throw new TypeError("fetch failed");
      return { ok: true, status: 200, json: async () => pageOf(DEMO_PHRASES) } as Response;
    });
    render(<PhraseDictionary />);
    await screen.findByText(DEMO_PHRASES[0].phrase!);

    await userEvent.click(screen.getByRole("button", { name: "+ 표현 추가" }));
    await userEvent.type(screen.getByLabelText(/표현/), "テスト");
    await userEvent.type(screen.getByLabelText(/뜻/), "테스트");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText(/네트워크 오류/)).toBeInTheDocument();
  });

  it("더 보기가 실패해도 이미 받은 목록은 남는다", async () => {
    let calls = 0;
    vi.mocked(fetch).mockImplementation(async () => {
      calls += 1;
      if (calls === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ...pageOf([DEMO_PHRASES[0]]), totalElements: 7, hasNext: true }),
        } as Response;
      }
      return { ok: false, status: 503, json: async () => ({ error: "백엔드에 연결할 수 없습니다." }) } as Response;
    });
    render(<PhraseDictionary />);
    await screen.findByText(DEMO_PHRASES[0].phrase!);

    await userEvent.click(screen.getByRole("button", { name: "더 보기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("연결할 수 없습니다");
    expect(screen.getByText(DEMO_PHRASES[0].phrase!)).toBeInTheDocument();
  });

  it("목록을 못 불러오면 알린다", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: "백엔드에 연결할 수 없습니다." }),
    } as Response);
    render(<PhraseDictionary />);

    expect(await screen.findByRole("alert")).toHaveTextContent("연결할 수 없습니다");
  });
});
