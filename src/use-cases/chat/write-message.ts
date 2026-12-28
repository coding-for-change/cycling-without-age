import {
  chat,
  type EditMessageInput,
  type MarkReadInput,
  type SendMessageInput,
  type ToggleReactionInput,
} from "@/features/chat";
import { assertOpen, isShut } from "./private-chat";

async function assertChatOfMessageIsOpen(messageId: string, userId: string) {
  const message = await chat.getMessage(messageId);
  if (message) await assertOpen(message.conversationId, userId);
}

export async function sendMessage(input: SendMessageInput) {
  await assertOpen(input.conversationId, input.senderId);
  return chat.sendMessage(input);
}

export async function editMessage(input: EditMessageInput) {
  await assertChatOfMessageIsOpen(input.messageId, input.userId);
  return chat.editMessage(input);
}

export async function toggleReaction(input: ToggleReactionInput) {
  await assertChatOfMessageIsOpen(input.messageId, input.userId);
  return chat.toggleReaction(input);
}

/** In a shut chat the reader keeps their place, but the other sees no "Seen". */
export async function markRead(input: MarkReadInput) {
  const announce = !(await isShut(input.conversationId, input.userId));
  return chat.markRead(input, { announce });
}

export async function setTyping(input: {
  conversationId: string;
  userId: string;
  typing: boolean;
}) {
  if (await isShut(input.conversationId, input.userId)) return;
  await chat.setTyping(input);
}
