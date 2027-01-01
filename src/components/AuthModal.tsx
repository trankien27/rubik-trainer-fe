import { useEffect, useState } from 'react';
import { X, LogIn, UserPlus, Shield, User as UserIcon, ArrowRight } from 'lucide-react';
import { api, setAuthTokens } from '../lib/api';
import { USER_ROLE, type AuthResponse, type UserDto } from '../types/api';

export type LoginRoleMode = 'admin' | 'user';

interface AuthModalProps {
  onClose: () => void;
  onSuccess: (user: UserDto, roleMode: LoginRoleMode) => void;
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
  const [pendingAdminAuth, setPendingAdminAuth] = useState<AuthResponse | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      if (!emailOrUsername.trim()) {
        setError('Vui lòng nhập Email hoặc Username.');
        return;
      }
    } else {
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Vui lòng nhập địa chỉ Email hợp lệ.');
        return;
      }
      if (!username.trim()) {
        setError('Vui lòng nhập Username.');
        return;
      }
    }
    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }

    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ emailOrUsername, password })
          : await api.register({ email, username, displayName: displayName || username, password });

      if (mode === 'login' && res.user.role === USER_ROLE.ADMIN) {
        setPendingAdminAuth(res);
        return;
      }

      setAuthTokens(res.token, res.refreshToken);
      onSuccess(res.user, 'user');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  }

  function handleChooseRoleMode(chosen: LoginRoleMode) {
    if (!pendingAdminAuth) return;
    setAuthTokens(pendingAdminAuth.token, pendingAdminAuth.refreshToken);
    onSuccess(pendingAdminAuth.user, chosen);
    onClose();
  }

  return (
    <div
      className="rt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="rt-modal-enter neo-card w-full max-w-md p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="neo-btn bg-white p-2 absolute right-4 top-4"
          aria-label="Đóng"
        >
          <X className="w-4 h-4" />
        </button>

        {pendingAdminAuth ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 pr-8">
              <div
                className="p-2 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
              >
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black tracking-tight leading-tight">
                  Chọn chế độ đăng nhập
                </h2>
                <p className="text-xs font-semibold text-zinc-500">
                  Xin chào <span className="font-bold">{pendingAdminAuth.user.displayName}</span> — tài khoản này có quyền Quản trị viên.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => handleChooseRoleMode('admin')}
                className="neo-card-sm p-4 text-left hover:-translate-y-0.5 transition-all cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="p-2.5 rounded-xl shrink-0"
                    style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
                  >
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-black">Vào bằng Admin</div>
                    <div className="text-xs text-zinc-500">
                      Mở Admin Dashboard, quản lý tài khoản &amp; đổi mẫu giao diện hệ thống
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0 text-zinc-500" />
              </button>

              <button
                type="button"
                onClick={() => handleChooseRoleMode('user')}
                className="neo-card-sm p-4 text-left hover:-translate-y-0.5 transition-all cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 shrink-0">
                    <UserIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-black">Vào bằng User</div>
                    <div className="text-xs text-zinc-500">
                      Trải nghiệm như người chơi thường (Timer, BXH, Solo 1v1, Cẩm nang CFOP)
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0 text-zinc-500" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPendingAdminAuth(null)}
              className="w-full text-center text-xs font-bold text-zinc-500 hover:underline pt-1 cursor-pointer"
            >
              ← Quay lại đăng nhập tài khoản khác
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2.5 mb-4 pr-8">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
              >
                {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              </div>
              <h2 id="auth-modal-title" className="text-xl font-black tracking-tight">
                {mode === 'login' ? 'Đăng nhập RubikTrainer' : 'Tạo tài khoản Cuber'}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-500/10 mb-5">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(null); }}
                className={`py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-zinc-900 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <LogIn className="w-4 h-4" /> Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(null); }}
                className={`py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-zinc-900 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <UserPlus className="w-4 h-4" /> Đăng ký
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl bg-[#fee2e2] border border-red-300 text-xs font-bold text-[#991b1b]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-3">
              {mode === 'login' ? (
                <div>
                  <label htmlFor="auth-email-username" className="block text-xs font-extrabold mb-1">
                    Email hoặc Username
                  </label>
                  <input
                    id="auth-email-username"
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
                    <label htmlFor="auth-email" className="block text-xs font-extrabold mb-1">
                      Email
                    </label>
                    <input
                      id="auth-email"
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
                      <label htmlFor="auth-username" className="block text-xs font-extrabold mb-1">
                        Username
                      </label>
                      <input
                        id="auth-username"
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="kientt"
                        className="neo-input w-full text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="auth-display-name" className="block text-xs font-extrabold mb-1">
                        Tên hiển thị
                      </label>
                      <input
                        id="auth-display-name"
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
                <label htmlFor="auth-password" className="block text-xs font-extrabold mb-1">
                  Mật khẩu
                </label>
                <input
                  id="auth-password"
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
                className="neo-btn w-full py-2.5 text-sm mt-2"
                style={{ backgroundColor: 'var(--rt-accent)', color: 'var(--rt-accent-fg)' }}
              >
                {loading ? 'Đang xử lý...' : mode === 'login' ? 'Vào luyện Rubik ngay' : 'Đăng ký & Bắt đầu'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
