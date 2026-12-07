import type { TaskId } from "@/lib/catalogue";

export type Condition = "T" | "G";

export interface ChatTurn {
  role: "participant" | "assistant";
  text: string;
  productIds?: string[];
}

export interface AssistantReply {
  text: string;
  /** Up to 3 catalogue product ids rendered as recommendation cards (identical UI in both conditions). */
  productIds: string[];
  intent?: string;
  meta?: {
    provider?: string;
    model?: string;
    promptVersion?: string;
    inputTokens?: number;
    outputTokens?: number;
    retries?: number;
    groundingDropped?: number;
    settings?: Record<string, unknown>;
  };
}

export interface AssistantRequest {
  taskId: TaskId;
  history: ChatTurn[]; // previous turns in THIS session only (no cross-condition memory)
  message: string; // already redacted
}

/** Shared interaction limits, identical across conditions. */
export const INTERACTION_LIMITS = {
  maxParticipantMessages: 12,
  maxMessageChars: 400,
  maxRecommendations: 3,
  historyTurnsForContext: 10,
} as const;
