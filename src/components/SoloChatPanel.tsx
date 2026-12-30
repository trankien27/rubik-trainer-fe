import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Smile, Sparkles, X } from 'lucide-react';
import type { SoloChatMessage } from '../types/api';

export const SOLO_STICKER_PACK = [
  { id: 'fire', label: '🔥 Gắt quá!' },
  { id: 'gg', label: '👏 GG WP!' },
  { id: 'sub10', label: '😱 Sub-10!' },
  { id: 'dnf', label: '💀 DNF rồi!' },
  { id: 'fast', label: '⚡ Siêu tốc!' },
  { id: 'phew', label: '😂 Hú hồn!' },
  { id: 'hot', label: '🧊 Cháy tay!' },
  { id: 'rematch', label: '🤝 Đấu lại!' },
  { id: 'trophy', label: '🏆 Quá đỉnh!' },
  { id: 'ez', label: '😎 Ez game!' },
  { id: 'scramble', label: '🤯 Scramble ảo!' },
  { id: 'gogogo', label: '💪 Cố lên!' },
] as const;

export const SOLO_EMOJI_GRID = [
  '😀', '😂', '🤣', '😎', '🥳', '🤯', '😱', '😤',
  '😭', '💀', '🔥', '⚡', '🏆', '🥇', '👏', '🙌',
  '🤝', '💪', '👍', '👎', '❤️', '💯', '🎯', '🧊',
  '⏱️', '🎲', '🚀', '👀', '🫡', '🙏', '😈', '🤡',
] as const;

interface SoloChatPanelProps {
  messages: SoloChatMessage[];
  currentUserId: string;
  onSendMessage: (content: string, kind: 'text' | 'sticker') => Promise<void>;
  disabled?: boolean;
  compact?: boolean;
}

function formatChatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function SoloChatPanel({
  messages,
  currentUserId,
  onSendMessage,
  disabled = false,
  compact = false,
}: SoloChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [pickerTab, setPickerTab] = useState<'none' | 'sticker' | 'emoji'>('none');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || disabled) return;
    setSending(true);
    try {
      await onSendMessage(trimmed, 'text');
      setText('');
      setPickerTab('none');
    } finally {
      setSending(false);
    }
  };

  const handleSendSticker = async (stickerLabel: string) => {
    if (sending || disabled) return;
    setSending(true);
    try {
      await onSendMessage(stickerLabel, 'sticker');
      setPickerTab('none');
    } finally {
      setSending(false);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setText((prev) => `${prev}${emoji}`);
    inputRef.current?.focus();
  };

  return (
    <div className="neo-card p-4 flex flex-col gap-3 flex-1 min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--rt-text)' }}>
          <MessageCircle className="w-4 h-4" style={{ color: 'var(--rt-accent)' }} />
          Trò chuyện trực tiếp
          <span
            className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold"
            style={{ background: 'var(--rt-accent-soft)', color: 'var(--rt-accent)' }}
          >
            {messages.length}
          </span>
        </h3>
      </div>

      {/* Message List */}
      <div
        ref={scrollRef}
        className={`${
          compact ? 'h-48 lg:h-[215px]' : 'h-48 sm:h-52'
        } overflow-y-auto rounded-xl p-2.5 space-y-2`}
        style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-xs font-medium gap-1 px-3" style={{ color: 'var(--rt-text-muted)' }}>
            <span>Chưa có tin nhắn nào.</span>
            <span className="text-[11px]">Gửi lời chào hoặc thả Icon cho mọi người trong phòng!</span>
          </div>
        ) : (
          messages.map((m) => {
            if (m.kind === 'system') {
              return (
                <div key={m.id} className="flex justify-center">
                  <span
                    className="px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold"
                    style={{ background: 'var(--rt-surface)', border: 'var(--rt-border-subtle)', color: 'var(--rt-text-muted)' }}
                  >
                    {m.content}
                  </span>
                </div>
              );
            }

            const isMe = m.senderId.toLowerCase() === currentUserId.toLowerCase();
            const isOptimistic = m.id.startsWith('opt-');
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} ${
                  isOptimistic ? 'opacity-65' : 'opacity-100'
                } transition-opacity`}
              >
                <div className="flex items-center gap-1 text-[10px] font-semibold px-1 mb-0.5" style={{ color: 'var(--rt-text-muted)' }}>
                  <span>{isMe ? 'Bạn' : m.senderName}</span>
                  <span>·</span>
                  <span className="font-mono">{formatChatTime(m.sentAtUtc)}</span>
                </div>
                {m.kind === 'sticker' ? (
                  <div
                    className="px-3 py-1.5 rounded-xl font-bold text-xs"
                    style={{ background: 'var(--rt-surface)', border: 'var(--rt-border-subtle)', color: 'var(--rt-text)' }}
                  >
                    {m.content}
                  </div>
                ) : (
                  <div
                    className={`max-w-[85%] px-3 py-1.5 rounded-xl text-xs font-medium break-words ${
                      isMe ? 'rounded-br-sm' : 'rounded-bl-sm'
                    }`}
                    style={
                      isMe
                        ? { background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                        : { background: 'var(--rt-surface)', border: 'var(--rt-border-subtle)', color: 'var(--rt-text)' }
                    }
                  >
                    {m.content}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Sticker / Emoji Picker Drawer (2 tabs: Emoji | Sticker) */}
      {pickerTab !== 'none' && (
        <div
          className="rounded-xl p-2.5 space-y-2"
          style={{ background: 'var(--rt-surface-soft)', border: 'var(--rt-border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div
              className="inline-flex p-0.5 rounded-lg gap-1"
              style={{ background: 'var(--rt-surface)', border: 'var(--rt-border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setPickerTab('emoji')}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                style={
                  pickerTab === 'emoji'
                    ? { background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                    : { color: 'var(--rt-text-muted)' }
                }
              >
                <Smile className="w-3 h-3" /> Emoji
              </button>
              <button
                type="button"
                onClick={() => setPickerTab('sticker')}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                style={
                  pickerTab === 'sticker'
                    ? { background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }
                    : { color: 'var(--rt-text-muted)' }
                }
              >
                <Sparkles className="w-3 h-3" /> Sticker
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPickerTab('none')}
              className="p-1 rounded-md cursor-pointer"
              style={{ color: 'var(--rt-text-muted)' }}
              aria-label="Đóng bảng chọn"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {pickerTab === 'sticker' ? (
            <div className="grid grid-cols-3 gap-1.5">
              {SOLO_STICKER_PACK.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={sending || disabled}
                  onClick={() => void handleSendSticker(item.label)}
                  className="neo-btn px-2 py-1.5 text-[11px] truncate"
                  style={{ background: 'var(--rt-surface)', color: 'var(--rt-text)' }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-8 gap-1">
              {SOLO_EMOJI_GRID.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleInsertEmoji(emoji)}
                  className="h-7 rounded-md text-sm flex items-center justify-center cursor-pointer"
                  style={{ background: 'var(--rt-surface)' }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input Bar with inline Emoji/Sticker trigger */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1 flex items-center">
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={disabled || sending}
            maxLength={300}
            placeholder={disabled ? 'Khán giả chỉ xem chat' : 'Viết tin nhắn...'}
            className="neo-input w-full text-xs pr-9"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setPickerTab((t) => (t === 'none' ? 'emoji' : 'none'))}
            className="absolute right-2 p-1 rounded-md cursor-pointer transition-colors"
            style={{
              color: pickerTab !== 'none' ? 'var(--rt-accent)' : 'var(--rt-text-muted)',
              background: pickerTab !== 'none' ? 'var(--rt-accent-soft)' : 'transparent',
            }}
            title="Emoji & Sticker"
            aria-label="Mở Emoji & Sticker"
          >
            <Smile className="w-4 h-4" />
          </button>
        </div>
        <button
          type="submit"
          disabled={disabled || sending || !text.trim()}
          className="neo-btn px-3.5 py-2 text-xs flex items-center gap-1 shrink-0"
          style={{ background: 'var(--rt-accent)', color: 'var(--rt-accent-fg)', borderColor: 'transparent' }}
        >
          <Send className="w-3.5 h-3.5" /> Gửi
        </button>
      </form>
    </div>
  );
}
