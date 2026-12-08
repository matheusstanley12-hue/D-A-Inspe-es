import { useState, useEffect, useRef, useMemo } from 'react';
import { 
  MapPin, Navigation, Camera, DollarSign, CheckCircle, Clock, 
  ChevronRight, LogOut, Coffee, FileText, FilePlus, Folder, ArrowLeft, 
  Paperclip, Video, X, Check, Upload, Download, Eye, EyeOff, Home, Truck, RefreshCw, HelpCircle, Edit3, WifiOff, UploadCloud, Key, Trash2, Lock
} from 'react-feather';
import { supabase } from './supabaseClient';
import ModernGpsMap, { type MapPoint } from './components/ModernGpsMap';
import {
  calculateHaversineKm,
  resolveOrderCoordinates,
  openGoogleMapsTurnByTurn,
  openWazeTurnByTurn
} from './utils/roadRouting';
import { format } from 'date-fns';
import { formatSafeDate } from './utils/formatDate';
import { generateCorporateFormResponsePDF } from './utils/pdfHeader';
import { buildResponseReadableEntries } from './utils/reportLabels';
import { detectNativeApk, resolveInspectorGender } from './utils/platform';
import { InspectorAvatarGuide } from './components/InspectorAvatarGuide';
import { PhotoAnnotatorModal } from './components/PhotoAnnotatorModal';
import toast from 'react-hot-toast';
import logoTightUrl from './assets/logo-tight.png';
import type {
  InspectionForm,
  FormField,
  FormResponse,
  InspectorExpense,
  ExpenseCategory,
  SystemClient,
  ServiceOrder,
  PendingSyncBreakdown,
  SyncStageKey,
  SyncStageProgress,
} from './stores/formulariosStore';
import { 
  getForms, saveFormResponse, FORMS_CHANGE_EVENT,
  getFormResponses, RESPONSES_CHANGE_EVENT,
  updatePendingFormResponse,
  deletePendingFormResponse,
  getSavedInspectorSignature,
  loadSavedInspectorSignatureAsync,
  saveInspectorSignature,
  clearSavedInspectorSignature,
  getExpenses, saveExpense, EXPENSES_CHANGE_EVENT,
  getClients, CLIENTS_CHANGE_EVENT,
  getServiceOrders, upsertServiceOrder, ORDERS_CHANGE_EVENT,
  findSystemUserByEmail,
  updateUserPassword,
  getSystemUsers,
  getActiveUnit,
  pushSyncToServer,
  syncPendingNow,
  setManualSyncOnlyMode,
  getPendingSyncCount,
  getPendingSyncBreakdown,
  getPendingResponseIds,
  OUTBOX_CHANGE_EVENT,
  peekNextSequentialOsCode,
  reserveNextSequentialOsCode
} from './stores/formulariosStore';

let inspectorIdCounter = 0;
function createInspectorId(prefix: string): string {
  inspectorIdCounter += 1;
  return `${prefix}_${inspectorIdCounter}_${Math.random().toString(36).slice(2, 8)}`;
}

function isOsOrOvField(field: FormField): boolean {
  if (field.type !== 'text') return false;
  const label = (field.label || '').toLowerCase();
  return /(n[ºo°]?\s*(da\s*|do\s*)?o\.?\s*[sv]\.?|o\.?\s*s\.?\s*[-/]\s*o\.?\s*v\.?|pedido\s*\/?\s*ov|\bo\.s\.?\b|\bo\.v\.?\b|ordem de servi)/i.test(label);
}

function isCompanyField(field: FormField): boolean {
  if (field.type !== 'text' && field.type !== 'select') return false;
  const label = (field.label || '').toLowerCase();
  return /(cliente|empresa|unidade inspecionada|fornecedor)/i.test(label);
}

function formatUserName(email?: string): string {
  if (!email) return 'Inspetor D&A';
  const registered = findSystemUserByEmail(email);
  if (registered?.name) return registered.name.replace(/\s*\(Inspetor\)\s*/i, '');
  const lower = email.toLowerCase().trim();
  if (lower.includes('matheus')) return 'Matheus Stanley';
  const local = email.split('@')[0].replace(/[._-]+/g, ' ');
  return local.replace(/\b\w/g, c => c.toUpperCase()) || 'Inspetor D&A';
}

function generateRubricDataUrl(inspectorName: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 520;
  canvas.height = 170;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Traço fluido simulando rubrica manuscrita azul-escura de engenheiro/inspetor
  ctx.strokeStyle = '#0a2e63';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(55, 118);
  ctx.bezierCurveTo(95, 45, 145, 135, 195, 78);
  ctx.bezierCurveTo(235, 42, 275, 125, 335, 88);
  ctx.bezierCurveTo(375, 68, 415, 112, 465, 92);
  ctx.stroke();

  // Sublinhado de rubrica
  ctx.beginPath();
  ctx.lineWidth = 1.8;
  ctx.moveTo(75, 132);
  ctx.quadraticCurveTo(260, 114, 445, 126);
  ctx.stroke();

  // Nome em estilo manuscrito técnico
  ctx.fillStyle = '#0a2e63';
  ctx.font = 'italic bold 26px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText(inspectorName, canvas.width / 2, 74);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.fillText(`ASSINADO DIGITALMENTE • ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, canvas.width / 2, 154);

  return canvas.toDataURL('image/png');
}

function SignaturePadBox({
  inspectorName,
  signatureDataUrl,
  onChange,
}: {
  inspectorName: string;
  signatureDataUrl: string;
  onChange: (dataUrl: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Sincroniza imagem quando limpa ou quando carrega rubrica/assinatura salva
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!signatureDataUrl) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    if (!isDrawingRef.current) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = signatureDataUrl;
    }
  }, [signatureDataUrl]);

  // Listeners nativos com { passive: false } para garantir que o Android WebView NÃO role a tela ao assinar com o dedo
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const getPoint = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
      };
    };

    const drawStrokeStart = (pt: { x: number; y: number }) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      isDrawingRef.current = true;
      lastPosRef.current = pt;
      ctx.strokeStyle = '#0a2e63';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x + 0.5, pt.y + 0.5);
      ctx.stroke();
    };

    const drawStrokeMove = (pt: { x: number; y: number }) => {
      if (!isDrawingRef.current || !lastPosRef.current) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.strokeStyle = '#0a2e63';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastPosRef.current = pt;
    };

    const drawStrokeEnd = () => {
      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;
      lastPosRef.current = null;
      onChangeRef.current(canvas.toDataURL('image/png'));
    };

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const touch = e.touches[0] || e.changedTouches[0];
      if (!touch) return;
      drawStrokeStart(getPoint(touch.clientX, touch.clientY));
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const touch = e.touches[0] || e.changedTouches[0];
      if (!touch) return;
      drawStrokeMove(getPoint(touch.clientX, touch.clientY));
    };

    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      drawStrokeEnd();
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });

    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

  const getMouseCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startMouseDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    isDrawingRef.current = true;
    const pos = getMouseCoords(e);
    lastPosRef.current = pos;

    ctx.strokeStyle = '#0a2e63';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(pos.x + 0.5, pos.y + 0.5);
    ctx.stroke();
  };

  const drawMouse = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx || !lastPosRef.current) return;

    const pos = getMouseCoords(e);
    ctx.strokeStyle = '#0a2e63';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPosRef.current = pos;
  };

  const stopMouseDrawing = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPosRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) {
      onChange(canvas.toDataURL('image/png'));
    }
  };

  const handleApplyDigitalRubric = () => {
    const rubricUrl = generateRubricDataUrl(inspectorName);
    const canvas = canvasRef.current;
    if (canvas && rubricUrl) {
      const ctx = canvas.getContext('2d');
      const img = new Image();
      img.onload = () => {
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        }
      };
      img.src = rubricUrl;
    }
    onChange(rubricUrl);
    toast.success('Assinatura digital aplicada!');
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChange('');
  };

  return (
    <div className="bg-white p-4 rounded-2xl border-2 border-blue-200 shadow-sm space-y-3 select-none">
      <div className="flex items-center justify-between gap-2">
        <div>
          <label className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
            <Edit3 size={14} className="text-blue-600" />
            Assinatura Digital do Inspetor <span className="text-red-500">*</span>
          </label>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Assine com o dedo no quadro abaixo ou toque em <strong>Gerar Rubrica Digital</strong>.
          </p>
        </div>
        {signatureDataUrl ? (
          <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full shrink-0 flex items-center gap-1">
            <Check size={11} strokeWidth={3} /> Assinado
          </span>
        ) : (
          <span className="text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded-full shrink-0">
            Obrigatório
          </span>
        )}
      </div>

      <div className="relative rounded-xl border-2 border-dashed border-blue-300 bg-slate-50 overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          width={520}
          height={180}
          onMouseDown={startMouseDrawing}
          onMouseMove={drawMouse}
          onMouseUp={stopMouseDrawing}
          onMouseLeave={stopMouseDrawing}
          style={{ touchAction: 'none' }}
          className="w-full h-40 cursor-crosshair block touch-none"
        />
        {!signatureDataUrl && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400">
            <Edit3 size={22} className="mb-1 text-blue-400 opacity-75" />
            <span className="text-xs font-extrabold text-slate-500">Assine aqui com o dedo na tela</span>
            <span className="text-[10px] text-slate-400 mt-0.5">Inspetor: {inspectorName}</span>
          </div>
        )}
        <div className="pointer-events-none absolute bottom-4 left-8 right-8 border-b border-slate-300" />
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={handleClear}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
        >
          Limpar
        </button>
        <button
          type="button"
          onClick={handleApplyDigitalRubric}
          className="flex-1 py-2.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Edit3 size={13} />
          Gerar Rubrica Digital ({inspectorName})
        </button>
      </div>
    </div>
  );
}

export default function InspectorMobileApp({
  onLogout,
  userEmail,
  disableOnboarding = false,
}: {
  onLogout: () => void;
  userEmail?: string;
  disableOnboarding?: boolean;
}) {
  const displayUserName = formatUserName(userEmail);
  const isApkEnvironment = detectNativeApk();
  const registeredInspector = userEmail ? findSystemUserByEmail(userEmail) : undefined;
  const avatarGender = resolveInspectorGender(displayUserName, registeredInspector?.gender);
  const [activeTab, setActiveTab] = useState<'rota' | 'gastos' | 'formularios' | 'preenchidos' | 'sincronizacao'>('rota');
  const [activeFormId, setActiveFormId] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getPendingSyncCount());
  const [pendingBreakdown, setPendingBreakdown] = useState<PendingSyncBreakdown>(() => getPendingSyncBreakdown());
  const [pendingResponseIds, setPendingResponseIds] = useState<Set<string>>(() => getPendingResponseIds());
  const [syncStages, setSyncStages] = useState<SyncStageProgress[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  useEffect(() => {
    setManualSyncOnlyMode(true);

    const updateConn = () => setIsOnline(navigator.onLine);
    const updateOutbox = () => {
      setPendingSyncCount(getPendingSyncCount());
      setPendingBreakdown(getPendingSyncBreakdown());
      setPendingResponseIds(getPendingResponseIds());
    };
    window.addEventListener('online', updateConn);
    window.addEventListener('offline', updateConn);
    window.addEventListener(OUTBOX_CHANGE_EVENT, updateOutbox);
    return () => {
      setManualSyncOnlyMode(false);
      window.removeEventListener('online', updateConn);
      window.removeEventListener('offline', updateConn);
      window.removeEventListener(OUTBOX_CHANGE_EVENT, updateOutbox);
    };
  }, []);

  // Estados de Alteração de Senha do Inspetor
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [passwordChangeError, setPasswordChangeError] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeError('');
    const cleanNew = newPasswordInput.trim();
    const cleanConfirm = confirmPasswordInput.trim();

    if (cleanNew.length < 4) {
      setPasswordChangeError('A nova senha deve ter no mínimo 4 caracteres.');
      return;
    }
    if (cleanNew === '123456') {
      setPasswordChangeError('Escolha uma senha diferente da senha padrão (123456).');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setPasswordChangeError('A confirmação não confere com a nova senha.');
      return;
    }

    setIsSavingPassword(true);
    try {
      const targetEmail = userEmail || 'inspetor@deainspecoes.com.br';
      updateUserPassword(targetEmail, cleanNew);

      // Tenta atualizar no Supabase se conectado
      try {
        await supabase.auth.updateUser({
          password: cleanNew,
          data: { must_change_password: false }
        });
      } catch {
        // offline fallback
      }

      // Sincroniza imediatamente alteração de segurança com a central quando online
      pushSyncToServer({ users: getSystemUsers() }, { force: true });

      toast.success('Senha alterada com sucesso!');
      setShowChangePasswordModal(false);
      setNewPasswordInput('');
      setConfirmPasswordInput('');
    } catch (err: any) {
      setPasswordChangeError(err?.message || 'Erro ao alterar senha.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  // Clientes e Ordens de Serviço reais sincronizadas com o Gestor
  const [clientsList, setClientsList] = useState<SystemClient[]>(() => getClients());
  const [ordersList, setOrdersList] = useState<ServiceOrder[]>(() => getServiceOrders());
  const [showGpsMap, setShowGpsMap] = useState<boolean>(true);

  // Rastreamento Ativo de Trajeto GPS da Demanda (Calculado ao iniciar a demanda)
  const [activeTrackingOrderId, setActiveTrackingOrderId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('da_active_tracking_order_id') || null;
    } catch {
      return null;
    }
  });

  const [activeTripTrail, setActiveTripTrail] = useState<[number, number][]>(() => {
    try {
      const saved = localStorage.getItem('da_active_trip_trail');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeTripKm, setActiveTripKm] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('da_active_trip_km');
      return saved ? parseFloat(saved) : 0;
    } catch {
      return 0;
    }
  });

  const activeTripTrailRef = useRef<[number, number][]>(activeTripTrail);
  const activeTripKmRef = useRef<number>(activeTripKm);

  useEffect(() => {
    activeTripTrailRef.current = activeTripTrail;
  }, [activeTripTrail]);

  useEffect(() => {
    activeTripKmRef.current = activeTripKm;
  }, [activeTripKm]);

  // WatchPosition contínuo: acumula rota real em campo e calcula distância real percorrida
  useEffect(() => {
    if (!activeTrackingOrderId) return;
    if (typeof window === 'undefined' || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const newCoord: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        const prev = activeTripTrailRef.current;

        if (prev.length === 0) {
          const updated = [newCoord];
          activeTripTrailRef.current = updated;
          setActiveTripTrail(updated);
          try { localStorage.setItem('da_active_trip_trail', JSON.stringify(updated)); } catch {}
          return;
        }

        const last = prev[prev.length - 1];
        const deltaKm = calculateHaversineKm(last[0], last[1], newCoord[0], newCoord[1]);

        // Filtra ruído estacionário: apenas registra se deslocamento >= 6 metros
        if (deltaKm >= 0.006) {
          const updatedTrail = [...prev, newCoord];
          const newKm = Math.round((activeTripKmRef.current + deltaKm) * 100) / 100;
          activeTripTrailRef.current = updatedTrail;
          activeTripKmRef.current = newKm;
          setActiveTripTrail(updatedTrail);
          setActiveTripKm(newKm);
          try {
            localStorage.setItem('da_active_trip_trail', JSON.stringify(updatedTrail));
            localStorage.setItem('da_active_trip_km', newKm.toString());
          } catch {}
        }
      },
      (err) => console.warn('Acompanhamento de GPS da demanda:', err),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 12000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [activeTrackingOrderId]);

  // Mapeamento dinâmico de coordenadas para mapa GPS de alta precisão
  const mapPoints: MapPoint[] = useMemo(() => {
    return ordersList.map((order, idx) => {
      const coords = resolveOrderCoordinates(order.location || order.client, idx);
      return {
        id: order.id,
        name: order.client,
        address: order.location || order.client,
        coords: coords,
        type: 'cliente',
        status: order.status || 'Agendada',
        orderCode: order.code,
        orderType: order.type,
        time: order.StartTime
      };
    });
  }, [ordersList]);

  // Assinatura Cadastrada & Assinatura do Inspetor (compartilhada entre formulário dinâmico e O.S. da rota)
  const [savedSignature, setSavedSignature] = useState<string>(() => getSavedInspectorSignature(userEmail));
  const [inspectorSignature, setInspectorSignature] = useState<string>(() => getSavedInspectorSignature(userEmail));
  const [signatureModalTarget, setSignatureModalTarget] = useState<'dynamic' | 'os' | null>(null);
  const [showSignatureRegisterModal, setShowSignatureRegisterModal] = useState(false);
  const [registerSignatureDraft, setRegisterSignatureDraft] = useState<string>('');
  const [saveAsDefaultOnSubmit, setSaveAsDefaultOnSubmit] = useState<boolean>(true);
  const [editingResponse, setEditingResponse] = useState<FormResponse | null>(null);
  const [deletingResponseConfirm, setDeletingResponseConfirm] = useState<FormResponse | null>(null);
  const [annotatingPhoto, setAnnotatingPhoto] = useState<{
    target: 'form' | 'os';
    fieldId?: string;
    index: number;
    name: string;
    url: string;
  } | null>(null);
  const hasPromptedFirstSignatureRef = useRef(false);

  // Campos controlados do Formulário de O.S. da Rota (aba Inspeções)
  const [osClientKey, setOsClientKey] = useState<string>('custom');
  const [osClientName, setOsClientName] = useState<string>('');
  const [osCpfCnpj, setOsCpfCnpj] = useState<string>('');
  const [osAddress, setOsAddress] = useState<string>('');
  const [osType, setOsType] = useState<string>('Diligenciamento');
  const [osOrderNumber, setOsOrderNumber] = useState<string>(() => `OS-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`);
  const [osStatusResult, setOsStatusResult] = useState<string>('Conforme / Aprovado');
  const [osNotes, setOsNotes] = useState<string>('');
  const [osPhotos, setOsPhotos] = useState<{ type: 'photo' | 'video' | 'file'; name: string; url: string }[]>([]);

  // Onboarding / Instruções de Primeiro Acesso do Inspetor (EXCLUSIVO no APK Android, nunca na Gestão/Web)
  const onboardingUserKey = (userEmail || 'default').trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  const ONBOARDING_STORAGE_KEY = `da_inspector_onboarding_v2_${onboardingUserKey}`;
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (disableOnboarding || !isApkEnvironment) return false;
    try {
      return localStorage.getItem(ONBOARDING_STORAGE_KEY) !== 'completed';
    } catch {
      return true;
    }
  });
  const [onboardingStep, setOnboardingStep] = useState(0);

  const handleFinishOnboarding = (targetTab?: 'rota' | 'gastos' | 'formularios' | 'preenchidos' | 'sincronizacao') => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, 'completed');
    } catch {
      // ignore
    }
    setShowOnboarding(false);
    setOnboardingStep(0);
    if (targetTab) {
      setActiveTab(targetTab);
      setActiveFillingForm(null);
      setActiveFormId(null);
    }
    if (!savedSignature && !hasPromptedFirstSignatureRef.current) {
      hasPromptedFirstSignatureRef.current = true;
      setRegisterSignatureDraft('');
      setShowSignatureRegisterModal(true);
    } else {
      toast.success('Bom trabalho em campo! Qualquer dúvida, toque no ícone "?" no topo.');
    }
  };

  useEffect(() => {
    let active = true;
    loadSavedInspectorSignatureAsync(userEmail).then((sig) => {
      if (!active) return;
      if (sig) {
        setSavedSignature(sig);
        setInspectorSignature((prev) => prev || sig);
      } else if (!disableOnboarding && !showOnboarding && !hasPromptedFirstSignatureRef.current) {
        hasPromptedFirstSignatureRef.current = true;
        setRegisterSignatureDraft('');
        setShowSignatureRegisterModal(true);
      }
    });
    return () => {
      active = false;
    };
  }, [userEmail, disableOnboarding, showOnboarding]);

  // Formulários dinâmicos criados pelo gestor
  const [publishedForms, setPublishedForms] = useState<InspectionForm[]>(() => 
    getForms().filter(f => f.status === 'published')
  );
  const [selectedFolder, setSelectedFolder] = useState<string>('Todas');
  const [activeFillingForm, setActiveFillingForm] = useState<InspectionForm | null>(null);
  const [linkedRouteOrderId, setLinkedRouteOrderId] = useState<string | null>(null);
  const [activeFormOrderId, setActiveFormOrderId] = useState<string | null>(null);
  const [activeFormOsCode, setActiveFormOsCode] = useState<string>('');
  const [activeFormCompany, setActiveFormCompany] = useState<string>('');
  const [formAnswers, setFormAnswers] = useState<Record<string, any>>({});
  const [formAttachments, setFormAttachments] = useState<Record<string, { type: 'photo' | 'video' | 'file'; name: string; url: string }[]>>({});
  const [submittedFormIds, setSubmittedFormIds] = useState<string[]>([]);

  // Formulários preenchidos (para visualizar e baixar em PDF)
  const [filledResponses, setFilledResponses] = useState<FormResponse[]>(() => getFormResponses());
  const [viewingResponse, setViewingResponse] = useState<FormResponse | null>(null);
  
  // States for Gastos (Combustível, Alimentação, Hotel)
  const [gastoCategory, setGastoCategory] = useState<ExpenseCategory>('combustivel');
  const [gastoValue, setGastoValue] = useState('');
  const [gastoDescription, setGastoDescription] = useState('');
  const [gastoReceiptUrl, setGastoReceiptUrl] = useState('');
  const [gastoReceiptName, setGastoReceiptName] = useState('');
  const [gastos, setGastos] = useState<InspectorExpense[]>(() => getExpenses());

  const totalCombustivel = gastos.filter(g => g.category === 'combustivel').reduce((acc, c) => acc + c.valor, 0);
  const totalAlimentacao = gastos.filter(g => g.category === 'alimentacao').reduce((acc, c) => acc + c.valor, 0);
  const totalHotel = gastos.filter(g => g.category === 'hotel').reduce((acc, c) => acc + c.valor, 0);
  const totalGasto = gastos.reduce((acc, curr) => acc + curr.valor, 0);

  // Sincronizar com os formulários, respostas, gastos, clientes e ordens do sistema em tempo real
  useEffect(() => {
    const updateForms = () => {
      const all = getForms();
      setPublishedForms(all.filter(f => f.status === 'published'));
    };
    const updateResponses = () => {
      setFilledResponses(getFormResponses());
    };
    const updateExpenses = () => {
      setGastos(getExpenses());
    };
    const updateClients = () => {
      setClientsList(getClients());
    };
    const updateOrders = () => {
      setOrdersList(getServiceOrders());
    };
    window.addEventListener(FORMS_CHANGE_EVENT, updateForms);
    window.addEventListener(RESPONSES_CHANGE_EVENT, updateResponses);
    window.addEventListener(EXPENSES_CHANGE_EVENT, updateExpenses);
    window.addEventListener(CLIENTS_CHANGE_EVENT, updateClients);
    window.addEventListener(ORDERS_CHANGE_EVENT, updateOrders);
    return () => {
      window.removeEventListener(FORMS_CHANGE_EVENT, updateForms);
      window.removeEventListener(RESPONSES_CHANGE_EVENT, updateResponses);
      window.removeEventListener(EXPENSES_CHANGE_EVENT, updateExpenses);
      window.removeEventListener(CLIENTS_CHANGE_EVENT, updateClients);
      window.removeEventListener(ORDERS_CHANGE_EVENT, updateOrders);
    };
  }, []);

  const handleManualSync = async () => {
    if (isSyncing) return;
    setActiveTab('sincronizacao');
    setActiveFillingForm(null);
    setActiveFormId(null);

    const currentBreakdown = getPendingSyncBreakdown();
    setPendingBreakdown(currentBreakdown);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      toast(
        currentBreakdown.total > 0
          ? `Sem internet no momento. ${currentBreakdown.total} item(ns) salvo(s) na fila local para enviar ao reconectar.`
          : 'Você está em Modo Offline. Tudo o que preencher fica salvo no aparelho até reconectar.',
        { icon: '📡' }
      );
      return;
    }

    const initialStages: SyncStageProgress[] = [
      {
        stage: 'boletins',
        label: 'Boletins, Laudos e Fotos',
        activeLabel: currentBreakdown.boletins > 0
          ? `Aguardando envio (${currentBreakdown.boletins} boletim(ns))`
          : 'Nenhum boletim pendente',
        status: currentBreakdown.boletins > 0 ? 'pending' : 'skipped',
        count: currentBreakdown.boletins,
      },
      {
        stage: 'ordens',
        label: 'Ordens de Serviço e Rotas GPS',
        activeLabel: currentBreakdown.ordens > 0
          ? `Aguardando envio (${currentBreakdown.ordens} O.S.)`
          : 'Nenhuma O.S. pendente',
        status: currentBreakdown.ordens > 0 ? 'pending' : 'skipped',
        count: currentBreakdown.ordens,
      },
      {
        stage: 'combustivel',
        label: 'Combustível',
        activeLabel: currentBreakdown.combustivel > 0
          ? `Aguardando envio (${currentBreakdown.combustivel})`
          : 'Nenhum gasto de combustível pendente',
        status: currentBreakdown.combustivel > 0 ? 'pending' : 'skipped',
        count: currentBreakdown.combustivel,
      },
      {
        stage: 'alimentacao',
        label: 'Alimentação',
        activeLabel: currentBreakdown.alimentacao > 0
          ? `Aguardando envio (${currentBreakdown.alimentacao})`
          : 'Nenhum gasto de alimentação pendente',
        status: currentBreakdown.alimentacao > 0 ? 'pending' : 'skipped',
        count: currentBreakdown.alimentacao,
      },
      {
        stage: 'hotel',
        label: 'Hotel / Hospedagem',
        activeLabel: currentBreakdown.hotel > 0
          ? `Aguardando envio (${currentBreakdown.hotel})`
          : 'Nenhum gasto de hotel pendente',
        status: currentBreakdown.hotel > 0 ? 'pending' : 'skipped',
        count: currentBreakdown.hotel,
      },
      {
        stage: 'atualizacoes',
        label: 'Atualizações da Central Web',
        activeLabel: 'Aguardando verificação na Central...',
        status: 'pending',
        count: 1,
      },
    ];

    setSyncStages(initialStages);
    setIsSyncing(true);
    try {
      const result = await syncPendingNow(true, (progress) => {
        setSyncStages(prev => prev.map(s => (s.stage === progress.stage ? { ...s, ...progress } : s)));
      });
      setPendingSyncCount(result.remainingCount);
      setPendingBreakdown(getPendingSyncBreakdown());
      setPendingResponseIds(getPendingResponseIds());
      setPublishedForms(getForms().filter(f => f.status === 'published'));
      setFilledResponses(getFormResponses());
      setGastos(getExpenses());
      setClientsList(getClients());
      setOrdersList(getServiceOrders());

      if (result.offline) {
        toast(
          result.remainingCount > 0
            ? `Sem internet no momento. ${result.remainingCount} item(ns) salvo(s) com segurança na fila para enviar ao reconectar.`
            : 'Você está em Modo Offline. Tudo o que preencher fica salvo no aparelho até reconectar.',
          { icon: '📡' }
        );
      } else if (result.ok) {
        setLastSyncedAt(format(new Date(), 'HH:mm:ss'));
        if (result.syncedCount > 0) {
          toast.success(`${result.syncedCount} item(ns) enviado(s) e sistema atualizado!`);
        } else {
          toast.success('Tudo já está 100% sincronizado com o sistema central!');
        }
      } else {
        toast.error(
          result.remainingCount > 0
            ? `Conexão instável. ${result.remainingCount} item(ns) continuam salvos localmente aguardando envio.`
            : 'Não foi possível contactar o servidor agora. Seus dados locais estão seguros.'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleStartInspection = (order: ServiceOrder) => {
    setIsStarting(true);
    setTimeout(() => {
      setIsStarting(false);

      // Inicia rastreamento de trajeto GPS para esta demanda e vincula aos formulários
      setActiveTrackingOrderId(order.id);
      setLinkedRouteOrderId(order.id);
      try {
        localStorage.setItem('da_active_tracking_order_id', order.id);
      } catch {}

      // Captura ponto inicial do GPS imediatamente
      if (typeof window !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const startCoord: [number, number] = [pos.coords.latitude, pos.coords.longitude];
            setActiveTripTrail([startCoord]);
            try { localStorage.setItem('da_active_trip_trail', JSON.stringify([startCoord])); } catch {}
          },
          () => {},
          { enableHighAccuracy: true }
        );
      }

      upsertServiceOrder({
        ...order,
        status: 'Em Andamento',
        startedAt: order.startedAt || new Date().toISOString(),
        progress: Math.max(order.progress || 0, 50),
      });
      setOrdersList(getServiceOrders());
      toast.success(`Demanda ${order.code} (${order.client}) iniciada e vinculada!`);
    }, 400);
  };

  // Abrir formulário de O.S. (de uma demanda agendada ou nova O.S. avulsa em campo)
  const handleOpenOsForm = (order?: ServiceOrder) => {
    setEditingResponse(null);
    setInspectorSignature(savedSignature || '');
    setOsPhotos([]);
    if (order) {
      const resolvedOrderCode = reserveNextSequentialOsCode(order.code) || reserveNextSequentialOsCode();
      setActiveFormId(order.id);
      setLinkedRouteOrderId(order.id);
      const matchedClient = clientsList.find(
        c => (c.companyName || '').trim().toLowerCase() === (order.client || '').trim().toLowerCase()
      );
      if (matchedClient) {
        setOsClientKey(matchedClient.id);
        setOsClientName(matchedClient.companyName);
        setOsCpfCnpj(matchedClient.cnpj || '');
        setOsAddress(order.location || matchedClient.address || '');
      } else {
        setOsClientKey('custom');
        setOsClientName(order.client);
        setOsCpfCnpj('');
        setOsAddress(order.location || '');
      }
      setOsType(order.type || 'Diligenciamento');
      setOsOrderNumber(resolvedOrderCode);
      setOsStatusResult('Conforme / Aprovado');
      setOsNotes(order.notes || '');
      if (order.status !== 'Em Andamento' && order.status !== 'Concluída') {
        upsertServiceOrder({
          ...order,
          code: resolvedOrderCode,
          status: 'Em Andamento',
          startedAt: order.startedAt || new Date().toISOString(),
          progress: Math.max(order.progress || 0, 50),
        });
        setOrdersList(getServiceOrders());
      }
    } else {
      const seqCode = reserveNextSequentialOsCode();
      const firstClient = clientsList[0];
      const resolvedClient = firstClient ? firstClient.companyName : '';
      const resolvedAddress = firstClient?.address || '';
      const activeUnitVal = getActiveUnit();
      const resolvedUnit =
        firstClient?.unit && firstClient.unit !== 'TODAS'
          ? firstClient.unit
          : (activeUnitVal === 'TODAS' ? 'SP' : activeUnitVal);
      const createdId = createInspectorId('os');

      upsertServiceOrder({
        id: createdId,
        code: seqCode,
        client: resolvedClient || 'Em campo',
        location: resolvedAddress || 'Em campo',
        inspector: displayUserName,
        inspectorEmail: userEmail,
        type: 'Diligenciamento',
        unit: resolvedUnit,
        status: 'Em Andamento',
        date: format(new Date(), 'yyyy-MM-dd'),
        StartTime: format(new Date(), 'HH:mm'),
        progress: 50,
        startedAt: new Date().toISOString(),
        notes: '',
        createdAt: new Date().toISOString(),
      });
      setOrdersList(getServiceOrders());
      setActiveTrackingOrderId(createdId);
      try {
        localStorage.setItem('da_active_tracking_order_id', createdId);
      } catch {}

      setActiveFormId(createdId);
      if (firstClient) {
        setOsClientKey(firstClient.id);
        setOsClientName(firstClient.companyName);
        setOsCpfCnpj(firstClient.cnpj || '');
        setOsAddress(firstClient.address || '');
      } else {
        setOsClientKey('custom');
        setOsClientName('');
        setOsCpfCnpj('');
        setOsAddress('');
      }
      setOsType('Diligenciamento');
      setOsOrderNumber(seqCode);
      setOsStatusResult('Conforme / Aprovado');
      setOsNotes('');
      toast.success(`O.S. automática ${seqCode} iniciada e em execução!`);
    }
  };

  const handleSelectOsClient = (val: string) => {
    setOsClientKey(val);
    if (val === 'custom') {
      return;
    }
    const found = clientsList.find(c => c.id === val);
    if (found) {
      setOsClientName(found.companyName);
      setOsCpfCnpj(found.cnpj || '');
      if (found.address) setOsAddress(found.address);
    }
  };

  const handleOsPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const selectedFiles = Array.from(files);
    const shouldAutoOpenEditor = selectedFiles.length === 1;
    selectedFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 750;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const compressed = canvas.toDataURL('image/jpeg', 0.78);
            let insertedIdx = 0;
            setOsPhotos(prev => {
              insertedIdx = prev.length;
              return [...prev, { type: 'photo', name: file.name, url: compressed }];
            });
            if (shouldAutoOpenEditor) {
              setTimeout(() => {
                setAnnotatingPhoto({
                  target: 'os',
                  index: insertedIdx,
                  name: file.name,
                  url: compressed,
                });
              }, 0);
            } else {
              toast.success('Foto adicionada à Ordem de Serviço!');
            }
          }
        };
        img.onerror = () => {
          toast.error(`Não foi possível carregar a imagem "${file.name}".`);
        };
        img.src = reader.result as string;
      };
      reader.onerror = () => toast.error(`Erro ao ler "${file.name}".`);
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  // Finalizar e Enviar o Formulário de O.S. da Rota (aba Inspeções)
  const handleSubmitOsForm = () => {
    if (!osClientName.trim()) {
      toast.error('Informe o nome do Cliente / Unidade Inspecionada antes de finalizar a O.S.');
      return;
    }

    if (!inspectorSignature) {
      setSignatureModalTarget('os');
      toast('Realize sua assinatura digital na tela para concluir a O.S.!', { icon: '✍️' });
      return;
    }

    const osFieldsSnapshot = [
      { id: 'os_numero', type: 'text' as const, label: 'Nº da Ordem de Serviço (O.S.)', required: true, options: [] },
      { id: 'os_cliente', type: 'text' as const, label: 'Cliente / Unidade Inspecionada', required: true, options: [] },
      { id: 'os_cnpj', type: 'text' as const, label: 'CPF / CNPJ do Cliente', required: false, options: [] },
      { id: 'os_endereco', type: 'text' as const, label: 'Endereço da Inspeção', required: false, options: [] },
      { id: 'os_tipo', type: 'select' as const, label: 'Modalidade / Tipo de Inspeção', required: true, options: [] },
      { id: 'os_parecer', type: 'radio' as const, label: 'Parecer Técnico Final', required: true, options: [] },
      { id: 'os_observacoes', type: 'textarea' as const, label: 'Observações e Constatações Técnicas', required: false, options: [] },
      { id: 'os_fotos', type: 'photo' as const, label: 'Registro Fotográfico da O.S.', required: false, options: [] },
    ];

    const finalCode = osOrderNumber.trim() || reserveNextSequentialOsCode();
    const isEditingOs = Boolean(editingResponse);
    const responseId = editingResponse ? editingResponse.id : createInspectorId('resp_os');

    if (saveAsDefaultOnSubmit && inspectorSignature && inspectorSignature !== savedSignature) {
      saveInspectorSignature(userEmail, inspectorSignature);
      setSavedSignature(inspectorSignature);
    }

    const existingOrder = activeFormId && activeFormId !== 'new_os'
      ? ordersList.find(o => o.id === activeFormId)
      : undefined;
    const matchedClient = clientsList.find(
      c => (c.companyName || '').trim().toLowerCase() === osClientName.trim().toLowerCase()
    );
    const activeUnitVal = getActiveUnit();
    const resolvedOsUnit =
      existingOrder?.unit && existingOrder.unit !== 'TODAS'
        ? existingOrder.unit
        : matchedClient?.unit && matchedClient.unit !== 'TODAS'
        ? matchedClient.unit
        : (activeUnitVal === 'TODAS' ? 'SP' : activeUnitVal);

    const newResponse: FormResponse = {
      id: responseId,
      formId: editingResponse ? editingResponse.formId : `os_rota_${activeFormId || 'campo'}`,
      formName: `Ordem de Serviço (${osType}) - ${osClientName.trim()}`,
      category: osType || 'Diligenciamento',
      unit: editingResponse ? editingResponse.unit : resolvedOsUnit,
      inspectorName: displayUserName,
      inspectorEmail: userEmail,
      inspectorSignature: inspectorSignature,
      submittedAt: editingResponse ? editingResponse.submittedAt : new Date().toISOString(),
      answers: {
        os_numero: finalCode,
        os_cliente: osClientName.trim(),
        os_cnpj: osCpfCnpj.trim() || 'Não informado',
        os_endereco: osAddress.trim() || 'Em campo',
        os_tipo: osType,
        os_parecer: osStatusResult,
        os_observacoes: osNotes.trim() || 'Inspeção executada em conformidade com os requisitos técnicos da D&A Inspeções.',
      },
      fieldsSnapshot: osFieldsSnapshot,
      attachments: osPhotos.map(p => ({ fieldId: 'os_fotos', ...p })),
    };

    if (isEditingOs) {
      const updatedOk = updatePendingFormResponse(newResponse);
      if (!updatedOk) {
        toast.error('Esta O.S. já foi sincronizada com o sistema e não pode mais ser alterada.');
        setEditingResponse(null);
        setSignatureModalTarget(null);
        setActiveFormId(null);
        setActiveTab('preenchidos');
        return;
      }
      setFilledResponses(getFormResponses());
      setPendingSyncCount(getPendingSyncCount());
      setPendingBreakdown(getPendingSyncBreakdown());
      setPendingResponseIds(getPendingResponseIds());
      setEditingResponse(null);
      setSignatureModalTarget(null);
      setActiveFormId(null);
      setActiveTab('preenchidos');
      toast.success('O.S. pendente atualizada! Toque em Sincronizar quando concluir.');
      return;
    }

    saveFormResponse(newResponse);
    setFilledResponses(getFormResponses());

    // Consolidação do Trajeto Real e KM Percorrido via GPS para Auditoria do Gestor
    let finalGpsTrail = activeTripTrail;
    let finalKm = activeTripKm;

    if (finalGpsTrail.length < 2) {
      const destCoords = resolveOrderCoordinates(osAddress.trim() || existingOrder?.location || osClientName);
      const startCoord: [number, number] = [-19.9320, -43.9380];
      finalGpsTrail = [startCoord, destCoords];
      finalKm = calculateHaversineKm(startCoord[0], startCoord[1], destCoords[0], destCoords[1]);
    }

    upsertServiceOrder({
      id: existingOrder?.id || createInspectorId('os'),
      code: finalCode,
      client: osClientName.trim(),
      location: osAddress.trim() || existingOrder?.location || 'Em campo',
      inspector: displayUserName,
      inspectorEmail: userEmail,
      type: osType,
      unit: resolvedOsUnit,
      status: 'Concluída',
      date: existingOrder?.date || format(new Date(), 'yyyy-MM-dd'),
      StartTime: existingOrder?.StartTime || format(new Date(), 'HH:mm'),
      EndTime: format(new Date(), 'HH:mm'),
      progress: 100,
      notes: osNotes.trim(),
      responseId,
      createdAt: existingOrder?.createdAt || new Date().toISOString(),
      recordedGpsTrail: finalGpsTrail,
      traveledKm: Math.round(finalKm * 10) / 10,
      finishedAt: new Date().toISOString(),
    });
    setOrdersList(getServiceOrders());

    // Limpa a sessão de rastreamento ativa
    setActiveTrackingOrderId(null);
    setLinkedRouteOrderId(null);
    setActiveTripTrail([]);
    setActiveTripKm(0);
    try {
      localStorage.removeItem('da_active_tracking_order_id');
      localStorage.removeItem('da_active_trip_trail');
      localStorage.removeItem('da_active_trip_km');
    } catch {}

    toast.success(`O.S. Concluída (${finalKm.toFixed(1)} km)! Salva no aparelho e pronta na aba Preenchidos.`);

    setSignatureModalTarget(null);
    setActiveFormId(null);
    setActiveTab('preenchidos');
    toast('O.S. assinada e salva na fila. Toque em "Sincronizar" no topo quando quiser enviar ao sistema.', { icon: '💾' });
  };

  const handleReceiptPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setGastoReceiptUrl(String(reader.result || ''));
      setGastoReceiptName(file.name);
      toast.success('Foto do comprovante carregada!');
    };
    reader.readAsDataURL(file);
  };

  const handleAddGasto = () => {
    const val = parseFloat(gastoValue.replace(',', '.'));
    if (isNaN(val) || val <= 0) {
      toast.error('Informe um valor válido para o gasto.');
      return;
    }
    const categoryLabel = gastoCategory === 'combustivel' ? 'Combustível' : gastoCategory === 'alimentacao' ? 'Alimentação' : 'Hotel';
    const currentUnit = getActiveUnit();
    const newExp: InspectorExpense = {
      id: createInspectorId('exp'),
      category: gastoCategory,
      valor: val,
      description: gastoDescription.trim() || `Despesa de ${categoryLabel}`,
      inspectorName: displayUserName,
      unit: currentUnit === 'TODAS' ? 'SP' : currentUnit,
      createdAt: new Date().toISOString(),
      receipt: true,
      receiptUrl: gastoReceiptUrl || undefined,
      receiptName: gastoReceiptName || 'Comprovante anexado',
    };
    saveExpense(newExp);
    setGastoValue('');
    setGastoDescription('');
    setGastoReceiptUrl('');
    setGastoReceiptName('');
    toast.success(`Gasto de ${categoryLabel} (R$ ${val.toFixed(2)}) salvo localmente! Toque em Sincronizar para enviar.`);
  };

  const handleDownloadFormPDF = async (resp: FormResponse) => {
    try {
      toast.loading('Gerando Relatório Corporativo em PDF...', { id: 'pdf-gen' });
      await generateCorporateFormResponsePDF(resp);
      toast.success('Relatório Corporativo PDF baixado com sucesso!', { id: 'pdf-gen' });
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      toast.error('Não foi possível gerar o PDF.', { id: 'pdf-gen' });
    }
  };

  const activeLinkedRouteOrder = ordersList.find(
    o =>
      o.status !== 'Concluída' &&
      ((linkedRouteOrderId && o.id === linkedRouteOrderId) ||
        (activeTrackingOrderId &&
          o.id === activeTrackingOrderId &&
          !String(o.notes || '').startsWith('Formulário iniciado em campo:')))
  );

  // Atualizar empresa/cliente vinculada ao formulário aberto e sincronizar com O.S. em execução
  const handleActiveFormCompanyChange = (nextCompany: string) => {
    setActiveFormCompany(nextCompany);
    setFormAnswers(prev => {
      const updated: Record<string, any> = { ...prev, os_cliente: nextCompany };
      if (activeFillingForm) {
        for (const f of activeFillingForm.fields) {
          if (isCompanyField(f) && f.type === 'text') {
            updated[f.id] = nextCompany;
          }
        }
      }
      return updated;
    });
    if (activeFormOrderId && !editingResponse && nextCompany.trim()) {
      const currentOrd = getServiceOrders().find(o => o.id === activeFormOrderId);
      if (currentOrd && currentOrd.status !== 'Concluída') {
        upsertServiceOrder({
          ...currentOrd,
          client: nextCompany.trim(),
        });
        setOrdersList(getServiceOrders());
      }
    }
  };

  // Abrir formulário para preenchimento (estilo Google Forms) já gerando/vinculando O.S./O.V. sequencial em execução
  const handleOpenForm = (form: InspectionForm, explicitOrder?: ServiceOrder) => {
    const ordersSnapshot = getServiceOrders();
    const routeOrder =
      explicitOrder ||
      ordersSnapshot.find(
        o =>
          o.status !== 'Concluída' &&
          ((linkedRouteOrderId && o.id === linkedRouteOrderId) ||
            (activeTrackingOrderId &&
              o.id === activeTrackingOrderId &&
              !String(o.notes || '').startsWith('Formulário iniciado em campo:')))
      );

    let resolvedCode = '';
    let resolvedCompany = '';
    let resolvedOrderId = '';

    if (routeOrder) {
      resolvedCode = reserveNextSequentialOsCode(routeOrder.code) || reserveNextSequentialOsCode();
      resolvedCompany = routeOrder.client || '';
      resolvedOrderId = routeOrder.id;
      setLinkedRouteOrderId(routeOrder.id);
      setActiveTrackingOrderId(routeOrder.id);
      try {
        localStorage.setItem('da_active_tracking_order_id', routeOrder.id);
      } catch {}
      if (routeOrder.status !== 'Em Andamento' || routeOrder.code !== resolvedCode) {
        upsertServiceOrder({
          ...routeOrder,
          code: resolvedCode,
          status: 'Em Andamento',
          progress: Math.max(routeOrder.progress || 0, 50),
          startedAt: routeOrder.startedAt || new Date().toISOString(),
        });
        setOrdersList(getServiceOrders());
      }
    } else {
      resolvedCode = reserveNextSequentialOsCode();
      const newOrderId = createInspectorId('os');
      const activeUnitVal = getActiveUnit();
      const resolvedUnit =
        form.unit && form.unit !== 'TODAS'
          ? form.unit
          : (activeUnitVal === 'TODAS' ? 'SP' : activeUnitVal);
      upsertServiceOrder({
        id: newOrderId,
        code: resolvedCode,
        client: 'Em campo (definir empresa)',
        location: 'Em campo',
        inspector: displayUserName,
        inspectorEmail: userEmail,
        type: form.category || form.name,
        unit: resolvedUnit,
        status: 'Em Andamento',
        date: format(new Date(), 'yyyy-MM-dd'),
        StartTime: format(new Date(), 'HH:mm'),
        progress: 50,
        startedAt: new Date().toISOString(),
        notes: `Formulário iniciado em campo: ${form.name}`,
        createdAt: new Date().toISOString(),
      });
      resolvedOrderId = newOrderId;
      setOrdersList(getServiceOrders());
      setActiveTrackingOrderId(newOrderId);
      try {
        localStorage.setItem('da_active_tracking_order_id', newOrderId);
      } catch {}
    }

    const initialAnswers: Record<string, any> = {
      os_numero: resolvedCode,
      ...(resolvedCompany ? { os_cliente: resolvedCompany } : {}),
    };
    for (const f of form.fields) {
      if (isOsOrOvField(f)) {
        initialAnswers[f.id] = resolvedCode;
      } else if (resolvedCompany && isCompanyField(f)) {
        if (f.type === 'text') {
          initialAnswers[f.id] = resolvedCompany;
        } else if (f.type === 'select' && Array.isArray(f.options)) {
          const optMatch = f.options.find(
            opt => opt.label.trim().toLowerCase() === resolvedCompany.trim().toLowerCase()
          );
          if (optMatch) initialAnswers[f.id] = optMatch.label;
        }
      }
    }

    setEditingResponse(null);
    setActiveFormOrderId(resolvedOrderId);
    setActiveFormOsCode(resolvedCode);
    setActiveFormCompany(resolvedCompany);
    setActiveFillingForm(form);
    setFormAnswers(initialAnswers);
    setFormAttachments({});
    setInspectorSignature(savedSignature || '');
    toast.success(
      routeOrder
        ? `O.S. ${resolvedCode} (${resolvedCompany}) carregada automaticamente!`
        : `O.S. automática ${resolvedCode} gerada e em execução!`
    );
  };

  // Reabrir formulário preenchido que ainda não foi sincronizado (antes da sincronização)
  const handleReopenPendingResponse = (resp: FormResponse) => {
    if (!pendingResponseIds.has(resp.id)) {
      toast.error('Este formulário já foi sincronizado e está bloqueado para alterações.');
      return;
    }

    if (resp.formId.startsWith('os_rota_')) {
      setEditingResponse(resp);
      setActiveFillingForm(null);
      setOsClientKey('custom');
      setOsClientName(String(resp.answers?.os_cliente || ''));
      const rawCnpj = String(resp.answers?.os_cnpj || '');
      setOsCpfCnpj(rawCnpj === 'Não informado' ? '' : rawCnpj);
      const rawAddr = String(resp.answers?.os_endereco || '');
      setOsAddress(rawAddr === 'Em campo' ? '' : rawAddr);
      setOsType(String(resp.answers?.os_tipo || resp.category || 'Diligenciamento'));
      setOsOrderNumber(String(resp.answers?.os_numero || ''));
      setOsStatusResult(String(resp.answers?.os_parecer || 'Conforme / Aprovado'));
      setOsNotes(String(resp.answers?.os_observacoes || ''));
      setOsPhotos((resp.attachments || []).map(a => ({ type: a.type, name: a.name, url: a.url })));
      setInspectorSignature(resp.inspectorSignature || savedSignature || '');
      setActiveFormId(resp.formId.replace('os_rota_', '') || 'new_os');
      setActiveTab('rota');
      toast('O.S. reaberta para edição antes da sincronização!', { icon: '✏️' });
      return;
    }

    const foundForm = getForms().find(f => f.id === resp.formId);
    const targetForm: InspectionForm = foundForm || {
      id: resp.formId,
      name: resp.formName,
      description: 'Edição de formulário pendente antes da sincronização',
      category: resp.category || 'Geral',
      unit: resp.unit || 'SP',
      status: 'published',
      color: 'blue',
      createdAt: resp.submittedAt || new Date().toISOString(),
      fields: resp.fieldsSnapshot || [],
    };

    const groupedAtts: Record<string, { type: 'photo' | 'video' | 'file'; name: string; url: string }[]> = {};
    (resp.attachments || []).forEach(att => {
      const fId = att.fieldId || 'anexos';
      if (!groupedAtts[fId]) groupedAtts[fId] = [];
      groupedAtts[fId].push({ type: att.type, name: att.name, url: att.url });
    });

    const osFieldMatch = targetForm.fields.find(isOsOrOvField);
    const companyFieldMatch = targetForm.fields.find(isCompanyField);
    const reopenOs = String(resp.answers?.os_numero || (osFieldMatch ? resp.answers?.[osFieldMatch.id] : '') || '');
    const reopenCompany = String(resp.answers?.os_cliente || (companyFieldMatch ? resp.answers?.[companyFieldMatch.id] : '') || '');

    setEditingResponse(resp);
    setActiveFormId(null);
    setActiveFormOrderId(null);
    setActiveFormOsCode(reopenOs);
    setActiveFormCompany(reopenCompany);
    setActiveFillingForm(targetForm);
    setFormAnswers({ ...(resp.answers || {}) });
    setFormAttachments(groupedAtts);
    setInspectorSignature(resp.inspectorSignature || savedSignature || '');
    setActiveTab('formularios');
    toast('Formulário reaberto para edição antes da sincronização!', { icon: '✏️' });
  };

  const handleConfirmDeletePendingResponse = () => {
    if (!deletingResponseConfirm) return;
    const deleted = deletePendingFormResponse(deletingResponseConfirm.id);
    if (!deleted) {
      toast.error('Este formulário já foi sincronizado e não pode mais ser apagado.');
    } else {
      setFilledResponses(getFormResponses());
      setPendingSyncCount(getPendingSyncCount());
      setPendingBreakdown(getPendingSyncBreakdown());
      setPendingResponseIds(getPendingResponseIds());
      toast.success('Formulário pendente apagado do aparelho!');
    }
    setDeletingResponseConfirm(null);
  };

  // Upload real de arquivos / fotos / vídeos (convertendo fotos para Base64 comprimido para persistir e sair no PDF)
  const handleFileSelect = (fieldId: string, type: 'photo' | 'video' | 'file', e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const selectedFiles = Array.from(files);
    const shouldAutoOpenEditor = selectedFiles.length === 1;
    const fieldDef = activeFillingForm?.fields.find(f => f.id === fieldId);
    const shouldStampGps = Boolean(fieldDef?.stampGpsTimestamp);

    const resolveGpsText = (): Promise<string> => {
      if (!shouldStampGps || typeof navigator === 'undefined' || !navigator.geolocation) {
        return Promise.resolve('');
      }
      return new Promise(resolve => {
        const timer = setTimeout(() => resolve(''), 1200);
        navigator.geolocation.getCurrentPosition(
          pos => {
            clearTimeout(timer);
            resolve(`Lat: ${pos.coords.latitude.toFixed(6)}, Lon: ${pos.coords.longitude.toFixed(6)} • `);
          },
          () => {
            clearTimeout(timer);
            resolve('');
          },
          { enableHighAccuracy: true, timeout: 1100, maximumAge: 60000 }
        );
      });
    };

    selectedFiles.forEach((file) => {
      if (type === 'photo' || file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = async () => {
            const maxW = 750;
            const scale = img.width > maxW ? maxW / img.width : 1;
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

              if (shouldStampGps) {
                const gpsPrefix = await resolveGpsText();
                const barH = Math.max(40, Math.round(canvas.height * 0.09));
                ctx.fillStyle = 'rgba(7, 29, 61, 0.82)';
                ctx.fillRect(0, canvas.height - barH, canvas.width, barH);
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(0, canvas.height - barH, canvas.width, 3);
                const fontSize = Math.max(10, Math.round(barH * 0.3));
                ctx.fillStyle = '#ffffff';
                ctx.font = `bold ${fontSize}px Arial, sans-serif`;
                ctx.fillText(
                  `${gpsPrefix}Data: ${format(new Date(), 'dd/MM/yyyy HH:mm:ss')}`,
                  10,
                  canvas.height - barH + fontSize + 6
                );
                ctx.fillStyle = '#bae6fd';
                ctx.font = `${Math.max(9, fontSize - 1)}px Arial, sans-serif`;
                ctx.fillText(`D&A INSPEÇÕES • Inspetor: ${displayUserName}`, 10, canvas.height - 8);
              }

              const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.78);
              let insertedIdx = 0;
              setFormAttachments(prev => {
                const currentList = prev[fieldId] || [];
                insertedIdx = currentList.length;
                return {
                  ...prev,
                  [fieldId]: [...currentList, { type: 'photo', name: file.name, url: compressedDataUrl }]
                };
              });
              if (shouldAutoOpenEditor) {
                setTimeout(() => {
                  setAnnotatingPhoto({
                    target: 'form',
                    fieldId,
                    index: insertedIdx,
                    name: file.name,
                    url: compressedDataUrl,
                  });
                }, 0);
              } else {
                toast.success('Foto anexada!');
              }
            }
          };
          img.onerror = () => {
            toast.error(`Não foi possível processar a imagem "${file.name}".`);
          };
          img.src = reader.result as string;
        };
        reader.onerror = () => toast.error(`Erro ao ler "${file.name}".`);
        reader.readAsDataURL(file);
      } else if (file.size <= 5 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) return;
          setFormAttachments(prev => ({
            ...prev,
            [fieldId]: [...(prev[fieldId] || []), { type, name: file.name, url: dataUrl }]
          }));
          toast.success(`${type === 'video' ? 'Vídeo' : 'Arquivo'} anexado!`);
        };
        reader.onerror = () => toast.error(`Erro ao ler "${file.name}".`);
        reader.readAsDataURL(file);
      } else {
        toast.error(`O arquivo "${file.name}" excede 5 MB para sincronização. Comprima ou selecione um menor.`);
      }
    });
    e.target.value = '';
  };

  const handleRemoveAttachment = (fieldId: string, index: number) => {
    setFormAttachments(prev => {
      const current = prev[fieldId] || [];
      const removed = current[index];
      if (removed?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(removed.url);
      }
      const updated = current.filter((_, i) => i !== index);
      return { ...prev, [fieldId]: updated };
    });
  };

  // Enviar formulário dinâmico preenchido
  const handleSubmitForm = () => {
    if (!activeFillingForm) return;

    // Validação de campos obrigatórios
    for (const field of activeFillingForm.fields) {
      if (field.required) {
        if (field.type === 'photo' || field.type === 'video' || field.type === 'file') {
          const files = formAttachments[field.id] || [];
          if (files.length === 0) {
            toast.error(`Anexe ao menos um arquivo no campo obrigatório "${field.label || 'Anexo'}".`);
            return;
          }
        } else if (field.type === 'checkbox') {
          const arr = formAnswers[field.id] || [];
          if (!Array.isArray(arr) || arr.length === 0) {
            toast.error(`Selecione ao menos uma opção em "${field.label}".`);
            return;
          }
        } else {
          const val = formAnswers[field.id];
          if (val === undefined || val === null || (typeof val === 'string' && !val.trim())) {
            toast.error(`Preencha o campo obrigatório "${field.label}".`);
            return;
          }
        }
      }
    }

    // Se o inspetor ainda não assinou, abre o Modal de Assinatura Digital Obrigatória!
    if (!inspectorSignature) {
      setSignatureModalTarget('dynamic');
      toast('Realize sua assinatura digital na tela para finalizar o formulário!', { icon: '✍️' });
      return;
    }

    // Montar todos os anexos
    const allAttachments: { fieldId: string; type: 'photo' | 'video' | 'file'; name: string; url: string }[] = [];
    Object.entries(formAttachments).forEach(([fId, atts]) => {
      atts.forEach(a => allAttachments.push({ fieldId: fId, ...a }));
    });

    if (saveAsDefaultOnSubmit && inspectorSignature && inspectorSignature !== savedSignature) {
      saveInspectorSignature(userEmail, inspectorSignature);
      setSavedSignature(inspectorSignature);
    }

    const activeUnitVal = getActiveUnit();
    const resolvedRespUnit =
      activeFillingForm.unit && activeFillingForm.unit !== 'TODAS'
        ? activeFillingForm.unit
        : (activeUnitVal === 'TODAS' ? 'SP' : activeUnitVal);

    const osFieldMatch = activeFillingForm.fields.find(isOsOrOvField);
    const companyFieldMatch = activeFillingForm.fields.find(isCompanyField);
    const resolvedOsCode =
      String(
        (osFieldMatch ? formAnswers[osFieldMatch.id] : '') ||
          activeFormOsCode ||
          formAnswers.os_numero ||
          ''
      ).trim() || reserveNextSequentialOsCode();
    const resolvedCompany = String(
      activeFormCompany ||
        formAnswers.os_cliente ||
        (companyFieldMatch ? formAnswers[companyFieldMatch.id] : '') ||
        ''
    ).trim();

    const finalAnswers: Record<string, any> = {
      ...formAnswers,
      os_numero: resolvedOsCode,
      ...(resolvedCompany ? { os_cliente: resolvedCompany } : {}),
    };
    if (osFieldMatch && !String(finalAnswers[osFieldMatch.id] || '').trim()) {
      finalAnswers[osFieldMatch.id] = resolvedOsCode;
    }

    const newResponse: FormResponse = {
      id: editingResponse ? editingResponse.id : createInspectorId('resp'),
      formId: activeFillingForm.id,
      formName: activeFillingForm.name,
      category: activeFillingForm.category || 'Geral',
      unit: editingResponse ? editingResponse.unit : resolvedRespUnit,
      inspectorName: displayUserName,
      inspectorEmail: userEmail,
      inspectorSignature: inspectorSignature,
      submittedAt: editingResponse ? editingResponse.submittedAt : new Date().toISOString(),
      answers: finalAnswers,
      fieldsSnapshot: activeFillingForm.fields,
      attachments: allAttachments,
    };

    if (editingResponse) {
      const updatedOk = updatePendingFormResponse(newResponse);
      if (!updatedOk) {
        toast.error('Este formulário já foi sincronizado com o sistema e não pode mais ser alterado.');
        setEditingResponse(null);
        setSignatureModalTarget(null);
        setActiveFillingForm(null);
        setActiveFormOrderId(null);
        setActiveFormOsCode('');
        setActiveFormCompany('');
        setActiveTab('preenchidos');
        return;
      }
      setFilledResponses(getFormResponses());
      setPendingSyncCount(getPendingSyncCount());
      setPendingBreakdown(getPendingSyncBreakdown());
      setPendingResponseIds(getPendingResponseIds());
      setEditingResponse(null);
      setSignatureModalTarget(null);
      setActiveFillingForm(null);
      setActiveFormOrderId(null);
      setActiveFormOsCode('');
      setActiveFormCompany('');
      setActiveTab('preenchidos');
      toast.success(`Alterações em "${activeFillingForm.name}" salvas na fila! Toque em Sincronizar quando concluir.`);
      return;
    }

    saveFormResponse(newResponse);
    setFilledResponses(getFormResponses());
    setSubmittedFormIds(prev => prev.includes(activeFillingForm.id) ? prev : [...prev, activeFillingForm.id]);

    // Concluir a O.S. que estava em execução vinculada a este formulário
    const ordersSnapshot = getServiceOrders();
    const existingActiveOrder =
      (activeFormOrderId && ordersSnapshot.find(o => o.id === activeFormOrderId)) ||
      ordersSnapshot.find(o => o.code.trim().toUpperCase() === resolvedOsCode.toUpperCase());

    let finalGpsTrail = activeTripTrail;
    let finalKm = activeTripKm;
    if (finalGpsTrail.length < 2 && existingActiveOrder) {
      const destCoords = resolveOrderCoordinates(existingActiveOrder.location || resolvedCompany || 'Em campo');
      const startCoord: [number, number] = [-19.9320, -43.9380];
      finalGpsTrail = [startCoord, destCoords];
      finalKm = calculateHaversineKm(startCoord[0], startCoord[1], destCoords[0], destCoords[1]);
    }

    upsertServiceOrder({
      id: existingActiveOrder?.id || activeFormOrderId || createInspectorId('os'),
      code: resolvedOsCode,
      client: resolvedCompany || existingActiveOrder?.client || 'Em campo',
      location: existingActiveOrder?.location || 'Em campo',
      inspector: displayUserName,
      inspectorEmail: userEmail,
      type: existingActiveOrder?.type || activeFillingForm.category || activeFillingForm.name,
      unit: existingActiveOrder?.unit || resolvedRespUnit,
      status: 'Concluída',
      date: existingActiveOrder?.date || format(new Date(), 'yyyy-MM-dd'),
      StartTime: existingActiveOrder?.StartTime || format(new Date(), 'HH:mm'),
      EndTime: format(new Date(), 'HH:mm'),
      progress: 100,
      notes: existingActiveOrder?.notes || `Formulário concluído: ${activeFillingForm.name}`,
      responseId: newResponse.id,
      createdAt: existingActiveOrder?.createdAt || new Date().toISOString(),
      recordedGpsTrail: finalGpsTrail.length >= 2 ? finalGpsTrail : undefined,
      traveledKm: finalGpsTrail.length >= 2 ? Math.round(finalKm * 10) / 10 : undefined,
      finishedAt: new Date().toISOString(),
    });
    setOrdersList(getServiceOrders());

    setActiveTrackingOrderId(null);
    setLinkedRouteOrderId(null);
    setActiveFormOrderId(null);
    setActiveFormOsCode('');
    setActiveFormCompany('');
    setActiveTripTrail([]);
    setActiveTripKm(0);
    try {
      localStorage.removeItem('da_active_tracking_order_id');
      localStorage.removeItem('da_active_trip_trail');
      localStorage.removeItem('da_active_trip_km');
    } catch {}

    setSignatureModalTarget(null);
    setActiveFillingForm(null);
    setActiveTab('preenchidos');
    toast.success(`O.S. ${resolvedOsCode} concluída e salva localmente! Toque em Sincronizar na aba abaixo para enviar.`);
  };

  // Pastas (categorias) dos formulários
  const categories = ['Todas', ...Array.from(new Set(publishedForms.map(f => f.category || 'Geral')))];
  const displayedForms = selectedFolder === 'Todas' 
    ? publishedForms 
    : publishedForms.filter(f => (f.category || 'Geral') === selectedFolder);

  return (
    <div className="flex justify-center bg-slate-100 h-full w-full overflow-hidden">
      {/* Container Unificado e Responsivo do Inspetor */}
      <div className="w-full max-w-3xl bg-slate-50 flex flex-col h-full min-h-0 shadow-lg md:border-x border-slate-200 overflow-hidden relative">

        {/* App Header */}
        <header className="bg-gradient-to-r from-[#0a2e63] via-[#134796] to-[#1d4ed8] text-white px-3 sm:px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-3 shadow-md z-10 shrink-0">
          <div className="flex justify-between items-center gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
              <div className="bg-white p-1 sm:p-1.5 rounded-xl shadow-sm shrink-0 flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11">
                <img src={logoTightUrl} alt="D&A Inspeções" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0 flex-1 overflow-hidden">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-blue-200 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0">
                    <span className="sm:hidden">D&amp;A</span>
                    <span className="hidden sm:inline">D&amp;A Inspeções</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold border whitespace-nowrap truncate max-w-[125px] sm:max-w-none ${
                      !isOnline
                        ? 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                        : pendingSyncCount > 0
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/30'
                        : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full inline-block shrink-0 ${
                        !isOnline
                          ? 'bg-amber-400'
                          : pendingSyncCount > 0
                          ? 'bg-sky-400 animate-pulse'
                          : 'bg-emerald-400'
                      }`}
                    />
                    <span className="truncate">
                      {!isOnline
                        ? pendingSyncCount > 0
                          ? `Offline (${pendingSyncCount})`
                          : 'Modo Offline'
                        : pendingSyncCount > 0
                        ? `${pendingSyncCount} na fila`
                        : 'Sincronizado'}
                    </span>
                  </span>
                </div>
                <h1 className="text-sm sm:text-xl font-extrabold truncate leading-tight mt-0.5">
                  {displayUserName}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {isApkEnvironment && !disableOnboarding && (
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingStep(0);
                    setShowOnboarding(true);
                  }}
                  className="w-8 h-8 sm:w-9 sm:h-9 bg-white/15 hover:bg-white/25 text-white rounded-xl transition-colors flex items-center justify-center cursor-pointer"
                  title="Instruções de Uso do Aplicativo"
                >
                  <HelpCircle size={15} />
                </button>
              )}
              <button
                type="button"
                data-testid="btn-minha-assinatura"
                onClick={() => {
                  setRegisterSignatureDraft(savedSignature || inspectorSignature || '');
                  setShowSignatureRegisterModal(true);
                }}
                className="relative w-8 h-8 sm:w-9 sm:h-9 bg-white/15 hover:bg-white/25 text-white rounded-xl transition-colors flex items-center justify-center cursor-pointer"
                title={savedSignature ? 'Minha Assinatura Cadastrada (Toque para editar)' : 'Cadastrar Minha Assinatura Padrão'}
              >
                <Edit3 size={14} />
                <span
                  className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-[#0a2e63] ${
                    savedSignature ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              </button>
              <button 
                type="button"
                onClick={handleManualSync} 
                disabled={isSyncing}
                className="relative w-8 h-8 sm:w-9 sm:h-9 bg-white/15 hover:bg-white/25 text-white rounded-xl transition-colors flex items-center justify-center cursor-pointer" 
                title={pendingSyncCount > 0 ? `Sincronizar ${pendingSyncCount} item(ns) com o Sistema` : 'Sincronizar com Sistema'}
              >
                <RefreshCw size={14} className={isSyncing ? 'animate-spin' : ''} />
                {pendingSyncCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-400 text-[#03132b] text-[8.5px] font-black flex items-center justify-center shadow">
                    {pendingSyncCount > 99 ? '99+' : pendingSyncCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewPasswordInput('');
                  setConfirmPasswordInput('');
                  setPasswordChangeError('');
                  setShowChangePasswordModal(true);
                }}
                className="w-8 h-8 sm:w-9 sm:h-9 bg-white/15 hover:bg-white/25 text-white rounded-xl transition-colors flex items-center justify-center cursor-pointer"
                title="Alterar Minha Senha"
              >
                <Key size={14} />
              </button>
              <button
                onClick={onLogout}
                className="h-8 sm:h-9 px-2 sm:px-2.5 bg-white/15 hover:bg-red-600/80 text-white rounded-xl transition-colors flex items-center gap-1 text-[11px] sm:text-xs font-bold cursor-pointer"
                title="Sair do Sistema"
              >
                <LogOut size={14} />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </header>

        {/* Barra Dedicada de Sincronização Manual & Modo Offline */}
        <div
          data-testid="inspector-sync-bar"
          className={`px-4 py-2.5 border-b flex items-center justify-between gap-2.5 shrink-0 transition-colors ${
            !isOnline
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : pendingSyncCount > 0
              ? 'bg-blue-50 border-blue-200 text-slate-900'
              : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                !isOnline
                  ? 'bg-amber-100 text-amber-700'
                  : pendingSyncCount > 0
                  ? 'bg-[#0066cc] text-white shadow-xs'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {!isOnline ? (
                <WifiOff size={15} />
              ) : pendingSyncCount > 0 ? (
                <UploadCloud size={15} />
              ) : (
                <CheckCircle size={15} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-black leading-tight truncate">
                {!isOnline
                  ? 'Sem internet • Modo Offline ativo'
                  : pendingSyncCount > 0
                  ? `Faltam ${pendingSyncCount} ${pendingSyncCount === 1 ? 'item' : 'itens'} para sincronizar`
                  : 'Tudo sincronizado com a Central'}
              </p>
              <p className="text-[10px] font-medium text-slate-600 truncate mt-0.5">
                {!isOnline
                  ? pendingSyncCount > 0
                    ? `${pendingSyncCount} salvo(s) no aparelho aguardando sinal`
                    : 'Você pode preencher normalmente sem internet'
                  : pendingSyncCount > 0
                  ? 'Toque em Sincronizar ao lado quando concluir'
                  : 'Dados leves em campo • mapa e rotas online'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="btn-sincronizar-agora"
            onClick={handleManualSync}
            disabled={isSyncing}
            className={`px-3 py-2 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 transition-all cursor-pointer active:scale-95 ${
              isSyncing
                ? 'bg-slate-300 text-slate-700 cursor-wait'
                : !isOnline
                ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm'
                : pendingSyncCount > 0
                ? 'bg-[#0066cc] hover:bg-blue-700 text-white shadow-md shadow-blue-200'
                : 'bg-white hover:bg-slate-100 text-[#0a2e63] border border-slate-300 shadow-2xs'
            }`}
          >
            <RefreshCw size={12} className={isSyncing ? 'animate-spin' : ''} />
            <span>{isSyncing ? 'Enviando...' : 'Sincronizar'}</span>
            {pendingSyncCount > 0 && !isSyncing && (
              <span
                data-testid="sync-pending-badge"
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                  !isOnline ? 'bg-white/25 text-white' : 'bg-white text-[#0066cc]'
                }`}
              >
                {pendingSyncCount}
              </span>
            )}
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 px-4 sm:px-5 py-5 pb-24 custom-scrollbar">
          
          {/* 1. TELA DE PREENCHIMENTO DO FORMULÁRIO DINÂMICO (ESTILO GOOGLE FORMS) */}
          {activeFillingForm !== null ? (
            <div className="space-y-5 animate-[fadeIn_0.2s_ease-out]">
              {/* Top Navigation */}
              <div className="flex items-center justify-between pb-3 border-b border-gray-200">
                <button 
                  onClick={() => { setActiveFillingForm(null); setEditingResponse(null); setActiveFormOrderId(null); setActiveFormOsCode(''); setActiveFormCompany(''); }} 
                  className="flex items-center text-xs font-bold text-gray-600 hover:text-gray-900 bg-white p-2 rounded-xl shadow-sm border border-gray-200 cursor-pointer"
                >
                  <ArrowLeft size={16} className="mr-1.5" /> Voltar
                </button>
                <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                  {activeFillingForm.category || 'Formulário'}
                </span>
              </div>

              {/* Banner O.S. / O.V. Automática em Execução */}
              <div
                data-testid="active-form-os-banner"
                className="bg-gradient-to-r from-[#03132b] to-[#0a2e63] text-white rounded-2xl p-3.5 shadow-md border border-blue-900/40 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-200 block">
                      O.S. / O.V. Automática
                    </span>
                    <span data-testid="active-form-os-code" className="text-base font-black tracking-tight font-mono text-white">
                      {activeFormOsCode || peekNextSequentialOsCode()}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    {editingResponse ? 'Em Edição' : 'Em Execução'}
                  </span>
                </div>

                <div className="pt-2 border-t border-white/10">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-blue-200 block mb-1">
                    Empresa / Cliente Vinculada
                  </label>
                  {clientsList.length > 0 ? (
                    <select
                      data-testid="active-form-company-select"
                      value={clientsList.some(c => c.companyName === activeFormCompany) ? activeFormCompany : (activeFormCompany ? '__custom__' : '')}
                      onChange={e => {
                        if (e.target.value !== '__custom__') {
                          handleActiveFormCompanyChange(e.target.value);
                        }
                      }}
                      className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                    >
                      <option value="" className="text-gray-900">Selecione a empresa (opcional)...</option>
                      {clientsList.map(c => (
                        <option key={c.id} value={c.companyName} className="text-gray-900">
                          {c.companyName}
                        </option>
                      ))}
                      {activeFormCompany && !clientsList.some(c => c.companyName === activeFormCompany) && (
                        <option value="__custom__" className="text-gray-900">{activeFormCompany}</option>
                      )}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={activeFormCompany}
                      onChange={e => handleActiveFormCompanyChange(e.target.value)}
                      placeholder="Empresa / Cliente da inspeção..."
                      className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs font-bold text-white placeholder-blue-200/70 focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  )}
                </div>
              </div>

              {editingResponse && (
                <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-3 flex items-center gap-2.5 text-xs">
                  <Edit3 size={16} className="text-amber-700 shrink-0" />
                  <div>
                    <p className="font-black leading-tight">Modo Edição (Antes da Sincronização)</p>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Você reabriu este formulário antes de sincronizar. Ajuste o que precisar e salve abaixo.
                    </p>
                  </div>
                </div>
              )}

              {/* Form Title Card */}
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="h-2 bg-blue-600" />
                <div className="p-4 space-y-1.5">
                  <h2 className="text-lg font-black text-gray-900 leading-tight">{activeFillingForm.name}</h2>
                  {activeFillingForm.description && (
                    <p className="text-xs text-gray-500">{activeFillingForm.description}</p>
                  )}
                  <div className="pt-2 flex items-center justify-between text-[11px] text-gray-400 border-t border-gray-100 mt-2">
                    <span>{activeFillingForm.fields.length} perguntas</span>
                    <span className="text-red-500 font-bold">* Perguntas obrigatórias</span>
                  </div>
                </div>
              </div>

              {/* Questions List */}
              <div className="space-y-4">
                {activeFillingForm.fields.map((field, idx) => (
                  <div key={field.id} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <label className="text-xs font-bold text-gray-900 leading-snug">
                          <span className="text-blue-600 mr-1.5 font-black">#{idx + 1}</span>
                          {field.label || 'Pergunta sem título'}
                          {field.required && <span className="text-red-500 ml-1 font-black">*</span>}
                        </label>
                        {field.description && (
                          <p className="text-[11px] text-gray-500 mt-1 leading-snug">{field.description}</p>
                        )}
                      </div>
                      {field.required && (
                        <span className="text-[9px] font-bold text-red-500 bg-red-50 px-1.5 py-0.5 rounded shrink-0">Obrigatório</span>
                      )}
                    </div>

                    {/* TEXT */}
                    {field.type === 'text' && (
                      <div className="space-y-1.5">
                        {isOsOrOvField(field) && (
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                              O.S./O.V. gerada automaticamente na ordem
                            </span>
                          </div>
                        )}
                        <input
                          type="text"
                          placeholder={field.placeholder || "Sua resposta..."}
                          value={formAnswers[field.id] || ''}
                          onChange={e => {
                            const val = e.target.value;
                            setFormAnswers({ ...formAnswers, [field.id]: val });
                            if (isCompanyField(field)) {
                              setActiveFormCompany(val);
                            }
                            if (isOsOrOvField(field)) {
                              setActiveFormOsCode(val);
                            }
                          }}
                          className={`w-full border rounded-xl p-3 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                            isOsOrOvField(field)
                              ? 'bg-blue-50/60 border-blue-200 text-blue-950 font-mono font-bold'
                              : 'bg-gray-50 border-gray-200 text-gray-800'
                          }`}
                        />
                      </div>
                    )}

                    {/* TEXTAREA */}
                    {field.type === 'textarea' && (
                      <textarea
                        rows={3}
                        placeholder={field.placeholder || "Descreva detalhadamente..."}
                        value={formAnswers[field.id] || ''}
                        onChange={e => setFormAnswers({ ...formAnswers, [field.id]: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs font-semibold text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
                      />
                    )}

                    {/* NUMBER */}
                    {field.type === 'number' && (
                      <input
                        type="number"
                        placeholder={field.placeholder || "0"}
                        value={formAnswers[field.id] || ''}
                        onChange={e => setFormAnswers({ ...formAnswers, [field.id]: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs font-semibold text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    )}

                    {/* DATE */}
                    {field.type === 'date' && (
                      <input
                        type="date"
                        value={formAnswers[field.id] || ''}
                        onChange={e => setFormAnswers({ ...formAnswers, [field.id]: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs font-semibold text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    )}

                    {/* RADIO (MÚLTIPLA ESCOLHA) */}
                    {field.type === 'radio' && (
                      <div className="space-y-1.5">
                        {field.options.map(opt => {
                          const isSelected = formAnswers[field.id] === opt.label;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setFormAnswers({ ...formAnswers, [field.id]: opt.label })}
                              className={`w-full flex items-center p-2.5 rounded-xl border text-left transition-all ${
                                isSelected 
                                  ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold' 
                                  : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
                              }`}
                            >
                              <div className={`w-4 h-4 rounded-full border-2 mr-2.5 flex items-center justify-center shrink-0 ${
                                isSelected ? 'border-blue-600 bg-blue-600' : 'border-gray-400'
                              }`}>
                                {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                              </div>
                              <span className="text-xs">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* CHECKBOX (SELEÇÃO MÚLTIPLA) */}
                    {field.type === 'checkbox' && (
                      <div className="space-y-1.5">
                        {field.options.map(opt => {
                          const currentVals = (formAnswers[field.id] as string[]) || [];
                          const isChecked = currentVals.includes(opt.label);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                const next = isChecked ? currentVals.filter(v => v !== opt.label) : [...currentVals, opt.label];
                                setFormAnswers({ ...formAnswers, [field.id]: next });
                              }}
                              className={`w-full flex items-center p-2.5 rounded-xl border text-left transition-all ${
                                isChecked 
                                  ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold' 
                                  : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
                              }`}
                            >
                              <div className={`w-4 h-4 rounded-md border-2 mr-2.5 flex items-center justify-center shrink-0 ${
                                isChecked ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-400'
                              }`}>
                                {isChecked && <Check size={11} strokeWidth={3} />}
                              </div>
                              <span className="text-xs">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* SELECT (LISTA SUSPENSA) */}
                    {field.type === 'select' && (
                      <select
                        value={formAnswers[field.id] || ''}
                        onChange={e => setFormAnswers({ ...formAnswers, [field.id]: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs font-semibold text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="">Selecione uma opção...</option>
                        {field.options.map(opt => (
                          <option key={opt.id} value={opt.label}>{opt.label}</option>
                        ))}
                      </select>
                    )}

                    {/* PHOTO (ANEXAR / TIRAR FOTO) */}
                    {field.type === 'photo' && (
                      <div className="space-y-2">
                        <input
                          type="file"
                          id={`photo-camera-${field.id}`}
                          accept="image/*"
                          capture="environment"
                          multiple
                          className="hidden"
                          onChange={e => handleFileSelect(field.id, 'photo', e)}
                        />
                        <input
                          type="file"
                          id={`photo-gallery-${field.id}`}
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={e => handleFileSelect(field.id, 'photo', e)}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <label
                            htmlFor={`photo-camera-${field.id}`}
                            className="cursor-pointer bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center transition-colors"
                          >
                            <Camera size={14} className="mr-1.5" /> Tirar Foto
                          </label>
                          <label
                            htmlFor={`photo-gallery-${field.id}`}
                            className="cursor-pointer bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center transition-colors"
                          >
                            <Upload size={13} className="mr-1.5" /> Galeria / Arquivo
                          </label>
                        </div>

                        {/* Thumbnails */}
                        {(formAttachments[field.id] || []).length > 0 && (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            {(formAttachments[field.id] || []).map((file, i) => (
                              <div key={i} className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                                <img src={file.url} alt={file.name} className="w-full h-24 object-cover" />
                                <button
                                  type="button"
                                  data-testid={`btn-draw-form-photo-${i}`}
                                  onClick={() =>
                                    setAnnotatingPhoto({
                                      target: 'form',
                                      fieldId: field.id,
                                      index: i,
                                      name: file.name,
                                      url: file.url,
                                    })
                                  }
                                  className="absolute top-1 left-1 bg-[#0a2e63]/85 hover:bg-blue-700 text-white px-2 py-1 rounded-full text-[9px] font-extrabold flex items-center gap-1 shadow cursor-pointer"
                                  title="Desenhar / marcar na foto"
                                >
                                  <Edit3 size={9} /> Desenhar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAttachment(field.id, i)}
                                  className="absolute top-1 right-1 bg-black/60 hover:bg-red-600 text-white p-1 rounded-full transition-colors cursor-pointer"
                                >
                                  <X size={10} />
                                </button>
                                <p className="text-[9px] text-gray-600 truncate px-1.5 py-0.5 bg-white font-medium">{file.name}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* VIDEO (GRAVAR / ANEXAR VÍDEO) */}
                    {field.type === 'video' && (
                      <div className="space-y-2">
                        <input
                          type="file"
                          id={`video-camera-${field.id}`}
                          accept="video/*"
                          capture="environment"
                          className="hidden"
                          onChange={e => handleFileSelect(field.id, 'video', e)}
                        />
                        <input
                          type="file"
                          id={`video-gallery-${field.id}`}
                          accept="video/*"
                          className="hidden"
                          onChange={e => handleFileSelect(field.id, 'video', e)}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <label
                            htmlFor={`video-camera-${field.id}`}
                            className="cursor-pointer bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center transition-colors"
                          >
                            <Video size={14} className="mr-1.5" /> Gravar Vídeo
                          </label>
                          <label
                            htmlFor={`video-gallery-${field.id}`}
                            className="cursor-pointer bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center transition-colors"
                          >
                            <Upload size={13} className="mr-1.5" /> Galeria / Arquivo
                          </label>
                        </div>

                        {(formAttachments[field.id] || []).map((file, i) => (
                          <div key={i} className="flex items-center justify-between p-2 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-800">
                            <div className="flex items-center truncate mr-2">
                              <Video size={14} className="mr-1.5 text-red-600 shrink-0" />
                              <span className="truncate">{file.name}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(field.id, i)}
                              className="text-red-500 hover:text-red-700 p-1"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* FILE (ANEXO DE ARQUIVO / LAUDO) */}
                    {field.type === 'file' && (
                      <div className="space-y-2">
                        <input
                          type="file"
                          id={`doc-input-${field.id}`}
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,image/*"
                          multiple
                          className="hidden"
                          onChange={e => handleFileSelect(field.id, 'file', e)}
                        />
                        <label
                          htmlFor={`doc-input-${field.id}`}
                          className="w-full cursor-pointer bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 font-bold text-xs py-3 px-4 rounded-xl flex items-center justify-center transition-colors"
                        >
                          <Paperclip size={14} className="mr-1.5" /> Anexar Documento / Laudo / Arquivo
                        </label>

                        {(formAttachments[field.id] || []).map((file, i) => (
                          <div key={i} className="flex items-center justify-between p-2 bg-blue-50 border border-blue-200 rounded-xl text-xs font-bold text-blue-800">
                            <div className="flex items-center truncate mr-2">
                              <Paperclip size={14} className="mr-1.5 text-blue-600 shrink-0" />
                              <span className="truncate">{file.name}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(field.id, i)}
                              className="text-blue-500 hover:text-red-600 p-1"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                  </div>
                ))}
              </div>

              {/* Quadro de Assinatura do Inspetor */}
              <SignaturePadBox
                inspectorName={displayUserName}
                signatureDataUrl={inspectorSignature}
                onChange={setInspectorSignature}
              />

              {/* Botão de Envio */}
              <button 
                type="button"
                onClick={handleSubmitForm}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm py-4 rounded-xl shadow-lg shadow-emerald-200 transition-all flex items-center justify-center mt-6 cursor-pointer"
              >
                <CheckCircle size={18} className="mr-2" />
                {editingResponse ? 'Salvar Alterações no Formulário' : 'Assinar, Finalizar e Salvar'}
              </button>
            </div>
          ) : activeFormId !== null ? (
            /* 2. FORMULÁRIO DILIGENCIAMENTO / O.S. PADRÃO DA ROTA */
            <div className="space-y-5 animate-[slideIn_0.25s_ease-out]">
              <div className="flex items-center justify-between mb-2 pb-3 border-b border-gray-200">
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => { setActiveFormId(null); setEditingResponse(null); }}
                    className="mr-3 p-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-100 shadow-2xs cursor-pointer"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-gray-900 leading-tight">
                      Ordem de Serviço (O.S.)
                    </h2>
                    <span className="text-xs font-bold text-blue-600">
                      {osOrderNumber} • {osType}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                  Campo • GPS
                </span>
              </div>
              
              <div className="space-y-4">
                {/* 1. Informações do Cliente */}
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-3.5">
                  <h3 className="font-extrabold text-gray-900 border-b border-gray-100 pb-2 text-xs uppercase tracking-wider text-blue-800">
                    1. Identificação do Cliente
                  </h3>
                  <div className="grid grid-cols-1 gap-3.5">
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        Cliente Selecionado *
                      </label>
                      <select
                        value={osClientKey}
                        onChange={(e) => handleSelectOsClient(e.target.value)}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        {clientsList.length > 0 ? (
                          <>
                            {clientsList.map(c => (
                              <option key={c.id} value={c.id}>{c.companyName}</option>
                            ))}
                            <option value="custom">Outro / Digitar Manualmente...</option>
                          </>
                        ) : (
                          <option value="custom">Digitar Nome do Cliente...</option>
                        )}
                      </select>
                    </div>

                    {(osClientKey === 'custom' || clientsList.length === 0) && (
                      <div>
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                          Nome da Empresa / Cliente *
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: Mineração do Sul, Usina Alfa..."
                          value={osClientName}
                          onChange={(e) => setOsClientName(e.target.value)}
                          className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-gray-700 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                          CPF / CNPJ (Opcional)
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: 00.000.000/0001-00"
                          value={osCpfCnpj}
                          onChange={(e) => setOsCpfCnpj(e.target.value)}
                          className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-gray-700"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                          Nº da O.S. / Pedido
                        </label>
                        <input
                          type="text"
                          value={osOrderNumber}
                          onChange={(e) => setOsOrderNumber(e.target.value)}
                          className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-gray-700"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        Endereço / Unidade da Inspeção
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Rodovia BR-381, Km 45 - Betim, MG"
                        value={osAddress}
                        onChange={(e) => setOsAddress(e.target.value)}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-gray-700"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Detalhes Técnicos da Inspeção */}
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-3.5">
                  <h3 className="font-extrabold text-gray-900 border-b border-gray-100 pb-2 text-xs uppercase tracking-wider text-blue-800">
                    2. Dados Técnicos e Parecer
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        Tipo de Inspeção
                      </label>
                      <select
                        value={osType}
                        onChange={(e) => setOsType(e.target.value)}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-gray-800"
                      >
                        <option value="Diligenciamento">Diligenciamento</option>
                        <option value="Fabricação">Fabricação</option>
                        <option value="Montagem">Montagem</option>
                        <option value="Solda">Solda</option>
                        <option value="Dimensional">Dimensional</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                        Inspetor Responsável
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={displayUserName}
                        className="w-full bg-gray-100 border border-gray-200 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-gray-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">
                      Parecer de Conformidade *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {['Conforme / Aprovado', 'Com Ressalvas', 'Não Conforme'].map((opt) => {
                        const selected = osStatusResult === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setOsStatusResult(opt)}
                            className={`py-2.5 px-2 rounded-xl border text-[11px] font-extrabold transition-all cursor-pointer ${
                              selected
                                ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                                : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 block">
                      Observações e Constatações Técnicas
                    </label>
                    <textarea
                      rows={3}
                      value={osNotes}
                      onChange={(e) => setOsNotes(e.target.value)}
                      placeholder="Descreva as peças inspecionadas, medições e observações da O.S..."
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs font-semibold text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
                    />
                  </div>

                  {/* Fotos da O.S. */}
                  <div className="space-y-2 pt-1">
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                      Evidências Fotográficas da O.S. ({osPhotos.length})
                    </label>
                    <input
                      type="file"
                      id="os-photo-camera"
                      accept="image/*"
                      capture="environment"
                      multiple
                      className="hidden"
                      onChange={handleOsPhotoSelect}
                    />
                    <input
                      type="file"
                      id="os-photo-gallery"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={handleOsPhotoSelect}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label
                        htmlFor="os-photo-camera"
                        className="cursor-pointer bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center transition-colors"
                      >
                        <Camera size={14} className="mr-1.5" /> Tirar Foto
                      </label>
                      <label
                        htmlFor="os-photo-gallery"
                        className="cursor-pointer bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center transition-colors"
                      >
                        <Upload size={13} className="mr-1.5" /> Galeria / Arquivo
                      </label>
                    </div>

                    {osPhotos.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {osPhotos.map((p, idx) => (
                          <div key={idx} className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                            <img src={p.url} alt={p.name} className="w-full h-24 object-cover" />
                            <button
                              type="button"
                              data-testid={`btn-draw-os-photo-${idx}`}
                              onClick={() =>
                                setAnnotatingPhoto({
                                  target: 'os',
                                  index: idx,
                                  name: p.name,
                                  url: p.url,
                                })
                              }
                              className="absolute top-1 left-1 bg-[#0a2e63]/85 hover:bg-blue-700 text-white px-2 py-1 rounded-full text-[9px] font-extrabold flex items-center gap-1 shadow cursor-pointer"
                              title="Desenhar / marcar na foto"
                            >
                              <Edit3 size={9} /> Desenhar
                            </button>
                            <button
                              type="button"
                              onClick={() => setOsPhotos(prev => prev.filter((_, i) => i !== idx))}
                              className="absolute top-1 right-1 bg-black/60 hover:bg-red-600 text-white p-1 rounded-full cursor-pointer"
                            >
                              <X size={10} />
                            </button>
                            <p className="text-[9px] text-gray-600 truncate px-1.5 py-0.5 bg-white font-medium">{p.name}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Assinatura do Inspetor */}
                <SignaturePadBox
                  inspectorName={displayUserName}
                  signatureDataUrl={inspectorSignature}
                  onChange={setInspectorSignature}
                />

                <button
                  type="button"
                  onClick={handleSubmitOsForm}
                  className="w-full bg-emerald-600 text-white font-extrabold text-sm py-4 rounded-xl shadow-lg shadow-emerald-200 hover:bg-emerald-700 transition-colors flex items-center justify-center mt-4 cursor-pointer"
                >
                  <CheckCircle size={18} className="mr-2" />
                  {editingResponse ? 'Salvar Alterações da O.S.' : 'Assinar e Salvar Ordem de Serviço'}
                </button>

              </div>
            </div>
          ) : activeTab === 'rota' ? (
            /* 3. ABA MINHA ROTA / DEMANDAS */
            <div className="space-y-4">
              {/* Botão de Ação Rápida: Nova O.S. em Campo */}
              <button
                type="button"
                onClick={() => handleOpenOsForm()}
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white p-3.5 rounded-2xl shadow-md flex items-center justify-between transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition-transform">
                    <FilePlus size={20} />
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-black block leading-tight">+ Nova O.S. em Campo</span>
                    <span className="text-[11px] text-blue-100 block">Próxima automática: {peekNextSequentialOsCode()}</span>
                  </div>
                </div>
                <ChevronRight size={18} className="text-white/80" />
              </button>

              {/* Atalhos Rápidos de Campo para Uso Intuitivo */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('formularios');
                    setActiveFillingForm(null);
                  }}
                  className="bg-white hover:bg-blue-50/70 border border-slate-200 rounded-2xl p-3 text-left transition-all shadow-2xs cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-1.5">
                    <Folder size={15} />
                  </div>
                  <p className="text-[11px] font-black text-slate-900 leading-tight">Formulários</p>
                  <p className="text-[10px] text-slate-500 font-semibold">{publishedForms.length} disponíveis</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('preenchidos');
                    setActiveFillingForm(null);
                  }}
                  className="bg-white hover:bg-emerald-50/70 border border-slate-200 rounded-2xl p-3 text-left transition-all shadow-2xs cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-1.5">
                    <Download size={15} />
                  </div>
                  <p className="text-[11px] font-black text-slate-900 leading-tight">Laudos PDF</p>
                  <p className="text-[10px] text-slate-500 font-semibold">{filledResponses.length} enviados</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('gastos');
                    setActiveFillingForm(null);
                  }}
                  className="bg-white hover:bg-amber-50/70 border border-slate-200 rounded-2xl p-3 text-left transition-all shadow-2xs cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-1.5">
                    <DollarSign size={15} />
                  </div>
                  <p className="text-[11px] font-black text-slate-900 leading-tight">Despesas</p>
                  <p className="text-[10px] text-slate-500 font-semibold">{gastos.length} lançadas</p>
                </button>
              </div>

              {/* CARD DE RASTREAMENTO GPS EM TEMPO REAL DA DEMANDA ATIVA */}
              {activeTrackingOrderId && (
                <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-2xl p-3.5 shadow-lg shadow-emerald-600/30 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center font-bold text-white shrink-0">
                      <Navigation size={18} className="text-emerald-200" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-300 animate-ping"></span>
                        <span className="text-xs font-black uppercase tracking-wider">GPS Rastreador em Campo</span>
                      </div>
                      <p className="text-[11px] text-emerald-100 font-bold mt-0.5">
                        Calculando rota e quilometragem ao vivo
                      </p>
                    </div>
                  </div>
                  <div className="text-right bg-white/10 px-3 py-1.5 rounded-xl border border-white/20">
                    <span className="text-base font-black tracking-tight block">
                      {activeTripKm.toFixed(2)} km
                    </span>
                    <span className="text-[9px] text-emerald-200 uppercase font-black block">
                      Percorridos
                    </span>
                  </div>
                </div>
              )}

              {/* CARD DE GPS MODERNO ESTILO GOOGLE MAPS */}
              <div className="bg-white rounded-2xl p-3 border border-slate-200 shadow-sm overflow-hidden">
                <div className="flex items-center justify-between mb-2 px-1">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                      <Navigation size={16} />
                    </div>
                    <div>
                      <h3 className="text-xs font-black text-slate-900 leading-tight">GPS & Rota em Tempo Real</h3>
                      <p className="text-[10px] text-slate-500 font-semibold">Google Maps Oficial • Satélite • Trânsito & Clientes</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGpsMap(!showGpsMap)}
                    className="text-[11px] font-extrabold text-blue-600 hover:text-blue-800 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 cursor-pointer"
                  >
                    {showGpsMap ? 'Ocultar Mapa' : 'Abrir Mapa GPS'}
                  </button>
                </div>

                {showGpsMap && (
                  <div className="mt-2 rounded-xl overflow-hidden border border-slate-200 shadow-inner">
                    <ModernGpsMap
                      points={mapPoints}
                      height="350px"
                      enableLiveGps={true}
                      showHud={true}
                      showLayerToggle={true}
                      showNavigationControls={true}
                      onStartInspection={(pt) => {
                        const targetOrder = ordersList.find(o => o.id === pt.id);
                        if (targetOrder) {
                          handleStartInspection(targetOrder);
                        } else {
                          toast.success(`Destino selecionado: ${pt.name}`);
                        }
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Card de Resumo do Dia */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-blue-600 uppercase tracking-wider block">
                    Agenda & Demandas
                  </span>
                  <h2 className="text-base font-extrabold text-slate-900 leading-tight mt-0.5">
                    Ordens de Serviço ({ordersList.length})
                  </h2>
                </div>
                <span className="text-xs font-extrabold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl">
                  {format(new Date(), 'dd/MM/yyyy')}
                </span>
              </div>

              {ordersList.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 border border-dashed border-slate-300 text-center space-y-3">
                  <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl mx-auto flex items-center justify-center">
                    <Truck size={22} />
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-800">Nenhuma O.S. agendada no momento</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                    Você pode iniciar uma Ordem de Serviço em campo a qualquer momento tocando em <strong>"+ Nova O.S. em Campo"</strong> acima.
                  </p>
                </div>
              ) : (
                <div className="relative pl-2 space-y-4">
                  <div className="absolute left-[17px] top-5 bottom-6 w-0.5 bg-slate-200"></div>

                  {ordersList.map((order) => {
                    const isDone = order.status === 'Concluída';
                    const isStarted = order.status === 'Em Andamento';

                    return (
                      <div key={order.id} className="relative z-10 flex items-start gap-3">
                        <div className={`mt-4 w-4 h-4 rounded-full border-[3px] border-white shadow-sm shrink-0 z-10 ${isDone ? 'bg-emerald-500' : isStarted ? 'bg-amber-500' : 'bg-blue-500'}`}></div>

                        <div className={`flex-1 p-4 rounded-2xl border transition-all ${
                          isStarted
                            ? 'bg-amber-50/60 border-amber-200 shadow-sm'
                            : isDone
                            ? 'bg-slate-100 border-slate-200/70'
                            : 'bg-white border-slate-200 shadow-sm'
                        }`}>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-500">
                              <Clock size={12} className="text-blue-600" />
                              {order.date || format(new Date(), 'dd/MM/yyyy')} {order.StartTime ? `• ${order.StartTime}` : ''}
                            </span>
                            <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                              isDone
                                ? 'bg-emerald-100 text-emerald-700'
                                : isStarted
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-700'
                            }`}>
                              {order.status || 'Agendada'}
                            </span>
                          </div>

                          <h3 className="font-extrabold text-slate-900 text-sm sm:text-base leading-snug">
                            {order.client}
                          </h3>
                          <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                            {order.code} • {order.type} {order.location ? `• ${order.location}` : ''}
                          </p>

                          {/* Acesso Rápido a Navegação GPS Oficial (Google Maps e Waze) */}
                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const coords = resolveOrderCoordinates(order.location || order.client);
                                openGoogleMapsTurnByTurn(order.location ? `${order.location}` : coords);
                              }}
                              className="flex-1 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold py-2 px-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                              title="Abrir no Google Maps com GPS passo a passo"
                            >
                              <Navigation size={12} className="text-blue-400" />
                              <span>Google Maps</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const coords = resolveOrderCoordinates(order.location || order.client);
                                openWazeTurnByTurn(order.location ? `${order.location}` : coords);
                              }}
                              className="bg-[#33ccff] hover:bg-[#20b8eb] text-slate-950 text-[11px] font-extrabold py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                              title="Abrir rota no Waze"
                            >
                              <MapPin size={12} className="text-slate-950" />
                              <span>Waze</span>
                            </button>
                          </div>

                          {!isDone && !isStarted && (
                            <button 
                              onClick={() => handleStartInspection(order)}
                              disabled={isStarting}
                              className="mt-3.5 w-full bg-blue-600 text-white font-bold text-xs sm:text-sm py-3 rounded-xl shadow-[0_4px_12px_rgba(37,99,235,0.3)] hover:bg-blue-700 active:scale-[0.99] transition-all flex justify-center items-center cursor-pointer"
                            >
                              {isStarting ? (
                                <Clock size={17} className="animate-spin" />
                              ) : (
                                <>
                                  <Navigation size={15} className="mr-2" /> Iniciar Atendimento
                                </>
                              )}
                            </button>
                          )}

                          {isStarted && (
                            <div className="mt-3.5 space-y-2">
                              <div className="flex items-center text-amber-800 bg-amber-100 px-3 py-2 rounded-xl text-[11px] font-bold">
                                <CheckCircle size={14} className="mr-2 shrink-0 text-amber-600" />
                                Atendimento em andamento no cliente
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setLinkedRouteOrderId(order.id);
                                  setActiveTrackingOrderId(order.id);
                                  setActiveFillingForm(null);
                                  setActiveFormId(null);
                                  setActiveTab('formularios');
                                  toast.success(`O.S. ${order.code} (${order.client}) vinculada! Escolha o formulário.`);
                                }}
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm py-2.5 rounded-xl transition-colors flex justify-center items-center shadow-sm cursor-pointer"
                              >
                                <FilePlus size={15} className="mr-2" />
                                Abrir Formulário desta O.S.
                              </button>
                              <button 
                                onClick={() => handleOpenOsForm(order)}
                                className="w-full bg-white border-2 border-blue-600 text-blue-700 font-bold text-xs sm:text-sm py-2.5 rounded-xl hover:bg-blue-50 transition-colors flex justify-center items-center cursor-pointer"
                              >
                                <FileText size={15} className="mr-2" />
                                Preencher e Concluir O.S.
                              </button>
                            </div>
                          )}

                          {isDone && (
                            <div className="mt-3 pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-emerald-700 flex items-center">
                                <CheckCircle size={13} className="mr-1.5" /> O.S. Concluída e Assinada
                              </span>
                              <button
                                type="button"
                                onClick={() => setActiveTab('preenchidos')}
                                className="text-[11px] font-extrabold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-lg cursor-pointer"
                              >
                                Ver PDF
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeTab === 'formularios' ? (
            /* 4. ABA FORMULÁRIOS COM PASTAS E MODELOS CRIADOS PELO GESTOR */
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-gray-800 flex items-center">
                  <Folder size={20} className="mr-2 text-blue-600" />
                  Pastas de Formulários
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">Modelos criados pelo gestor prontos para preenchimento em campo.</p>
              </div>

              {activeLinkedRouteOrder ? (
                <div
                  data-testid="forms-linked-route-banner"
                  className="bg-blue-50 border border-blue-200 rounded-2xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 block">
                      Rota / O.S. do Gestor Vinculada
                    </span>
                    <p className="text-xs font-black text-blue-950 truncate">
                      {activeLinkedRouteOrder.code} • {activeLinkedRouteOrder.client}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkedRouteOrderId(null);
                      setActiveTrackingOrderId(null);
                      toast('Desvinculado! O próximo formulário abrirá nova O.S. sequencial.', { icon: '🔢' });
                    }}
                    className="shrink-0 text-[10px] font-extrabold text-blue-700 bg-white border border-blue-200 hover:bg-blue-100 px-2.5 py-1.5 rounded-xl cursor-pointer"
                  >
                    Nova O.S.
                  </button>
                </div>
              ) : (
                <div
                  data-testid="forms-next-os-banner"
                  className="bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Próxima O.S. / O.V. Automática
                    </span>
                    <span className="text-xs font-black font-mono text-slate-900">
                      {peekNextSequentialOsCode()}
                    </span>
                  </div>
                  <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    Sequência automática ativa
                  </span>
                </div>
              )}

              {/* Pastas (Folders) Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                {categories.map(cat => {
                  const count = cat === 'Todas' ? publishedForms.length : publishedForms.filter(f => (f.category || 'Geral') === cat).length;
                  const isSelected = selectedFolder === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => setSelectedFolder(cat)}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 ${
                        isSelected 
                          ? 'bg-blue-600 text-white shadow-sm' 
                          : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                      }`}
                    >
                      <Folder size={12} className={isSelected ? 'text-white' : 'text-blue-500'} />
                      <span>{cat}</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Lista de formulários da pasta */}
              <div className="space-y-3">
                {displayedForms.length === 0 ? (
                  <div className="bg-white rounded-2xl p-8 border border-gray-200 text-center">
                    <Folder size={32} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-xs font-bold text-gray-600">Nenhum formulário publicado nesta pasta</p>
                    <p className="text-[10px] text-gray-400 mt-1">O gestor pode publicar formulários pelo painel web.</p>
                  </div>
                ) : (
                  displayedForms.map((form) => {
                    const isSubmitted = submittedFormIds.includes(form.id);
                    const hasPhoto = form.fields.some(f => f.type === 'photo');
                    const hasVideo = form.fields.some(f => f.type === 'video');
                    const hasFile = form.fields.some(f => f.type === 'file');

                    return (
                      <div key={form.id} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-2.5">
                        <div className="flex justify-between items-start">
                          <span className="text-[9px] font-extrabold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded uppercase tracking-wider">
                            📁 {form.category || 'Geral'}
                          </span>
                          <span className="text-[10px] text-gray-400 font-bold">
                            {form.fields.length} campos
                          </span>
                        </div>

                        <div>
                          <h3 className="font-extrabold text-gray-900 text-sm leading-snug">{form.name}</h3>
                          {form.description && (
                            <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{form.description}</p>
                          )}
                        </div>

                        {/* Feature Badges */}
                        <div className="flex flex-wrap gap-1">
                          {hasPhoto && <span className="bg-orange-50 text-orange-700 text-[9px] font-bold px-1.5 py-0.5 rounded">📷 Fotos</span>}
                          {hasVideo && <span className="bg-red-50 text-red-700 text-[9px] font-bold px-1.5 py-0.5 rounded">🎥 Vídeos</span>}
                          {hasFile && <span className="bg-blue-50 text-blue-700 text-[9px] font-bold px-1.5 py-0.5 rounded">📎 Anexos</span>}
                          {isSubmitted && <span className="bg-emerald-100 text-emerald-700 text-[9px] font-black px-1.5 py-0.5 rounded">✓ Respondido Hoje</span>}
                        </div>

                        <button
                          onClick={() => handleOpenForm(form)}
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2.5 rounded-xl transition-colors flex justify-center items-center shadow-sm"
                        >
                          <FilePlus size={14} className="mr-1.5" /> 
                          {isSubmitted ? 'Preencher Novamente' : 'Preencher Formulário'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : activeTab === 'preenchidos' ? (
            /* 5. ABA FORMULÁRIOS PREENCHIDOS (HISTÓRICO E DOWNLOAD PDF) */
            <div className="space-y-5 animate-[fadeIn_0.2s_ease-out]">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-extrabold text-gray-800">Formulários Preenchidos</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Edite, reabra ou apague envios pendentes antes de sincronizar. Depois de sincronizados ficam bloqueados.
                  </p>
                </div>
                <span className="bg-emerald-100 text-emerald-700 text-xs font-extrabold px-3 py-1 rounded-full shrink-0">
                  {filledResponses.length} {filledResponses.length === 1 ? 'envio' : 'envios'}
                </span>
              </div>

              {filledResponses.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-2">
                  <FileText size={32} className="mx-auto text-gray-300" />
                  <p className="text-sm font-bold text-gray-700">Nenhum formulário preenchido ainda</p>
                  <p className="text-xs text-gray-400">
                    Vá até a aba "Formulários", preencha uma inspeção e ela aparecerá aqui pronta para revisar e baixar em PDF.
                  </p>
                  <button
                    onClick={() => setActiveTab('formularios')}
                    className="mt-3 inline-flex items-center px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 transition-colors"
                  >
                    <Folder size={14} className="mr-1.5" /> Ir para Formulários
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {filledResponses.map(resp => {
                    const answersCount = Object.keys(resp.answers || {}).length;
                    const attachCount = (resp.attachments || []).length;
                    const isPending = pendingResponseIds.has(resp.id);

                    return (
                      <div key={resp.id} data-testid={`response-card-${resp.id}`} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 space-y-3">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 mb-1">
                              {resp.category || 'Inspeção'}
                            </span>
                            <h3 className="text-sm font-extrabold text-gray-900 leading-snug">{resp.formName}</h3>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              Preenchido em {formatSafeDate(resp.submittedAt, "dd/MM/yyyy 'às' HH:mm")} • {resp.inspectorName}
                            </p>
                          </div>
                          {isPending ? (
                            <span
                              data-testid="response-status-pending"
                              className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1"
                            >
                              <Clock size={11} /> Na fila
                            </span>
                          ) : (
                            <span
                              data-testid="response-status-synced"
                              className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1"
                            >
                              <Lock size={11} /> Sincronizado
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-gray-500 bg-gray-50 px-3 py-2 rounded-xl">
                          <div className="flex items-center gap-2">
                            <span><strong>{answersCount}</strong> campo(s)</span>
                            <span>•</span>
                            <span><strong>{attachCount}</strong> anexo(s)</span>
                          </div>
                          {!isPending && (
                            <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                              <Lock size={10} /> Bloqueado
                            </span>
                          )}
                        </div>

                        {isPending && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              data-testid={`btn-reopen-${resp.id}`}
                              onClick={() => handleReopenPendingResponse(resp)}
                              className="py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Edit3 size={13} /> Reabrir / Editar
                            </button>
                            <button
                              type="button"
                              data-testid={`btn-delete-${resp.id}`}
                              onClick={() => setDeletingResponseConfirm(resp)}
                              className="py-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 size={13} /> Apagar
                            </button>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 pt-0.5">
                          <button
                            onClick={() => setViewingResponse(resp)}
                            className="py-2.5 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-colors flex items-center justify-center cursor-pointer"
                          >
                            <Eye size={14} className="mr-1.5" /> Ver Respostas
                          </button>
                          <button
                            onClick={() => handleDownloadFormPDF(resp)}
                            className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center shadow-sm cursor-pointer"
                          >
                            <Download size={14} className="mr-1.5" /> Baixar PDF
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Modal de Visualização das Respostas do Formulário Preenchido */}
              {viewingResponse && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
                    <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-blue-700 text-white">
                      <div className="min-w-0 pr-2">
                        <p className="text-[10px] uppercase tracking-wider text-blue-200 font-bold">Resumo do Preenchimento</p>
                        <h3 className="text-sm font-extrabold truncate">{viewingResponse.formName}</h3>
                      </div>
                      <button onClick={() => setViewingResponse(null)} className="p-1.5 bg-blue-800 hover:bg-blue-900 rounded-lg">
                        <X size={16} />
                      </button>
                    </div>
                    <div className="p-4 overflow-y-auto space-y-3 flex-1">
                      <div className="text-xs text-gray-500 bg-gray-50 p-3 rounded-xl border border-gray-100 flex justify-between">
                        <span><strong>Inspetor:</strong> {viewingResponse.inspectorName}</span>
                        <span><strong>Data:</strong> {formatSafeDate(viewingResponse.submittedAt, 'dd/MM/yyyy HH:mm')}</span>
                      </div>

                      {(() => {
                        const formDef = getForms().find(f => f.id === viewingResponse.formId);
                        const entries = buildResponseReadableEntries(viewingResponse, formDef?.fields || []);
                        return entries.map((entry, idx) => (
                          <div key={`${entry.label}_${idx}`} className="bg-white border border-gray-100 rounded-xl p-3 shadow-2xs">
                            <p className="text-[11px] font-bold text-gray-400 uppercase">{entry.label}</p>
                            <p className="text-sm font-bold text-gray-800 mt-0.5 break-words">
                              {entry.value || '—'}
                            </p>
                          </div>
                        ));
                      })()}

                      {viewingResponse.attachments && viewingResponse.attachments.length > 0 && (
                        <div className="space-y-2 pt-2">
                          <p className="text-xs font-extrabold text-gray-700 uppercase">Anexos e Fotos ({viewingResponse.attachments.length})</p>
                          <div className="grid grid-cols-2 gap-2">
                            {viewingResponse.attachments.map((att, idx) => (
                              <div key={idx} className="border border-gray-200 rounded-xl p-2 bg-gray-50">
                                {att.type === 'photo' && att.url ? (
                                  <img src={att.url} alt={att.name} className="w-full h-24 object-cover rounded-lg mb-1" />
                                ) : null}
                                <p className="text-[11px] font-semibold text-gray-700 truncate">{att.name}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {viewingResponse.inspectorSignature && (
                        <div className="space-y-1.5 pt-2">
                          <p className="text-xs font-extrabold text-gray-700 uppercase">Assinatura do Inspetor Responsável</p>
                          <div className="border border-blue-200 rounded-xl p-3 bg-blue-50/40 flex flex-col items-center">
                            <img
                              src={viewingResponse.inspectorSignature}
                              alt="Assinatura do Inspetor"
                              className="max-h-24 object-contain"
                            />
                            <span className="text-[10px] font-bold text-slate-600 mt-1">
                              {viewingResponse.inspectorName} • Assinado Digitalmente
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="p-4 border-t border-gray-100 bg-gray-50 flex gap-2">
                      <button
                        onClick={() => handleDownloadFormPDF(viewingResponse)}
                        className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center justify-center"
                      >
                        <Download size={14} className="mr-1.5" /> Baixar PDF Agora
                      </button>
                      <button
                        onClick={() => setViewingResponse(null)}
                        className="px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold text-xs rounded-xl"
                      >
                        Fechar
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'gastos' ? (
            /* 6. ABA GASTOS (COMBUSTÍVEL, ALIMENTAÇÃO, HOTEL) */
            <div className="space-y-5 animate-[fadeIn_0.2s_ease-out]">
              <div>
                <h2 className="text-lg font-extrabold text-gray-800">Despesas de Campo</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Registre gastos com Combustível, Alimentação ou Hotel e envie o comprovante para a central.
                </p>
              </div>

              {/* Resumo por Categoria */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-100">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-extrabold text-amber-600 uppercase">Combustível</span>
                    <Truck size={14} className="text-amber-500" />
                  </div>
                  <p className="text-base font-black text-gray-900">R$ {totalCombustivel.toFixed(2)}</p>
                </div>

                <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-100">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-extrabold text-blue-600 uppercase">Alimentação</span>
                    <Coffee size={14} className="text-blue-500" />
                  </div>
                  <p className="text-base font-black text-gray-900">R$ {totalAlimentacao.toFixed(2)}</p>
                </div>

                <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-100">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-extrabold text-purple-600 uppercase">Hotel</span>
                    <Home size={14} className="text-purple-500" />
                  </div>
                  <p className="text-base font-black text-gray-900">R$ {totalHotel.toFixed(2)}</p>
                </div>

                <div className="bg-blue-700 text-white p-3.5 rounded-2xl shadow-xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-extrabold text-blue-200 uppercase">Total Geral</span>
                    <DollarSign size={14} className="text-blue-200" />
                  </div>
                  <p className="text-base font-black">R$ {totalGasto.toFixed(2)}</p>
                </div>
              </div>

              {/* Formulário de Novo Gasto */}
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 space-y-4">
                <div>
                  <label className="text-xs font-extrabold text-gray-700 uppercase tracking-wider mb-2 block">
                    1. Tipo de Despesa
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setGastoCategory('combustivel')}
                      className={`py-3 px-2 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-all ${
                        gastoCategory === 'combustivel'
                          ? 'bg-amber-50 border-amber-500 text-amber-800 ring-2 ring-amber-500/20'
                          : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <Truck size={18} className={gastoCategory === 'combustivel' ? 'text-amber-600' : 'text-gray-400'} />
                      <span>Combustível</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setGastoCategory('alimentacao')}
                      className={`py-3 px-2 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-all ${
                        gastoCategory === 'alimentacao'
                          ? 'bg-blue-50 border-blue-500 text-blue-800 ring-2 ring-blue-500/20'
                          : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <Coffee size={18} className={gastoCategory === 'alimentacao' ? 'text-blue-600' : 'text-gray-400'} />
                      <span>Alimentação</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setGastoCategory('hotel')}
                      className={`py-3 px-2 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-all ${
                        gastoCategory === 'hotel'
                          ? 'bg-purple-50 border-purple-500 text-purple-800 ring-2 ring-purple-500/20'
                          : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <Home size={18} className={gastoCategory === 'hotel' ? 'text-purple-600' : 'text-gray-400'} />
                      <span>Hotel</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-gray-600 mb-1.5 block">2. Valor (R$)</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                        <span className="text-gray-400 font-bold text-sm">R$</span>
                      </div>
                      <input 
                        type="number" 
                        step="0.01"
                        value={gastoValue}
                        onChange={(e) => setGastoValue(e.target.value)}
                        placeholder="0,00" 
                        className="block w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-600 mb-1.5 block">3. Descrição / Local</label>
                    <input 
                      type="text" 
                      value={gastoDescription}
                      onChange={(e) => setGastoDescription(e.target.value)}
                      placeholder={
                        gastoCategory === 'combustivel'
                          ? 'Ex: Posto Shell - 40L'
                          : gastoCategory === 'alimentacao'
                            ? 'Ex: Almoço em campo'
                            : 'Ex: Diária Hotel Ibis'
                      }
                      className="block w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* Upload de Comprovante */}
                <div>
                  <label className="flex items-center justify-center w-full py-2.5 px-4 border-2 border-dashed border-gray-300 rounded-xl text-xs font-bold text-gray-600 hover:border-blue-500 hover:text-blue-600 bg-gray-50 cursor-pointer transition-colors">
                    <Camera size={15} className="mr-2" />
                    {gastoReceiptName ? `Comprovante: ${gastoReceiptName}` : 'Anexar / Fotografar Nota Fiscal ou Recibo'}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={handleReceiptPhotoSelect}
                    />
                  </label>
                </div>

                <button 
                  onClick={handleAddGasto}
                  disabled={!gastoValue}
                  className="w-full bg-blue-600 text-white font-bold text-sm py-3 rounded-xl hover:bg-blue-700 transition-colors flex justify-center items-center disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  <Check size={16} className="mr-2" /> Registrar Despesa de {gastoCategory === 'combustivel' ? 'Combustível' : gastoCategory === 'alimentacao' ? 'Alimentação' : 'Hotel'}
                </button>
              </div>

              {/* Lista de Comprovantes Salvos */}
              {gastos.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-extrabold text-gray-500 uppercase tracking-wider mt-2">
                    Histórico de Despesas Lançadas ({gastos.length})
                  </h3>
                  {gastos.map((g) => {
                    const isComb = g.category === 'combustivel';
                    const isHotel = g.category === 'hotel';
                    const badgeClass = isComb
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : isHotel
                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200';
                    const catTitle = isComb ? 'Combustível' : isHotel ? 'Hotel' : 'Alimentação';
                    return (
                      <div key={g.id} className="flex justify-between items-center bg-white p-3.5 rounded-xl border border-gray-100 shadow-xs">
                        <div className="flex items-center min-w-0 pr-2">
                          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center mr-3 shrink-0 ${badgeClass}`}>
                            {isComb ? <Truck size={17} /> : isHotel ? <Home size={17} /> : <Coffee size={17} />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded border ${badgeClass}`}>
                                {catTitle}
                              </span>
                              <span className="text-[10px] text-gray-400">
                                {(() => {
                                  const d = new Date(g.createdAt);
                                  return isNaN(d.getTime()) ? '--/-- --:--' : format(d, 'dd/MM HH:mm');
                                })()}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-gray-800 truncate mt-0.5">{g.description}</p>
                            <p className="text-[10px] font-medium text-emerald-600 flex items-center mt-0.5">
                              <CheckCircle size={10} className="mr-1" /> {g.receiptName || 'Comprovante sincronizado'}
                            </p>
                          </div>
                        </div>
                        <span className="font-black text-sm text-gray-900 shrink-0">R$ {g.valor.toFixed(2)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* 7. TELA DEDICADA DE SINCRONIZAÇÃO COM ETAPAS EM TEMPO REAL */}
          {activeFillingForm === null && activeFormId === null && activeTab === 'sincronizacao' && (() => {
            const stageIcon = (stage: SyncStageKey) => {
              if (stage === 'boletins') return <FileText size={16} />;
              if (stage === 'ordens') return <MapPin size={16} />;
              if (stage === 'combustivel') return <Truck size={16} />;
              if (stage === 'alimentacao') return <Coffee size={16} />;
              if (stage === 'hotel') return <Home size={16} />;
              return <RefreshCw size={16} />;
            };

            const defaultStages: SyncStageProgress[] = [
              {
                stage: 'boletins',
                label: 'Boletins, Laudos e Fotos',
                activeLabel: pendingBreakdown.boletins > 0
                  ? `${pendingBreakdown.boletins} boletim(ns) aguardando envio`
                  : 'Nenhum boletim pendente',
                status: pendingBreakdown.boletins > 0 ? 'pending' : 'skipped',
                count: pendingBreakdown.boletins,
              },
              {
                stage: 'ordens',
                label: 'Ordens de Serviço e Rotas GPS',
                activeLabel: pendingBreakdown.ordens > 0
                  ? `${pendingBreakdown.ordens} O.S. aguardando envio`
                  : 'Nenhuma O.S. pendente',
                status: pendingBreakdown.ordens > 0 ? 'pending' : 'skipped',
                count: pendingBreakdown.ordens,
              },
              {
                stage: 'combustivel',
                label: 'Combustível',
                activeLabel: pendingBreakdown.combustivel > 0
                  ? `${pendingBreakdown.combustivel} abastecimento(s) aguardando envio`
                  : 'Nenhum gasto de combustível pendente',
                status: pendingBreakdown.combustivel > 0 ? 'pending' : 'skipped',
                count: pendingBreakdown.combustivel,
              },
              {
                stage: 'alimentacao',
                label: 'Alimentação',
                activeLabel: pendingBreakdown.alimentacao > 0
                  ? `${pendingBreakdown.alimentacao} refeição(ões) aguardando envio`
                  : 'Nenhum gasto de alimentação pendente',
                status: pendingBreakdown.alimentacao > 0 ? 'pending' : 'skipped',
                count: pendingBreakdown.alimentacao,
              },
              {
                stage: 'hotel',
                label: 'Hotel / Hospedagem',
                activeLabel: pendingBreakdown.hotel > 0
                  ? `${pendingBreakdown.hotel} hospedagem(ns) aguardando envio`
                  : 'Nenhum gasto de hotel pendente',
                status: pendingBreakdown.hotel > 0 ? 'pending' : 'skipped',
                count: pendingBreakdown.hotel,
              },
              {
                stage: 'atualizacoes',
                label: 'Atualizações da Central Web',
                activeLabel: lastSyncedAt
                  ? `Última verificação às ${lastSyncedAt}`
                  : 'Toque em Sincronizar para atualizar O.S. e formulários',
                status: lastSyncedAt ? 'done' : 'pending',
                count: 1,
              },
            ];

            const displayedStages =
              syncStages.length > 0 && (isSyncing || pendingBreakdown.total === 0)
                ? syncStages
                : defaultStages;

            return (
              <div className="space-y-4 animate-[fadeIn_0.2s_ease-out]">
                {/* Resumo Principal */}
                <div className="bg-gradient-to-br from-[#03132b] via-[#0a2e63] to-[#134796] text-white rounded-2xl p-4 shadow-lg border border-blue-900/40">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border ${
                          !isOnline
                            ? 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                            : pendingBreakdown.total > 0
                            ? 'bg-sky-500/20 text-sky-200 border-sky-400/30'
                            : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            !isOnline ? 'bg-amber-400' : pendingBreakdown.total > 0 ? 'bg-sky-400 animate-pulse' : 'bg-emerald-400'
                          }`}
                        />
                        {!isOnline ? 'Sem Internet • Modo Offline' : pendingBreakdown.total > 0 ? 'Aguardando Sincronização' : 'Sistema Atualizado'}
                      </span>
                      <h2 className="text-lg font-black mt-2 leading-tight">Central de Sincronização</h2>
                      <p className="text-xs text-blue-100/85 mt-1 leading-relaxed">
                        {!isOnline
                          ? 'Você pode finalizar inspeções, formulários e despesas normalmente. Tudo fica salvo aqui no aparelho.'
                          : pendingBreakdown.total > 0
                          ? `Faltam ${pendingBreakdown.total} ${pendingBreakdown.total === 1 ? 'item' : 'itens'} salvos no aparelho para enviar ao sistema.`
                          : 'Nenhum envio pendente. Toque abaixo quando quiser buscar novidades da Central.'}
                      </p>
                    </div>
                    <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                      {!isOnline ? <WifiOff size={20} className="text-amber-300" /> : <UploadCloud size={20} className="text-sky-200" />}
                    </div>
                  </div>

                  {lastSyncedAt && (
                    <p className="text-[10px] font-bold text-blue-200/80 mt-2.5">
                      Última sincronização concluída às {lastSyncedAt}
                    </p>
                  )}

                  <button
                    type="button"
                    data-testid="tab-btn-sincronizar"
                    onClick={handleManualSync}
                    disabled={isSyncing}
                    className={`w-full mt-3.5 py-3 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
                      isSyncing
                        ? 'bg-white/20 text-white cursor-wait'
                        : !isOnline
                        ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-md'
                        : 'bg-white hover:bg-blue-50 text-[#0a2e63] shadow-md'
                    }`}
                  >
                    <RefreshCw size={15} className={isSyncing ? 'animate-spin' : ''} />
                    <span>
                      {isSyncing
                        ? 'Sincronizando Etapas...'
                        : !isOnline
                        ? 'Verificar Conexão e Fila Offline'
                        : pendingBreakdown.total > 0
                        ? `Sincronizar Agora (${pendingBreakdown.total} pendente${pendingBreakdown.total > 1 ? 's' : ''})`
                        : 'Sincronizar e Buscar Novidades'}
                    </span>
                  </button>
                </div>

                {/* Etapas em Tempo Real */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                      Etapas da Sincronização
                    </h3>
                    <span className="text-[10px] font-bold text-slate-500">
                      {isSyncing ? 'Em andamento...' : pendingBreakdown.total > 0 ? `${pendingBreakdown.total} na fila` : 'Em dia'}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100" data-testid="sync-stages-list">
                    {displayedStages.map((st) => {
                      const badge =
                        st.status === 'running' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-700 shrink-0">
                            <RefreshCw size={10} className="animate-spin" />
                            Sincronizando
                          </span>
                        ) : st.status === 'done' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700 shrink-0">
                            <CheckCircle size={10} />
                            Concluído
                          </span>
                        ) : st.status === 'error' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-700 shrink-0">
                            Erro
                          </span>
                        ) : st.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 shrink-0">
                            <Clock size={10} />
                            {st.stage === 'atualizacoes' ? 'Pronto' : `${st.count} pendente${st.count > 1 ? 's' : ''}`}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 shrink-0">
                            Em dia
                          </span>
                        );

                      return (
                        <div
                          key={st.stage}
                          data-testid={`sync-stage-${st.stage}`}
                          className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                            st.status === 'running' ? 'bg-blue-50/70' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                st.status === 'running'
                                  ? 'bg-[#0066cc] text-white'
                                  : st.status === 'done'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : st.status === 'error'
                                  ? 'bg-red-100 text-red-600'
                                  : st.status === 'pending'
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {stageIcon(st.stage)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-slate-800 truncate">{st.label}</p>
                              <p
                                className={`text-[11px] truncate mt-0.5 ${
                                  st.status === 'running'
                                    ? 'font-bold text-[#0066cc]'
                                    : st.status === 'done'
                                    ? 'font-semibold text-emerald-700'
                                    : st.status === 'error'
                                    ? 'font-semibold text-red-600'
                                    : 'text-slate-500'
                                }`}
                              >
                                {st.activeLabel}
                              </p>
                            </div>
                          </div>
                          {badge}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Lista de Itens Salvos Localmente Aguardando Envio */}
                {pendingBreakdown.items.length > 0 && (
                  <div className="bg-white rounded-2xl border border-amber-200 shadow-xs overflow-hidden">
                    <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
                      <h3 className="text-xs font-black text-amber-900">
                        Itens Aguardando Envio ({pendingBreakdown.items.length})
                      </h3>
                      <span className="text-[10px] font-bold text-amber-700">Salvos no aparelho</span>
                    </div>
                    <div className="divide-y divide-amber-100 max-h-60 overflow-y-auto">
                      {pendingBreakdown.items.map(item => {
                        const matchedResp = item.stage === 'boletins'
                          ? filledResponses.find(r => `resp_${r.id}` === item.id)
                          : undefined;
                        return (
                          <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 truncate">{item.title}</p>
                              <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {matchedResp && (
                                <button
                                  type="button"
                                  onClick={() => handleReopenPendingResponse(matchedResp)}
                                  className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 cursor-pointer"
                                >
                                  Reabrir
                                </button>
                              )}
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0">
                                Na fila
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Bottom Navigation (5 abas limpas: Inspeções, Formulários, Preenchidos, Gastos, Sincronização) */}
        <div className="absolute bottom-0 w-full bg-white border-t border-gray-200 grid grid-cols-5 items-center pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 px-1 shadow-[0_-10px_20px_-10px_rgba(0,0,0,0.1)] z-20">
          <button 
            onClick={() => { setActiveTab('rota'); setActiveFillingForm(null); setActiveFormId(null); setEditingResponse(null); }}
            className={`flex flex-col items-center justify-center py-1 px-0.5 transition-colors ${activeTab === 'rota' ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <MapPin size={19} className={activeTab === 'rota' ? 'fill-blue-50' : ''} />
            <span className="text-[9px] font-bold mt-1 whitespace-nowrap">Inspeções</span>
          </button>

          <button 
            onClick={() => { setActiveTab('formularios'); setActiveFillingForm(null); setActiveFormId(null); setEditingResponse(null); }}
            className={`flex flex-col items-center justify-center py-1 px-0.5 transition-colors ${activeTab === 'formularios' ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <div className="relative">
              <Folder size={19} className={activeTab === 'formularios' ? 'fill-blue-50' : ''} />
              {activeTab !== 'formularios' && publishedForms.length > 0 && (
                <span className="absolute -top-1 -right-1.5 w-2 h-2 bg-blue-600 rounded-full border border-white" />
              )}
            </div>
            <span className="text-[9px] font-bold mt-1 whitespace-nowrap">Formulários</span>
          </button>

          <button 
            onClick={() => { setActiveTab('preenchidos'); setActiveFillingForm(null); setActiveFormId(null); setEditingResponse(null); }}
            className={`flex flex-col items-center justify-center py-1 px-0.5 transition-colors ${activeTab === 'preenchidos' ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <div className="relative">
              <Download size={19} />
              {filledResponses.length > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-emerald-600 text-white text-[8px] font-black px-1 rounded-full leading-tight">
                  {filledResponses.length}
                </span>
              )}
            </div>
            <span className="text-[9px] font-bold mt-1 whitespace-nowrap">Preenchidos</span>
          </button>

          <button 
            onClick={() => { setActiveTab('gastos'); setActiveFillingForm(null); setActiveFormId(null); setEditingResponse(null); }}
            className={`flex flex-col items-center justify-center py-1 px-0.5 transition-colors ${activeTab === 'gastos' ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <DollarSign size={19} className={activeTab === 'gastos' ? 'fill-blue-50' : ''} />
            <span className="text-[9px] font-bold mt-1 whitespace-nowrap">Gastos</span>
          </button>

          <button 
            type="button"
            data-testid="bottom-tab-sincronizacao"
            onClick={() => { setActiveTab('sincronizacao'); setActiveFillingForm(null); setActiveFormId(null); setEditingResponse(null); }}
            className={`flex flex-col items-center justify-center py-1 px-0.5 transition-colors cursor-pointer ${activeTab === 'sincronizacao' ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <div className="relative">
              <RefreshCw size={19} className={isSyncing ? 'animate-spin text-blue-600' : ''} />
              {pendingSyncCount > 0 && (
                <span
                  data-testid="bottom-sync-badge"
                  className={`absolute -top-1.5 -right-2 text-[8px] font-black px-1 rounded-full leading-tight ${
                    !isOnline ? 'bg-amber-500 text-white' : 'bg-[#0066cc] text-white'
                  }`}
                >
                  {pendingSyncCount > 99 ? '99+' : pendingSyncCount}
                </span>
              )}
            </div>
            <span className="text-[9px] font-bold tracking-tight mt-1 whitespace-nowrap">Sincronização</span>
          </button>
        </div>

        {/* MODAL INTERATIVO DE PRIMEIRO ACESSO COM AVATAR MASCULINO / FEMININO (EXCLUSIVO APK) */}
        <InspectorAvatarGuide
          isOpen={showOnboarding && isApkEnvironment && !disableOnboarding}
          step={onboardingStep}
          displayUserName={displayUserName}
          gender={avatarGender}
          onChangeStep={setOnboardingStep}
          onFinish={handleFinishOnboarding}
        />

        {/* MODAL DE ASSINATURA DIGITAL OBRIGATÓRIA AO FINALIZAR O FORMULÁRIO */}
        {signatureModalTarget !== null && (
          <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-[fadeIn_0.2s_ease-out]">
            <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col">
              <div className="bg-gradient-to-r from-[#0a2e63] via-[#134796] to-[#1d4ed8] text-white p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Edit3 size={18} />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200 block">
                      Etapa Final Obrigatória
                    </span>
                    <h3 className="text-sm font-black leading-tight">
                      Assinatura Digital do Inspetor
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSignatureModalTarget(null)}
                  className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 space-y-4">
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
                  <p className="font-extrabold">
                    {signatureModalTarget === 'dynamic'
                      ? activeFillingForm?.name
                      : `Ordem de Serviço (${osOrderNumber}) - ${osClientName}`}
                  </p>
                  <p className="text-[11px] text-blue-700 mt-0.5">
                    Inspetor: <strong>{displayUserName}</strong> • {format(new Date(), 'dd/MM/yyyy HH:mm')}
                  </p>
                </div>

                <SignaturePadBox
                  inspectorName={displayUserName}
                  signatureDataUrl={inspectorSignature}
                  onChange={setInspectorSignature}
                />

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none px-1">
                  <input
                    type="checkbox"
                    checked={saveAsDefaultOnSubmit}
                    onChange={(e) => setSaveAsDefaultOnSubmit(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Salvar esta assinatura como padrão para meus próximos laudos</span>
                </label>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!inspectorSignature) {
                        toast.error('Por favor, assine com o dedo no quadro acima (ou toque em Gerar Rubrica Digital) para finalizar!');
                        return;
                      }
                      if (signatureModalTarget === 'dynamic') {
                        handleSubmitForm();
                      } else {
                        handleSubmitOsForm();
                      }
                    }}
                    className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg shadow-emerald-200 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <CheckCircle size={18} />
                    <span>Confirmar Assinatura e Enviar Agora</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSignatureModalTarget(null)}
                    className="w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800 text-center cursor-pointer"
                  >
                    Voltar e Revisar Formulário
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE CADASTRO / EDIÇÃO DA ASSINATURA PADRÃO DO INSPETOR */}
        {showSignatureRegisterModal && (
          <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-[fadeIn_0.2s_ease-out]">
            <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col">
              <div className="bg-gradient-to-r from-[#0a2e63] via-[#134796] to-[#1d4ed8] text-white p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Edit3 size={18} />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200 block">
                      {savedSignature ? 'Identidade Técnica do Laudo' : '1º Acesso • Cadastro Único'}
                    </span>
                    <h3 className="text-sm font-black leading-tight">
                      {savedSignature ? 'Alterar Minha Assinatura' : 'Cadastre sua Assinatura do Laudo'}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSignatureRegisterModal(false)}
                  className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {savedSignature
                    ? 'Desenhe ou gere sua nova rubrica abaixo para atualizar a assinatura que sairá nos próximos laudos.'
                    : 'Cadastre sua assinatura uma única vez para sair automaticamente nos laudos PDF. Se precisar alterar depois, toque no ícone de caneta no topo.'}
                </p>

                <SignaturePadBox
                  inspectorName={displayUserName}
                  signatureDataUrl={registerSignatureDraft}
                  onChange={setRegisterSignatureDraft}
                />

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="btn-salvar-assinatura-padrao"
                    onClick={() => {
                      if (!registerSignatureDraft) {
                        toast.error('Desenhe sua assinatura no quadro ou toque em Gerar Rubrica Digital antes de salvar.');
                        return;
                      }
                      saveInspectorSignature(userEmail, registerSignatureDraft);
                      setSavedSignature(registerSignatureDraft);
                      setInspectorSignature(registerSignatureDraft);
                      setShowSignatureRegisterModal(false);
                      toast.success('Assinatura padrão cadastrada! Ela já sairá nos seus próximos laudos.');
                    }}
                    className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <CheckCircle size={16} />
                    <span>Salvar Assinatura para os Laudos</span>
                  </button>

                  {savedSignature && (
                    <button
                      type="button"
                      onClick={() => {
                        clearSavedInspectorSignature(userEmail);
                        setSavedSignature('');
                        setRegisterSignatureDraft('');
                        setInspectorSignature('');
                        setShowSignatureRegisterModal(false);
                        toast('Assinatura padrão removida.', { icon: '🗑️' });
                      }}
                      className="w-full py-2 text-xs font-bold text-red-600 hover:text-red-700 text-center cursor-pointer"
                    >
                      Remover Assinatura Cadastrada
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE CONFIRMAÇÃO PARA APAGAR FORMULÁRIO PENDENTE (ANTES DA SINCRONIZAÇÃO) */}
        {deletingResponseConfirm && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-[fadeIn_0.2s_ease-out]">
            <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <Trash2 size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Apagar Formulário Pendente?</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Este envio ainda não foi sincronizado e será removido do aparelho.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <p className="font-bold text-slate-800 truncate">{deletingResponseConfirm.formName}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {formatSafeDate(deletingResponseConfirm.submittedAt, "dd/MM/yyyy 'às' HH:mm")}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingResponseConfirm(null)}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  data-testid="btn-confirmar-apagar-pendente"
                  onClick={handleConfirmDeletePendingResponse}
                  className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer"
                >
                  Confirmar Exclusão
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE ALTERAÇÃO DE SENHA DO INSPETOR */}
        {showChangePasswordModal && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-[fadeIn_0.2s_ease-out]">
            <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col">
              <div className="bg-[#0a2e63] text-white p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Key size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black leading-tight">Alterar Minha Senha</h3>
                    <p className="text-[11px] text-blue-200">Acesso seguro do Inspetor</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowChangePasswordModal(false)}
                  className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleChangePasswordSubmit} className="p-5 space-y-3.5">
                {passwordChangeError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl font-medium text-center">
                    {passwordChangeError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nova Senha Pessoal
                  </label>
                  <div className="relative">
                    <input
                      type={showPasswordText ? 'text' : 'password'}
                      value={newPasswordInput}
                      onChange={e => setNewPasswordInput(e.target.value)}
                      placeholder="Mínimo de 4 dígitos"
                      className="w-full pl-3 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordText(!showPasswordText)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                      tabIndex={-1}
                    >
                      {showPasswordText ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Confirmar Nova Senha
                  </label>
                  <input
                    type={showPasswordText ? 'text' : 'password'}
                    value={confirmPasswordInput}
                    onChange={e => setConfirmPasswordInput(e.target.value)}
                    placeholder="Repita sua nova senha"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="submit"
                    disabled={isSavingPassword}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all"
                  >
                    <CheckCircle size={15} />
                    <span>{isSavingPassword ? 'Salvando...' : 'Atualizar Minha Senha'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowChangePasswordModal(false)}
                    className="w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800 text-center cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL DE DESENHO / ANOTAÇÃO SOBRE FOTO DO FORMULÁRIO OU O.S. */}
        <PhotoAnnotatorModal
          isOpen={annotatingPhoto !== null}
          imageUrl={annotatingPhoto?.url || ''}
          fileName={annotatingPhoto?.name || 'Foto'}
          onCancel={() => {
            setAnnotatingPhoto(null);
            toast.success('Foto mantida no formulário!');
          }}
          onSave={(annotatedDataUrl) => {
            if (!annotatingPhoto) return;
            if (annotatingPhoto.target === 'os') {
              setOsPhotos(prev =>
                prev.map((item, i) =>
                  i === annotatingPhoto.index ? { ...item, url: annotatedDataUrl } : item
                )
              );
            } else if (annotatingPhoto.fieldId) {
              const fId = annotatingPhoto.fieldId;
              setFormAttachments(prev => ({
                ...prev,
                [fId]: (prev[fId] || []).map((item, i) =>
                  i === annotatingPhoto.index ? { ...item, url: annotatedDataUrl } : item
                ),
              }));
            }
            setAnnotatingPhoto(null);
            toast.success('Desenho salvo na foto!');
          }}
        />

      </div>
    </div>
  );
}
