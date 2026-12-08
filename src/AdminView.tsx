import { useState, useEffect } from 'react';
import { 
  Search, Home, BarChart2, Calendar, Folder, LogOut,
  FileText, Settings, ChevronLeft, Menu, Users, Moon, Sun, FilePlus, Smartphone
} from 'react-feather';
import InspectorManager from './InspectorManager';
import InspectorMobileApp from './InspectorMobileApp';
import UserManager from './UserManager';
import CalendarView from './CalendarView';
import ServiceOrdersView from './ServiceOrdersView';
import ClientManager from './ClientManager';
import FormulariosView from './FormulariosView';
import logoUrl from './assets/logo.jpg';
import ReportsView from './ReportsView';
import DashboardView from './DashboardView';
import BoletimView from './BoletimView';
import OperationCalendarView from './OperationCalendarView';
import ClientImpersonationView from './ClientImpersonationView';
import ClientPortalMG from './ClientPortalMG';
import { getActiveUnit, setActiveUnit, UNIT_CHANGE_EVENT, type OperationalUnit } from './stores/formulariosStore';

const AdminView = ({ onLogout }: { onLogout: () => void }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : false);
  const [activeUnit, setActiveUnitState] = useState<OperationalUnit>(() => getActiveUnit());
  const [activeMenu, setActiveMenu] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('menu');
      if (p === 'inspetores' || p === 'Inspetores') return 'Inspetores';
    }
    return 'Indicadores';
  });
  const [isGestaoExpanded, setIsGestaoExpanded] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(document.documentElement.classList.contains('dark'));
  const [menuSearch, setMenuSearch] = useState('');

  useEffect(() => {
    const handleUnit = () => setActiveUnitState(getActiveUnit());
    window.addEventListener(UNIT_CHANGE_EVENT, handleUnit);
    return () => window.removeEventListener(UNIT_CHANGE_EVENT, handleUnit);
  }, []);

  const selectMenu = (menu: string) => {
    setActiveMenu(menu);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  const matchesSearch = (text: string) => !menuSearch || text.toLowerCase().includes(menuSearch.toLowerCase());

  return (
    <div className="flex h-screen bg-[#f4f7f9] font-sans overflow-hidden relative">
      
      {/* Mobile Sidebar Backdrop Overlay */}
      {isSidebarOpen && (
        <div 
          onClick={() => setIsSidebarOpen(false)} 
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden transition-opacity"
        />
      )}

      {/* Sidebar */}
      <div 
        className={`sidebar-container bg-[#0f172a] text-gray-300 flex flex-col transition-all duration-300 fixed md:relative inset-y-0 left-0 z-50 md:z-20 shadow-2xl md:shadow-none ${
          isSidebarOpen ? 'w-72 md:w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0 overflow-hidden'
        }`}
      >
        {/* Header da Sidebar */}
        <div className="p-4 flex items-center justify-between border-b border-gray-800">
          <div className="flex items-center space-x-3">
            <div className="bg-white p-1 rounded">
              <img src={logoUrl} alt="D&A" className="h-6 w-6 object-contain" />
            </div>
            <div>
              <h2 className="text-white font-bold text-sm">D&A INSPEÇÕES</h2>
              <p className="text-[10px] text-gray-400">MENU PRINCIPAL</p>
            </div>
          </div>
          <button onClick={() => setIsSidebarOpen(false)} className="text-gray-400 hover:text-white">
            <ChevronLeft size={18} />
          </button>
        </div>

        {/* Busca */}
        <div className="p-4">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search size={14} className="text-gray-500" />
            </div>
            <input 
              type="text" 
              placeholder="Buscar menu..." 
              value={menuSearch}
              onChange={(e) => {
                setMenuSearch(e.target.value);
                if (e.target.value.trim()) {
                  setIsGestaoExpanded(true);
                }
              }}
              className="w-full bg-[#1e293b] text-sm text-gray-200 placeholder-gray-500 rounded-md py-2 pl-9 pr-3 focus:outline-none focus:ring-1 focus:ring-blue-500 border border-gray-700"
            />
          </div>
        </div>

        {/* Menu Items */}
        <div className="flex-1 overflow-y-auto px-3 space-y-6 pb-6 custom-scrollbar mt-2">
          
          {/* MENU PRINCIPAL */}
          {(matchesSearch('Painel de Controle') || matchesSearch('Calendário de Operação')) && (
            <div>
              <p className="px-3 text-[10px] font-bold text-gray-500 mb-2 uppercase tracking-wider">Menu Principal</p>
              {matchesSearch('Painel de Controle') && (
                <button 
                  onClick={() => selectMenu('Painel Operacional')}
                  className={`w-full flex items-center px-3 py-2 rounded-md transition-colors text-left ${
                    activeMenu === 'Painel Operacional' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                  }`}
                >
                  <Home size={16} className="mr-3 shrink-0" /> <span className="truncate">Painel de Controle</span>
                </button>
              )}

              {matchesSearch('Calendário de Operação') && (
                <button 
                  onClick={() => selectMenu('CalendarioOperacao')}
                  className={`w-full flex items-center px-3 py-2 rounded-md transition-colors mt-1 text-left ${
                    activeMenu === 'CalendarioOperacao' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                  }`}
                >
                  <Calendar size={16} className="mr-3 shrink-0" /> <span className="truncate">Calendário de Operação</span>
                </button>
              )}
            </div>
          )}

          {/* OPERAÇÃO */}
          {(matchesSearch('Ordens de Serviço') || matchesSearch('Relatórios de Campo') || matchesSearch('Boletim') || matchesSearch('Indicadores') || matchesSearch('Formulários') || matchesSearch('Tela do Cliente') || matchesSearch('App do Inspetor')) && (
            <div>
              <p className="px-3 text-[10px] font-bold text-gray-500 mb-2 uppercase tracking-wider">Operação</p>
              <nav className="space-y-1">
                {matchesSearch('Ordens de Serviço') && (
                  <button 
                    onClick={() => selectMenu('Ordens')}
                    className={`w-full flex items-center px-3 py-2 rounded-md transition-colors text-left ${
                      activeMenu === 'Ordens' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                    }`}
                  >
                    <FileText size={16} className="mr-3 shrink-0" /> <span className="truncate">Ordens de Serviço</span>
                  </button>
                )}

                {matchesSearch('Relatórios de Campo') && (
                  <button 
                    onClick={() => selectMenu('Relatorios')}
                    className={`w-full flex items-center px-3 py-2 rounded-md transition-colors text-left ${
                      activeMenu === 'Relatorios' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                    }`}
                  >
                    <FileText size={16} className="mr-3 shrink-0" /> <span className="truncate">Relatórios de Campo</span>
                  </button>
                )}

                {matchesSearch('Boletim') && (
                  <button 
                    onClick={() => selectMenu('Boletim')}
                    className={`w-full flex items-center px-3 py-2 rounded-md transition-colors text-left ${
                      activeMenu === 'Boletim' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                    }`}
                  >
                    <Folder size={16} className="mr-3 shrink-0" /> <span className="truncate">Boletim</span>
                  </button>
                )}

                {matchesSearch('Indicadores') && (
                  <button 
                    onClick={() => selectMenu('Indicadores')}
                    className={`w-full flex items-center px-3 py-2 rounded-md transition-colors text-left ${
                      activeMenu === 'Indicadores' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                    }`}
                  >
                    <BarChart2 size={16} className="mr-3 shrink-0" /> <span className="truncate">Indicadores</span>
                  </button>
                )}

                {matchesSearch('Formulários') && (
                  <button 
                    onClick={() => selectMenu('Formularios')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-colors text-left ${
                      activeMenu === 'Formularios' ? 'bg-blue-600 text-white font-semibold' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center">
                      <FilePlus size={16} className="mr-3 shrink-0" /> <span className="truncate">Formulários</span>
                    </div>
                    <span className="text-[10px] bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                      Aba
                    </span>
                  </button>
                )}

                {matchesSearch('App do Inspetor') && (
                  <button 
                    onClick={() => selectMenu('VisaoInspetor')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-colors text-left ${
                      activeMenu === 'VisaoInspetor' ? 'bg-blue-600 text-white font-semibold' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center">
                      <Smartphone size={16} className="mr-3 shrink-0" /> <span className="truncate">App do Inspetor</span>
                    </div>
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                      Campo
                    </span>
                  </button>
                )}

                {matchesSearch('Tela do Cliente') && (
                  <div className="space-y-1">
                    <button 
                      onClick={() => selectMenu('VisaoClienteSP')}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-colors text-left ${
                        activeMenu === 'VisaoClienteSP' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center">
                        <Users size={16} className="mr-3 shrink-0" /> <span className="truncate">Portal Cliente (SP)</span>
                      </div>
                      <span className="text-[9px] bg-amber-400/20 text-amber-300 px-1 rounded font-bold">SP</span>
                    </button>

                    <button 
                      onClick={() => selectMenu('VisaoClienteMG')}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md transition-colors text-left ${
                        activeMenu === 'VisaoClienteMG' ? 'bg-red-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center">
                        <Users size={16} className="mr-3 shrink-0" /> <span className="truncate">Portal Cliente (MG)</span>
                      </div>
                      <span className="text-[9px] bg-red-500/20 text-red-300 px-1 rounded font-bold">MG</span>
                    </button>
                  </div>
                )}
              </nav>
            </div>
          )}

          {/* GESTÃO (Collapsible) */}
          {(matchesSearch('Gestão') || matchesSearch('Clientes') || matchesSearch('Inspetores') || matchesSearch('Usuários')) && (
            <div className="mt-2">
              <button 
                onClick={() => setIsGestaoExpanded(!isGestaoExpanded)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md transition-colors text-left text-gray-400 hover:bg-[#1e293b] hover:text-white"
              >
                <div className="flex items-center">
                  <Settings size={16} className="mr-3 shrink-0" />
                  <span className="truncate">Gestão</span>
                </div>
                <ChevronLeft size={16} className={`transition-transform ${isGestaoExpanded ? '-rotate-90' : ''}`} />
              </button>
              
              {isGestaoExpanded && (
                <nav className="space-y-1 mt-1">
                  {matchesSearch('Clientes') && (
                    <button 
                      onClick={() => selectMenu('Clientes')}
                      className={`w-full flex items-center pl-8 pr-3 py-2 rounded-md transition-colors text-left ${
                        activeMenu === 'Clientes' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                      }`}
                    >
                      <Search size={16} className="mr-3 shrink-0" /> <span className="truncate">Gestão de Clientes</span>
                    </button>
                  )}
                  
                  {matchesSearch('Inspetores') && (
                    <button 
                      onClick={() => selectMenu('Inspetores')}
                      className={`w-full flex items-center pl-8 pr-3 py-2 rounded-md transition-colors text-left ${
                        activeMenu === 'Inspetores' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                      }`}
                    >
                      <Users size={16} className="mr-3 shrink-0" /> <span className="truncate">Gestão de Inspetores</span>
                    </button>
                  )}

                  {matchesSearch('Usuários') && (
                    <button 
                      onClick={() => selectMenu('Usuarios')}
                      className={`w-full flex items-center pl-8 pr-3 py-2 rounded-md transition-colors text-left ${
                        activeMenu === 'Usuarios' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-[#1e293b] hover:text-white'
                      }`}
                    >
                      <Users size={16} className="mr-3 shrink-0" /> <span className="truncate">Gestão de Usuários</span>
                    </button>
                  )}
                </nav>
              )}
            </div>
          )}

          {/* Outros menus virão aqui */}
        </div>
        
        {/* Logout Bottom */}
        <div className="p-4 border-t border-gray-800">
          <button 
            type="button"
            onClick={onLogout}
            className="w-full flex items-center px-4 py-3 rounded-md transition-colors text-red-500 hover:bg-red-500/10 hover:text-red-400 font-bold cursor-pointer"
          >
            <LogOut size={18} className="mr-3" /> Sair
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 overflow-hidden transition-colors duration-300 ${isDarkMode ? 'bg-[#1a1b23]' : 'bg-[#f4f7f9]'}`}>
        
        {/* Top Header */}
        <header className={`min-h-14 sm:h-16 pt-[env(safe-area-inset-top)] flex items-center justify-between px-3 sm:px-4 shrink-0 shadow-sm z-10 transition-colors duration-300 ${isDarkMode ? 'bg-[#1a1b23] border-b border-gray-800' : 'bg-white border-b border-gray-200'}`}>
          
          {/* Left Side */}
          <div className="flex items-center min-w-0 flex-1 overflow-hidden">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)} 
              className={`p-2 rounded-lg transition-colors mr-2 sm:mr-3 shrink-0 ${isDarkMode ? 'text-gray-300 hover:text-white hover:bg-gray-800' : 'text-gray-600 hover:text-gray-800 bg-gray-50 hover:bg-gray-100'}`}
            >
              <Menu size={20} />
            </button>
            
            <div className={`p-1 rounded-md border shadow-sm mr-2 sm:mr-3 shrink-0 ${isDarkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
              <img src={logoUrl} alt="Logo" className="h-7 w-7 sm:h-8 sm:w-8 object-contain" />
            </div>
            
            <div className="mr-2 sm:mr-4 truncate shrink-0">
              <h1 className={`font-extrabold text-sm sm:text-[15px] leading-tight truncate ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>D&amp;A Inspeções</h1>
              <p className={`hidden 2xl:block text-[9px] font-bold tracking-widest uppercase mt-0.5 ${isDarkMode ? 'text-gray-400' : 'text-gray-400'}`}>SISTEMA INTELIGENTE DE INSPEÇÕES</p>
            </div>

            <div className={`hidden md:block h-8 w-px mr-3 shrink-0 ${isDarkMode ? 'bg-gray-700' : 'bg-gray-200'}`}></div>

            {/* Top Navigation Tabs (Desktop/Tablet) */}
            <nav className="hidden md:flex items-center space-x-1 min-w-0 overflow-hidden">
              <button 
                onClick={() => selectMenu('Indicadores')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center whitespace-nowrap transition-all cursor-pointer ${
                  activeMenu === 'Indicadores' 
                    ? 'bg-[#0066cc] text-white shadow-md' 
                    : isDarkMode 
                      ? 'text-gray-300 hover:text-white hover:bg-gray-800' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <Home size={14} className="mr-1.5 shrink-0" /> Início
              </button>

              <button 
                onClick={() => selectMenu('Formularios')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center whitespace-nowrap transition-all cursor-pointer ${
                  activeMenu === 'Formularios' 
                    ? 'bg-[#0066cc] text-white shadow-md' 
                    : isDarkMode 
                      ? 'text-gray-300 hover:text-white hover:bg-gray-800' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <FilePlus size={14} className="mr-1.5 shrink-0" /> Formulários
              </button>

              <button 
                onClick={() => selectMenu('Ordens')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center whitespace-nowrap transition-all cursor-pointer ${
                  activeMenu === 'Ordens' || activeMenu === 'Ordem de Servico'
                    ? 'bg-[#0066cc] text-white shadow-md' 
                    : isDarkMode 
                      ? 'text-gray-300 hover:text-white hover:bg-gray-800' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <FileText size={14} className="mr-1.5 shrink-0" /> Ordens
              </button>

              <button 
                onClick={() => selectMenu('VisaoInspetor')}
                className={`${isSidebarOpen ? 'hidden 2xl:flex' : 'hidden xl:flex'} px-3 py-1.5 rounded-full text-xs font-semibold items-center whitespace-nowrap transition-all cursor-pointer ${
                  activeMenu === 'VisaoInspetor' 
                    ? 'bg-[#0066cc] text-white shadow-md' 
                    : isDarkMode 
                      ? 'text-gray-300 hover:text-white hover:bg-gray-800' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <Smartphone size={14} className="mr-1.5 shrink-0" /> App Campo
              </button>

              <button 
                onClick={() => selectMenu('Relatorios')}
                className={`hidden 2xl:flex px-3 py-1.5 rounded-full text-xs font-semibold items-center whitespace-nowrap transition-all cursor-pointer ${
                  activeMenu === 'Relatorios' 
                    ? 'bg-[#0066cc] text-white shadow-md' 
                    : isDarkMode 
                      ? 'text-gray-300 hover:text-white hover:bg-gray-800' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <BarChart2 size={14} className="mr-1.5 shrink-0" /> Relatórios
              </button>

              <button 
                onClick={() => selectMenu(activeUnit === 'MG' ? 'VisaoClienteMG' : 'VisaoClienteSP')}
                className={`${isSidebarOpen ? 'hidden 2xl:flex' : 'hidden xl:flex'} px-3 py-1.5 rounded-full text-xs font-semibold items-center whitespace-nowrap transition-all cursor-pointer ${
                  activeMenu === 'VisaoClienteMG' || activeMenu === 'VisaoClienteSP' || activeMenu === 'VisaoCliente'
                    ? 'bg-[#0066cc] text-white shadow-md' 
                    : isDarkMode 
                      ? 'text-gray-300 hover:text-white hover:bg-gray-800' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
                title="Visualizar Portal do Cliente"
              >
                <Users size={14} className="mr-1.5 shrink-0" />
                <span>Portal Cliente</span>
                <span className={`ml-1.5 px-1.5 py-0.2 rounded text-[10px] font-black ${
                  activeMenu === 'VisaoClienteMG' || activeMenu === 'VisaoClienteSP' || activeMenu === 'VisaoCliente'
                    ? 'bg-white/20 text-white'
                    : activeUnit === 'MG' ? 'bg-red-500/20 text-red-600 dark:text-red-400' : 'bg-amber-400/20 text-amber-700 dark:text-amber-400'
                }`}>
                  {activeUnit}
                </span>
              </button>
            </nav>
          </div>

          {/* Right Side */}
          <div className={`flex items-center space-x-2 text-sm shrink-0 ml-2 ${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`}>
            
            {/* Seletor de Unidade SP / MG / TODAS */}
            <div className={`flex items-center p-0.5 sm:p-1 rounded-xl border shadow-inner ${
              isDarkMode ? 'bg-slate-900 border-slate-700' : 'bg-slate-100 border-slate-200'
            }`}>
              <button
                type="button"
                onClick={() => {
                  setActiveUnit('SP');
                  if (activeMenu === 'VisaoClienteMG') setActiveMenu('VisaoClienteSP');
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeUnit === 'SP'
                    ? 'bg-[#0066cc] text-white shadow-sm'
                    : isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Visualizar Unidade São Paulo (SP)"
              >
                <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                <span>SP</span>
                <span className="hidden 2xl:inline font-bold text-[11px] opacity-90">(São Paulo)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveUnit('MG');
                  if (activeMenu === 'VisaoClienteSP' || activeMenu === 'VisaoCliente') setActiveMenu('VisaoClienteMG');
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeUnit === 'MG'
                    ? 'bg-red-600 text-white shadow-sm'
                    : isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Visualizar Unidade Minas Gerais (MG)"
              >
                <span className="w-2 h-2 rounded-full bg-red-400"></span>
                <span>MG</span>
                <span className="hidden 2xl:inline font-bold text-[11px] opacity-90">(Minas Gerais)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveUnit('TODAS')}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeUnit === 'TODAS'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Visualizar Todas as Unidades (SP + MG)"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <span>TODAS</span>
              </button>
            </div>

            <div className="flex items-center">
              <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-[#0066cc] text-white flex items-center justify-center font-bold text-xs sm:mr-2">
                MS
              </div>
              <span className={`hidden lg:inline font-medium ${isDarkMode ? 'text-gray-200' : 'text-gray-700'}`}>Gestor</span>
            </div>

            <button 
              onClick={() => {
                const html = document.documentElement;
                if (html.classList.contains('dark')) {
                  html.classList.remove('dark');
                  setIsDarkMode(false);
                } else {
                  html.classList.add('dark');
                  setIsDarkMode(true);
                }
              }}
              className={`p-2 border rounded-lg transition-colors ${isDarkMode ? 'bg-gray-800 hover:bg-gray-700 border-gray-700 text-gray-300' : 'bg-gray-50 hover:bg-gray-100 border-gray-200 text-gray-500'}`}
              title="Alternar Modo Noturno"
            >
              {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className={`text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${isDarkMode ? 'text-gray-200 hover:text-red-400 hover:bg-red-500/10' : 'text-gray-700 hover:text-red-600 hover:bg-red-50'}`}
            >
              Sair
            </button>
          </div>
        </header>

        {/* Workspace */}
        <main className={`flex-1 min-h-0 relative invert-target ${
          activeMenu === 'VisaoInspetor'
            ? 'overflow-hidden p-0'
            : activeMenu === 'VisaoClienteMG' || activeMenu === 'VisaoClienteSP' || activeMenu === 'VisaoCliente'
            ? 'overflow-auto p-0'
            : 'overflow-auto p-3 sm:p-6 pb-24 md:pb-6'
        }`}>

          {/* Content based on active menu */}
          {activeMenu === 'Painel Operacional' && (
            <CalendarView onNavigate={selectMenu} />
          )}

          {activeMenu === 'CalendarioOperacao' && (
            <OperationCalendarView />
          )}

          {activeMenu === 'Ordens' && (
            <ServiceOrdersView />
          )}

          {activeMenu === 'Ordem de Servico' && (
            <ServiceOrdersView />
          )}

          {activeMenu === 'Clientes' && (
            <ClientManager />
          )}
          
          {activeMenu === 'Relatorios' && (
            <ReportsView />
          )}

          {activeMenu === 'Boletim' && (
            <BoletimView />
          )}

          {activeMenu === 'Indicadores' && (
            <DashboardView onNavigate={selectMenu} />
          )}

          {activeMenu === 'Formularios' && (
            <FormulariosView />
          )}

          {activeMenu === 'VisaoInspetor' && (
            <InspectorMobileApp onLogout={() => selectMenu('Indicadores')} disableOnboarding />
          )}

          {activeMenu === 'VisaoCliente' && (
            activeUnit === 'MG'
              ? <ClientPortalMG onLogout={() => selectMenu('Indicadores')} isImpersonating />
              : <ClientImpersonationView onBack={() => selectMenu('Indicadores')} />
          )}

          {activeMenu === 'VisaoClienteSP' && (
            <ClientImpersonationView onBack={() => selectMenu('Indicadores')} />
          )}

          {activeMenu === 'VisaoClienteMG' && (
            <ClientPortalMG onLogout={() => selectMenu('Indicadores')} isImpersonating />
          )}

          {activeMenu === 'Usuarios' && (
            <UserManager />
          )}

          {activeMenu === 'Inspetores' && (
            <InspectorManager />
          )}

        </main>

        {/* Barra Inferior Mobile Nativa (oculta durante pré-visualização do App do Inspetor para não cobrir as 6 abas de campo) */}
        {activeMenu !== 'VisaoInspetor' && (
          <nav className={`md:hidden fixed bottom-0 inset-x-0 z-30 border-t flex items-center justify-around py-2 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] ${
            isDarkMode ? 'bg-[#0f172a] border-gray-800 text-gray-400' : 'bg-white border-gray-200 text-gray-500'
          }`}>
          <button
            onClick={() => selectMenu('Indicadores')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors ${
              activeMenu === 'Indicadores' ? 'text-blue-600 font-bold' : ''
            }`}
          >
            <Home size={19} />
            <span className="text-[10px] mt-0.5">Início</span>
          </button>

          <button
            onClick={() => selectMenu('Formularios')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors ${
              activeMenu === 'Formularios' ? 'text-blue-600 font-bold' : ''
            }`}
          >
            <FilePlus size={19} />
            <span className="text-[10px] mt-0.5">Formulários</span>
          </button>

          <button
            onClick={() => selectMenu('VisaoInspetor')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors ${
              activeMenu === 'VisaoInspetor' ? 'text-blue-600 font-bold' : ''
            }`}
          >
            <div className="w-9 h-9 -mt-4 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-md">
              <Smartphone size={18} />
            </div>
            <span className="text-[10px] mt-0.5 font-semibold">App Campo</span>
          </button>

          <button
            onClick={() => selectMenu('Ordens')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors ${
              activeMenu === 'Ordens' || activeMenu === 'Ordem de Servico' ? 'text-blue-600 font-bold' : ''
            }`}
          >
            <FileText size={19} />
            <span className="text-[10px] mt-0.5">Ordens</span>
          </button>

          <button
            onClick={() => setIsSidebarOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors"
          >
            <Menu size={19} />
            <span className="text-[10px] mt-0.5">Mais</span>
          </button>
        </nav>
        )}

      </div>
    </div>
  );
};

export default AdminView;

