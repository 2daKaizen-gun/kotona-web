import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * route handler 를 가짜 fetch 위에서 돌린다. E2E 는 데모 모드라 실제 백엔드 호출 경로
 * (주소, API 키, 상태 코드 전달, 연결 실패 문구)는 여기서만 확인된다.
 * backend.ts 가 환경변수를 로드 시점에 읽어서 모듈을 매번 새로 불러온다.
 */
const BASE = "http://backend.test";

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.resetModules();
  process.env.KOTONA_API_URL = BASE;
  delete process.env.KOTONA_API_KEY;
  delete process.env.KOTONA_DEMO;
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** 백엔드가 이렇게 답했다고 치자. */
function backendAnswers(body: unknown, status = 200) {
  fetchMock.mockResolvedValue(
    new Response(body === undefined ? "" : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

function post(url: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** 마지막 호출의 주소와 옵션. */
function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, init, headers: new Headers(init.headers) };
}

describe("POST /api/analyze", () => {
  it("문장과 관계를 백엔드로 넘기고 결과를 그대로 돌려준다", async () => {
    const { POST } = await import("@/app/api/analyze/route");
    backendAnswers({ totalScore: 73 });

    const response = await POST(post("http://x/api/analyze", { text: "  ご確認  ", relationshipType: "EXTERNAL" }));

    expect(await response.json()).toEqual({ totalScore: 73 });
    expect(lastCall().url).toBe(`${BASE}/analyze`);
    // 앞뒤 공백을 걷어서 보낸다
    expect(JSON.parse(lastCall().init.body as string)).toEqual({
      text: "ご確認",
      relationshipType: "EXTERNAL",
    });
  });

  it("사용자의 IP 를 X-Forwarded-For 로 넘긴다: 백엔드가 사람마다 세도록", async () => {
    // 넘기지 않으면 모든 사용자가 분당 20회를 나눠 쓴다
    const { POST } = await import("@/app/api/analyze/route");
    backendAnswers({ totalScore: 73 });
    const request = post("http://x/api/analyze", { text: "ご確認" });
    request.headers.set("x-forwarded-for", "203.0.113.7, 10.0.0.5");

    await POST(request);

    expect(lastCall().headers.get("X-Forwarded-For")).toBe("203.0.113.7");
  });

  it("플랫폼이 x-real-ip 만 줄 때도 넘기고, 아무것도 없으면 헤더를 만들지 않는다", async () => {
    const { POST } = await import("@/app/api/analyze/route");
    backendAnswers({ totalScore: 73 });

    const withRealIp = post("http://x/api/analyze", { text: "ご確認" });
    withRealIp.headers.set("x-real-ip", "198.51.100.4");
    await POST(withRealIp);
    expect(lastCall().headers.get("X-Forwarded-For")).toBe("198.51.100.4");

    await POST(post("http://x/api/analyze", { text: "ご確認" }));
    expect(lastCall().headers.has("X-Forwarded-For")).toBe(false);
  });

  it("관계를 비워 두면 사내로 보낸다", async () => {
    const { POST } = await import("@/app/api/analyze/route");
    backendAnswers({ totalScore: 50 });

    await POST(post("http://x/api/analyze", { text: "ご確認" }));

    expect(JSON.parse(lastCall().init.body as string).relationshipType).toBe("INTERNAL");
  });

  it("받은 메시지인지 보낼 메시지인지 함께 넘긴다", async () => {
    // 이력이 같은 배치로 보이도록 백엔드가 저장한다
    const { POST } = await import("@/app/api/analyze/route");
    backendAnswers({ totalScore: 73 });

    await POST(post("http://x/api/analyze", { text: "ご確認", direction: "SENT" }));

    expect(JSON.parse(lastCall().init.body as string).direction).toBe("SENT");
  });

  it("모르는 방향은 백엔드까지 가지 않고 거절한다", async () => {
    const { POST } = await import("@/app/api/analyze/route");

    const response = await POST(post("http://x/api/analyze", { text: "ご確認", direction: "OUTBOX" }));

    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("RECEIVED");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("모르는 관계는 백엔드까지 가지 않고 거절한다", async () => {
    // 모르는 값을 INTERNAL 로 바꿔 보내지 않는다
    const { POST } = await import("@/app/api/analyze/route");

    const response = await POST(post("http://x/api/analyze", { text: "ご確認", relationshipType: "EMAIL" }));

    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("INTERNAL");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("빈 문장은 백엔드를 부르지 않는다", async () => {
    // 왕복 25초와 쿼터를 쓰기 전에 막는다
    const { POST } = await import("@/app/api/analyze/route");

    const response = await POST(post("http://x/api/analyze", { text: "   " }));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("한도를 넘는 문장은 백엔드까지 가지 않는다", async () => {
    const { POST } = await import("@/app/api/analyze/route");
    const { ANALYZE_TEXT_MAX } = await import("@/lib/limits");

    const response = await POST(post("http://x/api/analyze", { text: "あ".repeat(ANALYZE_TEXT_MAX + 1) }));

    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain(String(ANALYZE_TEXT_MAX));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("본문이 JSON 이 아니면 400 이다", async () => {
    const { POST } = await import("@/app/api/analyze/route");

    const response = await POST(post("http://x/api/analyze", "{not json"));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("API 키는 설정됐을 때만, 서버에서만 붙인다", async () => {
    // API 키는 서버에서만 붙인다
    process.env.KOTONA_API_KEY = "secret-key";
    vi.resetModules();
    const { POST } = await import("@/app/api/analyze/route");
    backendAnswers({ totalScore: 1 });

    const response = await POST(post("http://x/api/analyze", { text: "ご確認" }));

    expect(lastCall().headers.get("X-API-KEY")).toBe("secret-key");
    // 응답에는 흔적이 없어야 한다
    expect(JSON.stringify(await response.json())).not.toContain("secret-key");
  });

  it("키가 없으면 헤더도 없다", async () => {
    const { POST } = await import("@/app/api/analyze/route");
    backendAnswers({ totalScore: 1 });

    await POST(post("http://x/api/analyze", { text: "ご確認" }));

    expect(lastCall().headers.has("X-API-KEY")).toBe(false);
  });

  it("백엔드의 상태코드와 문구를 그대로 옮긴다", async () => {
    // 429 와 500 은 화면 안내가 다르다
    const { POST } = await import("@/app/api/analyze/route");
    backendAnswers({ error: "AI API 호출 한도를 초과했습니다." }, 429);

    const response = await POST(post("http://x/api/analyze", { text: "ご確認" }));

    expect(response.status).toBe(429);
    expect((await response.json()).error).toContain("한도를 초과");
  });

  it("백엔드가 꺼져 있으면 그렇게 말한다", async () => {
    const { POST } = await import("@/app/api/analyze/route");
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const response = await POST(post("http://x/api/analyze", { text: "ご確認" }));

    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain("연결할 수 없습니다");
  });

  it("시간 안에 안 끝나면 504 로 안내한다", async () => {
    // 프레임워크가 요청을 자르기 전에 우리 문구가 먼저 도착해야 한다
    const { POST } = await import("@/app/api/analyze/route");
    const aborted = new Error("aborted");
    aborted.name = "AbortError";
    fetchMock.mockRejectedValue(aborted);

    const response = await POST(post("http://x/api/analyze", { text: "ご確認" }));

    expect(response.status).toBe(504);
  });

  it("백엔드 오류 본문이 JSON 이 아니어도 무너지지 않는다", async () => {
    const { POST } = await import("@/app/api/analyze/route");
    fetchMock.mockResolvedValue(new Response("<html>502 Bad Gateway</html>", { status: 502 }));

    const response = await POST(post("http://x/api/analyze", { text: "ご確認" }));

    expect(response.status).toBe(502);
    expect((await response.json()).error).toContain("502");
  });
});

describe("GET /api/history", () => {
  it("페이지와 크기를 백엔드로 넘긴다", async () => {
    const { GET } = await import("@/app/api/history/route");
    backendAnswers({ content: [], totalElements: 0 });

    await GET(new Request("http://x/api/history?page=2&size=5"));

    expect(lastCall().url).toBe(`${BASE}/api/history?page=2&size=5`);
  });

  it("숫자가 아닌 페이지는 기본값으로 바꾼다", async () => {
    // 범위는 백엔드가 맞춘다
    const { GET } = await import("@/app/api/history/route");
    backendAnswers({ content: [] });

    await GET(new Request("http://x/api/history?page=abc&size="));

    expect(lastCall().url).toBe(`${BASE}/api/history?page=0&size=20`);
  });

  it("커서(before)를 백엔드로 넘긴다", async () => {
    const { GET } = await import("@/app/api/history/route");
    backendAnswers({ content: [] });

    await GET(new Request("http://x/api/history?size=20&before=41"));

    expect(lastCall().url).toBe(`${BASE}/api/history?page=0&size=20&before=41`);
  });

  it("id 가 아닌 커서는 백엔드까지 가지 않고 400", async () => {
    const { GET } = await import("@/app/api/history/route");

    const response = await GET(new Request("http://x/api/history?before=abc"));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("/api/history/[id]", () => {
  const context = (id: string) => ({ params: Promise.resolve({ id }) });

  it("한 건을 가져온다", async () => {
    const { GET } = await import("@/app/api/history/[id]/route");
    backendAnswers({ id: 8, totalScore: 73 });

    const response = await GET(new Request("http://x/api/history/8"), context("8"));

    expect(await response.json()).toMatchObject({ id: 8 });
    expect(lastCall().url).toBe(`${BASE}/api/history/8`);
  });

  it("id 가 숫자가 아니면 백엔드를 부르지 않는다", async () => {
    const { GET } = await import("@/app/api/history/[id]/route");

    const response = await GET(new Request("http://x/api/history/abc"), context("abc"));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("없는 id 는 404 를 그대로 전한다", async () => {
    const { GET } = await import("@/app/api/history/[id]/route");
    backendAnswers({ error: "id=999 인 분석 이력을 찾을 수 없습니다." }, 404);

    const response = await GET(new Request("http://x/api/history/999"), context("999"));

    expect(response.status).toBe(404);
  });

  it("삭제는 본문 없이 204 로 답한다", async () => {
    const { DELETE } = await import("@/app/api/history/[id]/route");
    // 204 는 본문을 가질 수 없다
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const response = await DELETE(new Request("http://x/api/history/8"), context("8"));

    expect(response.status).toBe(204);
    expect(lastCall().init.method).toBe("DELETE");
    expect(await response.text()).toBe("");
  });
});

describe("/api/phrases", () => {
  it("상황 필터는 검색 엔드포인트로 간다", async () => {
    // /api/phrases 에 situation 을 붙이면 백엔드가 그 값을 무시하고 전부 돌려준다
    const { GET } = await import("@/app/api/phrases/route");
    backendAnswers({ content: [] });

    await GET(new Request("http://x/api/phrases?situation=CUSHION"));

    expect(lastCall().url).toBe(`${BASE}/api/phrases/search?situation=CUSHION&page=0&size=20`);
  });

  it("필터가 없으면 목록 엔드포인트로 간다", async () => {
    const { GET } = await import("@/app/api/phrases/route");
    backendAnswers({ content: [] });

    await GET(new Request("http://x/api/phrases"));

    expect(lastCall().url).toBe(`${BASE}/api/phrases?page=0&size=20`);
  });

  it("커서를 백엔드로 넘긴다: 정중도가 없던 행이면 afterLevel 없이", async () => {
    const { GET } = await import("@/app/api/phrases/route");
    backendAnswers({ content: [] });

    await GET(new Request("http://x/api/phrases?situation=EMAIL&afterId=7&afterLevel=4"));
    expect(lastCall().url).toBe(`${BASE}/api/phrases/search?situation=EMAIL&page=0&size=20&afterId=7&afterLevel=4`);

    await GET(new Request("http://x/api/phrases?afterId=36"));
    expect(lastCall().url).toBe(`${BASE}/api/phrases?page=0&size=20&afterId=36`);
  });

  it.each(["afterId=abc", "afterLevel=3", "afterId=7&afterLevel=9", "afterId=7&afterLevel=x"])(
    "형식이 틀린 커서(%s)는 백엔드까지 가지 않고 400",
    async (query) => {
      const { GET } = await import("@/app/api/phrases/route");

      const response = await GET(new Request(`http://x/api/phrases?${query}`));

      expect(response.status).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("추가는 201 로 답한다", async () => {
    const { POST } = await import("@/app/api/phrases/route");
    backendAnswers({ id: 9, phrase: "ご査収ください" }, 201);

    const response = await POST(post("http://x/api/phrases", { phrase: "ご査収ください", meaning: "확인" }));

    expect(response.status).toBe(201);
    expect(lastCall().init.method).toBe("POST");
  });

  it("이미 있는 표현이면 409 와 그 이유를 전한다", async () => {
    // 화면은 이 문구를 폼 안에 그대로 보여 준다
    const { POST } = await import("@/app/api/phrases/route");
    backendAnswers({ error: "이미 등록된 표현입니다: 承知いたしました" }, 409);

    const response = await POST(post("http://x/api/phrases", { phrase: "承知いたしました", meaning: "네" }));

    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("이미 등록된 표현");
  });

  it("수정은 통째로 교체한다", async () => {
    const { PUT } = await import("@/app/api/phrases/[id]/route");
    backendAnswers({ id: 3 });
    const body = { phrase: "念のため", meaning: "만약을 위해", situation: "EMAIL", politenessLevel: 2 };

    const response = await PUT(post("http://x/api/phrases/3", body), { params: Promise.resolve({ id: "3" }) });

    expect(response.status).toBe(200);
    expect(lastCall().init.method).toBe("PUT");
    expect(JSON.parse(lastCall().init.body as string)).toEqual(body);
  });

  it("수정은 본문이 JSON 이 아니면 백엔드를 부르지 않는다", async () => {
    const { PUT } = await import("@/app/api/phrases/[id]/route");

    const response = await PUT(post("http://x/api/phrases/3", "{broken"), {
      params: Promise.resolve({ id: "3" }),
    });

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("삭제가 성공하면 본문 없이 204 다", async () => {
    const { DELETE } = await import("@/app/api/phrases/[id]/route");
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const response = await DELETE(new Request("http://x"), { params: Promise.resolve({ id: "3" }) });

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(lastCall().init.method).toBe("DELETE");
  });

  it("백엔드가 없는 id 라고 하면 그대로 404 를 전한다", async () => {
    const { PUT } = await import("@/app/api/phrases/[id]/route");
    backendAnswers({ error: "id=99 인 표현을 찾을 수 없습니다." }, 404);

    const response = await PUT(post("http://x/api/phrases/99", { phrase: "念のため", meaning: "만약" }), {
      params: Promise.resolve({ id: "99" }),
    });

    expect(response.status).toBe(404);
    expect((await response.json()).error).toContain("찾을 수 없습니다");
  });

  it("이력 목록도 백엔드의 상태코드를 그대로 옮긴다", async () => {
    const { GET } = await import("@/app/api/history/route");
    backendAnswers({ error: "요청이 너무 많습니다." }, 429);

    const response = await GET(new Request("http://x/api/history"));

    expect(response.status).toBe(429);
    expect((await response.json()).error).toContain("너무 많습니다");
  });

  it("id 가 0 이나 음수면 거절한다", async () => {
    const { DELETE } = await import("@/app/api/phrases/[id]/route");

    for (const id of ["0", "-1", "1.5"]) {
      const response = await DELETE(new Request("http://x"), { params: Promise.resolve({ id }) });
      expect(response.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("예시 모드", () => {
  // 데모 모드: 읽기는 픽스처, 쓰기는 거절
  beforeEach(() => {
    vi.resetModules();
    process.env.KOTONA_DEMO = "true";
  });

  it("읽기는 백엔드를 부르지 않고 예시로 답한다", async () => {
    const { GET } = await import("@/app/api/phrases/route");

    const response = await GET(new Request("http://x/api/phrases"));

    expect(response.status).toBe(200);
    expect((await response.json()).content.length).toBeGreaterThan(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("이력 상세도 예시에서 찾아 준다", async () => {
    const { GET } = await import("@/app/api/history/[id]/route");
    const list = await import("@/lib/demo-data");
    const id = list.demoHistoryPage(0, 1).content![0]!.id!;

    const response = await GET(new Request("http://x"), { params: Promise.resolve({ id: String(id) }) });

    expect(response.status).toBe(200);
    expect((await response.json()).id).toBe(id);
  });

  it("예시에 없는 이력은 404 다", async () => {
    const { GET } = await import("@/app/api/history/[id]/route");

    const response = await GET(new Request("http://x"), { params: Promise.resolve({ id: "99999" }) });

    expect(response.status).toBe(404);
  });

  it("쓰기는 403 으로 거절하고 이유를 말한다", async () => {
    // 성공한 것처럼 보이면 안 된다
    const { POST } = await import("@/app/api/phrases/route");
    const { DELETE } = await import("@/app/api/history/[id]/route");

    const created = await POST(post("http://x/api/phrases", { phrase: "テスト", meaning: "테스트" }));
    const deleted = await DELETE(new Request("http://x"), { params: Promise.resolve({ id: "1" }) });

    expect(created.status).toBe(403);
    expect((await created.json()).error).toContain("예시를 보여 주는 중이라");
    expect(deleted.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("예상 못 한 오류", () => {
  // callBackend 가 BackendError 가 아닌 예외를 던져도 JSON 500 으로 답하는지
  it("BackendError 가 아닌 오류는 500 과 우리 문구로 답한다", async () => {
    vi.resetModules();
    vi.doMock("@/lib/backend", async () => {
      const actual = await vi.importActual<typeof import("@/lib/backend")>("@/lib/backend");
      return { ...actual, getHistory: () => Promise.reject(new Error("컬렉션이 열리지 않았습니다")) };
    });
    const { GET } = await import("@/app/api/history/route");

    const response = await GET(new Request("http://x/api/history"));

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error).toBe("이력을 불러오지 못했습니다.");
    // 원인 메시지는 내보내지 않는다
    expect(JSON.stringify(body)).not.toContain("컬렉션");
    vi.doUnmock("@/lib/backend");
  });

  it("분석에서 난 예상 못 한 오류도 마찬가지다", async () => {
    vi.resetModules();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.doMock("@/lib/backend", async () => {
      const actual = await vi.importActual<typeof import("@/lib/backend")>("@/lib/backend");
      return { ...actual, analyze: () => Promise.reject(new Error("내부 사정")) };
    });
    const { POST } = await import("@/app/api/analyze/route");

    const response = await POST(post("http://x/api/analyze", { text: "ご確認" }));

    expect(response.status).toBe(500);
    expect((await response.json()).error).toBe("알 수 없는 오류가 발생했습니다.");
    // 원인은 서버 로그에만 남는다
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
    vi.doUnmock("@/lib/backend");
  });
});
