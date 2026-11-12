import { useState, useEffect } from 'react';
import { 
  LogOut, Calendar as CalendarIcon, Clock, MapPin, FileText, 
  Download, Search, Activity, Menu, Shield, Briefcase, ChevronRight,
  Award, Filter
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
  const [activeTab, setActiveTab] = useState<'dashboard' | 'laudos' | 'cronograma' | 'plantas'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : false);
  const [plantFilter, setPlantFilter] = useState('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedResponseModal, setSelectedResponseModal] = useState<FormResponse | null>(null);

  // Consulta de ordens e respostas exclusivas da unidade MG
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
  const activeClientName = initialClientName || registeredUser?.company || registeredUser?.name || 'Cliente Polo MG';

  // Filtro de Ordens por Cliente (quando específico)
  const clientOrders = orders.filter(o => 
    !activeClientName || activeClientName === 'Cliente Polo MG' ||
    o.client.toLowerCase().includes(activeClientName.toLowerCase()) ||
    activeClientName.toLowerCase().includes(o.client.toLowerCase())
  );
  const displayOrders = clientOrders.length > 0 ? clientOrders : orders;

  const clientResponses = responses.filter(r => {
    const clientInResp = r.answers?.os_cliente || r.answers?.empresa || r.answers?.cliente || '';
    if (!activeClientName || activeClientName === 'Cliente Polo MG') return true;
    return clientInResp.toLowerCase().includes(activeClientName.toLowerCase()) ||
           activeClientName.toLowerCase().includes(clientInResp.toLowerCase());
  });
  const displayResponses = clientResponses.length > 0 ? clientResponses : responses;

  // Filtragem por planta ou termo de busca
  const filteredOrders = displayOrders.filter(o => {
    const matchesPlant = plantFilter === 'Todas' || (o.location || '').toLowerCase().includes(plantFilter.toLowerCase());
    const matchesSearch = !searchQuery || 
      o.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.location || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.type || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesPlant && matchesSearch;
  });

  const filteredResponses = displayResponses.filter(r => {
    const matchesPlant = plantFilter === 'Todas' || 
      (r.answers?.os_endereco || r.answers?.local || '').toLowerCase().includes(plantFilter.toLowerCase());
    const matchesSearch = !searchQuery || 
      r.formName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.category || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.inspectorName.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesPlant && matchesSearch;
  });

  // Métricas do Polo MG
  const totalOrdens = displayOrders.length;
  const concluidas = displayOrders.filter(o => o.status === 'Concluída').length;
  const emAndamento = displayOrders.filter(o => o.status === 'Em Andamento').length;
  const agendadas = displayOrders.filter(o => o.status === 'Agendada').length;
  const laudosEmitidos = displayResponses.length;
  const taxaConformidade = concluidas + laudosEmitidos > 0 
    ? Math.round(((concluidas + laudosEmitidos) / Math.max(totalOrdens + laudosEmitidos, 1)) * 100) 
    : 100;

  // Plantas industriais de Minas Gerais mapeadas
  const MG_PLANTS = [
    'Todas',
    'Belo Horizonte / Contagem',
    'Ipatinga (Vale do Aço)',
    'Congonhas / Ouro Branco',
    'Nova Lima (Quadrilátero)',
    'Itabira / Mariana',
    'Betim / Igarapé',
  ];

  // Eventos para o calendário
  const calendarEvents = displayOrders.map((o) => {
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
      title: `${o.type} • ${o.client}`,
      start,
      end,
      os: o.code,
      status: o.status,
      inspector: o.inspector,
      address: o.location || 'Planta Industrial MG',
    };
  });

  const handleDownloadPDF = async (orderOrResp: any, isResponse = false) => {
    try {
      const doc = new jsPDF();
      const codeOrTitle = isResponse ? (orderOrResp.formName || 'Laudo MG') : orderOrResp.code;
      const startY = await addSystemPDFHeader(doc, `D&A INSPEÇÕES • FILIAL MINAS GERAIS — ${codeOrTitle}`);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('CERTIFICADO TÉCNICO DE INSPEÇÃO — POLO MG', 14, startY + 6);

      const bodyData = isResponse ? [
        ['Formulário / Laudo', orderOrResp.formName],
        ['Categoria Técnica', orderOrResp.category || 'Inspeção Industrial'],
        ['Unidade Operacional', 'Minas Gerais (Polo MG)'],
        ['Inspetor Responsável', orderOrResp.inspectorName],
        ['Data de Emissão', format(new Date(orderOrResp.submittedAt), 'dd/MM/yyyy HH:mm')],
        ['Cliente / Fornecedor', orderOrResp.answers?.os_cliente || activeClientName],
        ['Parecer Técnico', orderOrResp.answers?.os_parecer || 'Aprovado'],
        ['Observações', orderOrResp.answers?.os_observacoes || 'Conforme requisitos técnicos'],
      ] : [
        ['Ordem de Serviço (OS)', orderOrResp.code],
        ['Tipo de Inspeção', orderOrResp.type || 'Inspeção em Campo'],
        ['Unidade Operacional', 'Minas Gerais (Polo MG)'],
        ['Cliente Solicitante', orderOrResp.client],
        ['Planta / Localidade', orderOrResp.location || 'Minas Gerais'],
        ['Inspetor Mobilizado', orderOrResp.inspector],
        ['Data Programada', orderOrResp.date || 'Recente'],
        ['Status Atual', orderOrResp.status],
      ];

      autoTable(doc, {
        startY: startY + 12,
        head: [['Parâmetro Técnico', 'Especificação']],
        body: bodyData,
        theme: 'striped',
        headStyles: { fillColor: [185, 28, 28] }, // Tom vermelho característico de Minas Gerais
        styles: { fontSize: 10, cellPadding: 5 },
      });

      doc.save(`DA_Inspecoes_MG_${codeOrTitle}.pdf`);
      toast.success('Certificado Técnico de MG baixado com sucesso!');
    } catch (err) {
      console.error(err);
      toast.error('Não foi possível gerar o PDF.');
    }
  };

  return (
    <div className="flex h-screen bg-[#f1f5f9] font-sans overflow-hidden">
      
      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div 
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Sidebar Especializada de Minas Gerais */}
      <aside className={`bg-[#0b1329] text-slate-300 flex flex-col transition-all duration-300 fixed md:relative inset-y-0 left-0 z-50 md:z-20 shadow-2xl md:shadow-none ${
        isSidebarOpen ? 'w-72 md:w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0 overflow-hidden'
      }`}>
        {/* Header da Sidebar com Identidade MG */}
        <div className="p-4 flex items-center justify-between border-b border-slate-800 bg-[#070d1e]">
          <div className="flex items-center space-x-3">
            <div className="bg-white p-1 rounded-xl shadow-md">
              <img src={logoUrl} alt="D&A" className="h-7 w-7 object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                <span className="text-[10px] font-black text-red-400 uppercase tracking-widest">Polo Minas Gerais</span>
              </div>
              <h2 className="text-white font-black text-xs leading-tight">PORTAL DO CLIENTE</h2>
            </div>
          </div>
        </div>

        {/* Identificação do Cliente */}
        <div className="p-3 mx-3 my-3 rounded-xl bg-slate-900/80 border border-slate-800">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Unidade / Cliente Ativo</p>
          <p className="text-xs font-black text-white truncate mt-0.5">{activeClientName}</p>
          <div className="flex items-center gap-1 mt-1 text-[10px] text-emerald-400 font-semibold">
            <Shield size={11} /> <span>Ambiente Seguro MG</span>
          </div>
        </div>

        {/* Navegação Principal */}
        <nav className="flex-1 px-3 space-y-1.5 overflow-y-auto">
          <button
            onClick={() => { setActiveTab('dashboard'); setIsSidebarOpen(false); }}
            className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all ${
              activeTab === 'dashboard'
                ? 'bg-gradient-to-r from-red-600 to-amber-600 text-white shadow-lg shadow-red-900/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Activity size={16} className="mr-3 shrink-0" />
            <span>Visão Geral & Indicadores MG</span>
          </button>

          <button
            onClick={() => { setActiveTab('laudos'); setIsSidebarOpen(false); }}
            className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all ${
              activeTab === 'laudos'
                ? 'bg-gradient-to-r from-red-600 to-amber-600 text-white shadow-lg shadow-red-900/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <FileText size={16} className="mr-3 shrink-0" />
            <span>Laudos & Certificados MG</span>
            <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
              {laudosEmitidos}
            </span>
          </button>

          <button
            onClick={() => { setActiveTab('cronograma'); setIsSidebarOpen(false); }}
            className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all ${
              activeTab === 'cronograma'
                ? 'bg-gradient-to-r from-red-600 to-amber-600 text-white shadow-lg shadow-red-900/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <CalendarIcon size={16} className="mr-3 shrink-0" />
            <span>Cronograma de Campo MG</span>
          </button>

          <button
            onClick={() => { setActiveTab('plantas'); setIsSidebarOpen(false); }}
            className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all ${
              activeTab === 'plantas'
                ? 'bg-gradient-to-r from-red-600 to-amber-600 text-white shadow-lg shadow-red-900/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <MapPin size={16} className="mr-3 shrink-0" />
            <span>Plantas & Localidades MG</span>
          </button>
        </nav>

        {/* Rodapé com botão Sair */}
        <div className="p-4 border-t border-slate-800/80 bg-[#070d1e]">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-500/10 rounded-xl transition-all cursor-pointer"
          >
            <LogOut size={14} />
            <span>{isImpersonating ? 'Voltar ao Gestor' : 'Sair do Sistema'}</span>
          </button>
        </div>
      </aside>

      {/* Conteúdo Principal de Minas Gerais */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        
        {/* Topbar com Tag Exclusiva de MG */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shadow-xs z-10 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu size={20} />
            </button>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black bg-red-50 border border-red-200 text-red-700">
                <span className="w-2 h-2 rounded-full bg-red-600"></span>
                FILIAL MINAS GERAIS (MG)
              </span>
              <span className="hidden sm:inline text-xs font-medium text-slate-400">
                • Mineração, Siderurgia & Indústria Pesada
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Seletor de Planta MG */}
            <div className="hidden lg:flex items-center gap-1.5 text-xs bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
              <Filter size={13} className="text-slate-500" />
              <span className="font-bold text-slate-500">Planta:</span>
              <select
                value={plantFilter}
                onChange={(e) => setPlantFilter(e.target.value)}
                className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer"
              >
                {MG_PLANTS.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <button
              onClick={onLogout}
              className="text-xs font-bold px-3 py-1.5 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors cursor-pointer"
            >
              {isImpersonating ? 'Voltar' : 'Sair'}
            </button>
          </div>
        </header>

        {/* Área Central / Tabs */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          
          {/* TAB 1: DASHBOARD & INDICADORES MG */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6 max-w-7xl mx-auto">
              {/* Banner de Boas-vindas MG */}
              <div className="bg-gradient-to-r from-[#0b1329] via-[#1a233d] to-[#2d1b28] rounded-2xl p-6 text-white shadow-xl border border-slate-800 relative overflow-hidden">
                <div className="absolute right-0 top-0 w-80 h-full bg-red-600/10 rounded-full blur-3xl pointer-events-none" />
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500 text-white">
                        Polo Técnico MG
                      </span>
                      <span className="text-xs text-slate-300 font-medium">Ambiente Operacional Exclusivo</span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                      Painel Corporativo — Unidade Minas Gerais
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                      Acompanhamento em tempo real das inspeções, ensaios não destrutivos e laudos técnicos mobilizados nas plantas de Minas Gerais.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTab('laudos')}
                      className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-black shadow-lg transition-all flex items-center gap-2"
                    >
                      <FileText size={15} />
                      <span>Ver Laudos MG</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Cards de Métricas MG */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Ordens de Campo MG</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">{totalOrdens}</p>
                    <span className="text-[11px] text-emerald-600 font-semibold">{concluidas} finalizadas</span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Briefcase size={22} />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Laudos Emitidos MG</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">{laudosEmitidos}</p>
                    <span className="text-[11px] text-red-600 font-semibold">100% digitalizados</span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
                    <FileText size={22} />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Em Execução MG</p>
                    <p className="text-2xl font-black text-amber-600 mt-1">{emAndamento}</p>
                    <span className="text-[11px] text-slate-500">{agendadas} agendadas</span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Clock size={22} />
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Conformidade MG</p>
                    <p className="text-2xl font-black text-emerald-600 mt-1">{taxaConformidade}%</p>
                    <span className="text-[11px] text-emerald-600 font-semibold">Padrão Técnico Aprovado</span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Award size={22} />
                  </div>
                </div>
              </div>

              {/* Tabela de Atendimentos Recentes MG */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">Demandas Recentes — Filial MG</h3>
                    <p className="text-xs text-slate-500">Últimas ordens e inspeções executadas nas frentes mineiras</p>
                  </div>
                  <button
                    onClick={() => setActiveTab('laudos')}
                    className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1"
                  >
                    <span>Ver Todas</span>
                    <ChevronRight size={14} />
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100 uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Código OS</th>
                        <th className="py-3 px-4">Planta / Localidade</th>
                        <th className="py-3 px-4">Tipo de Inspeção</th>
                        <th className="py-3 px-4">Inspetor</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredOrders.slice(0, 5).map(o => (
                        <tr key={o.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-black text-slate-900">{o.code}</td>
                          <td className="py-3 px-4 font-medium text-slate-700">
                            <div className="flex items-center gap-1.5">
                              <MapPin size={13} className="text-red-500 shrink-0" />
                              <span>{o.location || 'Planta MG'}</span>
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
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => handleDownloadPDF(o, false)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-600 font-bold transition-all text-[11px]"
                            >
                              PDF MG
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredOrders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            Nenhuma ordem registrada para a unidade de Minas Gerais até o momento.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LAUDOS & CERTIFICADOS TÉCNICOS MG */}
          {activeTab === 'laudos' && (
            <div className="space-y-4 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div>
                  <h2 className="text-base font-black text-slate-900">Laudos e Certificados Técnicos — Filial MG</h2>
                  <p className="text-xs text-slate-500">Documentos emitidos com carimbo técnico e chancela D&A Inspeções MG</p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Buscar laudo ou inspetor..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-red-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Grid de Laudos MG */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredResponses.map(r => (
                  <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:border-red-300 transition-all flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-800">
                          LAUDO MG
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {format(new Date(r.submittedAt), 'dd/MM/yyyy')}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-slate-900 leading-snug">{r.formName}</h4>
                      <p className="text-xs text-slate-500 mt-1 font-medium">{r.category || 'Inspeção Fabril'}</p>
                      
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Inspetor:</span>
                          <span className="font-bold text-slate-700">{r.inspectorName}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Parecer:</span>
                          <span className="font-bold text-emerald-600">{r.answers?.os_parecer || 'Aprovado'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => setSelectedResponseModal(r)}
                        className="flex-1 py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all text-center"
                      >
                        Visualizar
                      </button>
                      <button
                        onClick={() => handleDownloadPDF(r, true)}
                        className="py-1.5 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                      >
                        <Download size={13} />
                        <span>PDF MG</span>
                      </button>
                    </div>
                  </div>
                ))}

                {filteredResponses.length === 0 && (
                  <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-slate-200">
                    <FileText size={32} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-bold text-slate-600">Nenhum laudo encontrado para o Polo de Minas Gerais.</p>
                    <p className="text-xs text-slate-400 mt-1">Os laudos enviados pelos inspetores de MG aparecerão aqui automaticamente.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CRONOGRAMA DE CAMPO MG */}
          {activeTab === 'cronograma' && (
            <div className="space-y-4 max-w-7xl mx-auto">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-slate-900">Cronograma de Mobilização — Polo MG</h2>
                  <p className="text-xs text-slate-500">Agenda das equipes de inspeção nas plantas mineiras</p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs h-[600px]">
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
                  }}
                  onSelectEvent={(event: any) => {
                    handleDownloadPDF(event, false);
                  }}
                />
              </div>
            </div>
          )}

          {/* TAB 4: PLANTAS & LOCALIDADES MG */}
          {activeTab === 'plantas' && (
            <div className="space-y-4 max-w-7xl mx-auto">
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <h2 className="text-base font-black text-slate-900">Cobertura Operacional — Minas Gerais</h2>
                <p className="text-xs text-slate-500">Unidades industriais e polos de atendimento atendidos pela D&A em MG</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {MG_PLANTS.filter(p => p !== 'Todas').map(plant => {
                  const ordersCount = displayOrders.filter(o => (o.location || '').toLowerCase().includes(plant.toLowerCase())).length;
                  return (
                    <div key={plant} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
                      <div>
                        <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mb-3">
                          <MapPin size={20} />
                        </div>
                        <h3 className="text-sm font-black text-slate-900">{plant}</h3>
                        <p className="text-xs text-slate-500 mt-1">Frente de inspeção e acompanhamento fabril dedicada</p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-600">{ordersCount} ordens ativas</span>
                        <span className="text-[10px] font-black uppercase text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                          Operação Ativa
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </main>
      </div>

      {/* Modal de Visualização de Laudo */}
      {selectedResponseModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-800">
                  FILIAL MINAS GERAIS
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">{selectedResponseModal.formName}</h3>
              </div>
              <button
                onClick={() => setSelectedResponseModal(null)}
                className="text-slate-400 hover:text-slate-600 font-black text-lg p-1"
              >
                ✕
              </button>
            </div>

            <div className="py-4 space-y-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl space-y-1">
                <p><strong className="text-slate-700">Inspetor:</strong> {selectedResponseModal.inspectorName}</p>
                <p><strong className="text-slate-700">Data de Envio:</strong> {format(new Date(selectedResponseModal.submittedAt), 'dd/MM/yyyy HH:mm')}</p>
                <p><strong className="text-slate-700">Parecer Técnico:</strong> {selectedResponseModal.answers?.os_parecer || 'Aprovado'}</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-1">Respostas Técnicas Registradas:</h4>
                <div className="bg-slate-50 p-3 rounded-xl space-y-1 max-h-48 overflow-y-auto font-mono text-[11px]">
                  {Object.entries(selectedResponseModal.answers || {}).map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b border-slate-200/50 py-0.5">
                      <span className="text-slate-500">{k}:</span>
                      <span className="font-semibold text-slate-800">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                onClick={() => setSelectedResponseModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Fechar
              </button>
              <button
                onClick={() => {
                  handleDownloadPDF(selectedResponseModal, true);
                  setSelectedResponseModal(null);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <Download size={14} />
                <span>Baixar PDF MG</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
