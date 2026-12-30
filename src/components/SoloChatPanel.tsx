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
    <div className="rounded-3xl bg-white/75 backdrop-blur-xl border border-white/85 shadow-[0_12px_32px_rgba(99,102,241,0.1)] p-3.5 flex flex-col gap-2.5 flex-1 min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-extrabold text-indigo-700 flex items-center gap-1.5">
          <MessageCircle className="w-4 h-4 text-indigo-500" />
          Trò chuyện trực tiếp
          <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-mono font-bold">
            {messages.length}
          </span>
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setPickerTab((t) => (t === 'sticker' ? 'none' : 'sticker'))}
            className={`px-2 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all ${
              pickerTab === 'sticker'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'bg-white/90 text-slate-700 hover:bg-indigo-50 border border-slate-200/80'
            }`}
          >
            <Sparkles className="w-3 h-3" /> Icon
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setPickerTab((t) => (t === 'emoji' ? 'none' : 'emoji'))}
            className={`px-2 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all ${
              pickerTab === 'emoji'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'bg-white/90 text-slate-700 hover:bg-indigo-50 border border-slate-200/80'
            }`}
          >
            <Smile className="w-3 h-3" /> Emoji
          </button>
        </div>
      </div>

      {/* Message List */}
      <div
        ref={scrollRef}
        className={`${
          compact ? 'h-48 lg:h-[215px]' : 'h-48 sm:h-52'
        } overflow-y-auto rounded-2xl bg-white/60 border border-white/80 p-2.5 space-y-2`}
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 text-xs font-medium gap-1 px-3">
            <span>Chưa có tin nhắn nào.</span>
            <span className="text-[11px]">Gửi lời chào hoặc thả Icon cho đối thủ!</span>
          </div>
        ) : (
          messages.map((m) => {
            if (m.kind === 'system') {
              return (
                <div key={m.id} className="flex justify-center">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[10.5px] font-bold">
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
                <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 px-1 mb-0.5">
                  <span>{isMe ? 'Bạn' : m.senderName}</span>
                  <span>·</span>
                  <span className="font-mono">{formatChatTime(m.sentAtUtc)}</span>
                </div>
                {m.kind === 'sticker' ? (
                  <div className="px-3 py-1.5 rounded-2xl bg-amber-100/95 text-slate-900 border border-amber-300 font-extrabold text-xs shadow-sm">
                    {m.content}
                  </div>
                ) : (
                  <div
                    className={`max-w-[85%] px-3 py-1.5 rounded-2xl text-xs font-medium break-words shadow-sm ${
                      isMe
                        ? 'bg-indigo-600 text-white rounded-br-sm'
                        : 'bg-white/95 text-slate-800 border border-slate-200/70 rounded-bl-sm'
                    }`}
                  >
                    {m.content}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Sticker / Emoji Picker Drawer */}
      {pickerTab !== 'none' && (
        <div className="rounded-2xl bg-white/90 border border-indigo-100 p-2.5 space-y-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold text-indigo-700">
              {pickerTab === 'sticker'
                ? 'Chọn Icon / Sticker (hiện lên Cam)'
                : 'Chọn Emoji để chèn'}
            </span>
            <button
              type="button"
              onClick={() => setPickerTab('none')}
              className="p-0.5 rounded-full hover:bg-slate-100 cursor-pointer text-slate-500"
              aria-label="Đóng bảng icon"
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
                  className="px-2 py-1.5 rounded-xl bg-indigo-50/70 hover:bg-amber-200/80 active:scale-95 text-[11px] font-bold text-slate-800 cursor-pointer transition-all truncate"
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
                  className="h-7 rounded-lg bg-slate-50 hover:bg-indigo-100 text-sm flex items-center justify-center cursor-pointer transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled || sending}
          maxLength={300}
          placeholder={disabled ? 'Khán giả chỉ xem chat' : 'Viết tin nhắn...'}
          className="flex-1 rounded-2xl bg-white/90 border border-slate-200/90 focus:border-indigo-400 focus:outline-none px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={disabled || sending || !text.trim()}
          className="rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white px-3.5 py-2 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors shadow-sm"
        >
          <Send className="w-3.5 h-3.5" /> Gửi
        </button>
      </form>
    </div>
  );
}
