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
    <div className="neo-card p-3.5 space-y-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-black uppercase flex items-center gap-1.5">
          <MessageCircle className="w-4 h-4 text-[#3b82f6]" />
          Chat trong trận
          <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-white text-[10px] font-mono">
            {messages.length}
          </span>
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setPickerTab((t) => (t === 'sticker' ? 'none' : 'sticker'))}
            className={`px-2 py-1 rounded-lg border-2 border-zinc-900 text-[11px] font-black flex items-center gap-1 cursor-pointer transition-colors ${
              pickerTab === 'sticker'
                ? 'bg-[#facc15] text-zinc-950'
                : 'bg-white text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Bộ Icon
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setPickerTab((t) => (t === 'emoji' ? 'none' : 'emoji'))}
            className={`px-2 py-1 rounded-lg border-2 border-zinc-900 text-[11px] font-black flex items-center gap-1 cursor-pointer transition-colors ${
              pickerTab === 'emoji'
                ? 'bg-[#facc15] text-zinc-950'
                : 'bg-white text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            <Smile className="w-3.5 h-3.5" /> Emoji
          </button>
        </div>
      </div>

      {/* Message List */}
      <div
        ref={scrollRef}
        className="h-44 sm:h-48 overflow-y-auto rounded-xl border-2 border-zinc-900 bg-zinc-50 p-2.5 space-y-2"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-zinc-400 text-xs font-bold gap-1">
            <span>Chưa có tin nhắn nào.</span>
            <span className="text-[11px]">Gửi lời chào hoặc thả Icon cho đối thủ!</span>
          </div>
        ) : (
          messages.map((m) => {
            if (m.kind === 'system') {
              return (
                <div key={m.id} className="flex justify-center">
                  <span className="px-2.5 py-0.5 rounded-full bg-zinc-900 text-[#facc15] text-[11px] font-black">
                    {m.content}
                  </span>
                </div>
              );
            }

            const isMe = m.senderId.toLowerCase() === currentUserId.toLowerCase();
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-zinc-500 px-1 mb-0.5">
                  <span>{isMe ? 'Bạn' : m.senderName}</span>
                  <span>•</span>
                  <span className="font-mono">{formatChatTime(m.sentAtUtc)}</span>
                </div>
                {m.kind === 'sticker' ? (
                  <div
                    className={`px-3.5 py-2 rounded-2xl border-2 border-zinc-900 font-black text-sm shadow-[2px_2px_0px_#111827] ${
                      isMe ? 'bg-[#facc15] text-zinc-950' : 'bg-[#fef08a] text-zinc-950'
                    }`}
                  >
                    {m.content}
                  </div>
                ) : (
                  <div
                    className={`max-w-[82%] px-3 py-1.5 rounded-2xl border-2 border-zinc-900 text-xs font-bold break-words shadow-[2px_2px_0px_#111827] ${
                      isMe
                        ? 'bg-[#3b82f6] text-white rounded-br-sm'
                        : 'bg-white text-zinc-900 rounded-bl-sm'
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
        <div className="rounded-xl border-2 border-zinc-900 bg-[#fefce8] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-zinc-700">
              {pickerTab === 'sticker'
                ? 'Chọn Icon / Sticker (gửi ngay & hiện lên Cam)'
                : 'Chọn Emoji để chèn vào tin nhắn'}
            </span>
            <button
              type="button"
              onClick={() => setPickerTab('none')}
              className="p-0.5 rounded hover:bg-zinc-200 cursor-pointer"
              aria-label="Đóng bảng icon"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {pickerTab === 'sticker' ? (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
              {SOLO_STICKER_PACK.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={sending || disabled}
                  onClick={() => void handleSendSticker(item.label)}
                  className="px-2 py-1.5 rounded-lg bg-white hover:bg-[#facc15] active:scale-95 border-2 border-zinc-900 text-xs font-black text-zinc-900 cursor-pointer transition-all truncate"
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
                  className="h-8 rounded-lg bg-white hover:bg-[#facc15] border border-zinc-300 hover:border-zinc-900 text-base flex items-center justify-center cursor-pointer transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled || sending}
          maxLength={300}
          placeholder={disabled ? 'Khán giả chỉ xem chat' : 'Nhập tin nhắn... (Space không kích timer khi đang gõ)'}
          className="neo-input flex-1 text-xs py-2"
        />
        <button
          type="submit"
          disabled={disabled || sending || !text.trim()}
          className="neo-btn bg-[#22c55e] text-zinc-950 px-3.5 py-2 text-xs flex items-center gap-1 shrink-0"
        >
          <Send className="w-3.5 h-3.5" /> Gửi
        </button>
      </form>
    </div>
  );
}
