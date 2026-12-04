import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, Sparkles, X, Zap } from 'lucide-react';
import { COLOR_PALETTE, type ChatMessage, type PlayerColor, type PlayerState } from '@ludo/shared';

type ChatTab = 'chat' | 'quick' | 'toss';

const LUDO_QUICK_TAUNTS: { emoji: string; label: string }[] = [
  { emoji: '🎲', label: 'Need a 6!' },
  { emoji: '😭', label: "Don't cut me" },
  { emoji: '⭐', label: 'Safe star!' },
  { emoji: '⏳', label: 'Hurry up!' },
  { emoji: '🎉', label: 'Nice move!' },
  { emoji: '🔇', label: 'Mic off · chat' },
  { emoji: '😄', label: 'Good luck!' },
  { emoji: '🏆', label: 'GG!' },
  { emoji: '👑', label: 'King move!' },
  { emoji: '🔁', label: 'Rematch?' },
  { emoji: '😅', label: 'Oops!' },
  { emoji: '👋', label: 'Hello!' },
];

const TOSS_ITEMS = ['🌹', '👑', '💣', '⚡', '😂', '🔥', '👏', '😭', '😍', '🤯', '💯', '🎲'];

interface ChatDrawerProps {
  messages: ChatMessage[];
  players: PlayerState[];
  myColor: PlayerColor | null;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string, targetColor?: PlayerColor) => void;
}

export function ChatDrawer({
  messages,
  players,
  myColor,
  onSendChat,
  onSendReaction,
}: ChatDrawerProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ChatTab>('chat');
  const [draft, setDraft] = useState('');
  const [seenCount, setSeenCount] = useState(0);
  const [targetColor, setTargetColor] = useState<PlayerColor | undefined>(undefined);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const opponents = players.filter((p) => p.color !== myColor);
  const playerMsgCount = messages.filter((m) => !m.isSystem).length;
  const unread = open ? 0 : Math.max(0, playerMsgCount - seenCount);

  useEffect(() => {
    if (open && activeTab === 'chat') {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setSeenCount(playerMsgCount);
    }
  }, [open, activeTab, messages.length, playerMsgCount]);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) setSeenCount(playerMsgCount);
      return next;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setDraft('');
  };

  return (
    <div className="fixed bottom-3 left-3 z-50 flex flex-col items-start gap-2.5 sm:bottom-5 sm:left-5">
      {/* Tabbed, Keyboard-Safe Popover */}
      {open && (
        <div className="flex max-h-[65dvh] w-[330px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#121521]/95 shadow-[0_18px_50px_rgba(0,0,0,0.68)] backdrop-blur-xl">
          {/* Tab Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
            <div className="flex items-center gap-1 rounded-xl bg-[#0b0d16]/80 p-1">
              {(
                [
                  { id: 'chat', label: 'Chat', icon: MessageCircle },
                  { id: 'quick', label: 'Quick', icon: Zap },
                  { id: 'toss', label: 'Toss', icon: Sparkles },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    activeTab === id
                      ? 'bg-[#e3b34a] text-[#1c1503]'
                      : 'text-[#9aa0b5] hover:text-[#eef0f8]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleOpen}
              className="rounded-lg p-1 text-[#9aa0b5] hover:bg-white/10 hover:text-white"
              aria-label="Close chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Tab Body */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
            {activeTab === 'chat' && (
              <div className="flex min-h-[175px] flex-col gap-2">
                {messages.length === 0 ? (
                  <p className="my-auto py-8 text-center text-xs text-[#9aa0b5]">
                    No messages yet — send a note or quick taunt!
                  </p>
                ) : (
                  messages.map((m) =>
                    m.isSystem ? (
                      <div
                        key={m.id}
                        className="rounded-lg bg-white/[0.04] px-2.5 py-1 text-center text-[11px] font-medium text-[#9aa0b5]"
                      >
                        {m.text}
                      </div>
                    ) : (
                      <div
                        key={m.id}
                        className="rounded-xl bg-white/[0.04] px-2.5 py-1.5 text-xs leading-snug"
                      >
                        <span
                          style={{ color: COLOR_PALETTE[m.senderColor].hex }}
                          className="font-bold"
                        >
                          {m.senderName}:{' '}
                        </span>
                        <span className="text-[#eef0f8]">{m.text}</span>
                      </div>
                    )
                  )
                )}
                <div ref={logEndRef} />
              </div>
            )}

            {activeTab === 'quick' && (
              <div className="grid grid-cols-3 gap-1.5">
                {LUDO_QUICK_TAUNTS.map((qm) => (
                  <button
                    key={qm.label}
                    type="button"
                    onClick={() => {
                      onSendChat(`${qm.emoji} ${qm.label}`);
                      setOpen(false);
                    }}
                    className="flex flex-col items-center justify-center rounded-xl border border-white/8 bg-white/5 px-1.5 py-2.5 text-center transition hover:border-[#e3b34a]/50 hover:bg-white/10 active:scale-95"
                  >
                    <span className="text-lg leading-none">{qm.emoji}</span>
                    <span className="mt-1 truncate text-[10px] font-semibold text-[#eef0f8]">
                      {qm.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'toss' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#9aa0b5]">
                    Target Player
                  </span>
                  {opponents.length > 0 ? (
                    <select
                      value={targetColor ?? ''}
                      onChange={(e) =>
                        setTargetColor(
                          e.target.value ? (e.target.value as PlayerColor) : undefined
                        )
                      }
                      aria-label="Target player"
                      className="rounded-lg border border-white/10 bg-[#0b0d16] px-2 py-1 text-xs font-semibold text-[#eef0f8] outline-none"
                    >
                      <option value="">Self / Broadcast</option>
                      {opponents.map((opp) => (
                        <option key={opp.color} value={opp.color}>
                          Toss → {opp.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[11px] text-[#9aa0b5]">Broadcast</span>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {TOSS_ITEMS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        onSendReaction(emoji, targetColor);
                        setOpen(false);
                      }}
                      className="rounded-xl border border-white/8 bg-white/5 py-2 text-2xl transition hover:scale-110 hover:border-[#e3b34a]/40 hover:bg-white/10 active:scale-95"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Persistent Message Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-2 border-t border-white/10 bg-[#0b0d16]/80 px-3 py-2.5"
          >
            <div className="relative flex flex-1 items-center">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message..."
                maxLength={200}
                className="w-full rounded-xl border border-white/10 bg-white/5 py-2 pl-3 pr-12 text-xs text-[#eef0f8] placeholder-[#9aa0b5]/60 outline-none focus:border-[#e3b34a]"
              />
              <span className="pointer-events-none absolute right-2.5 text-[10px] text-[#9aa0b5]/70">
                {draft.length}/200
              </span>
            </div>
            <button
              type="submit"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#f3d078] transition hover:bg-[#e3b34a] hover:text-[#1c1503]"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Circular Gold Chat Trigger */}
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={open ? 'Close chat' : 'Open chat'}
        className="ludo-gold-cta relative flex h-12 w-12 items-center justify-center rounded-full shadow-[0_0_0_1.5px_rgba(255,255,255,0.14),0_10px_28px_rgba(0,0,0,0.45)] transition hover:scale-105 active:scale-95 sm:h-14 sm:w-14"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#e5484d] px-1 text-[10px] font-extrabold text-white">
            {unread}
          </span>
        )}
      </button>
    </div>
  );
}
