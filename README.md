# KOTONA Web

Frontend for KOTONA, a Japanese business message analyzer that reads the 本音 (true intent) behind the 建前 (public face). The backend (kotona-analyzer) is a private repository.

Next.js 16 (App Router) · TypeScript 6 · Tailwind CSS 4

Live: https://kotona-web.vercel.app/ — runs in [demo mode](#demo-mode) because the backend is not hosted. Results there are recorded samples, and every page says so.

![The analyze page at 1440px in demo mode, reading a received message: the form on the left, the risk grade, 本音 / 建前 and the suggested action on the right](docs/analyze-wide.png)

## Getting started

Start the backend first.

```bash
# 1) Backend (kotona-analyzer, private repository)
docker compose up -d --build          # app on :8081, MySQL on :3307

# 2) Frontend
cp .env.local.example .env.local
npm install
npm run dev                            # http://localhost:3000
```

Node 24 is pinned in `.nvmrc`.

| Variable | Default | Notes |
|---|---|---|
| `KOTONA_API_URL` | `http://localhost:8081` | Backend URL |
| `KOTONA_API_KEY` | *(empty)* | Only if the backend sets `API_KEY` |
| `KOTONA_DEMO` | *(empty)* | `true` serves recorded samples instead of calling the backend |
| `KOTONA_SITE_PASSWORD` | *(empty)* | HTTP Basic password for every page and `/api/*` (any user name). Set it on any public deployment that has `KOTONA_API_KEY`, because the route handlers add the key for whoever calls them |

## Pages

| Path | What it does |
|---|---|
| `/` | Analyze a sentence: score, risk, 本音 / 建前, smart replies. The form asks whether the message was received or is being sent, and orders the result for that (see below). At 1280px and wider the form stays on the left (sticky) and the result fills the right column |
| `/history` | Past analyses, newest first, 20 at a time. Expanding a row fetches its stored result. Delete needs a second click |
| `/phrases` | Business phrase dictionary. Add, edit, delete. The situation filter is kept in the URL (`?situation=EMAIL`) |

Deleting a phrase is permanent, including the default ones.

The choice between 받은 메시지 (received, the default) and 내가 보낼 메시지 (to send) changes the layout, not the analysis: the backend stores it with the history row but does not pass it to the model. Changing it after a result re-orders that result without a new analysis; the history keeps the choice made when analysing. `/history` lays a result out the same way, and rows from before the choice existed show everything.

| | Received | To send |
|---|---|---|
| First | Risk grade, 本音 / 建前, suggested action | Score, metrics, improved wording, feedback |
| Then | Risk analysis, smart replies | 本音 as 상대에게 이렇게 읽힐 수 있어요 (how the other side may read it), red flags |
| Folded or left out | Score, improved wording and feedback, in a closed 표현 점수와 개선 표현 section | Smart replies, the coping strategy and the suggested action (they are for answering a message) |

The result card says what each part is, because a reader takes it at its word:

- The score is labelled 표현의 정중함 (how polite the wording is). It is not a risk score: a vaguer refusal scores higher on indirectness.
- 本音 is labelled 이렇게 읽힐 수 있어요 (how it can read), with 진짜 뜻은 쓴 사람만 압니다 (only the writer knows what they meant) under it.
- When the rules graded more severely than the model, the uncertain-reading note says the 本音 and coping strategy below were written for the model's lower grade. When the backend could not read the model's grade (`reading.model` is `UNKNOWN`), the note says so and names the rules' grade instead of calling the AI's reading safe.
- Smart replies carry 답장은 예시입니다. 사정과 제안이 실제와 맞는지 확인하세요 (the replies are examples; check that the reasons and offers are true).
- Outside demo mode, a line under the form says the text is saved in the history and sent to Google Gemini.

## Architecture

The browser never calls the backend directly.

```
Browser  ──▶  Next.js route handler  ──▶  Spring Boot  ──▶  Gemini
              (/api/*, server-only,        (:8081)
               holds the API key)
```

The backend requires `X-API-KEY` on `/analyze`, `/api/history` and dictionary writes. If the browser sent it, the key would be in the JS bundle. So `src/app/api/*` handlers read `KOTONA_API_KEY` on the server (no `NEXT_PUBLIC_` prefix), and all backend calls go through `src/lib/backend.ts`.

## Types come from the backend

`src/types/api.d.ts` is generated from the backend's OpenAPI spec. Don't edit it.

```bash
curl http://localhost:8081/v3/api-docs -o openapi/kotona-api.json
npm run gen:types
```

The generator runs through `npx` at a pinned version instead of being a dependency, because it declares `typescript: ^5.x`.

## Demo mode

With `KOTONA_DEMO=true`, reads return fixtures from `src/lib/demo-data.ts` (real analyzer output) and writes return 403 with a reason. An amber banner sits above the navigation on every page, and the result card has a "샘플" chip so a screenshot still shows it is a sample.

It is an explicit flag, not an automatic fallback. Falling back when the backend is down would show sample data as if it were real. A configured backend that doesn't answer returns an error.

`KOTONA_DEMO` is read at build time for the prerendered pages. See [DEPLOYMENT.md](DEPLOYMENT.md).

All four fixtures were recorded on 2026-12-10 through the current backend, as messages to an external contact. Two show score adjustments on the result card: the soft rejection (indirectness 25 → 20) and 「資料をご確認のうえ、ご返信をお願いいたします。」 (etiquette 20 → 10, indirectness 20 → 15). Three sentences carry dates the input never gave (来週中, 本日中, 来週月曜日), highlighted on the cards; these marks come from applying the backend rule to the recorded answers, not from a new model call. In all four the model and the rules give the same risk grade (checked against the backend rule layer), so the demo never shows the uncertain-reading note; the unit tests do.

## About the score

**이 점수가 나온 과정** on the result card lists each adjustment made to the score (metric, before, after, reason). Suggested rewrites and replies are sent as they are, so a date or deadline the input never gave is highlighted on the card with a note to check it before sending. The risk grade is the stricter of the model's and the rules' readings; when they differ, a note under the grade says so in words ("판단이 애매합니다", with both readings) so the grade is not taken as settled. How the score is produced and how it is evaluated are documented in the backend repository.

## The wait

Analysis usually takes 20–30 s, 79 s at worst.

`ProgressIndicator` shows the backend's stages on measured timings (the server doesn't stream progress). The analyze route sets `maxDuration = 120`, and `backend.ts` aborts at 110 s so our message arrives before the platform cuts the request.

## Accessibility

Reviewed against Vercel's Web Interface Guidelines (#66).

- The page is `lang="ko"`. Japanese text (the input, the sample buttons, suggested rewrites, replies, history inputs, dictionary phrases) carries `lang="ja"`, so kanji get Japanese glyph forms and screen readers switch voice. Keep it on any new Japanese field.
- An analysis takes 20–80 s, so a polite live region says when it finishes (score and risk grade). The progress card announces stage changes, not the seconds counter. Copying a reply announces success, and failure is shown on screen.
- New live regions use `aria-live`, not `role="status"`: the demo banner is the page's `status`, and the E2E tests find it by that role.
- Copy, edit and delete buttons keep short names and are described (`aria-describedby`) by the reply or phrase they act on.
- Field edges at 3:1 or more against the page, a pressed state on buttons and links, and small buttons 32px tall with a 44px pressable area (`.touch-target`).
- Visible `focus-visible` rings, including on the relationship choices (their radios are `sr-only`), and a skip link to `#main`.
- Motion (CSS only, `@starting-style`): the progress card fades in, finished stages pop in, the result panel and sections rise 8px one after another and the score bars fill from the left; buttons scale to 0.98 when pressed. Under `prefers-reduced-motion` nothing moves, only opacity changes.
- The analyze button is disabled only while an analysis runs. With nothing typed it says so and moves the focus to the input, and no request is sent.
- `color-scheme: light dark`, `theme-color` per scheme, and an opaque background on native `<select>` for Windows dark mode.

## Tests

| What | Result | Command |
|---|---|---|
| Unit tests | 224 | `npm test` |
| Browser tests | 18 (Chromium) | `npm run test:e2e` (production build in demo mode on :3100) |
| Coverage | 97.0% lines, 89.4% branches | `npm run test:coverage` (floors in `vitest.config.mts`) |
| Type errors | 0 | `npm run typecheck` (`next typegen && tsc --noEmit`) |
| Lint | 0 | `npm run lint` |
| Vulnerabilities in shipped deps | 0 | `npm audit --omit=dev` |

CI (`.github/workflows/ci.yml`) runs all of these on every push to `main` and every PR.

- Route handlers are tested against a stubbed backend (`src/app/api/__tests__/routes.test.ts`). Demo mode never takes that path, so nothing else covers it.
- `limits.test.ts` compares `src/lib/limits.ts` with the `maxLength` values in `openapi/kotona-api.json`.
- CI does not check that the checked-in spec matches the current backend (that needs Spring Boot and MySQL in the workflow). Regenerate it after backend DTO changes.
- Run `npx playwright install chromium` once before the browser tests.

On Windows, if the user profile path has non-ASCII characters, Playwright can crash silently (`0xC0000409`) compiling specs with Korean or Japanese text. Move its cache:

```bash
PWTEST_CACHE_DIR=C:/pw-cache npm run test:e2e
```

TypeScript stays on 6 and ESLint on 9 (Dependabot ignores their next majors): `typescript-eslint` doesn't load on TypeScript 7 yet, and `eslint-plugin-react` uses `context.getFilename()`, removed in ESLint 10. Remove the entries in `.github/dependabot.yml` when upstream catches up.

## Layout

```
src/
  app/
    api/            route handlers (server-only, hold the API key)
    page.tsx        analyze
    history/        history
    phrases/        dictionary
  components/       AnalyzeForm, ResultView, ProgressIndicator, HistoryList,
                    PhraseDictionary, PhraseForm, SiteNav, DemoBanner
  lib/backend.ts    all backend calls (server-only)
  lib/demo-data.ts  demo fixtures
  lib/limits.ts     input limits
  lib/request-params.ts  query/path parsing for handlers
  lib/situations.ts situation labels (client-safe)
  types/api.d.ts    generated
e2e/                Playwright tests
openapi/            checked-in backend spec
```

## Related

- Backend: kotona-analyzer (Spring Boot + Gemini), private repository

## License

MIT, see [`LICENSE`](LICENSE).
