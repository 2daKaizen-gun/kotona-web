import type {
  AnalysisHistory,
  AnalysisHistorySummary,
  BusinessPhrase,
  HistoryPage,
  PhrasePage,
  NuanceResponse,
  PhraseCursor,
} from "@/lib/backend";

/**
 * 백엔드 없이 배포됐을 때 보여 줄 고정 예시. 실제 분석 응답을 옮긴 것이다.
 * `satisfies` 로 묶어서 DTO 필드 이름이 바뀌면 컴파일이 깨진다.
 */

/** 사외에 보낸 완곡한 보류 */
const SOFT_REJECTION = {
  totalScore: 76,
  category: "EMAIL",
  metrics: {
    politeness: 38,
    indirectness: 20,
    etiquette: 18,
  },
  evaluation: {
    summary: "사외 고객사가 제안을 받은 후 구체적인 기한 없이 '사내 검토'를 이유로 답보 상태에 두는 전형적인 완곡 표현입니다.",
    keigo_check: true,
    cushion_phrase_check: false,
  },
  feedback: {
    issues: [
      "검토 결과를 알려줄 기한(Next Step)이 명시되어 있지 않습니다.",
      "제안 내용에 대한 긍정적인 피드백이나 관심 표명이 결여되어 있습니다.",
    ],
    cultural_nuance: "일본 비즈니스 문화에서 구체적인 일정이 동반되지 않은 '社内で検討させていただきます(사내에서 검토하겠습니다)'는 긍정적인 신호라기보다는 당장의 결정을 피하거나 소프트하게 거절하기 위한 문구로 사용되는 경우가 많습니다.",
  },
  suggestions: [
    {
      text: "ご提案の件、社内にて検討のうえ、来週中を目処に改めてご連絡いたします。",
      level: "standard",
      unsourced: ["来週中"],
    },
    {
      text: "ご提案をいただき誠にありがとうございます。内容を拝見し、社内にて慎重に検討のうえ、〇月〇日までに進捗をご報告申し上げます。",
      level: "highest",
      unsourced: [],
    },
  ],
  sentiment: {
    polarity: "Neutral",
    confidence: 0.95,
    honne: {
      tatemae: "제안해주신 소중한 내용을 사내에서 신중하게 검토해 보겠습니다.",
      trueIntent: "현재로서는 적극적으로 추진할 의사가 적으며, 유보하거나 자연스럽게 유야무야 넘어가려는 가능성이 높습니다.",
      actionItem: "상대방에게 부담을 주지 않는 선에서 검토 완료 희망 시점을 묻거나 추가 정보 제공을 제안하세요.",
    },
  },
  riskAnalysis: {
    riskLevel: "CAUTION",
    redFlags: [
      "'검토(検討)' 시그널 감지",
      "구체적인 검토 마감일 미제시",
      "추후 연락 일정에 대한 언급 부재",
    ],
    copingStrategy: "수동적으로 결과를 기다리기보다는 며칠 후 자연스럽게 검토 기한을 확인하거나, 의사결정을 도울 수 있는 추가 자료 및 보완안을 선제적으로 제공하는 것이 좋습니다.",
    // 규칙 층으로 확인한 값: 이 입력에서는 모델과 규칙의 등급이 같다
    reading: { model: "CAUTION", rules: "CAUTION", uncertain: false },
  },
  scoreAdjustments: [
    {
      metric: "indirectness",
      before: "25",
      after: "20",
      reason: "완곡 어미(〜でしょうか 등)가 쓰이지 않아 감점했습니다.",
    },
  ],
  smartReplies: [
    {
      scenario: "Clarification",
      content: "ご検討いただきありがとうございます。恐れ入りますが、いつ頃を目処にご連絡をいただけそうでしょうか。もし追加の資料が必要でしたら、いつでもお申し付けください。",
      description: "검토 완료 예상 시점을 정중하게 확인하고 추가 자료 지원 의사를 밝혀 반응을 유도합니다.",
      nuanceLevel: "Standard",
      unsourced: [],
    },
    {
      scenario: "Soft Acceptance",
      content: "ご検討のほどよろしくお願い申し上げます。ご多忙中とは存じますが、何かご質問などございましたら、いつでもお気軽にご連絡くださいませ。良いお返事をお待ちしております。",
      description: "상대방의 사내 검토 절차를 정중히 받아들이며 부담 없이 질문할 수 있도록 유도합니다.",
      nuanceLevel: "Soft",
      unsourced: [],
    },
    {
      scenario: "Counter-proposal",
      content: "ご検討いただき誠にありがとうございます。ご検討の際、ご予算やスケジュールに合わせた別プランのご提示も可能でございます。もしよろしければ、追加の補足資料をお送りいたしましょうか。",
      description: "검토 시 걸림돌이 될 수 있는 요소(예산·일정)를 완화할 수 있는 대안 및 추가 자료 제출을 제안합니다.",
      nuanceLevel: "Firm",
      unsourced: [],
    },
  ],
} satisfies NuanceResponse;

/** 사외에 반말 */
const TOO_CASUAL = {
  totalScore: 25,
  category: "CASUAL",
  metrics: {
    politeness: 10,
    indirectness: 10,
    etiquette: 5,
  },
  evaluation: {
    summary: "사외(EXTERNAL) 비즈니스 관계에서 'よろしく'만 사용하는 것은 지나치게 비격식적이며 무례하게 느껴질 수 있습니다. 정중한 경어 표현으로 수정이 필요합니다.",
    keigo_check: false,
    cushion_phrase_check: false,
  },
  feedback: {
    issues: [
      "사외 관계자에게 사용하기에는 너무 반말에 가까운 비격식 표현입니다.",
      "쿠션어나 정중한 어미(〜お願いいたします)가 누락되었습니다.",
    ],
    cultural_nuance: "일본 비즈니스 문화에서 사외 파트너나 고객사에게 'よろしく'라고만 전달하는 것은 반말에 가까운 표현입니다. 신뢰 관계 형성을 위해서는 상대방의 입장을 고려한 올바른 경어(丁寧語/謙譲語)를 사용하는 것이 필수적입니다.",
  },
  suggestions: [
    {
      text: "今後ともよろしくお願いいたします。",
      level: "standard",
      unsourced: [],
    },
    {
      text: "何卒よろしくお願い申し上げます。",
      level: "highest",
      unsourced: [],
    },
  ],
  sentiment: {
    polarity: "Neutral",
    confidence: 0.95,
    honne: {
      tatemae: "잘 부탁합니다.",
      trueIntent: "가볍고 친근하게 인사를 전달하고자 하는 마음.",
      actionItem: "사외 비즈니스 매너에 맞게 정중한 표현으로 수정하여 전달하세요.",
    },
  },
  riskAnalysis: {
    riskLevel: "SAFE",
    redFlags: [
      "사외 상대에게 지나치게 비격식적인 표현 사용으로 인한 비즈니스 신뢰도 하락 위험",
    ],
    copingStrategy: "사외 대상 소통 시에는 반드시 'よろしくお願いいたします' 또는 '何卒よろしくお願い申し上げます'와 같이 격식을 갖춘 표현을 사용하세요.",
    // 규칙 층으로 확인한 값: 이 입력에서는 모델과 규칙의 등급이 같다
    reading: { model: "SAFE", rules: "SAFE", uncertain: false },
  },
  scoreAdjustments: [],
  smartReplies: [
    {
      scenario: "Clarification",
      content: "こちらこそ、よろしくお願いいたします。具体的な進め方についてご希望の日程などはございますでしょうか。",
      description: "상대방의 인사 응대와 더불어 구체적인 일정 및 진행 방식을 확인하는 정중한 답장입니다.",
      nuanceLevel: "Standard",
      unsourced: [],
    },
    {
      scenario: "Soft Acceptance",
      content: "ご連絡いただきありがとうございます。引き続き、どうぞよろしくお願いいたします。",
      description: "상대방의 인사를 무난하고 자연스럽게 받아들이는 표현입니다.",
      nuanceLevel: "Soft",
      unsourced: [],
    },
    {
      scenario: "Counter-proposal",
      content: "お忙しいところご連絡ありがとうございます。円滑な進行のため、まずは一度お打ち合わせの機会をいただけますと幸いです。",
      description: "향후 협의를 원활하게 진행하기 위해 미팅을 먼저 제안하는 정중한 답장입니다.",
      nuanceLevel: "Firm",
      unsourced: [],
    },
  ],
} satisfies NuanceResponse;

/** 쿠션어와 완곡 어미가 있는 정중한 의뢰 */
const POLITE_REQUEST = {
  totalScore: 95,
  category: "EMAIL",
  metrics: {
    politeness: 38,
    indirectness: 27,
    etiquette: 30,
  },
  evaluation: {
    summary: "쿠션어('お手数ですが')를 적절히 활용하여 상대방에게 정중하게 확인을 요청하는 대외용 비즈니스 표현입니다.",
    keigo_check: true,
    cushion_phrase_check: true,
  },
  feedback: {
    issues: [],
    cultural_nuance: "일본 비즈니스 문화에서는 상대방에게 확인이나 작업을 요청할 때 'お手数ですが(번거로우시겠지만)'와 같은 쿠션어를 전두에 배치하여 부탁의 부담을 줄이는 것이 일반적입니다.",
  },
  suggestions: [
    {
      text: "お忙しいところ恐縮ですが、ご確認のほどよろしくお願いいたします。",
      level: "standard",
      unsourced: [],
    },
    {
      text: "大変お手数をおかけいたしますが、ご確認いただけますと幸いに存じます。",
      level: "highest",
      unsourced: [],
    },
  ],
  sentiment: {
    polarity: "Neutral",
    confidence: 0.95,
    honne: {
      tatemae: "번거로우시겠지만 확인해 주실 수 있으실까요?",
      trueIntent: "해당 내용을 확인하고 답변을 주셨으면 합니다.",
      actionItem: "상대방의 확인 결과를 기다리거나, 일정이 급한 경우 희망 확인 기한을 정중히 제시합니다.",
    },
  },
  riskAnalysis: {
    riskLevel: "SAFE",
    redFlags: [],
    copingStrategy: "상대방에게 확인을 요청하는 정중한 메시지이므로 리스크는 없습니다. 기한이 지정되어 있지 않으므로, 급한 건이라면 희망하는 확인 기한을 정중히 덧붙이는 것이 좋습니다.",
    // 규칙 층으로 확인한 값: 이 입력에서는 모델과 규칙의 등급이 같다
    reading: { model: "SAFE", rules: "SAFE", uncertain: false },
  },
  scoreAdjustments: [],
  smartReplies: [
    {
      scenario: "Clarification",
      content: "ご連絡いただきありがとうございます。恐れ入りますが、確認の期限などご希望はございますでしょうか。",
      description: "상대방이 희망하는 확인 기한을 물어보고 일정 우선순위를 파악하기 위한 답장입니다.",
      nuanceLevel: "Standard",
      unsourced: [],
    },
    {
      scenario: "Soft Acceptance",
      content: "ご連絡いただきありがとうございます。承知いたしました。確認のうえ、改めてご連絡申し上げます。",
      description: "확인 요청을 수락하고 확인 후 차후 연락을 약속하는 답장입니다.",
      nuanceLevel: "Standard",
      unsourced: [],
    },
    {
      scenario: "Counter-proposal",
      content: "ご連絡ありがとうございます。あいにくただいま確認に時間を要しております。○日までに折り返しご連絡する形でもよろしいでしょうか。",
      description: "즉시 확인이 어려운 경우 대안 기한을 제시하며 양해를 구하는 답장입니다.",
      nuanceLevel: "Soft",
      unsourced: [],
    },
  ],
} satisfies NuanceResponse;

/** 쿠션어 없는 직접 의뢰. 규칙이 에티켓과 간접성을 깎은 내역(scoreAdjustments)이 실린 예시 */
const DIRECT_REQUEST = {
  totalScore: 63,
  category: "EMAIL",
  metrics: {
    politeness: 38,
    indirectness: 15,
    etiquette: 10,
  },
  evaluation: {
    summary: "사외 파트너사 또는 고객사에 자료 검토 및 답신을 요청하는 문장입니다. 경어 표현은 문법적으로 올바르나, 쿠션어가 누락되어 다소 일방적인 요청으로 느껴질 위험이 있습니다.",
    keigo_check: true,
    cushion_phrase_check: false,
  },
  feedback: {
    issues: [
      "'お手数ですが', 'お忙しいところ恐れ入りますが'와 같은 쿠션어가 누락되어 있습니다.",
      "희망하는 답변 기한(데드라인)이 명시되어 있지 않아 상대방이 업무 우선순위를 정하기 어려울 수 있습니다.",
    ],
    cultural_nuance: "일본 비즈니스 환경에서 사외 관계자에게 확인 및 답신을 요청할 때, cushion phrase(쿠션어) 없이 요청만 전하면 지시적이거나 경직된 인상을 줄 수 있습니다. 'お忙しいところ恐れ入りますが(바쁘시겠지만 죄송합니다만)'와 같은 표현을 문두에 배치하면 한층 완곡하고 격식 갖춘 커뮤니케이션이 됩니다.",
  },
  suggestions: [
    {
      text: "お手数ですが、資料をご確認のうえ、ご返信をいただけますと幸いです。",
      level: "standard",
      unsourced: [],
    },
    {
      text: "お忙しいところ恐れ入りますが、添付の資料をご確認のうえ、ご返信くださいますようお願い申し上げます。",
      level: "highest",
      unsourced: [],
    },
  ],
  sentiment: {
    polarity: "Neutral",
    confidence: 0.95,
    honne: {
      tatemae: "자료를 확인하신 후 답신을 부탁드립니다.",
      trueIntent: "전달한 자료를 확인하고 조속히 피드백이나 답변을 전달해 주기를 바랍니다.",
      actionItem: "쿠션어 및 희망 답신 기한을 보완하여 부드럽고 명확한 요청문으로 전달하세요.",
    },
  },
  riskAnalysis: {
    riskLevel: "SAFE",
    redFlags: [
      "쿠션어 부재로 인한 다소 직접적이고 단정적인 요청 뉘앙스",
    ],
    copingStrategy: "문두에 정중한 쿠션어를 추가하고, 필요하다면 답변 희망 기한을 명시하여 발신자의 예의와 업무 효율성을 모두 챙기는 것이 좋습니다.",
    // 규칙 층으로 확인한 값: 이 입력에서는 모델과 규칙의 등급이 같다
    reading: { model: "SAFE", rules: "SAFE", uncertain: false },
  },
  scoreAdjustments: [
    {
      metric: "etiquette",
      before: "20",
      after: "10",
      reason: "쿠션어(お手数ですが・恐れ入りますが 등)가 쓰이지 않아 감점했습니다.",
    },
    {
      metric: "indirectness",
      before: "20",
      after: "15",
      reason: "완곡 어미(〜でしょうか 등)가 쓰이지 않아 감점했습니다.",
    },
  ],
  smartReplies: [
    {
      scenario: "Clarification",
      content: "資料をお送りいただきありがとうございます。確認にあたり、いつ頃までにご返信すればよろしいか、ご希望の期日をお教えいただけますでしょうか。",
      description: "확인 후 답신의 희망 기한을 물어보고 업무 우선순위를 파악하기 위한 정중한 확인 답장입니다.",
      nuanceLevel: "Standard",
      unsourced: [],
    },
    {
      scenario: "Soft Acceptance",
      content: "資料を受領いたしました。内容を確認のうえ、取り急ぎ本日中に改めてご連絡申し上げます。",
      description: "자료 수신 확인과 함께 조속히 검토하여 답변하겠다는 의사를 전달하는 부드러운 수락 답장입니다.",
      nuanceLevel: "Soft",
      unsourced: ["本日中"],
    },
    {
      scenario: "Counter-proposal",
      content: "資料をお送りいただきありがとうございます。ただいま業務が立て込んでおりまして、ご確認のご返信が来週月曜日となってしまいますが、よろしいでしょうか。",
      description: "당장 검토가 어려운 상황일 때, 구체적인 대체 일정을 제시하며 양해를 구하는 역제안 답장입니다.",
      nuanceLevel: "Firm",
      unsourced: ["来週月曜日"],
    },
  ],
} satisfies NuanceResponse;

/** 입력에 따라 위 예시 중 하나를 고른다. */
const SAMPLES: { match: (text: string) => boolean; result: NuanceResponse }[] = [
  { match: (text) => /検討|難しい|考えておく/.test(text), result: SOFT_REJECTION },
  { match: (text) => /お手数|恐縮|でしょうか|いただけますか/.test(text), result: POLITE_REQUEST },
  { match: (text) => /ください|お願い/.test(text), result: DIRECT_REQUEST },
  { match: (text) => text.trim().length <= 6, result: TOO_CASUAL },
];

export function pickDemoAnalysis(text: string): NuanceResponse {
  return SAMPLES.find((sample) => sample.match(text))?.result ?? SOFT_REJECTION;
}

/** 백엔드 기본 사전(R__seed_default_phrases.sql)과 같은 목록 */
export const DEMO_PHRASES: BusinessPhrase[] = [
  {
    id: 1,
    phrase: "承知いたしました",
    meaning: "알겠습니다 (확인 및 수락)",
    situation: "EMAIL",
    politenessLevel: 5,
    usageExample: "ご依頼の件、承知いたしました。速やかに対応いたします。",
  },
  {
    id: 2,
    phrase: "お含み置きください",
    meaning: "참고해 주시기 바랍니다 (미리 양해 구함)",
    situation: "NOTIFICATION",
    politenessLevel: 4,
    usageExample: "来週月曜日はシステムメンテナンスのため、お含み置きください。",
  },
  {
    id: 3,
    phrase: "検討させていただきます",
    meaning: "검토하겠습니다 (완곡한 보류/거절 시그널)",
    situation: "NEGOTIATION",
    politenessLevel: 3,
    usageExample: "今回のご提案につきましては、一度社内で検討させていただきます。",
  },
  {
    id: 4,
    phrase: "左様でございますか",
    meaning: "그러하십니까? (정중한 맞장구)",
    situation: "MEETING",
    politenessLevel: 4,
    usageExample: "左様でございますか。詳細について伺ってもよろしいでしょうか。",
  },
  {
    id: 5,
    phrase: "恐縮でございますが",
    meaning: "죄송합니다만 / 실례지만 (쿠션어)",
    situation: "CUSHION",
    politenessLevel: 5,
    usageExample: "恐縮でございますが、もう一度ご説明いただけますでしょうか。",
  },
  {
    id: 6,
    phrase: "念のため",
    meaning: "만약을 위해 (확인 강조)",
    situation: "CONFIRMATION",
    politenessLevel: 2,
    usageExample: "念のため、修正したソースコードを共有いたします。",
  },
  {
    id: 7,
    phrase: "お手数ですが",
    meaning: "번거로우시겠지만 (요청 시 필수)",
    situation: "REQUEST",
    politenessLevel: 4,
    usageExample: "お手数ですが、サーバーの再起動をお願いいたします。",
  },
];

/** 이력 예시. 목록 요약과 상세를 한 곳에서 만든다. */
// satisfies 로 좁혀진 타입을 유지하려고 타입을 따로 붙이지 않는다.
const HISTORY_SOURCE = [
  {
    id: 3,
    createdAt: "2026-09-12T14:22:10",
    input: "ご提案の件、社内で検討させていただきます。",
    result: SOFT_REJECTION,
    direction: "RECEIVED" as const,
  },
  {
    id: 2,
    createdAt: "2026-09-11T09:05:44",
    input: "お手数ですが、ご確認いただけますでしょうか。",
    result: POLITE_REQUEST,
  },
  {
    id: 1,
    createdAt: "2026-09-10T18:47:02",
    input: "よろしく",
    result: TOO_CASUAL,
    direction: "SENT" as const,
  },
];

export const DEMO_HISTORY: AnalysisHistory[] = HISTORY_SOURCE.map((row) => ({
  id: row.id,
  userInput: row.input,
  totalScore: row.result.totalScore,
  category: row.result.category,
  riskLevel: row.result.riskAnalysis.riskLevel,
  fullAnalysisJson: JSON.stringify(row.result),
  createdAt: row.createdAt,
  // 방향을 고르기 전의 이력(2번)은 비워 둔다. 이력 화면이 세 경우를 다 보여 준다.
  direction: "direction" in row ? row.direction : undefined,
}));

// 백엔드 요약 DTO 와 같은 필드를 명시적으로 적는다.
export const DEMO_HISTORY_SUMMARIES: AnalysisHistorySummary[] = DEMO_HISTORY.map(
  ({ id, userInput, totalScore, category, riskLevel, createdAt }) => ({
    id,
    userInput,
    totalScore,
    category,
    riskLevel,
    createdAt,
  }),
);

/** 예시 이력 페이지. 백엔드 PageResponse 와 같은 모양이고, `before` 가 있으면 page 는 무시한다. */
export function demoHistoryPage(page: number, size: number, before?: number): HistoryPage {
  const safeSize = Math.min(100, Math.max(1, size));
  const rows =
    before === undefined
      ? DEMO_HISTORY_SUMMARIES
      : DEMO_HISTORY_SUMMARIES.filter((row) => (row.id ?? 0) < before);
  const safePage = before === undefined ? Math.max(0, page) : 0;
  const start = safePage * safeSize;
  const content = rows.slice(start, start + safeSize);

  return {
    content,
    page: safePage,
    size: safeSize,
    totalElements: rows.length,
    totalPages: Math.ceil(rows.length / safeSize),
    hasNext: start + safeSize < rows.length,
  };
}

export function findDemoHistory(id: number): AnalysisHistory | undefined {
  return DEMO_HISTORY.find((row) => row.id === id);
}

/** 예시 사전 페이지. 정렬은 백엔드와 같다(정중도 내림차순, id 오름차순). */
export function demoPhrasePage(
  situation: string | undefined,
  page: number,
  size: number,
  cursor?: PhraseCursor,
): PhrasePage {
  const matching = situation
    ? DEMO_PHRASES.filter((phrase) => phrase.situation === situation)
    : DEMO_PHRASES;
  // 정중도 없는 행은 0 으로 보고 맨 뒤로 (정중도는 1~5)
  const sorted = [...matching].sort(
    (left, right) => (right.politenessLevel ?? 0) - (left.politenessLevel ?? 0) || (left.id ?? 0) - (right.id ?? 0),
  );
  // 커서 행 뒤에 오는 것만 남긴다
  const rows = cursor
    ? sorted.filter((phrase) => {
        const level = phrase.politenessLevel ?? 0;
        const after = cursor.afterLevel ?? 0;
        return level < after || (level === after && (phrase.id ?? 0) > cursor.afterId);
      })
    : sorted;

  const safeSize = Math.min(100, Math.max(1, size));
  const safePage = cursor ? 0 : Math.max(0, page);
  const start = safePage * safeSize;

  return {
    content: rows.slice(start, start + safeSize),
    page: safePage,
    size: safeSize,
    totalElements: rows.length,
    totalPages: Math.ceil(rows.length / safeSize),
    hasNext: start + safeSize < rows.length,
  };
}
