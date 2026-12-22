import { useState, useEffect, useRef } from "react";
import { MessageCircle, Send, Sparkles, X } from "lucide-react";
import { readStored, functionErrorMessage } from "../../lib/utils";
import { supabase } from "../../lib/supabase";
import type { ChatMessage, Plan } from "../../types";

export const coachSuggestions = [
  "What should I eat to hit my protein goal?",
  "Give me a healthy high-protein snack idea",
  "How can I improve my workout routine?",
  "What does net calories mean?",
];

export function CoachChat({ userId, context, available, plan }: { userId: string | null; context: string; available: boolean; plan: Plan }) {
  const storageKey = `formfuel-chat:${userId ?? "guest"}`;
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => readStored(storageKey, [] as ChatMessage[]));
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages(readStored(`formfuel-chat:${userId ?? "guest"}`, [] as ChatMessage[]));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-50)));
    } catch {
      // Chat history is best-effort local storage only.
    }
  }, [messages, storageKey, userId]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, sending, open]);

  const locked = available && plan === "free";

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending || locked) return;
    const nextMessages = [...messages, { role: "user" as const, content }];
    setMessages(nextMessages);
    setInput("");
    setSending(true);
    try {
      if (!available || !supabase) throw new Error("unavailable");
      const { data, error } = await supabase.functions.invoke("coach-chat", {
        body: { messages: nextMessages.slice(-12), context },
      });
      if (error) throw new Error(await functionErrorMessage(error, "The coach could not reply. Please try again."));
      const reply = data && typeof data === "object" && "reply" in data && typeof data.reply === "string"
        ? data.reply.trim()
        : "";
      if (!reply) throw new Error("The coach returned an empty reply. Please try again.");
      setMessages((previous) => [...previous, { role: "assistant", content: reply }]);
    } catch (error) {
      setMessages((previous) => [...previous, {
        role: "assistant",
        content: available
          ? error instanceof Error && error.message !== "unavailable" ? error.message : "The coach could not reply. Please try again."
          : "The coach needs a Supabase connection, so it is unavailable in demo mode.",
      }]);
    } finally {
      setSending(false);
    }
  }

  return <>
    {open && <section className="coach-panel" role="dialog" aria-modal="false" aria-label="Nutrition coach">
      <header className="coach-header">
        <div className="coach-header-copy">
          <span className="coach-avatar"><Sparkles size={15} /></span>
          <div><strong>Fuel coach</strong><span>Nutrition, workouts &amp; health</span></div>
        </div>
        <button className="icon-button" aria-label="Close coach" onClick={() => setOpen(false)}><X size={17} /></button>
      </header>
      {locked ? <div className="coach-locked">
        <Sparkles size={22} />
        <strong>Fuel coach is a Pro feature</strong>
        <p>Get personalized nutrition and workout guidance. Upgrade to Pro or Max in Profile &amp; progress.</p>
      </div> : <>
      <div className="coach-messages" ref={listRef}>
        {messages.length === 0 && <div className="coach-message assistant">
          Hi! I can help with meals, macros, calorie balance, workouts, recovery, and healthy habits. What would you like to know?
        </div>}
        {messages.map((message, index) => <div className={`coach-message ${message.role}`} key={index}>{message.content}</div>)}
        {sending && <div className="coach-message assistant coach-typing">Thinking…</div>}
      </div>
      {messages.length === 0 && <div className="coach-suggestions">
        {coachSuggestions.map((suggestion) => <button type="button" key={suggestion} onClick={() => void send(suggestion)}>{suggestion}</button>)}
      </div>}
      <form className="coach-input" onSubmit={(event) => { event.preventDefault(); void send(input); }}>
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask about food, workouts, or health..."
          maxLength={2000}
          aria-label="Message the coach"
        />
        <button type="submit" aria-label="Send message" disabled={sending || !input.trim()}><Send size={15} /></button>
      </form>
      <p className="coach-disclaimer">General wellness guidance only — not medical advice.</p>
      </>}
    </section>}
    <button
      className={`coach-fab ${open ? "open" : ""}`}
      aria-label={open ? "Close nutrition coach" : "Open nutrition coach"}
      onClick={() => setOpen((value) => !value)}
    >
      {open ? <X size={21} /> : <MessageCircle size={21} />}
    </button>
  </>;
}
