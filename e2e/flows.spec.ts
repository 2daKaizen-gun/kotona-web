import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/**
 * 데모 모드의 쓰기 거절 문구.
 * Next.js 가 페이지 전환 알림용 role=alert 요소를 따로 넣어서 role 만으로는 두 개가 잡힌다.
 */
function refusal(page: Page) {
  return page.getByRole("alert").filter({ hasText: "예시를 보여 주는 중이라" });
}

/** 사용자 흐름 전체. 브라우저 → route handler → 데이터 연결을 확인한다. */

test.describe("넓은 화면", () => {
  async function analyze(page: Page) {
    await page.goto("/");
    await page.getByRole("button", { name: /ご提案の件/ }).click();
    await page.getByRole("button", { name: "분석하기" }).click();
    await expect(page.getByRole("heading", { name: "추천 답장" })).toBeVisible();
  }

  test("1440 에서는 입력이 왼쪽, 결과가 오른쪽 위에 놓이고 메뉴도 같은 폭이다", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await analyze(page);

    const field = await page.getByLabel("분석할 일본어 문장").boundingBox();
    const submit = await page.getByRole("button", { name: "분석하기" }).boundingBox();
    const lead = await page.getByRole("heading", { name: "本音 / 建前" }).boundingBox();
    const brand = await page.getByRole("link", { name: "KOTONA", exact: true }).boundingBox();
    // 결과는 오른쪽 칸, 첫 화면 안에서 시작한다
    expect(lead!.x).toBeGreaterThan(field!.x + 400);
    expect(lead!.y).toBeLessThan(submit!.y + submit!.height);
    // 메뉴는 입력란과 같은 왼쪽 선에서 시작한다
    expect(Math.abs(brand!.x - field!.x)).toBeLessThan(2);
  });

  test("390 에서는 지금처럼 한 줄로 쌓인다", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await analyze(page);

    const submit = await page.getByRole("button", { name: "분석하기" }).boundingBox();
    const lead = await page.getByRole("heading", { name: "本音 / 建前" }).boundingBox();
    expect(Math.abs(lead!.x - submit!.x)).toBeLessThan(60);
    expect(lead!.y).toBeGreaterThan(submit!.y);
  });
});

test.describe("분석", () => {
  test("예시 문장을 골라 분석하면 결과가 나온다", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("button", { name: /ご提案の件/ }).click();
    await page.getByText("사외 / 고객사").click();
    await page.getByRole("button", { name: "분석하기" }).click();

    // 기본은 받은 메시지: 위험도·本音·답장이 보이고, 상대 글의 점수와 개선 표현은 접혀 있다
    await expect(page.getByText("리스크 주의")).toBeVisible();
    await expect(page.getByRole("heading", { name: "本音 / 建前" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "추천 답장" })).toBeVisible();
    await expect(page.getByText("답장은 예시입니다. 사정과 제안이 실제와 맞는지 확인하세요.")).toBeVisible();
    await expect(page.getByText("76", { exact: true })).toBeHidden();

    await page.getByText("표현 점수와 개선 표현").click();
    await expect(page.getByText("76", { exact: true })).toBeVisible();
    // 모델이 지어낸 기한은 강조되고 확인하라는 안내가 붙는다 (#145)
    await expect(page.locator("mark", { hasText: "来週中" })).toBeVisible();
    await expect(page.getByText(/원문에 없는 날짜·기한이 있습니다/)).toBeVisible();
  });

  test("내가 보낼 메시지를 고르면 점수와 개선 표현이 먼저 나오고 답장은 없다", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /ご提案の件/ }).click();
    await page.getByText("내가 보낼 메시지").click();
    await page.getByRole("button", { name: "분석하기" }).click();

    await expect(page.getByText("76", { exact: true })).toBeVisible();
    await expect(page.getByText("표현의 정중함", { exact: true })).toBeVisible();
    await expect(page.locator("mark", { hasText: "来週中" })).toBeVisible();
    await expect(page.getByText(/상대에게 이렇게 읽힐 수 있어요/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "추천 답장" })).toHaveCount(0);

    // 결과가 나온 뒤 바꾸면 다시 분석하지 않고 배치만 바뀐다
    await page.getByText("받은 메시지", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "추천 답장" })).toBeVisible();
  });

  test("결과 카드에 샘플이라고 적혀 있다", async ({ page }) => {
    // 결과만 캡처해서 공유해도 예시라는 게 남아야 한다
    await page.goto("/");
    await page.getByRole("button", { name: /ご提案の件/ }).click();
    await page.getByRole("button", { name: "분석하기" }).click();

    // 배너에도 "샘플" 이 있으니 결과 영역 안에서 찾는다
    await expect(page.getByRole("main").getByText("샘플", { exact: true })).toBeVisible();
  });

  test("입력에 따라 다른 결과가 나온다", async ({ page }) => {
    // 무엇을 넣어도 같은 결과면 고장 난 것처럼 보인다
    await page.goto("/");
    const input = page.getByLabel("분석할 일본어 문장");
    const analyse = page.getByRole("button", { name: "분석하기" });
    await page.getByText("내가 보낼 메시지").click();

    await input.fill("よろしく");
    await analyse.click();
    await expect(page.getByText("25", { exact: true })).toBeVisible();

    await input.fill("お手数ですが、ご確認いただけますでしょうか。");
    await analyse.click();
    await expect(page.getByText("95", { exact: true })).toBeVisible();
  });

  test("규칙이 점수를 고친 내역을 펼쳐 볼 수 있다", async ({ page }) => {
    await page.goto("/");
    const input = page.getByLabel("분석할 일본어 문장");
    const analyse = page.getByRole("button", { name: "분석하기" });
    await page.getByText("내가 보낼 메시지").click();

    // 조정이 없는 결과에는 내역이 없다
    await input.fill("お手数ですが、ご確認いただけますでしょうか。");
    await analyse.click();
    await expect(page.getByText("95", { exact: true })).toBeVisible();
    await expect(page.getByText(/이 점수가 나온 과정/)).toHaveCount(0);

    await input.fill("資料を送ってください。");
    await analyse.click();
    const summary = page.getByText("이 점수가 나온 과정 (2건 조정됨)");
    await expect(summary).toBeVisible();

    const reason = page.getByText("쿠션어(お手数ですが・恐れ入りますが 등)가 쓰이지 않아 감점했습니다.");
    await expect(reason).toBeHidden();
    await summary.click();
    await expect(reason).toBeVisible();
    await expect(page.getByText("20 → 10")).toBeVisible();
    await expect(page.getByText("20 → 15")).toBeVisible();
  });

  test("빈 입력으로 누르면 이유를 말하고 입력란으로 보낸다", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("분석할 일본어 문장").fill("   ");
    await page.getByRole("button", { name: "분석하기" }).click();

    await expect(page.getByText("분석할 문장을 입력해 주세요.")).toBeVisible();
    await expect(page.getByLabel("분석할 일본어 문장")).toBeFocused();
  });

  test("추천 답장을 복사할 수 있다", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await page.getByRole("button", { name: /ご提案の件/ }).click();
    await page.getByRole("button", { name: "분석하기" }).click();

    await page.getByRole("button", { name: "복사" }).first().click();

    await expect(page.getByRole("button", { name: "복사됨" })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    // 복사되는 것은 일본어 답장 본문이어야 한다
    expect(copied).toMatch(/[\u3041-\u30FF]/);
  });
});

test.describe("이력", () => {
  test("목록이 뜨고 행을 펼치면 당시 결과가 보인다", async ({ page }) => {
    await page.goto("/history");

    await expect(page.getByText(/전체 3건 중 3건 표시/)).toBeVisible();

    // 펼칠 때 상세를 따로 가져오는지
    const detail = page.waitForResponse((response) => /\/api\/history\/\d+$/.test(response.url()));
    await page.getByText("ご提案の件、社内で検討させていただきます。").click();
    await detail;

    // 받은 메시지로 분석한 이력이라 점수는 접힌 칸 제목에 있다
    await expect(page.getByText(/표현 점수와 개선 표현 \(76 \/ 100\)/)).toBeVisible();
  });

  test("분석할 때 고른 방향대로 펼친다: 보낼 메시지는 답장 없이, 방향이 없는 옛 이력은 전부", async ({ page }) => {
    await page.goto("/history");

    const sent = page.getByRole("listitem").filter({ hasText: "よろしく" });
    await sent.getByText("よろしく", { exact: true }).click();
    await expect(sent.getByText(/상대에게 이렇게 읽힐 수 있어요/)).toBeVisible();
    await expect(sent.getByRole("heading", { name: "추천 답장" })).toHaveCount(0);

    const old = page.getByRole("listitem").filter({ hasText: "お手数ですが、ご確認いただけますでしょうか。" });
    await old.getByText("お手数ですが、ご確認いただけますでしょうか。", { exact: true }).click();
    await expect(old.getByRole("heading", { name: "추천 답장" })).toBeVisible();
    await expect(old.getByRole("heading", { name: "개선된 표현" })).toBeVisible();
  });

  test("예시 모드에서는 삭제를 거절하고 이유를 말한다", async ({ page }) => {
    // 성공한 것처럼 보이면 안 된다
    await page.goto("/history");
    await page.getByRole("button", { name: "삭제" }).first().click();
    await page.getByRole("button", { name: "삭제 확인" }).click();

    await expect(refusal(page)).toBeVisible();
    // 행은 그대로 남아 있어야 한다
    await expect(page.getByText(/전체 3건 중 3건 표시/)).toBeVisible();
  });
});

test.describe("사전", () => {
  test("상황을 고르면 해당 표현만 남는다", async ({ page }) => {
    await page.goto("/phrases");
    await expect(page.getByText(/전체 7건 중 7건 표시/)).toBeVisible();

    await page.getByRole("button", { name: "쿠션어" }).click();

    await expect(page.getByText(/쿠션어 1건 중 1건 표시/)).toBeVisible();
    // getByText 는 기본이 부분 일치라, 이 표현으로 시작하는 예문까지 잡힌다
    await expect(page.getByText("恐縮でございますが", { exact: true })).toBeVisible();
    await expect(page.getByText("承知いたしました", { exact: true })).not.toBeVisible();
  });

  test("고른 상황은 새로고침, 뒤로 가기, 링크로 열기에도 남는다", async ({ page }) => {
    await page.goto("/phrases");
    await page.getByRole("button", { name: "쿠션어" }).click();
    await expect(page).toHaveURL(/\/phrases\?situation=CUSHION$/);
    await expect(page.getByText(/쿠션어 1건 중 1건 표시/)).toBeVisible();

    await page.reload();
    await expect(page.getByText(/쿠션어 1건 중 1건 표시/)).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/phrases$/);
    await expect(page.getByText(/전체 7건 중 7건 표시/)).toBeVisible();

    await page.goto("/phrases?situation=EMAIL");
    await expect(page.getByRole("button", { name: "메일" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/메일 1건 중 1건 표시/)).toBeVisible();
  });

  test("정중도가 높은 표현이 먼저 나온다", async ({ page }) => {
    await page.goto("/phrases");
    await expect(page.getByText(/전체 7건/)).toBeVisible();

    // 내비게이션도 <li> 를 쓴다. 본문 안으로 좁히지 않으면 첫 항목이 "분석" 메뉴가 된다.
    const first = page.getByRole("main").getByRole("listitem").first();
    await expect(first).toContainText("承知いたしました");
  });

  test("예시 모드에서는 표현 추가를 거절하고, 입력한 내용은 지킨다", async ({ page }) => {
    await page.goto("/phrases");
    await page.getByRole("button", { name: "+ 표현 추가" }).click();

    await page.getByLabel(/표현/).fill("ご査収ください");
    await page.getByLabel(/뜻/).fill("확인해 주십시오");
    await page.getByRole("button", { name: "저장" }).click();

    // 거절 이유가 폼 안에 보이고, 입력한 내용은 그대로 남아 있다
    await expect(refusal(page)).toBeVisible();
    await expect(page.getByLabel(/표현/)).toHaveValue("ご査収ください");
  });
});

test.describe("탐색", () => {
  test("메뉴로 세 페이지를 오가고 배너는 계속 보인다", async ({ page }) => {
    await page.goto("/");

    for (const [label, path] of [
      ["이력", "/history"],
      ["사전", "/phrases"],
      ["분석", "/"],
    ] as const) {
      await page.getByRole("navigation").getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("status")).toContainText("예시 모드");
      await expect(page.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    }
  });
});
