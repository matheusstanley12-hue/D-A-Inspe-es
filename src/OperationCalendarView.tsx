import { useState, useEffect } from 'react';
import { Calendar as BigCalendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay, addMonths, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { 
  ChevronLeft, ChevronRight, ChevronDown, Calendar as CalendarIcon, 
  Check, FileText, Tag, MapPin, Clock, User, X, Plus 
} from 'react-feather';
import toast from 'react-hot-toast';
import { formatSafeDate } from './utils/formatDate';
import { 
  getServiceOrders, upsertServiceOrder, ORDERS_CHANGE_EVENT, type ServiceOrder,
  getSystemUsers, USERS_CHANGE_EVENT, type SystemUser,
  getFormResponses, RESPONSES_CHANGE_EVENT, type FormResponse,
  getClients, CLIENTS_CHANGE_EVENT, type SystemClient,
  getActiveUnit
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

const COLOR_PALETTE = ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];

export interface OperationEvent {
  id: string | number;
  title: string;
  start: Date;
  end: Date;
  inspector: string;
  type: string;
  color: string;
  striped?: boolean;
  os: string;
  status: string;
  taskType: string;
  address: string;
  duration: string;
}

// --- CUSTOM COMPONENTS DECLARED OUTSIDE RENDER ---
const CustomToolbar = (toolbar: any) => {
  const goToBack = () => {
    toolbar.onNavigate('PREV');
  };
  const goToNext = () => {
    toolbar.onNavigate('NEXT');
  };
  const goToCurrent = () => {
    toolbar.onNavigate('TODAY');
  };

  const label = () => {
    return (
      <span className="text-xl font-medium text-gray-800 capitalize ml-2">
        {toolbar.label}
      </span>
    );
  };

  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-white">
      <div className="flex items-center gap-4">
        <button className="text-gray-500 hover:bg-gray-100 p-1.5 rounded transition-colors">
          <CalendarIcon size={18} />
        </button>
        
        <button onClick={goToCurrent} className="text-gray-700 font-semibold text-sm hover:bg-gray-100 px-3 py-1.5 rounded transition-colors flex items-center">
          Hoje <ChevronDown size={14} className="ml-1" />
        </button>
        
        <div className="flex items-center gap-2">
          <button onClick={goToBack} className="text-gray-500 hover:bg-gray-100 p-1 rounded transition-colors"><ChevronLeft size={20} /></button>
          <button onClick={goToNext} className="text-gray-500 hover:bg-gray-100 p-1 rounded transition-colors"><ChevronRight size={20} /></button>
          {label()}
          <ChevronDown size={14} className="ml-1" />
        </div>
      </div>
      
      <div className="flex items-center gap-3">
        <select 
          value={toolbar.view}
          onChange={(e) => toolbar.onView(e.target.value)}
          className="bg-white border border-gray-300 rounded px-3 py-1.5 cursor-pointer text-sm font-semibold text-gray-700 hover:bg-gray-50 outline-none"
        >
          <option value="month">Mês</option>
          <option value="week">Semana</option>
          <option value="day">Dia</option>
          <option value="agenda">Agenda</option>
        </select>
      </div>
    </div>
  );
};

const CustomEvent = ({ event }: any) => {
  const isStriped = event.striped;
  
  return (
    <div 
      className={`group relative w-full h-full flex items-center px-1 py-0.5 rounded-sm border-l-4 shadow-xs text-xs cursor-pointer
        ${event.color === 'red' ? 'bg-[#fdf4f4] border-[#d13438] text-[#d13438]' : 'bg-blue-50 border-blue-500 text-blue-700'}
      `}
      style={isStriped ? { backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 5px, rgba(209,52,56,0.1) 5px, rgba(209,52,56,0.1) 10px)' } : {}}
    >
      <span className="font-semibold mr-1 shrink-0">{format(event.start, 'HH:mm')}</span>
      <span className="truncate font-medium">{event.title} <span className="text-[10px] opacity-70 ml-1">({event.inspector})</span></span>
      
      {/* Tooltip Hover */}
      <div className="absolute hidden lg:group-hover:block bottom-full left-1/2 -translate-x-1/2 mb-2 w-80 bg-white border border-gray-200 shadow-2xl rounded-md p-4 text-gray-700 z-[9999] text-[13px] font-normal cursor-default text-left">
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-white border-b border-r border-gray-200 transform rotate-45"></div>
        
        <div className="relative z-10 space-y-2">
          <div className="flex items-center"><div className="w-3 h-3 rounded-full bg-gray-400 mr-3 shrink-0"></div><span className="font-semibold mr-1">Status:</span> {event.status}</div>
          <div className="flex items-center"><FileText size={14} className="text-gray-600 mr-3 shrink-0" /><span className="font-semibold mr-1">Ordem de Serviço:</span> {event.os}</div>
          <div className="flex items-center"><Tag size={14} className="text-gray-600 mr-3 shrink-0" /><span className="font-semibold mr-1">Tipo de tarefa:</span> {event.taskType}</div>
          <div className="flex items-center"><Check size={14} className="text-gray-600 mr-3 shrink-0" /><span className="font-semibold mr-1">Cliente:</span> {event.title}</div>
          <div className="flex items-start"><MapPin size={14} className="text-gray-600 mr-3 mt-0.5 shrink-0" /><span className="font-semibold mr-1 shrink-0">Endereço:</span> <span className="line-clamp-2">{event.address}</span></div>
        </div>
      </div>
    </div>
  );
};

export default function OperationCalendarView() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [miniCalendarMonth, setMiniCalendarMonth] = useState(new Date());
  const [view, setView] = useState('month');
  const [selectedInspector, setSelectedInspector] = useState('all');
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);

  const [orders, setOrders] = useState<ServiceOrder[]>(() => getServiceOrders());
  const [users, setUsers] = useState<SystemUser[]>(() => getSystemUsers().filter(u => u.role === 'inspetor'));
  const [responses, setResponses] = useState<FormResponse[]>(() => getFormResponses());
  const [clients, setClients] = useState<SystemClient[]>(() => getClients());

  useEffect(() => {
    const updateOrd = () => setOrders(getServiceOrders());
    const updateUsers = () => setUsers(getSystemUsers().filter(u => u.role === 'inspetor'));
    const updateResp = () => setResponses(getFormResponses());
    const updateClients = () => setClients(getClients());

    window.addEventListener(ORDERS_CHANGE_EVENT, updateOrd);
    window.addEventListener(USERS_CHANGE_EVENT, updateUsers);
    window.addEventListener(RESPONSES_CHANGE_EVENT, updateResp);
    window.addEventListener(CLIENTS_CHANGE_EVENT, updateClients);

    return () => {
      window.removeEventListener(ORDERS_CHANGE_EVENT, updateOrd);
      window.removeEventListener(USERS_CHANGE_EVENT, updateUsers);
      window.removeEventListener(RESPONSES_CHANGE_EVENT, updateResp);
      window.removeEventListener(CLIENTS_CHANGE_EVENT, updateClients);
    };
  }, []);

  const inspectorsList = [
    { id: 'all', name: 'Todos os Inspetores', color: '#1e40af' },
    ...users.map((u, i) => ({
      id: u.id,
      name: u.name,
      color: COLOR_PALETTE[i % COLOR_PALETTE.length]
    }))
  ];

  // Construir eventos de calendário a partir de ordens reais e laudos enviados
  const calendarEvents: OperationEvent[] = [];

  orders.forEach((o, idx) => {
    let startDate = new Date();
    let endDate = new Date();
    if (o.date) {
      const parts = o.date.split('-');
      if (parts.length === 3) {
        const [h, m] = (o.StartTime || '08:30').split(':').map(Number);
        startDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), h || 8, m || 30);
        
        if (o.EndTime) {
          const [eh, em] = o.EndTime.split(':').map(Number);
          endDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), eh || 11, em || 30);
        } else {
          endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
        }
      }
    }
    const color = COLOR_PALETTE[idx % COLOR_PALETTE.length];
    const horarioLabel = o.StartTime ? `${o.StartTime}${o.EndTime ? ' - ' + o.EndTime : ''}` : '08:30';

    calendarEvents.push({
      id: o.id,
      title: `${o.client} • ${o.type}`,
      start: startDate,
      end: endDate,
      inspector: o.inspector,
      type: 'inspection',
      color,
      os: o.code,
      status: o.status,
      taskType: o.type,
      address: o.location || 'Em campo',
      duration: `${horarioLabel} (${o.location || 'Unidade Cliente'})`
    });
  });

  responses.forEach((r) => {
    const d = new Date(r.submittedAt);
    if (!isNaN(d.getTime())) {
      const osCode = r.answers?.os_numero || `LAUDO-${r.id.slice(0, 6)}`;
      if (!calendarEvents.some(e => e.os === osCode)) {
        calendarEvents.push({
          id: r.id,
          title: r.answers?.os_cliente || r.answers?.empresa || r.formName,
          start: d,
          end: new Date(d.getTime() + 90 * 60 * 1000),
          inspector: r.inspectorName,
          type: 'inspection',
          color: '#059669',
          os: osCode,
          status: 'Finalizada',
          taskType: r.category || 'Inspeção Técnica',
          address: r.answers?.os_endereco || 'Em campo',
          duration: '1h30min'
        });
      }
    }
  });

  const filteredEvents = calendarEvents.filter(e => 
    selectedInspector === 'all' || e.inspector === inspectorsList.find(i => i.id === selectedInspector)?.name
  );

  const today = new Date();

  // Mini Calendar Helper (Simple Month View)
  const renderMiniCalendar = () => {
    const days = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    const numDays = new Date(miniCalendarMonth.getFullYear(), miniCalendarMonth.getMonth() + 1, 0).getDate();
    const firstDay = new Date(miniCalendarMonth.getFullYear(), miniCalendarMonth.getMonth(), 1).getDay();
    
    const blanks = Array.from({ length: firstDay }, (_, i) => i);
    const nums = Array.from({ length: numDays }, (_, i) => i + 1);

    return (
      <div className="w-full mt-2">
        <div className="flex justify-between items-center mb-3 px-2">
          <span className="font-bold text-gray-800 text-xs capitalize">{format(miniCalendarMonth, 'MMMM yyyy', { locale: ptBR })}</span>
          <div className="flex gap-1">
            <ChevronLeft size={16} className="text-gray-400 cursor-pointer hover:text-gray-600" onClick={() => {
              const newDate = subMonths(miniCalendarMonth, 1);
              setMiniCalendarMonth(newDate);
              setSelectedDate(newDate);
            }} />
            <ChevronRight size={16} className="text-gray-400 cursor-pointer hover:text-gray-600" onClick={() => {
              const newDate = addMonths(miniCalendarMonth, 1);
              setMiniCalendarMonth(newDate);
              setSelectedDate(newDate);
            }} />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] mb-1 text-gray-500 font-bold">
          {days.map((d, i) => <div key={i}>{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
          {blanks.map(b => <div key={`blank-${b}`}></div>)}
          {nums.map(n => {
            const isToday = n === today.getDate() && miniCalendarMonth.getMonth() === today.getMonth() && miniCalendarMonth.getFullYear() === today.getFullYear();
            const isSelected = n === selectedDate.getDate() && miniCalendarMonth.getMonth() === selectedDate.getMonth() && miniCalendarMonth.getFullYear() === selectedDate.getFullYear();
            
            let btnClass = 'text-gray-700 hover:bg-gray-100';
            if (isToday) {
              btnClass = 'bg-blue-600 text-white font-bold hover:bg-blue-700';
            } else if (isSelected) {
              btnClass = 'bg-gray-200 text-gray-900 font-bold';
            }

            return (
              <div 
                key={n} 
                onClick={() => {
                  const newDate = new Date(miniCalendarMonth.getFullYear(), miniCalendarMonth.getMonth(), n);
                  setSelectedDate(newDate);
                  setView('day');
                }}
                className={`w-6 h-6 flex items-center justify-center mx-auto rounded-full cursor-pointer transition-colors text-xs ${btnClass}`}
              >
                {n}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-[640px] flex w-full max-w-[1600px] mx-auto bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden animate-[fadeIn_0.3s_ease-out]">
      
      {/* Left Sidebar */}
      <div className="w-64 border-r border-gray-200 flex flex-col pt-4">
        <h2 className="text-xl font-bold text-gray-900 px-5 mb-2">Calendário</h2>
        
        {/* Botão Novo Agendamento */}
        <div className="px-4 pb-3">
          <button
            type="button"
            onClick={() => setIsScheduleModalOpen(true)}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>Agendar Inspeção</span>
          </button>
        </div>

        {/* Mini Calendar */}
        <div className="px-3 border-b border-gray-100 pb-3">
          {renderMiniCalendar()}
        </div>

        {/* Agenda Inspetores Filter */}
        <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
          <div className="mt-2">
            <div className="flex items-center text-xs font-bold text-gray-500 uppercase tracking-wider px-3 py-2">
              <ChevronDown size={14} className="mr-1.5" /> Agenda dos Inspetores
            </div>
            <div className="mt-1 space-y-1 px-1">
              {inspectorsList.map(insp => (
                <div 
                  key={insp.id}
                  onClick={() => setSelectedInspector(insp.id)}
                  className={`flex items-center px-3 py-2 cursor-pointer rounded-md text-xs ${selectedInspector === insp.id ? 'bg-gray-100 font-bold text-gray-900' : 'hover:bg-gray-50 text-gray-600'}`}
                >
                  <div 
                    className="w-3.5 h-3.5 rounded-full mr-2.5 border-2 flex items-center justify-center shrink-0" 
                    style={{ borderColor: insp.color, backgroundColor: selectedInspector === insp.id ? insp.color : 'transparent' }}
                  >
                    {selectedInspector === insp.id && <Check size={8} color="white" />}
                  </div>
                  <span className="truncate">{insp.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Calendar Area */}
      <div className="flex-1 flex flex-col h-full bg-white relative">
        <style>
          {`
            .rbc-month-view { border: none !important; border-top: 1px solid #e5e7eb !important; }
            .rbc-day-bg { border-left: 1px solid #e5e7eb !important; border-bottom: 1px solid #e5e7eb !important; }
            .rbc-header { border-bottom: 1px solid #e5e7eb !important; border-left: 1px solid #e5e7eb !important; text-align: left; padding: 8px; font-weight: 500; font-size: 12px; color: #64748b; }
            .rbc-header:first-child, .rbc-day-bg:first-child { border-left: none !important; }
            .rbc-date-cell { text-align: left; padding: 6px; font-size: 13px; color: #1e293b; font-weight: 600; }
            .rbc-today { background-color: #f1f5f9 !important; border: 2px solid #2563eb !important; }
            .rbc-event { background: transparent !important; border: none !important; padding: 0 !important; margin-bottom: 2px; overflow: visible !important; }
            .rbc-row-segment { padding: 0 4px !important; overflow: visible !important; }
            .rbc-row-content { z-index: 10 !important; }
            .rbc-today .rbc-date-cell a { background-color: #2563eb; color: white; border-radius: 50%; padding: 2px 6px; font-weight: bold; }
          `}
        </style>
        
        <BigCalendar
          localizer={localizer}
          events={filteredEvents}
          startAccessor="start"
          endAccessor="end"
          culture="pt-BR"
          date={selectedDate}
          onNavigate={(newDate) => {
            setSelectedDate(newDate);
            setMiniCalendarMonth(newDate);
          }}
          view={view as any}
          onView={(newView) => setView(newView)}
          onSelectEvent={(event) => setSelectedEvent(event)}
          components={{
            toolbar: CustomToolbar,
            event: CustomEvent
          }}
        />
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-[scaleIn_0.2s_ease-out]">
            {/* Header */}
            <div className="bg-[#0c1b30] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest block">Detalhes do Agendamento</span>
                <h2 className="text-lg font-black">{selectedEvent.os} — {selectedEvent.title}</h2>
              </div>
              <button onClick={() => setSelectedEvent(null)} className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer">
                <X size={20} />
              </button>
            </div>
            
            {/* Content */}
            <div className="p-6 overflow-y-auto flex-1 text-xs text-gray-700 space-y-4">
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="flex items-start">
                  <User size={16} className="text-blue-500 mr-2.5 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-500 block">Inspetor Designado:</span>
                    <span className="text-slate-900 font-bold text-sm">{selectedEvent.inspector}</span>
                  </div>
                </div>

                <div className="flex items-start">
                  <CalendarIcon size={16} className="text-blue-500 mr-2.5 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-500 block">Data & Horário:</span>
                    <span className="text-slate-900 font-bold text-sm">
                      {formatSafeDate(selectedEvent.start, 'dd/MM/yyyy', 'Data não informada')} às {formatSafeDate(selectedEvent.start, 'HH:mm', '--:--')}
                    </span>
                  </div>
                </div>

                <div className="flex items-start">
                  <Tag size={16} className="text-blue-500 mr-2.5 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-500 block">Tipo de Serviço:</span>
                    <span className="text-slate-900 font-semibold">{selectedEvent.taskType}</span>
                  </div>
                </div>

                <div className="flex items-start">
                  <Clock size={16} className="text-blue-500 mr-2.5 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-500 block">Status Operacional:</span>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                      {selectedEvent.status}
                    </span>
                  </div>
                </div>

                <div className="col-span-2 flex items-start">
                  <MapPin size={16} className="text-blue-500 mr-2.5 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-500 block">Endereço / Local de Atendimento:</span>
                    <span className="text-slate-900 font-medium">{selectedEvent.address}</span>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Footer */}
            <div className="border-t border-gray-200 p-4 bg-gray-50 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                {selectedEvent.status !== 'Concluída' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const targetOrder = orders.find(o => o.code === selectedEvent.os || String(o.id) === String(selectedEvent.id));
                        if (targetOrder) {
                          upsertServiceOrder({ ...targetOrder, status: 'Em Andamento', progress: 50 });
                          toast.success(`O.S. ${targetOrder.code} atualizada para "Em Andamento"!`);
                        } else {
                          toast.error('Ordem não encontrada na base.');
                        }
                        setSelectedEvent(null);
                      }}
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 rounded-xl text-white font-bold text-xs cursor-pointer shadow-xs transition-colors flex items-center gap-1.5"
                    >
                      <Clock size={13} /> Em Andamento
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const targetOrder = orders.find(o => o.code === selectedEvent.os || String(o.id) === String(selectedEvent.id));
                        if (targetOrder) {
                          upsertServiceOrder({ ...targetOrder, status: 'Concluída', progress: 100 });
                          toast.success(`O.S. ${targetOrder.code} marcada como "Concluída"!`);
                        } else {
                          toast.error('Ordem não encontrada na base.');
                        }
                        setSelectedEvent(null);
                      }}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 rounded-xl text-white font-bold text-xs cursor-pointer shadow-xs transition-colors flex items-center gap-1.5"
                    >
                      <Check size={13} strokeWidth={3} /> Concluir Atendimento
                    </button>
                  </>
                )}
              </div>

              <button 
                onClick={() => setSelectedEvent(null)} 
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 rounded-xl text-slate-700 font-bold text-xs cursor-pointer ml-auto"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Novo Agendamento */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-[slideIn_0.2s_ease-out]">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-slate-50/70">
              <div>
                <h2 className="text-base font-extrabold text-gray-900">Agendar Atendimento ao Cliente</h2>
                <p className="text-xs text-gray-500">O horário e data agendados aparecerão automaticamente no calendário do cliente</p>
              </div>
              <button 
                type="button" 
                onClick={() => setIsScheduleModalOpen(false)} 
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-full hover:bg-gray-200 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const client = (fd.get('client') as string)?.trim();
                const inspector = (fd.get('inspector') as string)?.trim();
                const type = (fd.get('type') as string)?.trim() || 'Inspeção Técnica';
                const date = (fd.get('date') as string) || format(new Date(), 'yyyy-MM-dd');
                const StartTime = (fd.get('StartTime') as string) || '08:30';
                const EndTime = (fd.get('EndTime') as string) || '11:30';
                const location = (fd.get('location') as string)?.trim() || '';
                const notes = (fd.get('notes') as string)?.trim() || '';

                if (!client) {
                  toast.error('Informe o nome da empresa do cliente.');
                  return;
                }

                const matchedInspector = users.find(u => u.name === inspector);
                const matchedClient = clients.find(c => c.companyName === client);
                const currentUnit = getActiveUnit();
                const resolvedUnit = matchedClient?.unit && matchedClient.unit !== 'TODAS'
                  ? matchedClient.unit
                  : (currentUnit === 'TODAS' ? 'SP' : currentUnit);

                const code = `OS-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
                const newOrder: ServiceOrder = {
                  id: 'os_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                  code,
                  client,
                  inspector: inspector || 'Inspetor D&A',
                  inspectorEmail: matchedInspector?.email,
                  type,
                  location,
                  unit: resolvedUnit,
                  status: 'Agendada',
                  date,
                  StartTime,
                  EndTime,
                  progress: 0,
                  notes,
                  createdAt: new Date().toISOString(),
                };

                upsertServiceOrder(newOrder);
                setIsScheduleModalOpen(false);
                toast.success(`Atendimento para "${client}" agendado com sucesso para ${format(parse(date, 'yyyy-MM-dd', new Date()), 'dd/MM/yyyy')} às ${StartTime}!`);
              }}
              className="p-6 space-y-4 text-xs"
            >
              <div>
                <label className="block font-bold text-gray-700 uppercase tracking-wider mb-1">Empresa / Cliente *</label>
                {clients.length > 0 ? (
                  <select name="client" required className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none">
                    {clients.map(c => (
                      <option key={c.id} value={c.companyName}>{c.companyName}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    name="client"
                    required
                    placeholder="Ex: Vale S.A."
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 uppercase tracking-wider mb-1">Data Agendada *</label>
                  <input
                    type="date"
                    name="date"
                    defaultValue={format(selectedDate || new Date(), 'yyyy-MM-dd')}
                    required
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 uppercase tracking-wider mb-1">Tipo de Serviço</label>
                  <select name="type" className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none">
                    <option value="Diligenciamento">Diligenciamento</option>
                    <option value="Solda">Solda</option>
                    <option value="Fabricação">Fabricação</option>
                    <option value="Estrutura Metálica">Estrutura Metálica</option>
                    <option value="Pintura e Tratamento">Pintura e Tratamento</option>
                    <option value="Inspeção Geral">Inspeção Geral</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 uppercase tracking-wider mb-1">Horário de Início *</label>
                  <input
                    type="time"
                    name="StartTime"
                    defaultValue="08:30"
                    required
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 uppercase tracking-wider mb-1">Horário de Término</label>
                  <input
                    type="time"
                    name="EndTime"
                    defaultValue="11:30"
                    required
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 uppercase tracking-wider mb-1">Inspetor Designado</label>
                <select name="inspector" className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none">
                  {users.map(u => (
                    <option key={u.id} value={u.name}>{u.name} ({u.email})</option>
                  ))}
                  {users.length === 0 && <option value="Inspetor D&A">Inspetor D&A</option>}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 uppercase tracking-wider mb-1">Local / Endereço do Atendimento</label>
                <input
                  type="text"
                  name="location"
                  placeholder="Ex: Pátio Fabril, Setor 2"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 uppercase tracking-wider mb-1">Instruções / Escopo</label>
                <textarea
                  name="notes"
                  rows={2}
                  placeholder="Observações que o cliente poderá consultar..."
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                />
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md cursor-pointer"
                >
                  Confirmar Agendamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
