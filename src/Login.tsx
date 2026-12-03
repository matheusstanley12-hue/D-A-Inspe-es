import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Lock, Eye, EyeOff, User, ArrowRight, Key, CheckCircle, Moon, Sun, Mail, LogIn, Shield } from 'react-feather';
import logoUrl from './assets/logo.jpg';
import logoTightUrl from './assets/logo-tight.png';
import profluxBgUrl from './assets/proflux-bg.png';

export interface PendingFirstAccessUser {
  email: string;
  name: string;
  role: 'gestor' | 'inspetor' | 'cliente';
}

interface LoginProps {
  onLogin: (email: string, pass: string) => void;
  error: string;
  onSelectRole?: (role: 'gestor' | 'inspetor' | 'cliente') => void;
  isMobileApp?: boolean;
  isLoggingIn?: boolean;
  pendingFirstAccess?: PendingFirstAccessUser | null;
  onConfirmNewPassword?: (newPassword: string) => void;
  onCancelFirstAccess?: () => void;
  onStartFirstAccess?: (email: string) => void;
}

const REMEMBER_EMAIL_KEY = 'da_remember_email';

function detectNativeApk(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore
  }
  return (
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.port === '')
  );
}

const Login = ({
  onLogin,
  error,
  isMobileApp,
  isLoggingIn = false,
  pendingFirstAccess = null,
  onConfirmNewPassword,
  onCancelFirstAccess,
  onStartFirstAccess,
}: LoginProps) => {
  const useApkLogin = isMobileApp ?? detectNativeApk();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark') || true;
    }
    return true;
  });

  // Estados para Troca de Senha no 1º Acesso (quando entra com a senha padrão 123456)
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordChangeError, setPasswordChangeError] = useState('');

  const toggleDarkMode = () => {
    document.documentElement.classList.toggle('dark');
    setIsDark(document.documentElement.classList.contains('dark'));
  };

  const handlePasswordChangeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeError('');
    const cleanNew = newPassword.trim();
    const cleanConfirm = confirmNewPassword.trim();

    if (cleanNew.length < 4) {
      setPasswordChangeError('A nova senha deve ter no mínimo 4 caracteres.');
      return;
    }
    if (cleanNew === '123456') {
      setPasswordChangeError('Escolha uma senha diferente da senha padrão inicial (123456).');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setPasswordChangeError('A confirmação não confere com a nova senha.');
      return;
    }

    onConfirmNewPassword?.(cleanNew);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (rememberMe && email.trim()) {
        localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
      } else {
        localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
    } catch {
      // ignore
    }
    onLogin(email, password);
  };

  // ============================================================================
  // 1. TELA DE LOGIN PADRÃO DO APK (App Android/Capacitor)
  // ============================================================================
  if (useApkLogin) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center relative bg-gradient-to-br from-[#06101e] via-[#0a192f] to-[#040b15] p-4 select-none overflow-y-auto">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-[420px] bg-[#0c1b30] rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] border border-[#172d4d] p-7 sm:p-8 relative z-10 backdrop-blur-md transition-all my-auto">
          <button
            type="button"
            onClick={toggleDarkMode}
            className="absolute top-5 right-5 p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors border border-white/10 cursor-pointer"
            title="Alternar Tema"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <div className="flex flex-col items-center mb-6">
            <div className="w-28 h-28 bg-white rounded-2xl p-2.5 shadow-lg border border-slate-200 flex items-center justify-center">
              <img
                src={logoUrl}
                alt="D&A Inspeções"
                className="w-full h-full object-contain"
              />
            </div>
            <h2 className="text-xl font-extrabold text-white mt-4 text-center tracking-tight">
              D&amp;A Inspeções
            </h2>
            <p className="text-xs text-slate-400 text-center mt-1 font-medium">
              Sistema de Gestão &amp; Portal do Cliente
            </p>
          </div>

          {pendingFirstAccess ? (
            <div className="animate-[fadeIn_0.2s_ease-out]">
              <div className="mb-4 text-center">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider bg-blue-500/15 text-blue-300 border border-blue-400/30 px-3 py-1 rounded-full mb-2">
                  <Key size={12} /> 1º Acesso • Nova Senha Pessoal
                </span>
                <h3 className="text-base font-bold text-white leading-tight">
                  Olá, {pendingFirstAccess.name}!
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Por segurança, defina sua nova senha pessoal para substituir a senha padrão (123456).
                </p>
              </div>

              {passwordChangeError && (
                <div className="mb-4 p-3 bg-red-950/60 border border-red-800 text-red-300 text-xs rounded-xl text-center font-medium">
                  {passwordChangeError}
                </div>
              )}

              <form onSubmit={handlePasswordChangeSubmit} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Nova Senha Pessoal
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Lock size={15} className="text-slate-400" />
                    </div>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="block w-full pl-10 pr-11 py-3 bg-[#13233c] border border-[#1e3558] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
                      placeholder="Mínimo de 4 dígitos"
                      required
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-200 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Confirmar Nova Senha
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <CheckCircle size={15} className="text-slate-400" />
                    </div>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      className="block w-full pl-10 pr-4 py-3 bg-[#13233c] border border-[#1e3558] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
                      placeholder="Repita sua nova senha"
                      required
                    />
                  </div>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="submit"
                    className="w-full py-3.5 px-4 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle size={16} />
                    <span>Salvar Nova Senha e Entrar</span>
                  </button>
                  <button
                    type="button"
                    onClick={onCancelFirstAccess}
                    className="w-full py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer text-center"
                  >
                    Voltar para o Login
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 p-3 bg-[#2d1217] border border-[#6b1e28] text-[#ff808b] text-xs rounded-xl text-center font-medium leading-relaxed">
                  {error}
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wider">
                    USUÁRIO OU E-MAIL
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Mail size={16} className="text-slate-400" />
                    </div>
                    <input
                      type="text"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      inputMode="email"
                      className="block w-full pl-10 pr-3.5 py-3 bg-[#13233c] border border-[#1e3558] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
                      placeholder="seu.email@exemplo.com"
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      SENHA
                    </label>
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        alert('Para redefinir sua senha, entre em contato com o Gestor do sistema.');
                      }}
                      className="text-xs text-blue-400 hover:text-blue-300 hover:underline"
                    >
                      Esqueceu a senha?
                    </a>
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Lock size={16} className="text-slate-400" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="block w-full pl-10 pr-11 py-3 bg-[#13233c] border border-[#1e3558] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
                      placeholder="Digite sua senha"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-200 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="w-full py-3.5 px-4 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-60 disabled:cursor-wait shadow-lg shadow-blue-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isLoggingIn ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Entrando...</span>
                      </>
                    ) : (
                      <>
                        <LogIn size={17} />
                        <span>Entrar no Sistema</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </>
          )}

          <div className="mt-7 pt-4 border-t border-[#172d4d] flex items-center justify-center text-[11px] text-slate-400 gap-1.5">
            <Shield size={14} className="text-emerald-400" />
            <span>Ambiente Seguro • D&amp;A Inspeções</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 2. TELA DE LOGIN DO SITE (Modelo PROFLUX / D&A)
  // ============================================================================
  return (
    <div className="min-h-screen w-full flex items-center justify-center relative bg-gradient-to-br from-[#e6eef8] via-[#f6f9fc] to-[#dde7f4] p-3 sm:p-6 select-none overflow-y-auto">
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[550px] h-[220px] bg-amber-100/45 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-16 w-[420px] h-[420px] bg-blue-300/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-16 w-[420px] h-[420px] bg-sky-300/20 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-[960px] md:h-[550px] md:max-h-[88vh] bg-[#03132b] rounded-[22px] p-2.5 shadow-[0_24px_60px_-12px_rgba(3,19,43,0.45)] border border-[#0e2a52] flex flex-col md:flex-row items-stretch relative z-10 overflow-hidden my-auto">

        {/* Painel Esquerdo / Topo: PROFLUX Tecnologia */}
        <div
          className="w-full md:w-[46%] relative bg-[#03132b] rounded-t-[14px] md:rounded-tr-none md:rounded-l-[14px] overflow-hidden flex flex-col justify-between px-6 py-5 md:px-7 md:py-6 text-white bg-cover bg-right"
          style={{ backgroundImage: `url(${profluxBgUrl})` }}
        >
          <div className="absolute inset-0 bg-[#03132b]/85 md:bg-[#03132b]/70 pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-3 md:mb-4">
              <svg viewBox="0 0 115 95" className="h-11 sm:h-14 w-auto shrink-0 drop-shadow-[0_3px_8px_rgba(0,0,0,0.5)]">
                <defs>
                  <linearGradient id="pfSilver" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="45%" stopColor="#d8e1eb" />
                    <stop offset="75%" stopColor="#93a3b5" />
                    <stop offset="100%" stopColor="#e2e8f0" />
                  </linearGradient>
                  <linearGradient id="pfWave1" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0066db" />
                    <stop offset="100%" stopColor="#38a8ff" />
                  </linearGradient>
                  <linearGradient id="pfWave2" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0088ff" />
                    <stop offset="100%" stopColor="#5cc0ff" />
                  </linearGradient>
                </defs>
                <path
                  d="M36 8 H78 C98 8 109 19 109 36 C109 53 96 64 76 64 H54 L42 88 H21 L36 56 H52 L57 48 H74 C84 48 90 43 90 36 C90 29 84 24 74 24 H49 L44 35 H25 L36 8 Z"
                  fill="url(#pfSilver)"
                />
                <path
                  d="M4 44 C22 50 38 30 62 32 C74 33 82 38 86 42 C76 39 65 38 52 42 C34 48 20 56 4 44 Z"
                  fill="url(#pfWave1)"
                />
                <path
                  d="M8 55 C26 60 42 40 66 41 C76 42 82 45 85 48 C75 46 64 46 50 52 C32 60 20 65 8 55 Z"
                  fill="url(#pfWave2)"
                />
              </svg>

              <div className="flex flex-col">
                <div className="text-[22px] sm:text-[28px] font-black tracking-wider leading-none flex items-center">
                  <span className="text-white">PRO</span>
                  <span className="text-[#1d8cf8]">FLUX</span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 mt-1 sm:mt-1.5">
                  <span className="h-[1.5px] flex-1 bg-white/75" />
                  <span className="text-[8px] sm:text-[9.5px] font-bold tracking-[0.28em] text-white/90">
                    TECNOLOGIA
                  </span>
                  <span className="h-[1.5px] flex-1 bg-white/75" />
                </div>
              </div>
            </div>

            <p className="text-[13px] sm:text-[15px] leading-snug text-white/95 font-normal mb-3 md:mb-5">
              Sistema inteligente para{' '}
              <span className="font-extrabold text-[#2997ff]">gestão</span> e{' '}
              <span className="font-extrabold text-[#2997ff]">inspeções.</span>
            </p>

            <div className="hidden md:block space-y-3.5">
              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#072146]/90 border border-[#1d4c8c]/70 flex items-center justify-center shrink-0 shadow-inner">
                  <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="8" y1="13" x2="16" y2="13" />
                    <line x1="8" y1="17" x2="13" y2="17" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-[11px] sm:text-[12.5px] font-bold text-white leading-tight">
                    Gestão de inspeções
                  </h3>
                  <p className="text-[9.5px] sm:text-[11px] text-slate-300/90 leading-tight mt-0.5 hidden sm:block">
                    Planejamento e execução com mais eficiência.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#072146]/90 border border-[#1d4c8c]/70 flex items-center justify-center shrink-0 shadow-inner">
                  <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-[11px] sm:text-[12.5px] font-bold text-white leading-tight">
                    Controle de ativos
                  </h3>
                  <p className="text-[9.5px] sm:text-[11px] text-slate-300/90 leading-tight mt-0.5 hidden sm:block">
                    Histórico, manutenções e conformidade.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#072146]/90 border border-[#1d4c8c]/70 flex items-center justify-center shrink-0 shadow-inner">
                  <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="4" y1="20" x2="20" y2="20" />
                    <rect x="6" y="13" width="2.5" height="7" rx="0.5" />
                    <rect x="10.75" y="9" width="2.5" height="11" rx="0.5" />
                    <rect x="15.5" y="5" width="2.5" height="15" rx="0.5" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-[11px] sm:text-[12.5px] font-bold text-white leading-tight">
                    Indicadores em tempo real
                  </h3>
                  <p className="text-[9.5px] sm:text-[11px] text-slate-300/90 leading-tight mt-0.5 hidden sm:block">
                    Dados para decisões mais assertivas.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#072146]/90 border border-[#1d4c8c]/70 flex items-center justify-center shrink-0 shadow-inner">
                  <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="3" width="6" height="5" rx="1" />
                    <rect x="4" y="15" width="6" height="5" rx="1" />
                    <rect x="14" y="15" width="6" height="5" rx="1" />
                    <path d="M12 8v4m-5 3v-3h10v3" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-[11px] sm:text-[12.5px] font-bold text-white leading-tight">
                    Acompanhamento de processos
                  </h3>
                  <p className="text-[9.5px] sm:text-[11px] text-slate-300/90 leading-tight mt-0.5 hidden sm:block">
                    Mais controle e rastreabilidade em todas as etapas.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-2 hidden md:block">
            <div className="w-8 h-[2px] bg-[#2997ff] mb-2" />
            <p className="text-[13.5px] text-white font-normal tracking-tight">
              Tecnologia que <span className="font-extrabold text-[#2997ff]">impulsiona resultados.</span>
            </p>
          </div>
        </div>

        {/* Painel Direito: Formulário de Acesso D&A Inspeções */}
        <div className="w-full md:w-[54%] bg-white rounded-b-[16px] md:rounded-b-none md:rounded-r-[16px] px-6 sm:px-10 py-6 flex flex-col justify-between shadow-xl overflow-y-auto">
          <div>
            <div className="flex justify-center mb-3">
              <img
                src={logoTightUrl || logoUrl}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = logoUrl;
                }}
                alt="D&A Inspeções"
                className="h-16 sm:h-20 max-w-[220px] object-contain"
              />
            </div>

            {pendingFirstAccess ? (
              <div className="animate-[fadeIn_0.2s_ease-out]">
                <div className="mb-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-full mb-2">
                    <Key size={12} /> Primeiro Acesso • Criar Senha
                  </span>
                  <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0b192c] tracking-tight leading-tight">
                    Olá, {pendingFirstAccess.name}!
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Crie sua nova senha pessoal para ter acesso ao sistema ({pendingFirstAccess.role === 'inspetor' ? 'Painel do Inspetor' : pendingFirstAccess.role === 'cliente' ? 'Portal do Cliente' : 'Painel de Gestão'}).
                  </p>
                </div>

                {passwordChangeError && (
                  <div className="mb-3 p-2.5 bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl text-center font-medium">
                    {passwordChangeError}
                  </div>
                )}

                <form onSubmit={handlePasswordChangeSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nova Senha Pessoal
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                        <Lock size={15} className="text-slate-400" />
                      </div>
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="block w-full pl-10 pr-11 py-2.5 bg-[#eef3f9] border border-[#d5e0ee] rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0c3266]/20 focus:border-[#0c3266] focus:bg-white transition-all"
                        placeholder="Digite sua nova senha (mínimo 4 dígitos)"
                        required
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                        tabIndex={-1}
                      >
                        {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Confirmar Nova Senha
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                        <CheckCircle size={15} className="text-slate-400" />
                      </div>
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        className="block w-full pl-10 pr-4 py-2.5 bg-[#eef3f9] border border-[#d5e0ee] rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0c3266]/20 focus:border-[#0c3266] focus:bg-white transition-all"
                        placeholder="Repita sua nova senha"
                        required
                      />
                    </div>
                  </div>

                  <div className="pt-1 flex flex-col gap-2">
                    <button
                      type="submit"
                      className="w-full py-3 px-6 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] shadow-lg shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle size={17} />
                      <span>Salvar Nova Senha e Entrar</span>
                    </button>
                    <button
                      type="button"
                      onClick={onCancelFirstAccess}
                      className="w-full py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    >
                      Voltar para o Login
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <>
                <div className="mb-3 sm:mb-4">
                  <h1 className="text-[24px] sm:text-[28px] font-extrabold text-[#0b192c] tracking-tight leading-tight">
                    Bem-vindo de volta!
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-1">
                    Acesse o sistema fornecido pela <strong className="text-slate-700">PROFLUX</strong> para a D&amp;A.
                  </p>
                </div>

                {error && (
                  <div className="mb-3 p-2.5 bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl text-center font-medium">
                    {error}
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Usuário
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                        <User size={15} className="text-slate-400" />
                      </div>
                      <input
                        type="text"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        inputMode="email"
                        className="block w-full pl-10 pr-4 py-2.5 bg-[#eef3f9] border border-[#d5e0ee] rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0c3266]/20 focus:border-[#0c3266] focus:bg-white transition-all"
                        placeholder="seu.email@deainspecoes.com.br"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Senha
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                        <Lock size={15} className="text-slate-400" />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="block w-full pl-10 pr-11 py-2.5 bg-[#eef3f9] border border-[#d5e0ee] rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0c3266]/20 focus:border-[#0c3266] focus:bg-white transition-all"
                        placeholder="Digite sua senha"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-[#1a66cc] accent-[#1a66cc] focus:ring-[#1a66cc]"
                      />
                      <span className="text-xs text-slate-600">Lembrar-me</span>
                    </label>

                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        alert('Para redefinir sua senha, entre em contato com o administrador do sistema.');
                      }}
                      className="text-xs font-semibold text-[#185adb] hover:text-[#0d3b94] hover:underline"
                    >
                      Esqueci minha senha
                    </a>
                  </div>

                  <div className="pt-1.5 flex flex-col gap-2">
                    <button
                      type="submit"
                      disabled={isLoggingIn}
                      className="w-full py-3 px-6 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-[#0e3975] via-[#092752] to-[#051633] hover:from-[#13468f] hover:via-[#0c3268] hover:to-[#071f45] active:scale-[0.99] disabled:opacity-60 disabled:cursor-wait shadow-lg shadow-[#092752]/30 transition-all flex items-center justify-center relative cursor-pointer"
                    >
                      {isLoggingIn ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                          <span>Entrando...</span>
                        </>
                      ) : (
                        <>
                          <span>Entrar</span>
                          <ArrowRight size={17} className="absolute right-5 text-white/90" />
                        </>
                      )}
                    </button>

                    {onStartFirstAccess && (
                      <button
                        type="button"
                        onClick={() => onStartFirstAccess(email)}
                        className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold text-blue-700 bg-blue-50/90 hover:bg-blue-100 border border-blue-200/80 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Key size={13} className="text-blue-600" />
                        <span>Primeiro Acesso? Criar Nova Senha</span>
                      </button>
                    )}
                  </div>
                </form>
              </>
            )}
          </div>

          <div className="pt-4 text-center border-t border-slate-100 mt-4 md:mt-2">
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-600 mb-1">
              <Shield size={13} className="text-emerald-500" />
              <span>Ambiente Seguro Proflux</span>
            </div>
            <p className="text-[11px] text-slate-400">
              © 2026 PROFLUX Tecnologia. Todos os direitos reservados.
            </p>
            <a
              href="https://www.profluxtecnologia.com.br"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold text-[#144b96] hover:text-[#0a2958] hover:underline mt-0.5 inline-block transition-colors cursor-pointer"
            >
              www.profluxtecnologia.com.br
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
