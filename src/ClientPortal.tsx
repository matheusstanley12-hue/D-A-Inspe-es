import { useState, useEffect, useMemo } from 'react';
import { LogOut, Calendar as CalendarIcon, MapPin, CheckCircle, FileText, Download, Search, Eye, ArrowLeft, Share2 } from 'react-feather';
import { Calendar as BigCalendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addSystemPDFHeader, generateCorporateFormResponsePDF, saveOrDownloadPDF } from './utils/pdfHeader';
import { formatSafeDate } from './utils/formatDate';
import { buildResponseReadableEntries } from './utils/reportLabels';
import toast from 'react-hot-toast';
import ClientDashboardView from './ClientDashboardView';
import FormulariosView from './FormulariosView';
import { Activity, Menu, Briefcase, ChevronDown, ChevronRight, FilePlus, Shield, Layers, X } from 'react-feather';
import logoUrl from './assets/logo.jpg';
import { 
  getServiceOrders, ORDERS_CHANGE_EVENT, type ServiceOrder,
  getFormResponses, RESPONSES_CHANGE_EVENT, type FormResponse,
  getForms,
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

// Custom event component declared outside render to maintain stable identity
const CalendarCustomEvent = ({ event }: any) => {
  const isCompleted = event.status === 'Finalizada' || event.status === 'Concluída';
  return (
    <div className={`text-xs p-1 px-2 h-full w-full font-semibold rounded text-white overflow-hidden text-ellipsis whitespace-nowrap ${isCompleted ? 'bg-emerald-500' : 'bg-[#0066cc]'}`}>
      {event.title}
    </div>
  );
};

export default function ClientPortal({ 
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
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : false);
  const [isFornecedoresExpanded, setIsFornecedoresExpanded] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState('');
  const [selectedMonthFilter, setSelectedMonthFilter] = useState('Todos');
  const [reportSearch, setReportSearch] = useState('');
  const [reportStatusFilter, setReportStatusFilter] = useState('Todos');
  const [previewResponse, setPreviewResponse] = useState<FormResponse | null>(null);

  const registeredUser = userEmail ? findSystemUserByEmail(userEmail) : null;
  const portalUnit = registeredUser?.unit === 'TODAS' ? 'TODAS' : (registeredUser?.unit || 'SP');

  const [orders, setOrders] = useState<ServiceOrder[]>(() => getServiceOrders(portalUnit));
  const [responses, setResponses] = useState<FormResponse[]>(() => getFormResponses(undefined, portalUnit));

  useEffect(() => {
    const updateOrd = () => setOrders(getServiceOrders(portalUnit));
    const updateResp = () => setResponses(getFormResponses(undefined, portalUnit));

    updateOrd();
    updateResp();

    window.addEventListener(ORDERS_CHANGE_EVENT, updateOrd);
    window.addEventListener(RESPONSES_CHANGE_EVENT, updateResp);

    return () => {
      window.removeEventListener(ORDERS_CHANGE_EVENT, updateOrd);
      window.removeEventListener(RESPONSES_CHANGE_EVENT, updateResp);
    };
  }, [portalUnit]);

  const activeClientName = initialClientName || registeredUser?.company || registeredUser?.name || 'Portal do Cliente';

  const isGenericClientView = Boolean(
    isImpersonating && (
      !initialClientName ||
      initialClientName === 'Portal do Cliente' ||
      initialClientName === 'Área do Cliente'
    )
  );

  // Filtrar ordens e respostas estritamente pertinentes a este cliente (sem vazar dados de outros clientes)
  const displayOrders = isGenericClientView
    ? orders
    : orders.filter(o => {
        const oClient = (o.client || '').trim().toLowerCase();
        const target = activeClientName.trim().toLowerCase();
        if (!oClient) return false;
        return oClient.includes(target) || target.includes(oClient);
      });

  const displayResponses = isGenericClientView
    ? responses
    : responses.filter(r => {
        const clientInResp = String(r.answers?.os_cliente || r.answers?.empresa || r.answers?.cliente || '').trim().toLowerCase();
        const target = activeClientName.trim().toLowerCase();
        if (!clientInResp) return false;
        return clientInResp.includes(target) || target.includes(clientInResp);
      });

  const dynamicSuppliers = Array.from(
    new Set([
      ...displayOrders.map(o => o.client),
      ...displayResponses.map(r => String(r.answers?.os_cliente || r.answers?.empresa || r.answers?.cliente || '').trim()),
    ])
  ).filter(Boolean);
  const FORNECEDORES_LIST = dynamicSuppliers.length > 0 ? dynamicSuppliers : [activeClientName];

  // Montar eventos do calendário
  const myEvents = displayOrders.map((o) => {
    let start = new Date();
    if (o.date) {
      const parts = o.date.split('-');
      if (parts.length === 3) {
        const [h, m] = (o.StartTime || '08:00').split(':').map(Number);
        start = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), h || 8, m || 0);
      }
    }
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    return {
      id: o.id,
      title: `${o.type} - ${o.client}`,
      start,
      end,
      os: o.code,
      status: o.status === 'Concluída' ? 'Finalizada' : o.status,
      inspector: o.inspector,
      priority: 'Alta',
      address: o.location || 'Em campo',
      duration: '2h00min'
    };
  });

  // Montar relatórios da tabela
  const reportsList = displayResponses.map((r) => {
    const d = new Date(r.submittedAt);
    const isValidDate = !isNaN(d.getTime());
    const dataFormatted = isValidDate
      ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
      : 'Recente';
    const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const monthYear = isValidDate ? `${monthNames[d.getMonth()]}/${d.getFullYear()}` : 'Recente';
    const pecasNum = parseInt(r.answers?.['f1_2'] || '1', 10) || 1;
    const parecer = r.answers?.os_parecer || r.answers?.['f1_6'] || 'Aprovado';
    return {
      os: r.answers?.os_numero || `LAUDO-${r.id.slice(0, 6)}`,
      tipo: r.category || r.formName,
      inspetor: r.inspectorName,
      fornecedor: r.answers?.os_cliente || r.answers?.empresa || activeClientName,
      data: dataFormatted,
      monthYear,
      pecas: pecasNum,
      status: parecer,
      rawResponse: r,
    };
  });

  const availableMonths = useMemo(() => {
    const unique = Array.from(new Set(reportsList.map(r => r.monthYear))).filter(m => m && m !== 'Recente');
    return ['Todos', ...unique];
  }, [reportsList]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return reportsList.filter(r => {
      const matchesMonth = selectedMonthFilter === 'Todos' || r.monthYear === selectedMonthFilter;
      const stLower = (r.status || '').toLowerCase();
      const matchesStatus =
        reportStatusFilter === 'Todos' ||
        (reportStatusFilter === 'Aprovado' && (stLower.includes('aprovado') || stLower.includes('conforme')) && !stLower.includes('ressalva') && !stLower.includes('não')) ||
        (reportStatusFilter === 'Ressalvas' && stLower.includes('ressalva')) ||
        (reportStatusFilter === 'Reprovado' && (stLower.includes('reprov') || stLower.includes('não conforme')));
      const matchesQuery =
        !q ||
        (r.os || '').toLowerCase().includes(q) ||
        (r.tipo || '').toLowerCase().includes(q) ||
        (r.inspetor || '').toLowerCase().includes(q) ||
        (r.fornecedor || '').toLowerCase().includes(q);
      return matchesMonth && matchesStatus && matchesQuery;
    });
  }, [reportsList, selectedMonthFilter, reportStatusFilter, reportSearch]);

  const dynamicSuppliersData = useMemo(() => {
    const map = new Map<string, { nome: string; local: string; osCount: number; reportsCount: number; lastDate: string; status: string }>();

    displayOrders.forEach(o => {
      const name = (o.client || '').trim() || activeClientName;
      if (!name) return;
      const existing = map.get(name) || { nome: name, local: o.location || 'Brasil', osCount: 0, reportsCount: 0, lastDate: o.date || '', status: 'Ativo' };
      existing.osCount += 1;
      if (o.location && existing.local === 'Brasil') existing.local = o.location;
      if (o.date && o.date > existing.lastDate) existing.lastDate = o.date;
      map.set(name, existing);
    });

    displayResponses.forEach(r => {
      const name = String(r.answers?.os_cliente || r.answers?.empresa || activeClientName || '').trim();
      if (!name) return;
      const dStr = r.submittedAt ? String(r.submittedAt).slice(0, 10) : '';
      const existing = map.get(name) || { nome: name, local: String(r.answers?.local || 'Em campo'), osCount: 0, reportsCount: 0, lastDate: dStr, status: 'Ativo' };
      existing.reportsCount += 1;
      if (dStr && dStr > existing.lastDate) existing.lastDate = dStr;
      map.set(name, existing);
    });

    const query = supplierSearch.trim().toLowerCase();
    return Array.from(map.values()).filter(item =>
      !query || item.nome.toLowerCase().includes(query) || item.local.toLowerCase().includes(query)
    );
  }, [displayOrders, displayResponses, activeClientName, supplierSearch]);

  const selectClientTab = (tab: string) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  const generatePDF = async () => {
    const doc = new jsPDF();
    const startY = await addSystemPDFHeader(doc, `Laudo Técnico - ${selectedEvent.os}`);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);

    const bodyData = [
      ['OS', selectedEvent.os],
      ['Tipo de Inspeção', selectedEvent.title],
      ['Data', format(selectedEvent.start, "dd/MM/yyyy")],
      ['Inspetor Responsável', selectedEvent.inspector],
      ['Endereço', selectedEvent.address],
      ['Duração', selectedEvent.duration],
      ['Status', selectedEvent.status]
    ];

    autoTable(doc, {
      startY: startY + 10,
      head: [['Campo', 'Informação']],
      body: bodyData,
      theme: 'grid',
      headStyles: { fillColor: [0, 102, 204] },
      styles: { fontSize: 10, cellPadding: 5 }
    });

    return doc;
  };

  const handleDownloadPDF = async () => {
    try {
      setIsGenerating(true);
      const doc = await generatePDF();
      await saveOrDownloadPDF(doc, `Laudo_${selectedEvent.os}.pdf`);
      toast.success('PDF gerado com sucesso!');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao gerar o PDF');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadRowReport = async (rel: any) => {
    try {
      toast.success(`Gerando relatório da ${rel.os}...`);
      if (rel.rawResponse) {
        await generateCorporateFormResponsePDF(rel.rawResponse);
        toast.success('Relatório completo com fotos baixado com sucesso!');
        return;
      }
      const doc = new jsPDF();
      const startY = await addSystemPDFHeader(doc, `Relatório de Inspeção - ${rel.os}`);
      autoTable(doc, {
        startY: startY + 5,
        head: [['Campo', 'Informação']],
        body: [
          ['Número da O.S.', rel.os],
          ['Tipo de Inspeção', rel.tipo],
          ['Inspetor Responsável', rel.inspetor],
          ['Fornecedor / Local', rel.fornecedor],
          ['Data da Inspeção', rel.data],
          ['Peças Inspecionadas', String(rel.pecas)],
          ['Status / Parecer', rel.status]
        ],
        theme: 'grid',
        headStyles: { fillColor: [0, 102, 204] },
        styles: { fontSize: 10, cellPadding: 5 }
      });
      await saveOrDownloadPDF(doc, `Relatorio_${rel.os}.pdf`);
      toast.success('Relatório baixado com sucesso!');
    } catch (e) {
      console.error(e);
      toast.error('Erro ao gerar relatório.');
    }
  };

  const handleShareEvent = async () => {
    if (!selectedEvent) return;
    const summary = `O.S. ${selectedEvent.os} • ${selectedEvent.title}\nData: ${formatSafeDate(selectedEvent.start, 'dd/MM/yyyy HH:mm')}\nInspetor: ${selectedEvent.inspector}\nStatus: ${selectedEvent.status}\nLocal: ${selectedEvent.address}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Laudo ${selectedEvent.os} — D&A Inspeções`,
          text: summary,
        });
        toast.success('Detalhes compartilhados com sucesso!');
        return;
      }
      const mailto = `mailto:${encodeURIComponent(userEmail || '')}?subject=${encodeURIComponent(`Laudo O.S. ${selectedEvent.os} - D&A Inspeções`)}&body=${encodeURIComponent(summary)}`;
      window.open(mailto, '_blank', 'noopener,noreferrer');
    } catch {
      toast('Use o botão "Baixar em PDF" para salvar o laudo completo.');
    }
  };

  return (
    <div className="bg-[#f4f7f9] flex flex-col font-sans w-full" style={{ height: isImpersonating ? '100%' : '100vh' }}>
      
      {/* CSS overrides for the calendar to ensure tooltips show over cells */}
      <style>{`
        .rbc-event {
          background: transparent !important;
          padding: 0 !important;
          overflow: visible !important;
        }
        .rbc-row-segment {
          overflow: visible !important;
        }
        .rbc-month-row {
          overflow: visible !important;
        }
      `}</style>

      {/* Sidebar + Main Layout */}
      <div className="flex flex-1 overflow-hidden relative">
        
        {/* Mobile Sidebar Backdrop Overlay */}
        {isSidebarOpen && (
          <div 
            onClick={() => setIsSidebarOpen(false)} 
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden transition-opacity"
          />
        )}

        {/* Sidebar */}
        <aside className={`bg-[#0c1b30] text-slate-300 flex flex-col shrink-0 transition-all duration-300 fixed md:relative inset-y-0 left-0 z-50 md:z-20 shadow-2xl md:shadow-none border-r border-slate-800/80 ${isSidebarOpen ? 'w-72 md:w-68 translate-x-0' : 'w-0 -translate-x-full md:w-0 md:translate-x-0 overflow-hidden'}`}>
          <div className="p-4 border-b border-slate-800/90 bg-[#071322] flex items-center justify-between min-w-[272px]">
            <div className="flex items-center min-w-0">
              <div className="bg-white p-1.5 rounded-xl shadow-sm shrink-0">
                <img src={logoUrl} alt="Logo" className="h-8 w-8 object-contain" />
              </div>
              <div className="ml-3 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0066cc]/30 text-blue-300 border border-blue-400/30">
                    Portal SP
                  </span>
                </div>
                <h1 className="font-extrabold text-xs text-white truncate mt-0.5">{activeClientName}</h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              title="Recolher menu"
            >
              <X size={16} />
            </button>
          </div>

          {/* Card Corporativo da Empresa */}
          <div className="p-3.5 mx-3.5 my-3 rounded-2xl bg-gradient-to-br from-[#09182d] to-[#0d223f] border border-[#1b3456] shadow-sm min-w-[244px]">
            <div className="flex items-center justify-between text-blue-400 mb-1">
              <div className="flex items-center gap-1.5">
                <Layers size={12} />
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300">Empresa Parceira</span>
              </div>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="Sincronizado" />
            </div>
            <p className="text-xs font-black text-white truncate">{activeClientName}</p>
            <div className="flex items-center gap-1.5 mt-2 text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
              <Shield size={11} className="shrink-0" />
              <span>Ambiente Seguro • D&amp;A</span>
            </div>
          </div>
          
          <nav className="flex-1 px-3.5 py-1 space-y-1.5 min-w-[272px] overflow-y-auto show-scrollbar">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-2 mb-1">Menu Principal</div>
            
            <button 
              onClick={() => selectClientTab('Dashboard')}
              className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all text-left cursor-pointer ${activeTab === 'Dashboard' ? 'bg-gradient-to-r from-[#0066cc] to-blue-600 text-white shadow-md shadow-blue-900/30' : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'}`}
            >
              <Activity size={16} className="mr-3 shrink-0" /> Visão Geral
            </button>

            <button 
              onClick={() => selectClientTab('Calendario')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all text-left cursor-pointer ${activeTab === 'Calendario' ? 'bg-gradient-to-r from-[#0066cc] to-blue-600 text-white shadow-md shadow-blue-900/30' : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'}`}
            >
              <div className="flex items-center">
                <CalendarIcon size={16} className="mr-3 shrink-0" /> Agenda
              </div>
              {displayOrders.length > 0 && (
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${activeTab === 'Calendario' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'}`}>
                  {displayOrders.length}
                </span>
              )}
            </button>
            
            <div className="flex flex-col">
              <button 
                onClick={() => {
                  setIsFornecedoresExpanded(!isFornecedoresExpanded);
                  setActiveTab('Fornecedores');
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all text-left cursor-pointer ${activeTab.startsWith('Fornecedores') ? 'bg-gradient-to-r from-[#0066cc] to-blue-600 text-white shadow-md shadow-blue-900/30' : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'}`}
              >
                <div className="flex items-center">
                  <Briefcase size={16} className="mr-3 shrink-0" /> Fornecedores
                </div>
                {isFornecedoresExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
              
              {isFornecedoresExpanded && (
                <div className="mt-1 ml-4 pl-3 border-l border-slate-700 flex flex-col space-y-1">
                  {FORNECEDORES_LIST.map((forn, index) => (
                    <button
                      key={index}
                      onClick={() => selectClientTab(`Fornecedores-${forn}`)}
                      className={`w-full text-left px-3 py-2 text-xs rounded-lg transition-colors cursor-pointer truncate ${activeTab === `Fornecedores-${forn}` ? 'bg-slate-800 text-white font-semibold' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'}`}
                    >
                      {forn}
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            <button 
              onClick={() => selectClientTab('Relatorios')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all text-left cursor-pointer ${activeTab === 'Relatorios' ? 'bg-gradient-to-r from-[#0066cc] to-blue-600 text-white shadow-md shadow-blue-900/30' : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'}`}
            >
              <div className="flex items-center">
                <FileText size={16} className="mr-3 shrink-0" /> Relatórios PDF
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${activeTab === 'Relatorios' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'}`}>
                {reportsList.length}
              </span>
            </button>

            <button 
              onClick={() => selectClientTab('Formularios')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all text-left cursor-pointer ${activeTab === 'Formularios' ? 'bg-gradient-to-r from-[#0066cc] to-blue-600 text-white shadow-md shadow-blue-900/30' : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'}`}
            >
              <div className="flex items-center">
                <FilePlus size={16} className="mr-3 shrink-0" /> Formulários
              </div>
              <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full font-bold">
                Modelos
              </span>
            </button>
            
            {isImpersonating && (
              <div className="pt-4">
                <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wider px-2 mb-2">Simulação Gestor</div>
                <button 
                  onClick={onLogout} 
                  className="w-full flex items-center px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs transition-colors text-left shadow-md cursor-pointer"
                >
                  <LogOut size={16} className="mr-2.5 rotate-180 shrink-0" /> Voltar ao Gestor
                </button>
              </div>
            )}
          </nav>

          <div className="p-4 border-t border-slate-800/80 bg-[#071322] min-w-[272px]">
            <button onClick={isImpersonating ? undefined : onLogout} className="w-full flex items-center justify-center px-3 py-2.5 rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors text-xs font-bold cursor-pointer">
              <LogOut size={15} className="mr-2 shrink-0" /> {isImpersonating ? 'Sair (Modo Simulação)' : 'Sair da Conta'}
            </button>
          </div>
        </aside>

        {/* Content Area */}
        <div className="flex-1 flex flex-col overflow-hidden bg-[#f8fafc]">
          {/* Header */}
          <header className="bg-white h-16 border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 shrink-0 shadow-2xs z-10">
            {/* Toggle Button & Tabs */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:text-[#0066cc] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <Menu size={18} />
              </button>

              {/* Header Navigation Tabs */}
              <nav className="hidden lg:flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 space-x-1">
                <button
                  onClick={() => setActiveTab('Dashboard')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'Dashboard' ? 'bg-white text-[#0066cc] shadow-xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Visão Geral
                </button>
                <button
                  onClick={() => setActiveTab('Calendario')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'Calendario' ? 'bg-white text-[#0066cc] shadow-xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Agenda
                </button>
                <button
                  onClick={() => setActiveTab('Fornecedores')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab.startsWith('Fornecedores') ? 'bg-white text-[#0066cc] shadow-xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Fornecedores
                </button>
                <button
                  onClick={() => setActiveTab('Formularios')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center cursor-pointer ${
                    activeTab === 'Formularios' ? 'bg-white text-[#0066cc] shadow-xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FilePlus size={13} className="mr-1.5" /> Formulários
                </button>
                <button
                  onClick={() => setActiveTab('Relatorios')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'Relatorios' ? 'bg-white text-[#0066cc] shadow-xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Relatórios
                </button>
              </nav>
            </div>

            <div className="flex items-center gap-2.5 text-sm text-slate-600 ml-auto shrink-0">
              <div className="flex items-center gap-2.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="h-7 w-7 rounded-lg bg-[#0066cc] text-white flex items-center justify-center font-black text-xs shrink-0">
                  {activeClientName.slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left text-xs">
                  <span className="font-extrabold text-slate-800 block leading-tight max-w-[160px] truncate">{activeClientName}</span>
                  <span className="text-[10px] text-slate-400 font-semibold block">Portal do Cliente</span>
                </div>
              </div>
              {!isImpersonating && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-xs font-bold px-3 py-2 text-slate-700 hover:text-red-600 bg-slate-100 hover:bg-red-50 rounded-xl border border-slate-200 transition-colors cursor-pointer"
                >
                  Sair
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 overflow-auto p-4 sm:p-6 md:p-8 relative invert-target">

            {/* Navegação Rápida Mobile / Tablet */}
            <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-3 mb-4 border-b border-slate-200/80 no-scrollbar">
              {[
                { id: 'Dashboard', label: 'Visão Geral' },
                { id: 'Calendario', label: `Agenda (${displayOrders.length})` },
                { id: 'Fornecedores', label: 'Fornecedores' },
                { id: 'Relatorios', label: `Relatórios (${reportsList.length})` },
                { id: 'Formularios', label: 'Formulários' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    activeTab === item.id || (item.id === 'Fornecedores' && activeTab.startsWith('Fornecedores'))
                      ? 'bg-[#0066cc] text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:border-blue-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
        
        {activeTab === 'Dashboard' && (
          <div className="w-full max-w-7xl mx-auto space-y-6">
            {/* Hero Executivo Corporativo */}
            <div className="bg-gradient-to-r from-[#071324] via-[#0c2244] to-[#0052a8] rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-slate-800 relative overflow-hidden">
              <div className="absolute right-0 top-0 w-80 h-full bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#0066cc] text-white">
                      Portal do Cliente Corporativo • SP
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 font-bold bg-emerald-500/15 px-3 py-1 rounded-full border border-emerald-400/25">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      Ambiente Seguro Proflux
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                    Bem-vindo ao Portal, {activeClientName}!
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-200 max-w-2xl leading-relaxed">
                    Acompanhe em tempo real o andamento das inspeções em campo, cronograma de atendimentos, fornecedores e baixe seus laudos certificados em PDF.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('Relatorios')}
                    className="px-5 py-3 bg-[#0066cc] hover:bg-blue-500 text-white rounded-2xl text-xs font-black shadow-lg shadow-blue-900/40 transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <FileText size={16} />
                    <span>Relatórios PDF ({reportsList.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('Calendario')}
                    className="px-5 py-3 bg-white/10 hover:bg-white/20 text-white rounded-2xl text-xs font-black transition-all flex items-center gap-2 border border-white/15 cursor-pointer"
                  >
                    <CalendarIcon size={16} />
                    <span>Agenda ({displayOrders.length})</span>
                  </button>
                </div>
              </div>
            </div>

            <ClientDashboardView clientName={activeClientName} unit={portalUnit} />

            {/* Atendimentos e Laudos Recentes */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900">Últimas Inspeções e Ordens de Serviço</h3>
                  <p className="text-xs text-slate-500">Clique em um registro para visualizar detalhes ou baixar o laudo</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('Relatorios')}
                  className="text-xs font-bold text-[#0066cc] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Ver Todos os Relatórios</span>
                  <ChevronRight size={14} />
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100 uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4">O.S. / Laudo</th>
                      <th className="py-3 px-4">Serviço / Formulário</th>
                      <th className="py-3 px-4">Inspetor</th>
                      <th className="py-3 px-4">Data</th>
                      <th className="py-3 px-4">Status / Parecer</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportsList.slice(0, 5).map((rel, idx) => (
                      <tr
                        key={`dash-rel-${idx}`}
                        onClick={() => setPreviewResponse(rel.rawResponse)}
                        className="hover:bg-blue-50/40 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-black text-[#0066cc]">{rel.os}</td>
                        <td className="py-3 px-4 font-semibold text-slate-800">{rel.tipo}</td>
                        <td className="py-3 px-4 text-slate-600">{rel.inspetor}</td>
                        <td className="py-3 px-4 text-slate-500 font-mono">{rel.data}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            (rel.status || '').toLowerCase().includes('ressalva')
                              ? 'bg-amber-100 text-amber-800'
                              : (rel.status || '').toLowerCase().includes('reprov') || (rel.status || '').toLowerCase().includes('não conforme')
                              ? 'bg-red-100 text-red-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {rel.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownloadRowReport(rel);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0066cc] bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                          >
                            <Download size={12} /> PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                    {reportsList.length === 0 && displayOrders.slice(0, 5).map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-black text-slate-900">{o.code}</td>
                        <td className="py-3 px-4 text-slate-700">{o.type}</td>
                        <td className="py-3 px-4 text-slate-600">{o.inspector}</td>
                        <td className="py-3 px-4 text-slate-500 font-mono">{o.date ? o.date.split('-').reverse().join('/') : '--'}</td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">{o.status}</span>
                        </td>
                        <td className="py-3 px-4 text-right text-slate-400">Em fila</td>
                      </tr>
                    ))}
                    {reportsList.length === 0 && displayOrders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          Nenhuma inspeção registrada para esta empresa até o momento.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'Calendario' && (
          <>
            <div className="mb-6">
              <h2 className="text-3xl font-extrabold text-gray-900">Agenda</h2>
              <p className="text-gray-500 mt-2">Acompanhe no calendário as visitas técnicas programadas para a sua empresa.</p>
            </div>

            <div className="flex-1 bg-white border border-gray-200 rounded-xl shadow-sm p-4 relative min-h-[600px]">
              <BigCalendar
                localizer={localizer}
                events={myEvents}
                startAccessor="start"
                endAccessor="end"
                culture="pt-BR"
                views={['month', 'week', 'day']}
                defaultView="month"
                messages={{
                  next: "Próximo",
                  previous: "Anterior",
                  today: "Hoje",
                  month: "Mês",
                  week: "Semana",
                  day: "Dia"
                }}
                components={{
                  event: CalendarCustomEvent
                }}
                onSelectEvent={(event) => setSelectedEvent(event)}
                className="custom-calendar text-sm"
              />
            </div>
          </>
        )}

        {activeTab === 'Fornecedores' && (
          <div className="w-full max-w-7xl mx-auto pb-12">
            {/* Header */}
            <div className="mb-8">
              <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Fornecedores e Unidades</h1>
              <p className="text-sm text-gray-500 mt-1">Acompanhe os fornecedores e locais com ordens de serviço ou laudos vinculados à sua empresa.</p>
            </div>

            {/* Busca */}
            <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
              <div className="relative w-full sm:w-72">
                <Search size={16} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input 
                  type="text" 
                  value={supplierSearch}
                  onChange={e => setSupplierSearch(e.target.value)}
                  placeholder="Buscar fornecedor ou cidade..." 
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <span className="text-xs font-semibold text-gray-500 bg-white px-3 py-1.5 rounded-lg border border-gray-200">
                {dynamicSuppliersData.length} fornecedor(es) encontrado(s)
              </span>
            </div>

            {/* Lista de Fornecedores */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-6 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Fornecedor</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Local / Planta</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">O.S.</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Laudos</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Última Movimentação</th>
                    <th className="px-6 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {dynamicSuppliersData.length > 0 ? dynamicSuppliersData.map((forn, idx) => {
                    const formattedDate = forn.lastDate && /^\d{4}-\d{2}-\d{2}/.test(forn.lastDate)
                      ? forn.lastDate.split('-').reverse().join('/')
                      : (forn.lastDate || 'Recente');
                    return (
                      <tr key={idx} className="border-b border-gray-100 last:border-0 hover:bg-gray-50 transition-colors cursor-pointer" onClick={() => setActiveTab(`Fornecedores-${forn.nome}`)}>
                        <td className="px-6 py-4 font-bold text-gray-900">{forn.nome}</td>
                        <td className="px-6 py-4 text-gray-600">{forn.local}</td>
                        <td className="px-6 py-4 font-semibold text-gray-700">{forn.osCount}</td>
                        <td className="px-6 py-4 font-semibold text-blue-600">{forn.reportsCount}</td>
                        <td className="px-6 py-4">
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                            {forn.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-gray-500">{formattedDate}</td>
                        <td className="px-6 py-4 text-right">
                          <button 
                            onClick={(e) => { e.stopPropagation(); setActiveTab(`Fornecedores-${forn.nome}`); }}
                            className="text-blue-600 hover:text-blue-800 text-sm font-semibold transition-colors"
                          >
                            Detalhes
                          </button>
                        </td>
                      </tr>
                    );
                  }) : (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-sm text-gray-500">
                        Nenhum fornecedor encontrado com os filtros atuais.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab.startsWith('Fornecedores-') && (
          <div className="w-full max-w-7xl mx-auto pb-12">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {activeTab.replace('Fornecedores-', '')}
                </h1>
                <p className="text-sm text-slate-500 mt-1">Visão geral do fornecedor selecionado.</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('Fornecedores')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <ArrowLeft size={14} /> Voltar para Fornecedores
              </button>
            </div>
            
            <ClientDashboardView supplierName={activeTab.replace('Fornecedores-', '')} unit={portalUnit} />
          </div>
        )}

        {activeTab === 'Relatorios' && (
          <div className="w-full max-w-7xl mx-auto pb-12">
            {/* Header */}
            <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Relatórios e Laudos</h1>
                <p className="text-sm text-slate-500 mt-1">Laudos técnicos e relatórios de inspeção emitidos para a sua empresa.</p>
              </div>
              <div className="relative w-full md:w-80">
                <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  value={reportSearch}
                  onChange={e => setReportSearch(e.target.value)}
                  placeholder="Buscar por O.S., inspetor ou fornecedor..."
                  className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0066cc]"
                />
                {reportSearch && (
                  <button
                    type="button"
                    onClick={() => setReportSearch('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Filtros rápidos: Mês e Status */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex flex-wrap gap-2">
                {availableMonths.map((f) => (
                  <button
                    key={f}
                    onClick={() => setSelectedMonthFilter(f)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${selectedMonthFilter === f ? 'bg-[#0066cc] text-white border-[#0066cc] shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-400'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['Todos', 'Aprovado', 'Ressalvas', 'Reprovado'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setReportStatusFilter(st)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${reportStatusFilter === st ? 'bg-[#0c1b30] text-white border-[#0c1b30]' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Lista de relatórios */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="text-left px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Nº O.S.</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Tipo</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Inspetor</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Fornecedor</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Data</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Peças</th>
                    <th className="text-left px-6 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReports.length > 0 ? (
                    filteredReports.map((rel, idx) => {
                      const statusLower = (rel.status || '').toLowerCase();
                      const statusColor = statusLower.includes('aprovado') || statusLower.includes('conforme')
                        ? 'bg-emerald-100 text-emerald-700'
                        : statusLower.includes('ressalva')
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-red-100 text-red-700';
                      return (
                        <tr key={idx} className="border-b border-slate-100 last:border-0 hover:bg-blue-50/40 transition-colors">
                          <td className="px-6 py-4 font-bold text-[#0066cc]">{rel.os}</td>
                          <td className="px-6 py-4 text-slate-700">{rel.tipo}</td>
                          <td className="px-6 py-4 text-slate-600">{rel.inspetor}</td>
                          <td className="px-6 py-4 font-medium text-slate-800">{rel.fornecedor}</td>
                          <td className="px-6 py-4 text-slate-500 font-mono text-xs">{rel.data}</td>
                          <td className="px-6 py-4 font-semibold text-slate-700">{rel.pecas.toLocaleString('pt-BR')}</td>
                          <td className="px-6 py-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusColor}`}>
                              {rel.status}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setPreviewResponse(rel.rawResponse)}
                                className="flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-[#0066cc] bg-slate-100 hover:bg-blue-50 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                                title="Visualizar laudo e fotos no portal"
                              >
                                <Eye size={13} /> Abrir
                              </button>
                              <button 
                                onClick={() => handleDownloadRowReport(rel)}
                                className="flex items-center gap-1.5 text-xs font-bold text-white bg-[#0066cc] hover:bg-blue-700 px-3 py-1.5 rounded-lg transition-colors cursor-pointer shadow-2xs"
                              >
                                <Download size={13} /> PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-500">
                        Nenhum laudo ou relatório de inspeção encontrado para os filtros aplicados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Resumo rodapé */}
            <div className="mt-4 flex justify-between text-xs text-gray-400 px-1">
              <span>{filteredReports.length} relatórios encontrados</span>
              <span>Total de peças inspecionadas: <strong className="text-gray-600">{filteredReports.reduce((acc, r) => acc + (r.pecas || 0), 0).toLocaleString('pt-BR')}</strong></span>
            </div>
          </div>
        )}

        {activeTab === 'Formularios' && (
          <FormulariosView readOnly />
        )}

          </main>

      {/* Event Details Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex justify-center items-center p-4 animate-[fadeIn_0.15s_ease-out]">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            {/* Header */}
            <div className="bg-gradient-to-r from-[#0c1b30] to-[#0066cc] px-6 py-4 text-white flex justify-between items-center shrink-0">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-blue-200 block">Ordem de Serviço</span>
                <h3 className="text-lg font-black">{selectedEvent.os}</h3>
              </div>
              <button 
                onClick={() => setSelectedEvent(null)}
                className="p-2 hover:bg-white/20 rounded-xl transition-colors cursor-pointer"
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-700">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#0066cc] flex items-center justify-center shrink-0">
                    <FileText size={16} />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase block">Empresa Responsável</span>
                    <span className="font-bold text-slate-900">D&amp;A Inspeções</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#0066cc] flex items-center justify-center shrink-0">
                    <MapPin size={16} />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase block">Inspetor Designado</span>
                    <span className="font-bold text-slate-900">{selectedEvent.inspector}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#0066cc] flex items-center justify-center shrink-0">
                    <CalendarIcon size={16} />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase block">Data e Horário</span>
                    <span className="font-bold text-slate-900">{formatSafeDate(selectedEvent.start, "dd/MM/yyyy 'às' HH:mm")}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#0066cc] flex items-center justify-center shrink-0">
                    <CheckCircle size={16} />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase block">Status</span>
                    <span className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold ${selectedEvent.status === 'Finalizada' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {selectedEvent.status}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3 sm:col-span-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#0066cc] flex items-center justify-center shrink-0">
                    <MapPin size={16} />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase block">Serviço &amp; Local de Atendimento</span>
                    <span className="font-bold text-slate-900 block">{selectedEvent.title}</span>
                    <span className="text-xs text-slate-500">{selectedEvent.address}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-between items-center gap-3 shrink-0">
              <button 
                onClick={() => setSelectedEvent(null)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 transition-colors cursor-pointer"
                disabled={isGenerating}
              >
                Fechar
              </button>
              
              <div className="flex flex-wrap gap-2">
                {selectedEvent.status === 'Finalizada' ? (
                  <>
                    <button 
                      onClick={handleDownloadPDF}
                      disabled={isGenerating}
                      className={`px-5 py-2.5 rounded-xl bg-[#0066cc] text-white font-bold text-xs transition-colors flex items-center cursor-pointer shadow-xs ${isGenerating ? 'opacity-50 cursor-not-allowed' : 'hover:bg-blue-700'}`}
                    >
                      <Download size={15} className="mr-1.5" /> 
                      {isGenerating ? 'Gerando...' : 'Baixar em PDF'}
                    </button>
                    <button 
                      onClick={handleShareEvent}
                      disabled={isGenerating}
                      className={`px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs transition-colors flex items-center cursor-pointer shadow-xs ${isGenerating ? 'opacity-50 cursor-not-allowed' : 'hover:bg-emerald-700'}`}
                    >
                      <Share2 size={15} className="mr-1.5" /> 
                      Compartilhar / E-mail
                    </button>
                  </>
                ) : (
                  <span className="text-xs font-medium text-slate-400 italic py-2">
                    Laudos disponíveis após conclusão da inspeção.
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Visualizador Completo do Laudo Técnico (Com Perguntas Legíveis, Fotos e Assinatura) */}
      {previewResponse && (() => {
        const formDef = getForms().find(f => f.id === previewResponse.formId);
        const photoAtts = (previewResponse.attachments || []).filter(a => a.type === 'photo' || a.url?.startsWith('data:image/'));
        const entries = buildResponseReadableEntries(previewResponse, formDef?.fields || []);

        return (
          <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-[fadeIn_0.15s_ease-out]">
            <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
              <div className="bg-gradient-to-r from-[#0c1b30] to-[#0066cc] px-6 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-blue-200 block">
                    Laudo Técnico de Campo • {previewResponse.category || 'Inspeção'}
                  </span>
                  <h3 className="text-base sm:text-lg font-black truncate">{previewResponse.formName}</h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await generateCorporateFormResponsePDF(previewResponse);
                      toast.success('PDF corporativo baixado!');
                    }}
                    className="px-3.5 py-2 bg-white text-[#0066cc] hover:bg-blue-50 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Download size={14} /> Baixar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewResponse(null)}
                    className="p-2 hover:bg-white/20 rounded-xl transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs text-slate-700">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                  <div>
                    <span className="text-slate-400 font-bold uppercase text-[10px] block">Inspetor Responsável</span>
                    <strong className="text-slate-900 text-sm">{previewResponse.inspectorName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold uppercase text-[10px] block">Data / Horário</span>
                    <strong className="text-slate-900 text-sm">{formatSafeDate(previewResponse.submittedAt, 'dd/MM/yyyy HH:mm')}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold uppercase text-[10px] block">Parecer</span>
                    <strong className="text-[#0066cc] text-sm">{previewResponse.answers?.os_parecer || previewResponse.answers?.['f1_6'] || 'Registrado'}</strong>
                  </div>
                </div>

                {entries.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-extrabold text-slate-700 uppercase tracking-wider text-[11px]">
                      Respostas e Verificações Técnicas
                    </div>
                    <div className="divide-y divide-slate-100">
                      {entries.map((item, i) => (
                        <div key={i} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <span className="font-bold text-slate-600">{item.label}</span>
                          <span className="font-semibold text-slate-900 sm:text-right">{item.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {photoAtts.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-extrabold text-slate-700 uppercase tracking-wider text-[11px]">
                      Evidências Fotográficas ({photoAtts.length})
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {photoAtts.map((att, idx) => (
                        <div key={idx} className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                          <img src={att.url} alt={att.name} className="w-full h-32 object-cover" />
                          <p className="text-[10px] text-slate-500 px-2.5 py-1.5 truncate bg-white border-t border-slate-100 font-semibold">{att.name}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {previewResponse.inspectorSignature && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Assinatura Digital do Inspetor</span>
                      <strong className="text-slate-900 text-xs">{previewResponse.inspectorName}</strong>
                    </div>
                    <img src={previewResponse.inspectorSignature} alt="Assinatura" className="h-12 object-contain bg-white px-3 py-1 rounded-xl border border-slate-200" />
                  </div>
                )}
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewResponse(null)}
                  className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold text-xs cursor-pointer"
                >
                  Fechar Visualizador
                </button>
              </div>
            </div>
          </div>
        );
      })()}
        </div>
      </div>
    </div>
  );
}
