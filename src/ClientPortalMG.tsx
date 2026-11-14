import { useState, useEffect, useMemo } from 'react';
import { 
  LogOut, Calendar as CalendarIcon, Clock, MapPin, FileText, 
  Download, Search, Activity, Menu, Shield, Briefcase, ChevronRight,
  Award, Layers, CheckCircle, Folder, ArrowLeft, Printer, X,
  AlertTriangle, XCircle, Tool
} from 'react-feather';
import { Calendar as BigCalendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addSystemPDFHeader } from './utils/pdfHeader';
import toast from 'react-hot-toast';
import logoUrl from './assets/logo.jpg';
import { 
  getServiceOrders, ORDERS_CHANGE_EVENT, type ServiceOrder,
  getFormResponses, RESPONSES_CHANGE_EVENT, type FormResponse,
  findSystemUserByEmail
} from './stores/formulariosStore';

const locales = {
  'pt-BR': ptBR,
};

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
});

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export interface EquipmentRecord {
  id: string;
  responseId: string;
  equipmentName: string;
  tag: string;
  category: string;
  date: Date;
  dateFormatted: string;
  year: number;
  monthNumber: number; // 0 to 11
  monthName: string;
  monthLabel: string;
  inspector: string;
  status: 'Aprovado' | 'Aprovado com Ressalvas' | 'Reprovado';
  location: string;
  notes: string;
  answers: Record<string, any>;
  rawResponse: FormResponse;
}

export default function ClientPortalMG({ 
  onLogout, 
  isImpersonating, 
  userEmail,
  clientName: initialClientName 
}: { 
  onLogout: () => void; 
  isImpersonating?: boolean;
  userEmail?: string;
  clientName?: string;
}) {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'laudos' | 'cronograma'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : false);
  
  // Estados da Estrutura de Pastas (Ano > Mês > Equipamentos)
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [equipmentSearch, setEquipmentSearch] = useState('');
  const [fullReportModal, setFullReportModal] = useState<EquipmentRecord | null>(null);
  const [selectedScheduleModal, setSelectedScheduleModal] = useState<ServiceOrder | null>(null);

  // Consulta de ordens e respostas isoladas nos bastidores para a regional
  const [orders, setOrders] = useState<ServiceOrder[]>(() => getServiceOrders('MG'));
  const [responses, setResponses] = useState<FormResponse[]>(() => getFormResponses(undefined, 'MG'));

  useEffect(() => {
    const updateOrd = () => setOrders(getServiceOrders('MG'));
    const updateResp = () => setResponses(getFormResponses(undefined, 'MG'));

    window.addEventListener(ORDERS_CHANGE_EVENT, updateOrd);
    window.addEventListener(RESPONSES_CHANGE_EVENT, updateResp);

    return () => {
      window.removeEventListener(ORDERS_CHANGE_EVENT, updateOrd);
      window.removeEventListener(RESPONSES_CHANGE_EVENT, updateResp);
    };
  }, []);

  const registeredUser = userEmail ? findSystemUserByEmail(userEmail) : null;
  // Nome da Empresa do Cliente (Prioridade: empresa cadastrada no usuário > nome do cliente > fallback corporativo)
  const activeClientName = initialClientName || registeredUser?.company || registeredUser?.name || 'Área do Cliente';

  // Normalização para correspondência de nome da empresa
  const normalizeText = (text: string) => {
    return (text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, ' ')
      .trim();
  };

  // Filtro de Ordens por Cliente (quando o gestor agenda com o nome da empresa, aparece automaticamente)
  const clientOrders = useMemo(() => {
    if (!activeClientName || activeClientName === 'Área do Cliente') return orders;
    const cleanClient = normalizeText(activeClientName);
    const matched = orders.filter(o => {
      const oClient = normalizeText(o.client);
      return oClient.includes(cleanClient) || cleanClient.includes(oClient);
    });
    return matched.length > 0 ? matched : orders;
  }, [orders, activeClientName]);

  const displayOrders = clientOrders;

  const clientResponses = useMemo(() => {
    if (!activeClientName || activeClientName === 'Área do Cliente') return responses;
    const cleanClient = normalizeText(activeClientName);
    const matched = responses.filter(r => {
      const clientInResp = normalizeText(r.answers?.os_cliente || r.answers?.empresa || r.answers?.cliente || '');
      return clientInResp.includes(cleanClient) || cleanClient.includes(clientInResp);
    });
    return matched.length > 0 ? matched : responses;
  }, [responses, activeClientName]);

  const displayResponses = clientResponses;

  // Extração e Normalização de Equipamentos a partir dos Laudos Técnicos
  const allEquipments = useMemo<EquipmentRecord[]>(() => {
    return displayResponses.map((r, idx) => {
      const ans = r.answers || {};
      const d = new Date(r.submittedAt);
      const validDate = isNaN(d.getTime()) ? new Date() : d;
      const year = validDate.getFullYear();
      const monthNumber = validDate.getMonth();
      const monthName = MONTH_NAMES[monthNumber];
      const monthLabel = `${String(monthNumber + 1).padStart(2, '0')} - ${monthName}`;

      const rawTag = ans.tag || ans.equipamento_tag || ans.os_tag || ans.f1_1 || ans.tag_equipamento;
      const tag = rawTag || `EQ-${year}-${String(idx + 1).padStart(3, '0')}`;

      const rawEquip = ans.equipamento || ans.item_inspecionado || ans.nome_equipamento || ans.f1_2;
      const equipmentName = rawEquip || r.formName || 'Equipamento Inspecionado';

      const rawStatus = (ans.os_parecer || ans.f1_6 || 'Aprovado').toLowerCase();
      let status: 'Aprovado' | 'Aprovado com Ressalvas' | 'Reprovado' = 'Aprovado';
      if (rawStatus.includes('ressalva') || rawStatus.includes('apontamento')) {
        status = 'Aprovado com Ressalvas';
      } else if (rawStatus.includes('reprov') || rawStatus.includes('inconforme')) {
        status = 'Reprovado';
      }

      return {
        id: `eq_${r.id}`,
        responseId: r.id,
        equipmentName,
        tag,
        category: r.category || ans.tipo_inspecao || 'Inspeção Industrial',
        date: validDate,
        dateFormatted: format(validDate, 'dd/MM/yyyy'),
        year,
        monthNumber,
        monthName,
        monthLabel,
        inspector: r.inspectorName || 'Inspetor Técnico D&A',
        status,
        location: ans.local || ans.os_endereco || ans.planta || 'Unidade Operacional',
        notes: ans.os_observacoes || ans.f1_4 || 'Inspeção técnica executada conforme normas regulamentadoras.',
        answers: ans,
        rawResponse: r,
      };
    });
  }, [displayResponses]);

  // Lista de Anos disponíveis (ordenados do mais recente para o mais antigo)
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(allEquipments.map(e => e.year)));
    return years.sort((a, b) => b - a);
  }, [allEquipments]);

  // Lista de Meses disponíveis para o Ano selecionado
  const availableMonthsForYear = useMemo(() => {
    if (selectedYear === null) return [];
    const eqInYear = allEquipments.filter(e => e.year === selectedYear);
    const monthsMap = new Map<number, { monthNumber: number; monthName: string; monthLabel: string; count: number }>();
    
    eqInYear.forEach(e => {
      const existing = monthsMap.get(e.monthNumber);
      if (existing) {
        existing.count += 1;
      } else {
        monthsMap.set(e.monthNumber, {
          monthNumber: e.monthNumber,
          monthName: e.monthName,
          monthLabel: e.monthLabel,
          count: 1,
        });
      }
    });

    return Array.from(monthsMap.values()).sort((a, b) => b.monthNumber - a.monthNumber);
  }, [allEquipments, selectedYear]);

  // Equipamentos filtrados pela navegação de pastas (ou busca direta)
  const displayedEquipments = useMemo(() => {
    // Se houver termo de busca, busca global em todos os anos e meses
    if (equipmentSearch.trim()) {
      const q = equipmentSearch.toLowerCase().trim();
      return allEquipments.filter(e => 
        e.equipmentName.toLowerCase().includes(q) ||
        e.tag.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.inspector.toLowerCase().includes(q) ||
        (e.answers?.os_numero || '').toLowerCase().includes(q)
      );
    }

    // Se estiver navegando por Ano e Mês
    if (selectedYear !== null && selectedMonth !== null) {
      return allEquipments.filter(e => e.year === selectedYear && e.monthNumber === selectedMonth);
    }

    return [];
  }, [allEquipments, selectedYear, selectedMonth, equipmentSearch]);

  // Métricas
  const totalOrdens = displayOrders.length;
  const concluidas = displayOrders.filter(o => o.status === 'Concluída' || (o.status as string) === 'Finalizada').length;
  const emAndamento = displayOrders.filter(o => o.status === 'Em Andamento').length;
  const agendadas = displayOrders.filter(o => o.status === 'Agendada').length;
  const laudosEmitidos = allEquipments.length;
  const taxaConformidade = concluidas + laudosEmitidos > 0 
    ? Math.round(((concluidas + laudosEmitidos) / Math.max(totalOrdens + laudosEmitidos, 1)) * 100) 
    : 100;

  // Próximos Atendimentos Agendados para o Cliente
  const scheduledAppointments = useMemo(() => {
    return displayOrders
      .filter(o => o.status === 'Agendada' || o.status === 'Em Andamento')
      .sort((a, b) => {
        const da = a.date ? new Date(`${a.date}T${a.StartTime || '08:00'}`).getTime() : 0;
        const db = b.date ? new Date(`${b.date}T${b.StartTime || '08:00'}`).getTime() : 0;
        return da - db;
      });
  }, [displayOrders]);

  // Eventos para o calendário
  const calendarEvents = useMemo(() => {
    return displayOrders.map((o) => {
      let start = new Date();
      let end = new Date();
      if (o.date) {
        const parts = o.date.split('-');
        if (parts.length === 3) {
          const [h, m] = (o.StartTime || '08:30').split(':').map(Number);
          start = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), h || 8, m || 30);
          
          if (o.EndTime) {
            const [eh, em] = o.EndTime.split(':').map(Number);
            end = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), eh || 11, em || 30);
          } else {
            end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
          }
        }
      }

      const horarioString = o.StartTime ? `${o.StartTime}${o.EndTime ? ' às ' + o.EndTime : ''}` : '08:30';

      return {
        id: o.id,
        rawOrder: o,
        title: `${horarioString} • ${o.type} (${o.inspector})`,
        start,
        end,
        os: o.code,
        status: o.status,
        inspector: o.inspector,
        address: o.location || 'Unidade Operacional',
        horario: horarioString,
      };
    });
  }, [displayOrders]);

  // Geração de PDF Oficial do Laudo Técnico do Equipamento
  const handleDownloadEquipmentPDF = async (eq: EquipmentRecord) => {
    try {
      const doc = new jsPDF();
      const osCode = eq.answers?.os_numero || `LAUDO-${eq.tag}`;
      const startY = await addSystemPDFHeader(doc, `D&A INSPEÇÕES • ${activeClientName} — ${osCode}`);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('LAUDO TÉCNICO DE INSPEÇÃO DE EQUIPAMENTO', 14, startY + 6);

      // Tabela de Dados Gerais
      const generalInfo = [
        ['Equipamento', eq.equipmentName],
        ['TAG / Identificação', eq.tag],
        ['Categoria / Norma', eq.category],
        ['Cliente / Solicitante', activeClientName],
        ['Planta / Localização', eq.location],
        ['Data da Inspeção', eq.dateFormatted],
        ['Inspetor Responsável', eq.inspector],
        ['Parecer Técnico Final', eq.status],
      ];

      autoTable(doc, {
        startY: startY + 12,
        head: [['Parâmetro do Equipamento', 'Especificação Técnica']],
        body: generalInfo,
        theme: 'striped',
        headStyles: { fillColor: [12, 27, 48] },
        styles: { fontSize: 10, cellPadding: 4 },
      });

      // Tabela com as Respostas Técnicas registradas no laudo
      const answersEntries = Object.entries(eq.answers || {})
        .filter(([k]) => !['os_numero', 'os_cliente', 'empresa', 'equipamento', 'tag', 'local', 'os_parecer'].includes(k))
        .map(([k, v]) => [k, String(v)]);

      if (answersEntries.length > 0) {
        const lastY = (doc as any).lastAutoTable?.finalY || (startY + 90);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('VERIFICAÇÕES E RESULTADOS TÉCNICOS DE CAMPO', 14, lastY + 10);

        autoTable(doc, {
          startY: lastY + 14,
          head: [['Item Inspecionado / Parâmetro', 'Condição Constatada']],
          body: answersEntries,
          theme: 'grid',
          headStyles: { fillColor: [30, 58, 95] },
          styles: { fontSize: 9, cellPadding: 3.5 },
        });
      }

      // Conclusão e Observações
      const finalY = (doc as any).lastAutoTable?.finalY || (startY + 150);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('PARECER TÉCNICO E OBSERVAÇÕES:', 14, finalY + 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(eq.notes || 'Equipamento inspecionado segundo procedimentos técnicos da D&A Inspeções.', 14, finalY + 14, { maxWidth: 180 });

      const cleanTag = eq.tag.replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`DA_Laudo_${cleanTag}_${eq.year}_${eq.monthName}.pdf`);
      toast.success(`Laudo do equipamento ${eq.tag} baixado em PDF com sucesso!`);
    } catch (err) {
      console.error(err);
      toast.error('Não foi possível gerar o PDF do laudo.');
    }
  };

  return (
    <div className="flex h-screen bg-[#f8fafc] font-sans overflow-hidden">
      
      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div 
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Sidebar Corporativa */}
      <aside className={`bg-[#0c1b30] text-slate-300 flex flex-col transition-all duration-300 fixed md:relative inset-y-0 left-0 z-50 md:z-20 shadow-2xl md:shadow-none ${
        isSidebarOpen ? 'w-72 md:w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0 overflow-hidden'
      }`}>
        {/* Header da Sidebar */}
        <div className="p-4 flex items-center justify-between border-b border-slate-800 bg-[#071322]">
          <div className="flex items-center space-x-3">
            <div className="bg-white p-1 rounded-xl shadow-md">
              <img src={logoUrl} alt="D&A" className="h-7 w-7 object-contain" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest block">Portal do Cliente</span>
              <h2 className="text-white font-black text-xs leading-tight truncate max-w-[140px]">{activeClientName}</h2>
            </div>
          </div>
        </div>

        {/* Identificação da Empresa do Cliente */}
        <div className="p-3 mx-3 my-3 rounded-xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center gap-1.5 text-blue-400 mb-1">
            <Layers size={13} />
            <span className="text-[10px] font-bold uppercase tracking-wider">Empresa Atendida</span>
          </div>
          <p className="text-xs font-black text-white truncate">{activeClientName}</p>
          <div className="flex items-center gap-1 mt-1.5 text-[10px] text-emerald-400 font-semibold">
            <Shield size={11} /> <span>Ambiente Seguro & Rastreável</span>
          </div>
        </div>

        {/* Navegação Principal */}
        <nav className="flex-1 px-3 space-y-1.5 overflow-y-auto">
          <button
            onClick={() => { setActiveTab('dashboard'); setIsSidebarOpen(false); }}
            className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all ${
              activeTab === 'dashboard'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-900/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Activity size={16} className="mr-3 shrink-0" />
            <span>Visão Geral & Indicadores</span>
          </button>

          <button
            onClick={() => { setActiveTab('laudos'); setIsSidebarOpen(false); }}
            className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all ${
              activeTab === 'laudos'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-900/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Folder size={16} className="mr-3 shrink-0" />
            <span>Laudos & Equipamentos</span>
            <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
              {laudosEmitidos}
            </span>
          </button>

          <button
            onClick={() => { setActiveTab('cronograma'); setIsSidebarOpen(false); }}
            className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all ${
              activeTab === 'cronograma'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-900/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <CalendarIcon size={16} className="mr-3 shrink-0" />
            <span>Cronograma de Inspeção</span>
            {agendadas > 0 && (
              <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500 text-white font-mono font-bold">
                {agendadas}
              </span>
            )}
          </button>
        </nav>

        {/* Rodapé com botão Sair */}
        <div className="p-4 border-t border-slate-800/80 bg-[#071322]">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all cursor-pointer"
          >
            <LogOut size={14} />
            <span>{isImpersonating ? 'Voltar ao Gestor' : 'Sair do Sistema'}</span>
          </button>
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        
        {/* Topbar Corporativa */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shadow-xs z-10 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu size={20} />
            </button>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-black bg-blue-50 border border-blue-200 text-blue-900">
                <Layers size={14} className="text-blue-600" />
                {activeClientName}
              </span>
              <span className="hidden sm:inline text-xs font-medium text-slate-400">
                • Gestão de Conformidade e Controle Técnico
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onLogout}
              className="text-xs font-bold px-3 py-1.5 text-slate-600 hover:text-red-600 bg-slate-100 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              {isImpersonating ? 'Voltar' : 'Sair'}
            </button>
          </div>
        </header>

        {/* Área Central / Tabs */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          
          {/* TAB 1: DASHBOARD & INDICADORES */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6 max-w-7xl mx-auto">
              {/* Banner de Boas-vindas Corporativo */}
              <div className="bg-gradient-to-r from-[#0c1b30] via-[#152a4a] to-[#1e3a63] rounded-2xl p-6 text-white shadow-xl border border-slate-800 relative overflow-hidden">
                <div className="absolute right-0 top-0 w-80 h-full bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500 text-white">
                        Painel Corporativo
                      </span>
                      <span className="text-xs text-blue-200 font-medium">Conformidade e Rastreabilidade Total</span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                      {activeClientName}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                      Acompanhamento em tempo real de ordens de serviço, ensaios não destrutivos, laudos técnicos por equipamento e cronogramas operacionais.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTab('laudos')}
                      className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black shadow-lg transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <Folder size={15} />
                      <span>Pastas de Equipamentos</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('cronograma')}
                      className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <CalendarIcon size={15} />
                      <span>Cronograma</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Cards de Métricas */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Ordens de Serviço</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">{totalOrdens}</p>
                    <span className="text-[11px] text-emerald-600 font-semibold">{concluidas} finalizadas</span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Briefcase size={22} />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Laudos Emitidos</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">{laudosEmitidos}</p>
                    <span className="text-[11px] text-blue-600 font-semibold">Organizados por Ano/Mês</span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <FileText size={22} />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Agendados / Em Andamento</p>
                    <p className="text-2xl font-black text-amber-600 mt-1">{agendadas + emAndamento}</p>
                    <span className="text-[11px] text-slate-500">{agendadas} agendados</span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Clock size={22} />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Índice de Conformidade</p>
                    <p className="text-2xl font-black text-emerald-600 mt-1">{taxaConformidade}%</p>
                    <span className="text-[11px] text-emerald-600 font-semibold">Padrão Técnico Aprovado</span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Award size={22} />
                  </div>
                </div>
              </div>

              {/* Tabela de Atendimentos Recentes */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">Demandas e Atendimentos Recentes</h3>
                    <p className="text-xs text-slate-500">Histórico de inspeções e ordens de serviço executadas</p>
                  </div>
                  <button
                    onClick={() => setActiveTab('laudos')}
                    className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                  >
                    <span>Ver Equipamentos</span>
                    <ChevronRight size={14} />
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100 uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Código OS</th>
                        <th className="py-3 px-4">Localidade</th>
                        <th className="py-3 px-4">Tipo de Inspeção</th>
                        <th className="py-3 px-4">Inspetor</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayOrders.slice(0, 5).map(o => (
                        <tr key={o.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-black text-slate-900">{o.code}</td>
                          <td className="py-3 px-4 font-medium text-slate-700">
                            <div className="flex items-center gap-1.5">
                              <MapPin size={13} className="text-blue-500 shrink-0" />
                              <span>{o.location || 'Unidade Fabril'}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600">{o.type || 'Inspeção'}</td>
                          <td className="py-3 px-4 text-slate-700 font-medium">{o.inspector}</td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              o.status === 'Concluída' 
                                ? 'bg-emerald-100 text-emerald-800'
                                : o.status === 'Em Andamento'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}>
                              {o.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {displayOrders.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400">
                            Nenhuma ordem registrada para esta unidade até o momento.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LAUDOS E EQUIPAMENTOS EM PASTAS (ANO > MÊS > EQUIPAMENTOS) */}
          {activeTab === 'laudos' && (
            <div className="space-y-5 max-w-7xl mx-auto">
              
              {/* Header com Barra de Busca por Equipamento */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-800">
                      Arquivo Técnico Digital
                    </span>
                    <span className="text-xs text-slate-400 font-medium">Pastas por Ano &gt; Subpastas por Mês</span>
                  </div>
                  <h2 className="text-lg font-black text-slate-900">Laudos e Equipamentos Inspecionados</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Navegue nas pastas para consultar a ficha técnica, abrir laudos completos e baixar em PDF.
                  </p>
                </div>

                {/* Campo de Busca por Equipamento em Destaque */}
                <div className="w-full md:w-80 relative">
                  <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar por equipamento, TAG, OS..."
                    value={equipmentSearch}
                    onChange={(e) => setEquipmentSearch(e.target.value)}
                    className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                  />
                  {equipmentSearch && (
                    <button
                      onClick={() => setEquipmentSearch('')}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded-full cursor-pointer"
                      title="Limpar busca"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>

              {/* Barra de Navegação Breadcrumb (Migalhas de Pão) */}
              {!equipmentSearch && (
                <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-xl border border-slate-200 text-xs shadow-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => {
                        setSelectedYear(null);
                        setSelectedMonth(null);
                      }}
                      className={`flex items-center gap-1 font-bold transition-colors cursor-pointer ${
                        selectedYear === null ? 'text-blue-600' : 'text-slate-600 hover:text-blue-600'
                      }`}
                    >
                      <Folder size={14} className="text-amber-500" />
                      <span>Pastas por Ano</span>
                    </button>

                    {selectedYear !== null && (
                      <>
                        <ChevronRight size={13} className="text-slate-400" />
                        <button
                          onClick={() => setSelectedMonth(null)}
                          className={`flex items-center gap-1 font-bold transition-colors cursor-pointer ${
                            selectedMonth === null ? 'text-blue-600' : 'text-slate-600 hover:text-blue-600'
                          }`}
                        >
                          <Folder size={14} className="text-amber-500" />
                          <span>Ano {selectedYear}</span>
                        </button>
                      </>
                    )}

                    {selectedYear !== null && selectedMonth !== null && (
                      <>
                        <ChevronRight size={13} className="text-slate-400" />
                        <span className="flex items-center gap-1 font-black text-slate-900">
                          <Tool size={13} className="text-blue-600" />
                          <span>{MONTH_NAMES[selectedMonth]} ({displayedEquipments.length} equipamentos)</span>
                        </span>
                      </>
                    )}
                  </div>

                  {selectedYear !== null && (
                    <button
                      onClick={() => {
                        if (selectedMonth !== null) {
                          setSelectedMonth(null);
                        } else {
                          setSelectedYear(null);
                        }
                      }}
                      className="flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-blue-600 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 transition-all cursor-pointer"
                    >
                      <ArrowLeft size={12} />
                      <span>Voltar pasta</span>
                    </button>
                  )}
                </div>
              )}

              {/* MODO 1: RESULTADOS DA BUSCA POR EQUIPAMENTO */}
              {equipmentSearch.trim() && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-slate-900">
                      Resultados para &quot;{equipmentSearch}&quot; ({displayedEquipments.length} equipamentos encontrados)
                    </h3>
                    <button
                      onClick={() => setEquipmentSearch('')}
                      className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      Voltar à navegação por pastas
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {displayedEquipments.map(eq => (
                      <EquipmentCard
                        key={eq.id}
                        equipment={eq}
                        onOpenFullReport={() => setFullReportModal(eq)}
                        onDownloadPDF={() => handleDownloadEquipmentPDF(eq)}
                        showBreadcrumbTag={true}
                      />
                    ))}

                    {displayedEquipments.length === 0 && (
                      <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-slate-200">
                        <Tool size={32} className="mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-bold text-slate-700">Nenhum equipamento encontrado com &quot;{equipmentSearch}&quot;</p>
                        <p className="text-xs text-slate-400 mt-1">Verifique o nome do equipamento, TAG ou código da OS.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* MODO 2: NAVEGAÇÃO DE PASTAS POR ANO (NÍVEL 1) */}
              {!equipmentSearch && selectedYear === null && (
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                    Selecione o Ano
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {availableYears.map(yr => {
                      const countInYear = allEquipments.filter(e => e.year === yr).length;
                      const monthsInYear = Array.from(new Set(allEquipments.filter(e => e.year === yr).map(e => e.monthName)));

                      return (
                        <div
                          key={yr}
                          onClick={() => setSelectedYear(yr)}
                          className="bg-white p-5 rounded-2xl border-2 border-slate-200 hover:border-blue-500 hover:shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-center justify-between mb-3">
                              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Folder size={26} />
                              </div>
                              <span className="text-xs font-black px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                {countInYear} laudos
                              </span>
                            </div>

                            <h4 className="text-lg font-black text-slate-900 group-hover:text-blue-600 transition-colors">
                              Pasta Ano {yr}
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">
                              Meses disponíveis: {monthsInYear.slice(0, 4).join(', ')}{monthsInYear.length > 4 ? '...' : ''}
                            </p>
                          </div>

                          <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-600">
                            <span>Abrir Subpastas</span>
                            <ChevronRight size={15} className="group-hover:translate-x-1 transition-transform" />
                          </div>
                        </div>
                      );
                    })}

                    {availableYears.length === 0 && (
                      <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-slate-200">
                        <Folder size={32} className="mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-bold text-slate-600">Nenhuma pasta de laudos encontrada no momento.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* MODO 3: NAVEGAÇÃO DE SUBPASTAS POR MÊS (NÍVEL 2) */}
              {!equipmentSearch && selectedYear !== null && selectedMonth === null && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                      Subpastas por Mês do Ano {selectedYear}
                    </h3>
                    <span className="text-xs font-bold text-slate-500">
                      {availableMonthsForYear.reduce((acc, m) => acc + m.count, 0)} equipamentos no total
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {availableMonthsForYear.map(m => (
                      <div
                        key={m.monthNumber}
                        onClick={() => setSelectedMonth(m.monthNumber)}
                        className="bg-white p-5 rounded-2xl border-2 border-slate-200 hover:border-blue-500 hover:shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                              <Folder size={22} />
                            </div>
                            <span className="text-xs font-black px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                              {m.count} equipamentos
                            </span>
                          </div>

                          <h4 className="text-base font-black text-slate-900 group-hover:text-blue-600 transition-colors">
                            {m.monthName} / {selectedYear}
                          </h4>
                          <p className="text-xs text-slate-500 mt-1">
                            Laudos técnicos e certificados emitidos no mês
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-600">
                          <span>Ver Equipamentos</span>
                          <ChevronRight size={15} className="group-hover:translate-x-1 transition-transform" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* MODO 4: LISTA DE EQUIPAMENTOS DO MÊS (NÍVEL 3) */}
              {!equipmentSearch && selectedYear !== null && selectedMonth !== null && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-slate-900">
                        Equipamentos Inspecionados em {MONTH_NAMES[selectedMonth]} de {selectedYear}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Clique em &quot;Abrir Laudo Completo&quot; para consultar a ficha ou baixe diretamente em PDF
                      </p>
                    </div>

                    <span className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
                      {displayedEquipments.length} equipamentos
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {displayedEquipments.map(eq => (
                      <EquipmentCard
                        key={eq.id}
                        equipment={eq}
                        onOpenFullReport={() => setFullReportModal(eq)}
                        onDownloadPDF={() => handleDownloadEquipmentPDF(eq)}
                      />
                    ))}

                    {displayedEquipments.length === 0 && (
                      <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-slate-200">
                        <Tool size={32} className="mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-bold text-slate-700">Nenhum equipamento registrado para este mês.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>
          )}

          {/* TAB 3: CRONOGRAMA DE INSPEÇÃO */}
          {activeTab === 'cronograma' && (
            <div className="space-y-6 max-w-7xl mx-auto">
              
              {/* Header do Cronograma */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-800">
                      Sincronização em Tempo Real
                    </span>
                    <span className="text-xs text-slate-400 font-medium">Atualizado automaticamente pelo gestor</span>
                  </div>
                  <h2 className="text-lg font-black text-slate-900">Cronograma de Atendimento e Inspeção</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Consulte os dias e horários marcados pela equipe técnica para os atendimentos à sua empresa.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="bg-slate-50 px-4 py-2 rounded-xl border border-slate-200 text-center">
                    <span className="block text-[10px] font-bold text-slate-400 uppercase">Atendimentos Agendados</span>
                    <span className="text-base font-black text-blue-600">{scheduledAppointments.length}</span>
                  </div>
                </div>
              </div>

              {/* Destaque: Próximos Atendimentos Agendados com DIA e HORÁRIO marcado */}
              {scheduledAppointments.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Clock size={16} className="text-blue-600" />
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                      Próximos Atendimentos Confirmados para {activeClientName}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {scheduledAppointments.map(app => {
                      let dateFormatted = app.date || 'Data a confirmar';
                      try {
                        if (app.date) {
                          const parsed = parse(app.date, 'yyyy-MM-dd', new Date());
                          dateFormatted = format(parsed, "EEEE, dd 'de' MMMM", { locale: ptBR });
                        }
                      } catch {}

                      const horarioMarcado = app.StartTime 
                        ? `${app.StartTime}${app.EndTime ? ' às ' + app.EndTime : ''}` 
                        : '08:30';

                      return (
                        <div 
                          key={app.id} 
                          className="bg-white rounded-2xl border-2 border-blue-500/20 hover:border-blue-500 p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2.5">
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 font-mono">
                                {app.code}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock size={11} />
                                {app.status}
                              </span>
                            </div>

                            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-3 rounded-xl border border-blue-100 mb-3">
                              <div className="flex items-center gap-1.5 text-blue-700 font-black text-sm mb-1">
                                <Clock size={15} />
                                <span>{horarioMarcado}</span>
                              </div>
                              <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs capitalize">
                                <CalendarIcon size={14} className="text-blue-500 shrink-0" />
                                <span>{dateFormatted}</span>
                              </div>
                            </div>

                            <div className="space-y-1.5 text-xs text-slate-600">
                              <div>
                                <span className="text-slate-400 font-medium">Serviço:</span>{' '}
                                <strong className="text-slate-900">{app.type}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400 font-medium">Inspetor:</span>{' '}
                                <strong className="text-slate-800">{app.inspector}</strong>
                              </div>
                              {app.location && (
                                <div className="flex items-start gap-1">
                                  <MapPin size={13} className="text-slate-400 shrink-0 mt-0.5" />
                                  <span className="text-slate-700">{app.location}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                            <button
                              onClick={() => setSelectedScheduleModal(app)}
                              className="flex-1 py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-all cursor-pointer text-center"
                            >
                              Ver Detalhes
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Calendário Interativo */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">Visão em Calendário</h3>
                    <p className="text-xs text-slate-400">Clique em qualquer atendimento para ver a ficha completa</p>
                  </div>
                </div>

                <div className="h-[600px]">
                  <BigCalendar
                    localizer={localizer}
                    events={calendarEvents}
                    startAccessor="start"
                    endAccessor="end"
                    style={{ height: '100%' }}
                    messages={{
                      next: 'Próximo',
                      previous: 'Anterior',
                      today: 'Hoje',
                      month: 'Mês',
                      week: 'Semana',
                      day: 'Dia',
                      agenda: 'Agenda',
                    }}
                    onSelectEvent={(event: any) => {
                      if (event.rawOrder) {
                        setSelectedScheduleModal(event.rawOrder);
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          )}

        </main>
      </div>

      {/* MODAL 1: VISUALIZADOR COMPLETO DO LAUDO TÉCNICO DO EQUIPAMENTO (DENTRO DO SISTEMA) */}
      {fullReportModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 animate-[scaleIn_0.2s_ease-out] flex flex-col">
            {/* Header do Laudo */}
            <div className="p-6 border-b border-slate-100 bg-[#0c1b30] text-white flex items-center justify-between rounded-t-3xl sticky top-0 z-20">
              <div className="flex items-center gap-3">
                <div className="bg-white p-1 rounded-xl">
                  <img src={logoUrl} alt="D&A" className="h-8 w-8 object-contain" />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest block">
                    Laudo Técnico Oficial de Inspeção
                  </span>
                  <h3 className="text-base font-black truncate max-w-md">
                    {fullReportModal.equipmentName} • TAG {fullReportModal.tag}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition-all cursor-pointer hidden sm:flex items-center gap-1 text-xs"
                  title="Imprimir Laudo"
                >
                  <Printer size={16} />
                  <span>Imprimir</span>
                </button>
                <button
                  onClick={() => handleDownloadEquipmentPDF(fullReportModal)}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  <Download size={14} />
                  <span>Baixar em PDF</span>
                </button>
                <button
                  onClick={() => setFullReportModal(null)}
                  className="text-slate-400 hover:text-white p-1.5 rounded-lg cursor-pointer ml-1"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Conteúdo do Laudo Completo */}
            <div className="p-6 space-y-6 text-xs text-slate-700 flex-1">
              
              {/* Bloco 1: Identificação do Equipamento & Parecer */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Dados do Equipamento Inspecionado
                  </span>
                  <h4 className="text-base font-black text-slate-900">{fullReportModal.equipmentName}</h4>
                  
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60">
                    <div>
                      <span className="text-slate-400 font-medium block">TAG / Identificação:</span>
                      <strong className="text-slate-900 font-mono text-sm">{fullReportModal.tag}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block">Empresa Cliente:</span>
                      <strong className="text-slate-800">{activeClientName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block">Categoria / Norma:</span>
                      <span className="text-slate-800 font-semibold">{fullReportModal.category}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium block">Localização / Pátio:</span>
                      <span className="text-slate-800">{fullReportModal.location}</span>
                    </div>
                  </div>
                </div>

                {/* Box de Parecer Técnico */}
                <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Parecer Técnico Oficial
                    </span>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black w-full justify-center ${
                      fullReportModal.status === 'Aprovado'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : fullReportModal.status === 'Aprovado com Ressalvas'
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-red-100 text-red-800 border border-red-200'
                    }`}>
                      {fullReportModal.status === 'Aprovado' && <CheckCircle size={14} />}
                      {fullReportModal.status === 'Aprovado com Ressalvas' && <AlertTriangle size={14} />}
                      {fullReportModal.status === 'Reprovado' && <XCircle size={14} />}
                      <span>{fullReportModal.status}</span>
                    </span>

                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                      <div>
                        <span className="text-slate-400 font-medium block">Inspetor Técnico:</span>
                        <strong className="text-slate-800">{fullReportModal.inspector}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium block">Data de Execução:</span>
                        <span className="text-slate-800 font-semibold">{fullReportModal.dateFormatted}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bloco 2: Respostas Técnicas do Formulário de Campo */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px]">
                    Verificações e Respostas do Formulário Técnico
                  </h4>
                  <span className="text-[11px] font-mono text-slate-400">
                    {fullReportModal.answers?.os_numero || `OS-2026-${fullReportModal.tag}`}
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {Object.entries(fullReportModal.answers || {})
                    .filter(([k]) => !['os_numero', 'os_cliente', 'empresa', 'equipamento', 'tag', 'local', 'os_parecer'].includes(k))
                    .map(([key, val]) => (
                      <div key={key} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 hover:bg-slate-50/50">
                        <span className="font-bold text-slate-600 sm:w-1/2">{key}:</span>
                        <span className="font-semibold text-slate-900 sm:w-1/2 text-left sm:text-right">{String(val)}</span>
                      </div>
                    ))}
                </div>
              </div>

              {/* Bloco 3: Observações Técnicas e Recomendações */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                <h4 className="font-bold text-slate-800 mb-1.5 uppercase tracking-wider text-[11px]">
                  Observações e Recomendações da Engenharia
                </h4>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                  {fullReportModal.notes}
                </p>
              </div>

              {/* Bloco 4: Chancela e Autenticidade Digital */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-blue-900 font-bold text-xs">
                  <Shield size={18} className="text-blue-600 shrink-0" />
                  <div>
                    <span className="block">Laudo Validado Digitalmente pela D&A Inspeções</span>
                    <span className="text-[11px] font-normal text-slate-500">Documento com rastreabilidade digital e conformidade técnica garantida.</span>
                  </div>
                </div>
                <button
                  onClick={() => handleDownloadEquipmentPDF(fullReportModal)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Download size={14} />
                  <span>Baixar em PDF</span>
                </button>
              </div>

            </div>

            {/* Footer do Modal */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end rounded-b-3xl">
              <button
                onClick={() => setFullReportModal(null)}
                className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold text-xs cursor-pointer"
              >
                Fechar Visualizador
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: FICHA DO AGENDAMENTO */}
      {selectedScheduleModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-[scaleIn_0.2s_ease-out]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-900 font-mono">
                  {selectedScheduleModal.code}
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">Ficha de Agendamento do Atendimento</h3>
              </div>
              <button
                onClick={() => setSelectedScheduleModal(null)}
                className="text-slate-400 hover:text-slate-600 font-black text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="py-4 space-y-4 text-xs">
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-2xl border border-blue-100">
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block mb-1">
                  Horário e Dia Confirmados
                </span>
                <div className="flex items-center gap-2 text-base font-black text-blue-950">
                  <Clock size={18} className="text-blue-600" />
                  <span>
                    {selectedScheduleModal.StartTime || '08:30'}
                    {selectedScheduleModal.EndTime ? ` às ${selectedScheduleModal.EndTime}` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 mt-1 capitalize">
                  <CalendarIcon size={14} className="text-blue-500" />
                  <span>
                    {selectedScheduleModal.date
                      ? format(parse(selectedScheduleModal.date, 'yyyy-MM-dd', new Date()), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })
                      : 'Data agendada'}
                  </span>
                </div>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-2.5">
                <div>
                  <span className="text-slate-400 font-medium block">Empresa Atendida:</span>
                  <span className="font-bold text-slate-900 text-sm">{selectedScheduleModal.client}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block">Tipo de Serviço / Inspeção:</span>
                  <span className="font-bold text-slate-900">{selectedScheduleModal.type}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block">Inspetor Técnico Mobilizado:</span>
                  <span className="font-bold text-slate-900">{selectedScheduleModal.inspector}</span>
                </div>
                {selectedScheduleModal.location && (
                  <div>
                    <span className="text-slate-400 font-medium block">Local / Endereço da Inspeção:</span>
                    <span className="font-medium text-slate-800">{selectedScheduleModal.location}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                onClick={() => setSelectedScheduleModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// Componente Card de Equipamento Reutilizável
function EquipmentCard({ 
  equipment, 
  onOpenFullReport, 
  onDownloadPDF,
  showBreadcrumbTag 
}: { 
  equipment: EquipmentRecord; 
  onOpenFullReport: () => void; 
  onDownloadPDF: () => void;
  showBreadcrumbTag?: boolean;
}) {
  return (
    <div className="bg-white rounded-2xl border-2 border-slate-200 hover:border-blue-400 hover:shadow-lg transition-all p-4.5 flex flex-col justify-between group">
      <div>
        {/* Header do Card com TAG e Status */}
        <div className="flex items-center justify-between mb-2.5">
          <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-blue-50 text-blue-800 border border-blue-200 font-mono">
            {equipment.tag}
          </span>

          <span className={`inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-full ${
            equipment.status === 'Aprovado'
              ? 'bg-emerald-100 text-emerald-800'
              : equipment.status === 'Aprovado com Ressalvas'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-red-100 text-red-800'
          }`}>
            {equipment.status === 'Aprovado' && <CheckCircle size={12} />}
            {equipment.status === 'Aprovado com Ressalvas' && <AlertTriangle size={12} />}
            {equipment.status === 'Reprovado' && <XCircle size={12} />}
            <span>{equipment.status}</span>
          </span>
        </div>

        {/* Tag de Navegação (se exibida em busca) */}
        {showBreadcrumbTag && (
          <div className="mb-2 text-[10px] font-bold text-slate-400 flex items-center gap-1">
            <Folder size={11} className="text-amber-500" />
            <span>Pasta: {equipment.year} &gt; {equipment.monthName}</span>
          </div>
        )}

        {/* Nome do Equipamento */}
        <h4 className="text-sm font-black text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
          {equipment.equipmentName}
        </h4>
        <p className="text-xs text-slate-500 mt-0.5 font-medium">{equipment.category}</p>

        {/* Detalhes Técnicos */}
        <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
          <div className="flex justify-between items-center">
            <span className="text-slate-400">Data Inspeção:</span>
            <strong className="text-slate-800 font-mono">{equipment.dateFormatted}</strong>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-400">Inspetor:</span>
            <span className="text-slate-700 font-medium truncate max-w-[140px]">{equipment.inspector}</span>
          </div>
          {equipment.location && (
            <div className="flex items-center gap-1 text-slate-500 text-[11px] pt-0.5 truncate">
              <MapPin size={11} className="shrink-0 text-slate-400" />
              <span className="truncate">{equipment.location}</span>
            </div>
          )}
        </div>
      </div>

      {/* Botões de Ação */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
        <button
          onClick={onOpenFullReport}
          className="flex-1 py-2 px-3 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          title="Visualizar laudo completo dentro do sistema"
        >
          <FileText size={13} />
          <span>Abrir Laudo</span>
        </button>

        <button
          onClick={onDownloadPDF}
          className="py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm"
          title="Baixar em PDF"
        >
          <Download size={13} />
          <span>PDF</span>
        </button>
      </div>
    </div>
  );
}
