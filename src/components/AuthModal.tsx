import { useState } from 'react';
import { X, LogIn, UserPlus } from 'lucide-react';
import { api, setStoredToken } from '../lib/api';
import type { UserDto } from '../types/api';

interface AuthModalProps {
  onClose: () => void;
  onSuccess: (user: UserDto) => void;
}

export function AuthModal({ onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ emailOrUsername, password })
          : await api.register({ email, username, displayName: displayName || username, password });
      setStoredToken(res.token);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="neo-card w-full max-w-md p-6 relative">
        <button
          onClick={onClose}
          className="neo-btn bg-white p-1.5 absolute right-4 top-4"
          aria-label="Đóng"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <div className="w-4 h-4 rounded-sm bg-[#ef4444] border-2 border-zinc-900" />
          <h2 className="text-xl font-black tracking-tight">
            {mode === 'login' ? 'Đăng nhập RubikTrainer' : 'Tạo tài khoản Cuber'}
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-5">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`neo-btn py-2 text-sm flex items-center justify-center gap-1.5 ${
              mode === 'login' ? 'bg-[#3b82f6] text-white' : 'bg-white text-zinc-900'
            }`}
          >
            <LogIn className="w-4 h-4" /> Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(null); }}
            className={`neo-btn py-2 text-sm flex items-center justify-center gap-1.5 ${
              mode === 'register' ? 'bg-[#22c55e] text-zinc-900' : 'bg-white text-zinc-900'
            }`}
          >
            <UserPlus className="w-4 h-4" /> Đăng ký
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[#fee2e2] border-2 border-zinc-900 text-xs font-bold text-[#991b1b]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-extrabold mb-1">Email hoặc Username</label>
              <input
                type="text"
                required
                value={emailOrUsername}
                onChange={(e) => setEmailOrUsername(e.target.value)}
                placeholder="kientt hoặc email@domain.com"
                className="neo-input w-full text-sm"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-extrabold mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="cuber@example.com"
                  className="neo-input w-full text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-extrabold mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="kientt"
                    className="neo-input w-full text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold mb-1">Tên hiển thị</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="KienTT"
                    className="neo-input w-full text-sm"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-extrabold mb-1">Mật khẩu</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Ít nhất 6 ký tự"
              className="neo-input w-full text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="neo-btn w-full py-2.5 bg-[#ef4444] text-white text-sm mt-2"
          >
            {loading ? 'Đang xử lý...' : mode === 'login' ? 'Vào luyện Rubik ngay' : 'Đăng ký & Bắt đầu'}
          </button>
        </form>
      </div>
    </div>
  );
}
