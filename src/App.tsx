import { useState, useEffect } from 'react';
import Login, { type PendingFirstAccessUser } from './Login';
import AdminView from './AdminView';
import InspectorMobileApp from './InspectorMobileApp';
import ClientPortal from './ClientPortal';
import ClientPortalMG from './ClientPortalMG';
import DevUserSelectScreen from './components/DevUserSelectScreen';
import { Terminal } from 'react-feather';
import { supabase } from './supabaseClient';
import toast, { Toaster } from 'react-hot-toast';
import {
  findSystemUserByEmail,
  updateUserPassword,
  syncFromServer,
  DEFAULT_INITIAL_PASSWORD,
  MASTER_DEV_EMAIL,
  getActiveUnit,
  setActiveUnit,
  UNIT_CHANGE_EVENT,
  type OperationalUnit,
  type SystemUser
} from './stores/formulariosStore';
import { verifyMasterDevPassword, verifyUserPassword } from './utils/passwordHash';

interface InitialSessionState {
  isAuthenticated: boolean;
  isMasterDev: boolean;
  showDevUserSelector: boolean;
  role: 'gestor' | 'inspetor' | 'cliente' | null;
  email: string;
  unit: OperationalUnit;
  resolvedUnitToSync: OperationalUnit | null;
}

function readInitialSavedSession(): InitialSessionState {
  const fallbackUnit = getActiveUnit();
  try {
    const savedSessionRaw = localStorage.getItem('da_active_session');
    if (savedSessionRaw) {
      const saved = JSON.parse(savedSessionRaw);

      if (saved?.isMasterDev || saved?.email === MASTER_DEV_EMAIL) {
        return {
          isAuthenticated: true,
          isMasterDev: true,
          showDevUserSelector: true,
          role: null,
          email: '',
          unit: fallbackUnit,
          resolvedUnitToSync: null,
        };
      }

      if (saved?.email && saved?.role) {
        const user = findSystemUserByEmail(saved.email, false);
        if (!user || user.status !== 'inativo') {
          const email = user?.email || saved.email;
          const resolvedUnit: OperationalUnit =
            saved.unit ||
            (saved.role !== 'cliente' && user?.unit === 'TODAS'
              ? 'TODAS'
              : user?.unit && user.unit !== 'TODAS'
              ? user.unit
              : email.toLowerCase().includes('.mg') || (user?.company && user.company.toLowerCase().includes('vale'))
              ? 'MG'
              : 'SP');
          return {
            isAuthenticated: true,
            isMasterDev: false,
            showDevUserSelector: false,
            role: saved.role,
            email,
            unit: resolvedUnit,
            resolvedUnitToSync: resolvedUnit,
          };
        }
      }
    }
  } catch {
    // ignore
  }

  return {
    isAuthenticated: false,
    isMasterDev: false,
    showDevUserSelector: false,
    role: null,
    email: '',
    unit: fallbackUnit,
    resolvedUnitToSync: null,
  };
}

function App() {
  const [initialSession] = useState<InitialSessionState>(() => readInitialSavedSession());
  const [isAuthenticated, setIsAuthenticated] = useState(initialSession.isAuthenticated);
  const [userRole, setUserRole] = useState<'gestor' | 'inspetor' | 'cliente' | null>(initialSession.role);
  const [userEmail, setUserEmail] = useState(initialSession.email);
  const [activeUnit, setActiveUnitState] = useState<OperationalUnit>(initialSession.unit);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [pendingFirstAccess, setPendingFirstAccess] = useState<PendingFirstAccessUser | null>(null);

  useEffect(() => {
    const onUnit = () => setActiveUnitState(getActiveUnit());
    window.addEventListener(UNIT_CHANGE_EVENT, onUnit);
    return () => window.removeEventListener(UNIT_CHANGE_EVENT, onUnit);
  }, []);

  // Controle Exclusivo do Programador do Sistema (Matheus Stanley)
  const [isMasterDevLoggedIn, setIsMasterDevLoggedIn] = useState(initialSession.isMasterDev);
  const [showDevUserSelector, setShowDevUserSelector] = useState(initialSession.showDevUserSelector);

  useEffect(() => {
    if (initialSession.resolvedUnitToSync && initialSession.resolvedUnitToSync !== getActiveUnit()) {
      setActiveUnit(initialSession.resolvedUnitToSync);
    }

    // Check if there is an active Supabase session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        const email = session.user.email || '';
        if (email.trim().toLowerCase() === MASTER_DEV_EMAIL) {
          setIsMasterDevLoggedIn(true);
          setShowDevUserSelector(true);
          setIsAuthenticated(true);
          return;
        }

        const localUser = findSystemUserByEmail(email, false);
        const metadataRole = session.user.user_metadata?.role || localUser?.role;
        const role: 'gestor' | 'inspetor' | 'cliente' =
          metadataRole === 'inspetor'
            ? 'inspetor'
            : metadataRole === 'cliente'
            ? 'cliente'
            : email.includes('inspetor')
            ? 'inspetor'
            : email.includes('cliente')
            ? 'cliente'
            : 'gestor';

        const metadataUnit = session.user.user_metadata?.unit || localUser?.unit;
        const resolvedUnit: OperationalUnit =
          role !== 'cliente' && metadataUnit === 'TODAS'
            ? 'TODAS'
            : metadataUnit && metadataUnit !== 'TODAS'
            ? metadataUnit
            : email.toLowerCase().includes('.mg') || email.toLowerCase().includes('bh') || (localUser?.company && localUser.company.toLowerCase().includes('vale'))
            ? 'MG'
            : 'SP';
        setActiveUnit(resolvedUnit);

        setUserRole(role);
        setUserEmail(email);
        setIsAuthenticated(true);
      }
    }).catch((err) => {
      console.warn('Supabase getSession network status:', err?.message || err);
    });
  }, [initialSession.resolvedUnitToSync]);

  const handleLogin = async (email: string, pass: string) => {
    setLoginError('');
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = pass.trim();

    if (!cleanEmail || !cleanPass) {
      setLoginError('Por favor, preencha o usuário e a senha.');
      return;
    }

    // Acesso Exclusivo do Programador Master do Sistema (Matheus Stanley)
    // Mostra antes de acessar o APK a tela de seleção de qual usuário deseja visualizar
    if (cleanEmail === MASTER_DEV_EMAIL || cleanEmail === 'matheus.stanley12' || cleanEmail === 'matheus') {
      if (verifyMasterDevPassword(cleanPass)) {
        supabase.auth.signInWithPassword({ email: MASTER_DEV_EMAIL, password: cleanPass }).catch(() => {});
        setIsMasterDevLoggedIn(true);
        setShowDevUserSelector(true);
        setIsAuthenticated(true);
        setLoginError('');
        try {
          localStorage.setItem('da_active_session', JSON.stringify({ email: MASTER_DEV_EMAIL, isMasterDev: true }));
        } catch {}
        toast.success('Olá, Matheus! Selecione o usuário que deseja acessar no app.');
        return;
      } else {
        setLoginError('Senha incorreta. Verifique sua senha de desenvolvedor.');
        return;
      }
    }

    // 1. Sempre sincronizar primeiro com o servidor para garantir que se o usuário já trocou a senha
    // em outro computador/navegador (ou se o Gestor resetou a senha), este dispositivo receba o estado atualizado!
    setIsLoggingIn(true);
    try {
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        await Promise.race([
          syncFromServer(),
          new Promise(resolve => setTimeout(resolve, 4000)),
        ]);
      }

      let registeredUser = findSystemUserByEmail(cleanEmail, false);

      if (registeredUser) {
        if (registeredUser.status === 'inativo') {
          setLoginError('Este usuário está inativo. Entre em contato com o Gestor.');
          return;
        }

        const mappedRole: 'gestor' | 'inspetor' | 'cliente' =
          registeredUser.role === 'inspetor'
            ? 'inspetor'
            : registeredUser.role === 'cliente'
            ? 'cliente'
            : 'gestor';

        // Determinação da unidade do usuário (BH / MG, SP ou TODAS para inspetores/gestores multi-unidade)
        let resolvedUnit: OperationalUnit = 'SP';
        if (mappedRole !== 'cliente' && registeredUser.unit === 'TODAS') {
          resolvedUnit = 'TODAS';
        } else if (registeredUser.unit && registeredUser.unit !== 'TODAS') {
          resolvedUnit = registeredUser.unit;
        } else if (
          registeredUser.email.toLowerCase().includes('.mg') ||
          registeredUser.email.toLowerCase().includes('bh') ||
          (registeredUser.company && registeredUser.company.toLowerCase().includes('vale'))
        ) {
          resolvedUnit = 'MG';
        }

        // Validação da senha cadastrada localmente/sincronizada (via hash SHA-256 ou senha inicial padrão)
        if (!verifyUserPassword(registeredUser, cleanPass, DEFAULT_INITIAL_PASSWORD)) {
          // Caso o usuário tenha trocado a senha em outro computador em outra rede (via Supabase),
          // verificamos no Supabase se a nova senha pessoal digitada é válida!
          try {
            const { data, error } = await supabase.auth.signInWithPassword({
              email: registeredUser.email,
              password: cleanPass,
            });
            if (!error && data?.user && cleanPass !== DEFAULT_INITIAL_PASSWORD) {
              // Senha pessoal confirmada na nuvem! Atualiza localmente para nunca mais pedir troca de 1º acesso neste dispositivo
              const syncedUser = updateUserPassword(registeredUser.email, cleanPass);
              setActiveUnit(resolvedUnit);
              setUserRole(mappedRole);
              setUserEmail(registeredUser.email);
              setIsAuthenticated(true);
              setLoginError('');
              try {
                localStorage.setItem('da_active_session', JSON.stringify({ email: registeredUser.email, role: mappedRole, unit: resolvedUnit }));
              } catch {}
              toast.success(`Bem-vindo(a), ${syncedUser?.name || registeredUser.name}! Acesso liberado.`);
              return;
            }
          } catch {
            // ignore se offline
          }

          setLoginError(
            registeredUser.mustChangePassword
              ? `Senha incorreta. Para o primeiro acesso utilize a senha padrão fornecida pelo Gestor (${DEFAULT_INITIAL_PASSWORD}).`
              : 'Senha incorreta. Verifique sua senha e tente novamente.'
          );
          return;
        }

        // Se neste computador o registro ainda for o padrão inicial (updatedAt === 0 e mustChangePassword === true),
        // consultamos o Supabase para checar se o usuário já trocou a senha em outro computador
        if (registeredUser.mustChangePassword && (!registeredUser.updatedAt || registeredUser.updatedAt === 0)) {
          try {
            const { data } = await supabase.auth.signInWithPassword({
              email: registeredUser.email,
              password: cleanPass,
            });
            if (data?.user && data.user.user_metadata?.must_change_password === false) {
              // Usuário já havia concluído o 1º acesso em outro computador
              registeredUser = updateUserPassword(registeredUser.email, cleanPass) || registeredUser;
            }
          } catch {
            // ignore se offline
          }
        }

        // Se o usuário estiver com troca obrigatória no 1º acesso ativa (primeira vez real ou após reset do Gestor)
        if (registeredUser.mustChangePassword) {
          // Inicia sessão no Supabase em background (se existir) para permitir atualizar a senha na nuvem
          supabase.auth.signInWithPassword({
            email: registeredUser.email,
            password: DEFAULT_INITIAL_PASSWORD,
          }).catch(() => {});

          setPendingFirstAccess({
            email: registeredUser.email,
            name: registeredUser.name,
            role: mappedRole,
          });
          toast('Primeiro acesso! Crie sua nova senha pessoal para continuar.', { icon: '🔐' });
          return;
        }

        // Garante sessão autenticada no Supabase para sincronização com RLS rigoroso
        supabase.auth
          .signInWithPassword({ email: registeredUser.email, password: cleanPass })
          .then(({ data, error }) => {
            if (!error && data?.user) {
              syncFromServer().catch(() => {});
            }
          })
          .catch(() => {});

        setActiveUnit(resolvedUnit);
        setUserRole(mappedRole);
        setUserEmail(registeredUser.email);
        setIsAuthenticated(true);
        setLoginError('');
        try {
          localStorage.setItem(
            'da_active_session',
            JSON.stringify({
              email: registeredUser.email,
              role: mappedRole,
              unit: resolvedUnit,
            })
          );
        } catch {}

        if (mappedRole === 'cliente') {
          toast.success(
            `Bem-vindo(a), ${registeredUser.name}! Direcionando ao Portal do Cliente (${resolvedUnit === 'MG' ? 'Polo Belo Horizonte • BH' : 'Polo São Paulo • SP'}).`
          );
        } else {
          toast.success(`Bem-vindo(a), ${registeredUser.name}! Acesso liberado.`);
        }
        return;
      }

      // 2. Caso o e-mail não esteja na base local, valida estritamente no Supabase (sem permitir qualquer senha!)
      let authenticated = false;
      let determinedRole: 'gestor' | 'inspetor' | 'cliente' = 'gestor';
      let userName = cleanEmail.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || 'Usuário';
      let mustChangeFromSupabase = false;
      let metadataUnit: OperationalUnit | undefined;

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: cleanPass
        });

        if (!error && data?.user) {
          const metadataRole = data.user.user_metadata?.role;
          userName = data.user.user_metadata?.name || userName;
          metadataUnit = data.user.user_metadata?.unit;
          mustChangeFromSupabase = Boolean(data.user.user_metadata?.must_change_password);
          determinedRole = metadataRole === 'inspetor'
            ? 'inspetor'
            : metadataRole === 'cliente'
            ? 'cliente'
            : cleanEmail.includes('inspetor')
            ? 'inspetor'
            : cleanEmail.includes('cliente')
            ? 'cliente'
            : 'gestor';
          authenticated = true;
        }
      } catch (err: any) {
        console.warn('Supabase indisponível no momento:', err);
      }

      if (authenticated) {
        if (cleanPass === DEFAULT_INITIAL_PASSWORD || mustChangeFromSupabase) {
          setPendingFirstAccess({
            email: cleanEmail,
            name: userName,
            role: determinedRole,
          });
          toast('Primeiro acesso com senha padrão (123456)! Crie sua nova senha agora.', { icon: '🔐' });
          return;
        }

        // Usuário já possui senha pessoal definida no Supabase: sincroniza para nunca mais pedir troca de 1º acesso
        updateUserPassword(cleanEmail, cleanPass);
        const resolvedUnit: OperationalUnit =
          metadataUnit && metadataUnit !== 'TODAS'
            ? metadataUnit
            : cleanEmail.includes('.mg') || cleanEmail.includes('bh')
            ? 'MG'
            : 'SP';
        setActiveUnit(resolvedUnit);
        setUserRole(determinedRole);
        setUserEmail(cleanEmail);
        setIsAuthenticated(true);
        setLoginError('');
        try {
          localStorage.setItem('da_active_session', JSON.stringify({ email: cleanEmail, role: determinedRole, unit: resolvedUnit }));
        } catch {}
        syncFromServer().catch(() => {});
        toast.success(`Bem-vindo ao D&A Inspeções! Acesso liberado.`);
      } else {
        setLoginError('Usuário não encontrado ou senha incorreta.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleDevSelectUser = (user: SystemUser) => {
    const mappedRole: 'gestor' | 'inspetor' | 'cliente' =
      user.role === 'inspetor' ? 'inspetor' : user.role === 'cliente' ? 'cliente' : 'gestor';
    setUserEmail(user.email);
    setUserRole(mappedRole);
    const resolvedUnit: OperationalUnit =
      mappedRole !== 'cliente' && user.unit === 'TODAS'
        ? 'TODAS'
        : user.unit && user.unit !== 'TODAS'
        ? user.unit
        : user.email.toLowerCase().includes('.mg') || (user.company && user.company.toLowerCase().includes('vale'))
        ? 'MG'
        : 'SP';
    setActiveUnit(resolvedUnit);
    setShowDevUserSelector(false);
    toast.success(`Visualizando como: ${user.name} (${mappedRole.toUpperCase()} - Polo ${resolvedUnit})`);
  };

  const handleConfirmNewPassword = async (newPass: string) => {
    if (!pendingFirstAccess) return;

    const targetEmail = pendingFirstAccess.email;
    const targetRole = pendingFirstAccess.role;
    const targetName = pendingFirstAccess.name;

    // Atualiza na store local e sincroniza com o servidor
    const updatedUser = updateUserPassword(targetEmail, newPass);

    // Tenta atualizar também no Supabase (garante sessão antes de atualizar ou provisiona usuário inicial)
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
          email: targetEmail,
          password: DEFAULT_INITIAL_PASSWORD,
        });
        if (signInErr || !signInData?.session) {
          await supabase.auth.signUp({
            email: targetEmail,
            password: newPass,
            options: {
              data: {
                name: targetName,
                role: targetRole,
                must_change_password: false,
              },
            },
          });
        } else {
          await supabase.auth.updateUser({
            password: newPass,
            data: { must_change_password: false },
          });
        }
      } else {
        await supabase.auth.updateUser({
          password: newPass,
          data: { must_change_password: false },
        });
      }
      syncFromServer().catch(() => {});
    } catch {
      // ignore se offline
    }

    const existingUser = findSystemUserByEmail(targetEmail);
    const resolvedUnit: OperationalUnit =
      targetRole !== 'cliente' && existingUser?.unit === 'TODAS'
        ? 'TODAS'
        : existingUser?.unit && existingUser.unit !== 'TODAS'
        ? existingUser.unit
        : targetEmail.toLowerCase().includes('.mg') || (existingUser?.company && existingUser.company.toLowerCase().includes('vale'))
        ? 'MG'
        : 'SP';
    setActiveUnit(resolvedUnit);

    setPendingFirstAccess(null);
    setUserRole(targetRole);
    setUserEmail(targetEmail);
    setIsAuthenticated(true);
    setLoginError('');
    try {
      localStorage.setItem('da_active_session', JSON.stringify({ email: targetEmail, role: targetRole, unit: resolvedUnit }));
    } catch {
      // ignore
    }
    toast.success(`Senha alterada com sucesso! Bem-vindo(a), ${updatedUser?.name || targetName}!`);
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setIsMasterDevLoggedIn(false);
    setShowDevUserSelector(false);
    setUserRole(null);
    setUserEmail('');
    setLoginError('');
    setPendingFirstAccess(null);

    try {
      localStorage.removeItem('da_active_session');
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('sb-')) {
          localStorage.removeItem(key);
        }
      });
    } catch {
      // ignore
    }

    supabase.auth.signOut({ scope: 'local' }).catch((e) => {
      console.warn('Logout warning:', e);
    });

    toast('Você saiu do sistema.', { icon: '👋' });
  };

  const handleSelectRole = (role: 'gestor' | 'inspetor' | 'cliente') => {
    setUserRole(role);
    setIsAuthenticated(true);
    setLoginError('');
    const label = role === 'gestor' ? 'Gestor' : role === 'inspetor' ? 'Inspetor' : 'Cliente';
    toast.success(`Acesso rápido ativado: ${label}`);
  };

  return (
    <>
      <Toaster position="top-right" toastOptions={{ duration: 3200, style: { fontWeight: 'bold' } }} containerStyle={{ top: 82 }} />
      {isAuthenticated ? (
        showDevUserSelector && isMasterDevLoggedIn ? (
          /* TELA EXCLUSIVA DO PROGRAMADOR: SELEÇÃO DE QUAL USUÁRIO ACESSAR + BOTÃO SAIR */
          <DevUserSelectScreen
            onSelectUser={handleDevSelectUser}
            onLogout={handleLogout}
          />
        ) : (
          <>
            {userRole === 'inspetor' ? (
              <div className="h-[100dvh] w-full overflow-hidden">
                <InspectorMobileApp onLogout={handleLogout} userEmail={userEmail} />
              </div>
            ) : userRole === 'cliente' ? (
              (() => {
                const userObj = userEmail ? findSystemUserByEmail(userEmail) : undefined;
                const isMgClient =
                  activeUnit === 'MG' ||
                  userObj?.unit === 'MG' ||
                  (userEmail && (userEmail.toLowerCase().includes('.mg') || userEmail.toLowerCase().includes('bh'))) ||
                  (userObj?.company && userObj.company.toLowerCase().includes('vale'));

                return isMgClient ? (
                  <ClientPortalMG
                    onLogout={handleLogout}
                    userEmail={userEmail}
                  />
                ) : (
                  <ClientPortal onLogout={handleLogout} userEmail={userEmail} />
                );
              })()
            ) : (
              <AdminView onLogout={handleLogout} />
            )}

            {/* Botão Flutuante Exclusivo do Programador (visível apenas quando logado como Programador Master) */}
            {isMasterDevLoggedIn && (
              <div className="fixed bottom-20 right-3 md:bottom-4 md:right-4 z-50">
                <button
                  type="button"
                  onClick={() => setShowDevUserSelector(true)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-[#0c1b30]/90 hover:bg-[#132742] text-amber-300 border border-amber-400/50 rounded-full shadow-2xl text-[11px] font-bold transition-all cursor-pointer backdrop-blur-md"
                  title="Trocar Usuário (Exclusivo Programador)"
                >
                  <Terminal size={13} className="text-amber-400" />
                  <span>Trocar Usuário</span>
                </button>
              </div>
            )}
          </>
        )
      ) : (
        <Login
          onLogin={handleLogin}
          error={loginError}
          isLoggingIn={isLoggingIn}
          onSelectRole={handleSelectRole}
          pendingFirstAccess={pendingFirstAccess}
          onConfirmNewPassword={handleConfirmNewPassword}
          onCancelFirstAccess={() => setPendingFirstAccess(null)}
        />
      )}
    </>
  );
}

export default App;
