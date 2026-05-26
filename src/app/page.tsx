import { Chat } from "@/components/chat";
import { DEFAULT_CHAT_MODEL } from "@/lib/ai/provider";
import { generateUUID } from "@/lib/utils";

export default function Page() {
  const id = generateUUID();
  return <Chat id={id} initialChatModel={DEFAULT_CHAT_MODEL} initialMessages={[]} />;
}
