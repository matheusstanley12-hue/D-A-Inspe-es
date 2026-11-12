import { useState, useEffect, useMemo } from 'react';
import { 
  LogOut, Calendar as CalendarIcon, Clock, MapPin, FileText, 
  Download, Search, Activity, Menu, Shield, Briefcase, ChevronRight,
  Award, Layers, CheckCircle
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
  const [activeTab, setActiveTab] = useState<'dashboard' | 'laudos' | 'cronograma'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedResponseModal, setSelectedResponseModal] = useState<FormResponse | null>(null);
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

  // Filtragem por busca
  const filteredOrders = useMemo(() => {
    return displayOrders.filter(o => {
      const matchesSearch = !searchQuery || 
        o.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        o.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (o.location || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (o.type || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSearch;
    });
  }, [displayOrders, searchQuery]);

  const filteredResponses = useMemo(() => {
    return displayResponses.filter(r => {
      const matchesSearch = !searchQuery || 
        r.formName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.inspectorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.answers?.os_numero || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSearch;
    });
  }, [displayResponses, searchQuery]);

  // Métricas
  const totalOrdens = displayOrders.length;
  const concluidas = displayOrders.filter(o => o.status === 'Concluída' || (o.status as string) === 'Finalizada').length;
  const emAndamento = displayOrders.filter(o => o.status === 'Em Andamento').length;
  const agendadas = displayOrders.filter(o => o.status === 'Agendada').length;
  const laudosEmitidos = displayResponses.length;
  const taxaConformidade = concluidas + laudosEmitidos > 0 
    ? Math.round(((concluidas + laudosEmitidos) / Math.max(totalOrdens + laudosEmitidos, 1)) * 100) 
    : 100;

  // Próximos Atendimentos Agendados para o Cliente (Ordenados por data e horário)
  const scheduledAppointments = useMemo(() => {
    return displayOrders
      .filter(o => o.status === 'Agendada' || o.status === 'Em Andamento')
      .sort((a, b) => {
        const da = a.date ? new Date(`${a.date}T${a.StartTime || '08:00'}`).getTime() : 0;
        const db = b.date ? new Date(`${b.date}T${b.StartTime || '08:00'}`).getTime() : 0;
        return da - db;
      });
  }, [displayOrders]);

  // Eventos para o calendário com DIA e HORÁRIO claramente especificados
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

  const handleDownloadPDF = async (orderOrResp: any, isResponse = false) => {
    try {
      const doc = new jsPDF();
      const codeOrTitle = isResponse ? (orderOrResp.formName || 'Laudo Técnico') : orderOrResp.code;
      const startY = await addSystemPDFHeader(doc, `D&A INSPEÇÕES • ${activeClientName} — ${codeOrTitle}`);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(isResponse ? 'CERTIFICADO TÉCNICO DE INSPEÇÃO' : 'COMPROVANTE DE AGENDAMENTO DE INSPEÇÃO', 14, startY + 6);

      const bodyData = isResponse ? [
        ['Documento / Laudo', orderOrResp.formName],
        ['Categoria Técnica', orderOrResp.category || 'Inspeção e Controle de Qualidade'],
        ['Cliente / Solicitante', orderOrResp.answers?.os_cliente || activeClientName],
        ['Inspetor Responsável', orderOrResp.inspectorName],
        ['Data de Emissão', format(new Date(orderOrResp.submittedAt), 'dd/MM/yyyy HH:mm')],
        ['Parecer Técnico', orderOrResp.answers?.os_parecer || 'Aprovado'],
        ['Observações Técnicas', orderOrResp.answers?.os_observacoes || 'Conforme requisitos técnicos'],
      ] : [
        ['Ordem de Serviço (OS)', orderOrResp.code],
        ['Tipo de Atendimento', orderOrResp.type || 'Inspeção em Campo'],
        ['Cliente / Solicitante', orderOrResp.client || activeClientName],
        ['Local / Endereço', orderOrResp.location || 'Unidade Operacional'],
        ['Inspetor Designado', orderOrResp.inspector],
        ['Data do Atendimento', orderOrResp.date || 'Recente'],
        ['Horário Agendado', `${orderOrResp.StartTime || '08:30'}${orderOrResp.EndTime ? ' às ' + orderOrResp.EndTime : ''}`],
        ['Status Operacional', orderOrResp.status],
        ['Observações', orderOrResp.notes || 'Equipe técnica mobilizada conforme programação.'],
      ];

      autoTable(doc, {
        startY: startY + 12,
        head: [['Parâmetro', 'Informação']],
        body: bodyData,
        theme: 'striped',
        headStyles: { fillColor: [12, 27, 48] },
        styles: { fontSize: 10, cellPadding: 5 },
      });

      const cleanFileName = activeClientName.replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`DA_Inspecoes_${cleanFileName}_${codeOrTitle}.pdf`);
      toast.success('Documento baixado com sucesso!');
    } catch (err) {
      console.error(err);
      toast.error('Não foi possível gerar o PDF.');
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
            <FileText size={16} className="mr-3 shrink-0" />
            <span>Laudos & Certificados</span>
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
                      Acompanhamento em tempo real de ordens de serviço, ensaios não destrutivos, laudos técnicos e cronogramas operacionais.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTab('cronograma')}
                      className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black shadow-lg transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <CalendarIcon size={15} />
                      <span>Ver Cronograma</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('laudos')}
                      className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <FileText size={15} />
                      <span>Laudos Emitidos</span>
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
                    <span className="text-[11px] text-blue-600 font-semibold">100% digitalizados</span>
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
                    <span>Ver Todas</span>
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
                        <th className="py-3 px-4 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredOrders.slice(0, 5).map(o => (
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
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => handleDownloadPDF(o, false)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 font-bold transition-all text-[11px] cursor-pointer"
                            >
                              Baixar PDF
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredOrders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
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

          {/* TAB 2: LAUDOS & CERTIFICADOS TÉCNICOS */}
          {activeTab === 'laudos' && (
            <div className="space-y-4 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div>
                  <h2 className="text-base font-black text-slate-900">Laudos e Certificados Técnicos</h2>
                  <p className="text-xs text-slate-500">Documentos oficiais com chancela técnica e rastreabilidade digital</p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Buscar laudo ou inspetor..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Grid de Laudos */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredResponses.map(r => (
                  <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:border-blue-300 transition-all flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
                          LAUDO TÉCNICO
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
                          <span className="font-bold text-emerald-600 flex items-center gap-1">
                            <CheckCircle size={12} />
                            {r.answers?.os_parecer || 'Aprovado'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => setSelectedResponseModal(r)}
                        className="flex-1 py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all text-center cursor-pointer"
                      >
                        Visualizar
                      </button>
                      <button
                        onClick={() => handleDownloadPDF(r, true)}
                        className="py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Download size={13} />
                        <span>Baixar PDF</span>
                      </button>
                    </div>
                  </div>
                ))}

                {filteredResponses.length === 0 && (
                  <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-slate-200">
                    <FileText size={32} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-bold text-slate-600">Nenhum laudo encontrado até o momento.</p>
                    <p className="text-xs text-slate-400 mt-1">Os laudos técnicos emitidos pelas equipes de campo serão sincronizados aqui.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CRONOGRAMA DE INSPEÇÃO (COM DIA E HORÁRIO SINCRONIZADOS DO GESTOR) */}
          {activeTab === 'cronograma' && (
            <div className="space-y-6 max-w-7xl mx-auto">
              
              {/* Header do Cronograma com Avisos em Tempo Real */}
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
                            {/* Header do Card com Status e OS */}
                            <div className="flex items-center justify-between mb-2.5">
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 font-mono">
                                {app.code}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock size={11} />
                                {app.status}
                              </span>
                            </div>

                            {/* Destaque do Horário e Dia */}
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

                            {/* Detalhes do Atendimento */}
                            <div className="space-y-1.5 text-xs text-slate-600">
                              <div>
                                <span className="text-slate-400 font-medium">Serviço:</span>{' '}
                                <strong className="text-slate-900">{app.type}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400 font-medium">Inspetor Responsável:</span>{' '}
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

                          {/* Ações */}
                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                            <button
                              onClick={() => setSelectedScheduleModal(app)}
                              className="flex-1 py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-all cursor-pointer text-center"
                            >
                              Ver Detalhes
                            </button>
                            <button
                              onClick={() => handleDownloadPDF(app, false)}
                              className="py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                              title="Baixar Comprovante de Agendamento"
                            >
                              <Download size={13} />
                              <span>PDF</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Calendário Interativo Visual */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">Visão em Calendário</h3>
                    <p className="text-xs text-slate-400">Clique em qualquer atendimento no calendário para ver os detalhes completos</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                      <span>Atendimento Marcado</span>
                    </span>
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
                      } else {
                        handleDownloadPDF(event, false);
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          )}

        </main>
      </div>

      {/* Modal Ficha do Agendamento (Com Dia e Horário Marcado) */}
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
              {/* Box de Destaque: Dia e Horário */}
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

              {/* Informações Complementares */}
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
                {selectedScheduleModal.notes && (
                  <div>
                    <span className="text-slate-400 font-medium block">Instruções / Escopo:</span>
                    <span className="font-normal text-slate-700 whitespace-pre-line">{selectedScheduleModal.notes}</span>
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
              <button
                onClick={() => {
                  handleDownloadPDF(selectedScheduleModal, false);
                  setSelectedScheduleModal(null);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} />
                <span>Baixar Comprovante PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Visualização de Laudo */}
      {selectedResponseModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-900">
                  {activeClientName}
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">{selectedResponseModal.formName}</h3>
              </div>
              <button
                onClick={() => setSelectedResponseModal(null)}
                className="text-slate-400 hover:text-slate-600 font-black text-lg p-1 cursor-pointer"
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
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
              <button
                onClick={() => {
                  handleDownloadPDF(selectedResponseModal, true);
                  setSelectedResponseModal(null);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} />
                <span>Baixar Laudo PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
