import type { components } from "@/types/api";

/**
 * 받은 메시지인지, 내가 보낼 메시지인지. 화면 배치를 정하고 이력에 남는다.
 * 백엔드는 모델에 보내지 않으므로 분석 결과는 어느 쪽이든 같다.
 * 이력 화면(클라이언트)도 쓰므로 서버 전용인 backend.ts 와 따로 둔다.
 */
export type MessageDirection = NonNullable<components["schemas"]["AnalyzeRequestDTO"]["direction"]>;

/** 런타임 검사용. 백엔드 enum 과 같아야 한다. */
export const MESSAGE_DIRECTIONS = ["RECEIVED", "SENT"] as const satisfies readonly MessageDirection[];

export function isMessageDirection(value: unknown): value is MessageDirection {
  return (MESSAGE_DIRECTIONS as readonly string[]).includes(value as string);
}
