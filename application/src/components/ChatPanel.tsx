import { useEffect, useRef, useState } from 'react';
import { CHAT_EMOJIS, QUICK } from '../game/config';
import { type ChatEntry, gameEngine } from '../game/engine';

interface ChatPanelProps {
  open: boolean;
  unreadCount: number;
  messages: ChatEntry[];
  partnerName: string;
  partnerTyping: boolean;
  isTouch: boolean;
}

export function ChatPanel({
  open,
  unreadCount,
  messages,
  partnerName,
  partnerTyping,
  isTouch,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const logRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && !isTouch) {
      inputRef.current?.focus();
    }
    if (open && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [open, isTouch]);

  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const stick = el.scrollTop + el.clientHeight >= el.scrollHeight - 40;
    if (stick) el.scrollTop = el.scrollHeight;
  }, [messages.length, partnerTyping]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) {
      gameEngine.closeChat();
      return;
    }
    gameEngine.sendChat(input);
    setInput('');
  };

  return (
    <div className="bl">
      {open && (
        <div id="chat" className="panel">
          <header>
            <b>Chat</b>
            <button
              type="button"
              className="x"
              id="chatClose"
              title="Close (Esc)"
              onClick={() => gameEngine.closeChat()}
            >
              ✕
            </button>
          </header>

          <div id="chatLog" ref={logRef}>
            {messages.map((m) =>
              m.kind === 'sys' ? (
                <div key={m.id} className="cm sys">
                  {m.text}
                </div>
              ) : (
                <div key={m.id} className="cm">
                  <span className={`who ${m.role}`}>{m.name}: </span>
                  {m.text}
                  <time>
                    {new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </time>
                </div>
              ),
            )}
          </div>

          {partnerTyping && (
            <div className="typing-note">{partnerName} is typing…</div>
          )}

          <div className="quick" id="quickMsgs">
            {QUICK.map((msg) => (
              <button
                key={msg}
                type="button"
                className="chip"
                onClick={() => gameEngine.sendChat(msg)}
              >
                {msg}
              </button>
            ))}
          </div>

          <div className="emo-row" id="chatEmojis">
            {CHAT_EMOJIS.map((emo) => (
              <button
                key={emo}
                type="button"
                onClick={() => {
                  setInput((prev) => (prev + emo).slice(0, 200));
                  inputRef.current?.focus();
                }}
              >
                {emo}
              </button>
            ))}
          </div>

          <form id="chatForm" autoComplete="off" onSubmit={handleSubmit}>
            <input
              id="chatInput"
              ref={inputRef}
              maxLength={200}
              placeholder="Say something sweet…"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                gameEngine.sendTyping(e.target.value.trim().length > 0);
              }}
            />
            <button className="btn primary sm" type="submit">
              Send
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        id="chatBtn"
        className="tbtn big"
        title="Chat (Enter)"
        onClick={() => gameEngine.toggleChat()}
      >
        💬
        {unreadCount > 0 && (
          <i id="unread">{unreadCount > 9 ? '9+' : unreadCount}</i>
        )}
      </button>
    </div>
  );
}
