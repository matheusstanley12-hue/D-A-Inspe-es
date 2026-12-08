import { useState, useEffect } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell 
} from 'recharts';
import { FileText, Activity, Users, Package, Navigation, Zap } from 'react-feather';
import { 
  getServiceOrders, ORDERS_CHANGE_EVENT, type ServiceOrder,
  getFormResponses, RESPONSES_CHANGE_EVENT, type FormResponse,
  type OperationalUnit
} from './stores/formulariosStore';

const CORPORATE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'];

const CorporateTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-3 rounded shadow-md border border-gray-200 text-xs">
        <p className="text-gray-800 font-bold mb-1 border-b border-gray-100 pb-1">{label}</p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center mt-1">
            <div className="w-2.5 h-2.5 rounded-full mr-2" style={{ backgroundColor: entry.color }}></div>
            <span className="text-gray-600 mr-2">{entry.name}:</span>
            <span className="font-semibold text-gray-900">{entry.value}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function ClientDashboardView({ 
  supplierName,
  clientName,
  unit
}: { 
  supplierName?: string;
  clientName?: string;
  unit?: OperationalUnit;
}) {
  const [orders, setOrders] = useState<ServiceOrder[]>(() => getServiceOrders(unit));
  const [responses, setResponses] = useState<FormResponse[]>(() => getFormResponses(undefined, unit));

  useEffect(() => {
    const updateOrd = () => setOrders(getServiceOrders(unit));
    const updateResp = () => setResponses(getFormResponses(undefined, unit));

    updateOrd();
    updateResp();

    window.addEventListener(ORDERS_CHANGE_EVENT, updateOrd);
    window.addEventListener(RESPONSES_CHANGE_EVENT, updateResp);

    return () => {
      window.removeEventListener(ORDERS_CHANGE_EVENT, updateOrd);
      window.removeEventListener(RESPONSES_CHANGE_EVENT, updateResp);
    };
  }, [unit]);

  const filterTarget = supplierName || clientName;

  // Filtrar ordens e laudos
  const relevantOrders = filterTarget && filterTarget !== 'Portal do Cliente'
    ? orders.filter(o => {
        const client = (o.client || '').trim().toLowerCase();
        const target = filterTarget.trim().toLowerCase();
        if (!client) return false;
        return client.includes(target) || target.includes(client);
      })
    : orders;

  const relevantResponses = filterTarget && filterTarget !== 'Portal do Cliente'
    ? responses.filter(r => {
        const c = String(r.answers?.os_cliente || r.answers?.empresa || '').trim().toLowerCase();
        const target = filterTarget.trim().toLowerCase();
        if (!c) return false;
        return c.includes(target) || target.includes(c);
      })
    : responses;

  // Cálculo de KPIs reais
  const todayStr = new Date().toISOString().split('T')[0];
  const osDia = relevantOrders.filter(o => o.date === todayStr && o.status === 'Concluída').length +
                relevantResponses.filter(r => (r.submittedAt || '').startsWith(todayStr)).length;

  const osMes = relevantOrders.filter(o => o.status === 'Concluída').length + relevantResponses.length;

  const pecas = relevantResponses.reduce((acc, r) => acc + (parseInt(r.answers?.['f1_2'] || '1', 10) || 1), 0);

  const emExecucao = relevantOrders.filter(o => o.status === 'Em Andamento').length;

  const fornecedoresCount = Array.from(new Set([
    ...relevantOrders.map(o => o.client),
    ...relevantResponses.map(r => r.answers?.os_cliente || r.answers?.empresa || '')
  ])).filter(Boolean).length;

  const kmTotal = osMes * 24; // estimativa de deslocamento real médio

  // Status breakdown
  const statusCounts: Record<string, number> = {
    'Concluídas': osMes,
    'Em Atendimento': emExecucao,
    'Agendadas': relevantOrders.filter(o => o.status === 'Agendada').length,
  };
  const STATUS_DATA = Object.entries(statusCounts)
    .filter(([, qtd]) => qtd > 0)
    .map(([name, qtd]) => ({ name, qtd }));

  // Inspetores que atenderam
  const inspectorMap: Record<string, number> = {};
  relevantOrders.forEach(o => {
    inspectorMap[o.inspector] = (inspectorMap[o.inspector] || 0) + 1;
  });
  relevantResponses.forEach(r => {
    inspectorMap[r.inspectorName] = (inspectorMap[r.inspectorName] || 0) + 1;
  });
  const INSPECTOR_DATA = Object.entries(inspectorMap)
    .map(([name, qtd]) => ({ name, qtd }))
    .sort((a, b) => b.qtd - a.qtd)
    .slice(0, 5);

  const KPI_CARDS = [
    {
      title: 'O.S. Concluídas Hoje',
      subtitle: filterTarget ? `Empresa: ${filterTarget}` : 'Total do dia',
      value: String(osDia),
      unit: '',
      icon: <Zap size={19} />,
      iconWrap: 'bg-blue-50 text-[#0066cc]',
      topBar: 'bg-[#0066cc]',
    },
    {
      title: 'O.S. Concluídas Total',
      subtitle: 'Laudos e inspeções finalizadas',
      value: String(osMes),
      unit: '',
      icon: <FileText size={19} />,
      iconWrap: 'bg-indigo-50 text-indigo-600',
      topBar: 'bg-indigo-500',
    },
    {
      title: 'Peças Inspecionadas',
      subtitle: 'Registradas nos laudos',
      value: pecas.toLocaleString('pt-BR'),
      unit: 'pçs',
      icon: <Package size={19} />,
      iconWrap: 'bg-emerald-50 text-emerald-600',
      topBar: 'bg-emerald-500',
    },
    {
      title: 'Km Rodados Estimados',
      subtitle: 'Deslocamento da equipe',
      value: kmTotal.toLocaleString('pt-BR'),
      unit: 'km',
      icon: <Navigation size={19} />,
      iconWrap: 'bg-amber-50 text-amber-600',
      topBar: 'bg-amber-500',
    },
    {
      title: 'Unidades Atendidas',
      subtitle: 'Clientes e filiais',
      value: String(fornecedoresCount),
      unit: '',
      icon: <Users size={19} />,
      iconWrap: 'bg-violet-50 text-violet-600',
      topBar: 'bg-violet-500',
    },
    {
      title: 'Em Atendimento Agora',
      subtitle: 'Serviços em campo hoje',
      value: String(emExecucao),
      unit: '',
      icon: <Activity size={19} />,
      iconWrap: 'bg-rose-50 text-rose-600',
      topBar: 'bg-rose-500',
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col font-sans pb-8">
      {/* KPIs Principais — 6 cards modernos em 3 colunas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 mb-6">
        {KPI_CARDS.map((kpi, index) => (
          <div
            key={index}
            className="bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-blue-300 transition-all overflow-hidden group"
          >
            <div className={`h-1 w-full ${kpi.topBar}`} />
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider leading-tight">
                  {kpi.title}
                </p>
                <p className="text-3xl font-black text-slate-900 leading-none mt-2">
                  {kpi.value}
                  {kpi.unit && <span className="text-sm font-bold text-slate-400 ml-1">{kpi.unit}</span>}
                </p>
                <p className="text-[11px] text-slate-400 mt-1.5 truncate font-medium">{kpi.subtitle}</p>
              </div>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform ${kpi.iconWrap}`}>
                {kpi.icon}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Gráficos Operacionais */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status das O.S. */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between mb-5 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-black text-slate-900">Status Operacional</h2>
              <p className="text-xs text-slate-400 mt-0.5">Distribuição das ordens de serviço em campo.</p>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-[#0066cc] border border-blue-100">
              Tempo Real
            </span>
          </div>
          {STATUS_DATA.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={STATUS_DATA}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="qtd"
                  >
                    {STATUS_DATA.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={CORPORATE_COLORS[index % CORPORATE_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip content={<CorporateTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap justify-center gap-4 mt-2">
                {STATUS_DATA.map((s, idx) => (
                  <div key={s.name} className="flex items-center text-xs">
                    <span className="w-2.5 h-2.5 rounded-full mr-1.5" style={{ backgroundColor: CORPORATE_COLORS[idx % CORPORATE_COLORS.length] }}></span>
                    <span className="text-gray-600 font-medium">{s.name}: <strong>{s.qtd}</strong></span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs text-gray-400">
              Nenhuma ordem de serviço registrada ainda.
            </div>
          )}
        </div>

        {/* Inspetores Responsáveis */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between mb-5 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-black text-slate-900">Inspetores em Campo</h2>
              <p className="text-xs text-slate-400 mt-0.5">Ordens e laudos atendidos por profissional.</p>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
              Top {INSPECTOR_DATA.length}
            </span>
          </div>
          {INSPECTOR_DATA.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={INSPECTOR_DATA} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={110} />
                  <RechartsTooltip content={<CorporateTooltip />} />
                  <Bar dataKey="qtd" name="Atendimentos" fill="#3b82f6" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs text-gray-400">
              Nenhum atendimento realizado ainda.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
