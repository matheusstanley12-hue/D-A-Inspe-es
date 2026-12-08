import { useState, useEffect, useMemo } from 'react';
import ClientPortal from './ClientPortal';
import { Users, ChevronRight, Briefcase, Search, ArrowLeft } from 'react-feather';
import { getClients, CLIENTS_CHANGE_EVENT, type SystemClient } from './stores/formulariosStore';

export default function ClientImpersonationView({ onBack }: { onBack: () => void }) {
  const [clients, setClients] = useState<SystemClient[]>(() => getClients('SP'));
  const [selectedClient, setSelectedClient] = useState<SystemClient | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const update = () => setClients(getClients('SP'));
    window.addEventListener(CLIENTS_CHANGE_EVENT, update);
    return () => window.removeEventListener(CLIENTS_CHANGE_EVENT, update);
  }, []);

  const filteredClients = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(c =>
      (c.companyName || '').toLowerCase().includes(q) ||
      (c.cnpj || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q)
    );
  }, [clients, searchTerm]);

  if (selectedClient) {
    return (
      <div className="fixed inset-0 z-[9999] bg-white flex flex-col">
        {/* Banner de Aviso de Simulação */}
        <div className="bg-gradient-to-r from-[#071d3d] to-[#0066cc] text-white text-xs font-bold py-2 px-4 flex flex-wrap justify-between items-center gap-2 shadow-md shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <Users size={14} />
            <span>VISUALIZANDO PORTAL SP COMO: <strong className="text-amber-300">{selectedClient.companyName}</strong></span>
          </div>
          <button 
            onClick={() => setSelectedClient(null)}
            className="bg-white/15 hover:bg-white/25 px-3 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
          >
            <ArrowLeft size={13} />
            <span>Trocar Cliente</span>
          </button>
        </div>
        
        {/* Renderiza o Portal do Cliente */}
        <div className="flex-1 w-full relative overflow-hidden">
          <div className="absolute inset-0">
            <ClientPortal 
              onLogout={() => { setSelectedClient(null); onBack(); }} 
              isImpersonating={true} 
              userEmail={selectedClient.email}
              clientName={selectedClient.companyName}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9999] bg-[#f4f7f9] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#071324] via-[#0c2244] to-[#0052a8] text-white p-6 shrink-0 flex flex-wrap justify-between items-center gap-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-blue-300 block mb-1">
              Simulador • Polo São Paulo (SP)
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">Portal do Cliente (SP)</h1>
            <p className="text-xs sm:text-sm text-blue-100 mt-1">
              Selecione uma empresa cadastrada para acessar o portal exatamente como o cliente visualiza.
            </p>
          </div>
          <button 
            onClick={onBack}
            className="bg-white/15 hover:bg-white/25 border border-white/20 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <ArrowLeft size={14} />
            <span>Voltar ao Painel Interno</span>
          </button>
        </div>

        {/* Barra de busca */}
        {clients.length > 0 && (
          <div className="px-6 pt-4 pb-2 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search size={15} className="absolute left-3.5 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Buscar empresa, CNPJ ou e-mail..."
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0066cc]"
              />
            </div>
            <span className="text-xs font-bold text-slate-500">
              {filteredClients.length} empresa(s) encontrada(s)
            </span>
          </div>
        )}

        {/* Content */}
        <div className="p-6 flex-1 overflow-auto bg-slate-50">
          {filteredClients.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#0066cc] flex items-center justify-center">
                <Briefcase size={28} />
              </div>
              <h3 className="text-base font-extrabold text-slate-800">
                {clients.length === 0 ? 'Nenhum cliente SP cadastrado no sistema' : 'Nenhuma empresa encontrada para esta busca'}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm">
                {clients.length === 0
                  ? 'Cadastre seus clientes da unidade SP no menu "Gestão de Clientes" para habilitar a simulação.'
                  : 'Tente buscar por outro nome ou limpe o campo de pesquisa.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredClients.map(client => (
                <button
                  key={client.id}
                  onClick={() => setSelectedClient(client)}
                  className="flex items-center justify-between p-4 border border-slate-200 rounded-2xl hover:border-[#0066cc] hover:shadow-lg transition-all group text-left bg-white cursor-pointer"
                >
                  <div className="flex items-center min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0066cc] flex items-center justify-center mr-4 shrink-0 group-hover:bg-[#0066cc] group-hover:text-white transition-colors">
                      <Briefcase size={20} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-black text-slate-900 group-hover:text-[#0066cc] transition-colors text-sm truncate">
                        {client.companyName}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">CNPJ: {client.cnpj || 'Não informado'}</p>
                      {client.email && (
                        <p className="text-[11px] text-slate-500 truncate">{client.email}</p>
                      )}
                    </div>
                  </div>
                  <ChevronRight size={20} className="text-slate-300 group-hover:text-[#0066cc] shrink-0 ml-2" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
