"use client";

import { sendMessageAction, type SendFailure } from "../actions";
import type { ChatMessageView } from "../schemas";
import {
  addOptimistic,
  dropOptimistic,
  markFailed,
  reconcile,
} from "./chat-store";

const newClientId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export type MessageDraft = {
  conversationId: string;
  senderId: string;
  text: string;
  replyTo: ChatMessageView["replyTo"];
  clientId?: string;
  anyway?: boolean;
};

export async function sendChatMessage({
  conversationId,
  senderId,
  text,
  replyTo,
  clientId = newClientId(),
  anyway = false,
}: MessageDraft): Promise<SendFailure | null> {
  addOptimistic({
    conversationId,
    clientId,
    text,
    senderId,
    createdAt: new Date().toISOString(),
    replyTo,
  });

  const result = await sendMessageAction({
    conversationId,
    text,
    clientId,
    replyToId: replyTo?.id,
    anyway,
  });

  if (result.ok) {
    reconcile(clientId, result.message);
    return null;
  }
  if (result.error === "flagged") dropOptimistic(conversationId, clientId);
  else markFailed(clientId);
  return result;
}

/** Goes out without the question about a flagged word; readers see it folded all the same. */
export const resendChatMessage = (message: ChatMessageView, senderId: string) =>
  sendChatMessage({
    conversationId: message.conversationId,
    senderId,
    text: message.text,
    replyTo: message.replyTo,
    clientId: message.clientId ?? undefined,
    anyway: true,
  });
