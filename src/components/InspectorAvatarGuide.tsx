import React from 'react';
import {
  MapPin,
  Folder,
  Edit3,
  Download,
  DollarSign,
  CheckCircle,
  ChevronRight,
  ChevronLeft,
  Shield,
  Truck,
  Coffee,
  Home,
  Eye,
  Wifi,
} from 'react-feather';
import logoUrl from '../assets/logo.jpg';

export type InspectorAvatarGender = 'masculino' | 'feminino';

interface StepBadgeInfo {
  tag: string;
  title: string;
  speech: string;
  accentBg: string;
  accentBorder: string;
}

const STEP_SPEECHES: Record<number, { male: StepBadgeInfo; female: StepBadgeInfo }> = {
  0: {
    male: {
      tag: 'Boas-vindas ao APK',
      title: 'Visão Geral do App',
      speech: 'Olá! Sou seu guia técnico da D&A Inspeções. Vou te mostrar em 1 minuto como usar cada tela do aplicativo em campo!',
      accentBg: 'bg-blue-50',
      accentBorder: 'border-blue-200',
    },
    female: {
      tag: 'Boas-vindas ao APK',
      title: 'Visão Geral do App',
      speech: 'Olá! Sou sua guia técnica da D&A Inspeções. Vou te mostrar em 1 minuto como usar cada função do aplicativo com facilidade!',
      accentBg: 'bg-blue-50',
      accentBorder: 'border-blue-200',
    },
  },
  1: {
    male: {
      tag: '1ª Aba • Inspeções',
      title: 'Rota, GPS e Ordens de Serviço',
      speech: 'Aqui ficam suas demandas do dia. Ao chegar no cliente, toque em "Iniciar Inspeção (GPS)" ou abra "+ Nova O.S. em Campo" na hora!',
      accentBg: 'bg-sky-50',
      accentBorder: 'border-sky-200',
    },
    female: {
      tag: '1ª Aba • Inspeções',
      title: 'Rota, GPS e Ordens de Serviço',
      speech: 'Aqui ficam todas as suas visitas agendadas. Chegou no cliente? Toque em "Iniciar Inspeção (GPS)" ou crie "+ Nova O.S. em Campo"!',
      accentBg: 'bg-sky-50',
      accentBorder: 'border-sky-200',
    },
  },
  2: {
    male: {
      tag: '2ª Aba • Formulários',
      title: 'Checklists Técnicos Dinâmicos',
      speech: 'Todo formulário criado pelo Gestor aparece aqui online! Escolha a pasta, responda os itens, anexe fotos e finalize com sua assinatura.',
      accentBg: 'bg-indigo-50',
      accentBorder: 'border-indigo-200',
    },
    female: {
      tag: '2ª Aba • Formulários',
      title: 'Checklists Técnicos Dinâmicos',
      speech: 'Os formulários publicados pelo Gestor chegam aqui automaticamente! Preencha os campos, tire fotos e assine digitalmente no final.',
      accentBg: 'bg-indigo-50',
      accentBorder: 'border-indigo-200',
    },
  },
  3: {
    male: {
      tag: 'Assinatura & Revisão',
      title: 'Assinatura Fixa & Editar Pendentes',
      speech: 'Cadastre sua assinatura no topo para ela sair direto nos laudos! E antes de sincronizar, você pode reabrir, editar ou apagar qualquer formulário.',
      accentBg: 'bg-blue-50',
      accentBorder: 'border-blue-200',
    },
    female: {
      tag: 'Assinatura & Revisão',
      title: 'Assinatura Fixa & Editar Pendentes',
      speech: 'Cadastre sua assinatura padrão uma única vez para os PDFs! Antes de sincronizar você ainda pode reabrir, editar ou apagar envios pendentes.',
      accentBg: 'bg-blue-50',
      accentBorder: 'border-blue-200',
    },
  },
  4: {
    male: {
      tag: '3ª Aba • Preenchidos',
      title: 'Relatórios, Edição e PDF',
      speech: 'Tudo fica salvo aqui. Antes de sincronizar você pode reabrir ou apagar; depois de sincronizado o laudo fica bloqueado e protegido.',
      accentBg: 'bg-emerald-50',
      accentBorder: 'border-emerald-200',
    },
    female: {
      tag: '3ª Aba • Preenchidos',
      title: 'Relatórios, Edição e PDF',
      speech: 'Seus envios ficam organizados aqui! Enquanto estiver "Na fila" você edita ou apaga; após sincronizar fica travado e pronto em PDF.',
      accentBg: 'bg-emerald-50',
      accentBorder: 'border-emerald-200',
    },
  },
  5: {
    male: {
      tag: '5ª Aba • Gastos, Offline & Sincronizar',
      title: 'Despesas, Offline e Botão Sincronizar',
      speech: 'Para não pesar o sistema em campo, tudo fica salvo no aparelho. O contador no topo mostra quantos faltam: ao concluir, toque em "Sincronizar"!',
      accentBg: 'bg-amber-50',
      accentBorder: 'border-amber-200',
    },
    female: {
      tag: '5ª Aba • Gastos, Offline & Sincronizar',
      title: 'Despesas, Offline e Botão Sincronizar',
      speech: 'Sem internet em campo ou concluindo suas O.S.? O painel mostra quantos itens faltam e tudo fica salvo — basta tocar em "Sincronizar" para subir!',
      accentBg: 'bg-amber-50',
      accentBorder: 'border-amber-200',
    },
  },
};

const InspectorIllustration: React.FC<{ gender: InspectorAvatarGender; step: number }> = ({
  gender,
  step,
}) => {
  const isFemale = gender === 'feminino';

  // Prop visual muda suavemente conforme a etapa para deixar o guia dinâmico
  const propBadge =
    step === 0
      ? 'D&A'
      : step === 1
      ? 'GPS'
      : step === 2
      ? 'FORM'
      : step === 3
      ? 'FOTO'
      : step === 4
      ? 'PDF'
      : 'R$';

  return (
    <div key={step} className="relative w-28 h-28 shrink-0 flex items-center justify-center">
      <style>{`
        @keyframes daAvatarFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2.5px); }
        }
        @keyframes daAvatarNod {
          0%, 100% { transform: rotate(-2deg) translateY(0px); }
          25% { transform: rotate(2.5deg) translateY(-1px); }
          50% { transform: rotate(-1.2deg) translateY(0.5px); }
          75% { transform: rotate(2deg) translateY(-1px); }
        }
        @keyframes daAvatarBlink {
          0%, 44%, 48%, 92%, 96%, 100% { transform: scaleY(1); }
          46%, 94% { transform: scaleY(0.08); }
        }
        @keyframes daAvatarTalk {
          0%, 100% { transform: scaleY(0.85) scaleX(1); }
          50% { transform: scaleY(1.45) scaleX(0.92); }
        }
        @keyframes daAvatarWave {
          0%, 100% { transform: rotate(-14deg); }
          50% { transform: rotate(18deg); }
        }
        @keyframes daAvatarGesture {
          0%, 100% { transform: rotate(-4deg) translateY(0px); }
          50% { transform: rotate(7deg) translateY(-2px); }
        }
        @keyframes daAvatarBadgeFloat {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-3px) scale(1.04); }
        }
        @keyframes daAvatarPopIn {
          0% { transform: scale(0.92); opacity: 0.7; }
          60% { transform: scale(1.03); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .da-avatar-pop {
          animation: daAvatarPopIn 0.35s ease-out;
        }
        .da-avatar-float {
          animation: daAvatarFloat 2.8s ease-in-out infinite;
        }
        .da-avatar-head {
          transform-origin: 70px 85px;
          animation: daAvatarNod 3.8s ease-in-out infinite;
        }
        .da-avatar-eyes {
          transform-origin: 70px 63px;
          animation: daAvatarBlink 4.2s ease-in-out infinite;
        }
        .da-avatar-mouth {
          transform-origin: 70px 75px;
          animation: daAvatarTalk 0.42s ease-in-out 7;
        }
        .da-avatar-arm-wave {
          transform-origin: 36px 104px;
          animation: daAvatarWave 0.65s ease-in-out infinite;
        }
        .da-avatar-arm-gesture {
          transform-origin: 36px 104px;
          animation: daAvatarGesture 1.8s ease-in-out infinite;
        }
        .da-avatar-badge {
          transform-origin: 105px 107px;
          animation: daAvatarBadgeFloat 2.2s ease-in-out infinite;
        }
      `}</style>
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#0c2d5e]/20 via-[#0066cc]/20 to-emerald-400/20 animate-pulse" />
      <svg
        viewBox="0 0 140 140"
        className="w-28 h-28 drop-shadow-md relative z-10 da-avatar-pop"
        aria-label={isFemale ? 'Avatar Inspetora D&A Animada' : 'Avatar Inspetor D&A Animado'}
      >
        <defs>
          <linearGradient id="jacketGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0b2b59" />
            <stop offset="100%" stopColor="#0066cc" />
          </linearGradient>
          <linearGradient id="helmetGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#dbeafe" />
          </linearGradient>
          <linearGradient id="bgRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#071d3d" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
          <clipPath id="avatarCircleClip">
            <circle cx="70" cy="70" r="62" />
          </clipPath>
        </defs>

        {/* Fundo circular corporativo */}
        <circle cx="70" cy="70" r="64" fill="url(#bgRing)" stroke="#93c5fd" strokeWidth="3" />
        <circle cx="70" cy="70" r="59" fill="#eff6ff" opacity="0.12" />

        <g clipPath="url(#avatarCircleClip)">
          {/* Tronco animado com respiração suave */}
          <g className="da-avatar-float">
            {/* Cabelo longo traseiro para avatar feminino */}
            {isFemale && (
              <path
                d="M41 56 C38 74, 38 92, 44 102 L96 102 C102 92, 102 74, 99 56 Z"
                fill="#3b2314"
              />
            )}

            {/* Corpo / Uniforme D&A */}
            <path
              d="M28 134 C30 102, 46 95, 70 95 C94 95, 110 102, 112 134 Z"
              fill="url(#jacketGrad)"
            />
            {/* Faixas refletivas de inspetor no uniforme */}
            <rect x="44" y="102" width="7" height="28" rx="2" fill="#38bdf8" opacity="0.85" />
            <rect x="89" y="102" width="7" height="28" rx="2" fill="#38bdf8" opacity="0.85" />
            {/* Camisa polo interna */}
            <path d="M58 95 L70 108 L82 95 Z" fill="#ffffff" />

            {/* Braço esquerdo articulado acenando/gesticulando */}
            <g className={step === 0 ? 'da-avatar-arm-wave' : 'da-avatar-arm-gesture'}>
              <path
                d="M36 105 C27 97, 22 88, 22 79"
                stroke="#0066cc"
                strokeWidth="10"
                strokeLinecap="round"
                fill="none"
              />
              <circle cx="21" cy="77" r="6" fill="#f5cca8" stroke="#eab38c" strokeWidth="1" />
              {/* Dedinhos amigáveis no aceno */}
              <circle cx="17.5" cy="73.5" r="2" fill="#f5cca8" />
              <circle cx="21" cy="72" r="2" fill="#f5cca8" />
              <circle cx="24.5" cy="73.5" r="2" fill="#f5cca8" />
            </g>

            {/* Cabeça e capacete com inclinação expressiva */}
            <g className="da-avatar-head">
              {/* Pescoço */}
              <rect x="62" y="82" width="16" height="16" rx="6" fill="#f1c29b" />

              {/* Orelhas */}
              <circle cx="46" cy="65" r="5" fill="#eab38c" />
              <circle cx="94" cy="65" r="5" fill="#eab38c" />

              {/* Rosto */}
              <rect x="47" y="42" width="46" height="46" rx="21" fill="#f5cca8" />

              {/* Cabelo curto masculino ou franja feminina */}
              {isFemale ? (
                <>
                  <path
                    d="M46 53 C48 40, 62 36, 74 37 C86 38, 94 45, 94 55 C86 48, 72 47, 58 51 C52 53, 48 56, 46 53 Z"
                    fill="#3b2314"
                  />
                  {/* Brincos discretos */}
                  <circle cx="46" cy="70" r="2.2" fill="#fbbf24" />
                  <circle cx="94" cy="70" r="2.2" fill="#fbbf24" />
                </>
              ) : (
                <path
                  d="M47 54 C47 41, 58 36, 70 36 C82 36, 93 41, 93 54 C88 47, 79 45, 70 45 C61 45, 52 47, 47 54 Z"
                  fill="#1e293b"
                />
              )}

              {/* Sobrancelhas */}
              <path
                d="M55 57 Q59 54 63 57"
                stroke="#1e293b"
                strokeWidth={isFemale ? '2' : '2.6'}
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M77 57 Q81 54 85 57"
                stroke="#1e293b"
                strokeWidth={isFemale ? '2' : '2.6'}
                strokeLinecap="round"
                fill="none"
              />

              {/* Olhos expressivos com piscada periódica */}
              <g className="da-avatar-eyes">
                <circle cx="59" cy="63" r="3.2" fill="#0f172a" />
                <circle cx="81" cy="63" r="3.2" fill="#0f172a" />
                <circle cx="60" cy="61.8" r="1.1" fill="#ffffff" />
                <circle cx="82" cy="61.8" r="1.1" fill="#ffffff" />
                {isFemale && (
                  <>
                    <line x1="55" y1="61" x2="57" y2="62.5" stroke="#0f172a" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="85" y1="61" x2="83" y2="62.5" stroke="#0f172a" strokeWidth="1.4" strokeLinecap="round" />
                  </>
                )}
              </g>

              {/* Sorriso acolhedor com animação de fala na abertura de cada passo */}
              <path
                d="M61 74 Q70 81 79 74"
                stroke={isFemale ? '#be123c' : '#7c2d12'}
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
                className="da-avatar-mouth"
              />

              {/* Capacete de Inspeção D&A */}
              <path
                d="M42 46 C44 23, 96 23, 98 46 Z"
                fill="url(#helmetGrad)"
                stroke="#0066cc"
                strokeWidth="2"
              />
              <rect x="65" y="24" width="10" height="14" rx="4" fill="#0066cc" />
              <path
                d="M38 46 Q70 52 102 46 Q70 43 38 46 Z"
                fill="#2563eb"
              />
            </g>
          </g>
        </g>

        {/* Crachá / Tablet flutuante indicador do passo atual */}
        <g className="da-avatar-badge">
          <rect x="88" y="96" width="34" height="22" rx="6" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
          <text
            x="105"
            y="110"
            textAnchor="middle"
            fontSize="9"
            fontWeight="900"
            fill="#ffffff"
            fontFamily="sans-serif"
          >
            {propBadge}
          </text>
        </g>
      </svg>
    </div>
  );
};

interface InspectorAvatarGuideProps {
  isOpen: boolean;
  step: number;
  displayUserName: string;
  gender: InspectorAvatarGender;
  onChangeStep: (nextStep: number) => void;
  onFinish: (targetTab?: 'rota' | 'gastos' | 'formularios' | 'preenchidos' | 'sincronizacao') => void;
}

export const InspectorAvatarGuide: React.FC<InspectorAvatarGuideProps> = ({
  isOpen,
  step,
  displayUserName,
  gender,
  onChangeStep,
  onFinish,
}) => {
  if (!isOpen) return null;

  const speechEntry = STEP_SPEECHES[step] || STEP_SPEECHES[0];
  const activeSpeech = gender === 'feminino' ? speechEntry.female : speechEntry.male;
  const firstName = (displayUserName || '').trim().split(/\s+/)[0] || 'Inspetor(a)';

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5 animate-[fadeIn_0.2s_ease-out]">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-slate-100">
        {/* Cabeçalho com progresso */}
        <div className="bg-gradient-to-r from-[#071d3d] via-[#0b2b59] to-[#0066cc] text-white p-4 sm:p-5 shrink-0">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="bg-white p-1 rounded-xl shadow-sm">
                <img src={logoUrl} alt="D&A" className="w-7 h-7 object-contain" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-blue-200 block">
                  Guia Interativo • 1º Acesso APK
                </span>
                <h3 className="text-sm font-black leading-tight">
                  {gender === 'feminino' ? 'Tutorial da Inspetora D&A' : 'Tutorial do Inspetor D&A'}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onFinish()}
              className="text-[11px] font-bold bg-white/15 hover:bg-white/25 px-3 py-1 rounded-full text-white/95 transition-colors cursor-pointer"
            >
              Pular
            </button>
          </div>

          {/* Barra de progresso 6 passos */}
          <div className="grid grid-cols-6 gap-1.5 mt-1">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onChangeStep(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === step
                    ? 'bg-emerald-400 scale-y-125'
                    : idx < step
                    ? 'bg-blue-300'
                    : 'bg-white/25'
                }`}
                aria-label={`Ir para passo ${idx + 1}`}
              />
            ))}
          </div>

          <div className="flex justify-between items-center mt-2 text-[10px] text-blue-100 font-bold">
            <span>Passo {step + 1} de 6</span>
            <span>{activeSpeech.title}</span>
          </div>
        </div>

        {/* Avatar + Balão de Fala */}
        <div className="px-4 sm:px-5 pt-4 pb-3 bg-gradient-to-b from-slate-50 to-white border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3.5">
            <InspectorIllustration gender={gender} step={step} />
            <div className={`flex-1 rounded-2xl p-3 border ${activeSpeech.accentBg} ${activeSpeech.accentBorder} relative shadow-xs`}>
              <span className="inline-block text-[9px] font-black uppercase tracking-wider text-blue-700 bg-white px-2 py-0.5 rounded-full border border-blue-100 mb-1">
                {activeSpeech.tag}
              </span>
              <p className="text-xs font-semibold text-slate-800 leading-relaxed">
                {activeSpeech.speech}
              </p>
            </div>
          </div>
        </div>

        {/* Conteúdo Detalhado do Passo */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 custom-scrollbar">
          {step === 0 && (
            <div className="space-y-2.5 animate-[fadeIn_0.2s_ease-out]">
              <div className="p-3 rounded-2xl bg-[#0c1b30] text-white flex items-center justify-between">
                <div>
                  <p className="text-xs font-black">
                    {gender === 'feminino' ? `Bem-vinda, ${firstName}!` : `Bem-vindo, ${firstName}!`}
                  </p>
                  <p className="text-[11px] text-blue-200 mt-0.5">
                    Mapa e rotas funcionam online, suas inspeções salvam offline e sobem ao tocar em Sincronizar.
                  </p>
                </div>
                <Shield size={22} className="text-emerald-400 shrink-0 ml-2" />
              </div>

              <div className="grid grid-cols-1 gap-2">
                {[
                  { icon: <MapPin size={16} />, bg: 'bg-blue-100 text-blue-700', title: '1. Inspeções', desc: 'Suas O.S. agendadas, mapa GPS e "+ Nova O.S. em Campo".', target: 1 },
                  { icon: <Folder size={16} />, bg: 'bg-indigo-100 text-indigo-700', title: '2. Formulários', desc: 'Checklists criados pelo Gestor prontos para preencher.', target: 2 },
                  { icon: <Edit3 size={16} />, bg: 'bg-[#0066cc] text-white', title: 'Assinatura & Revisão', desc: 'Cadastre sua assinatura padrão e edite pendentes antes de subir.', target: 3 },
                  { icon: <Download size={16} />, bg: 'bg-emerald-100 text-emerald-700', title: '3. Preenchidos', desc: 'Reabra/apague antes de sincronizar e baixe o PDF oficial.', target: 4 },
                  { icon: <DollarSign size={16} />, bg: 'bg-amber-100 text-amber-700', title: '4. Gastos', desc: 'Despesas de viagem com foto do comprovante.', target: 5 },
                  { icon: <Wifi size={16} />, bg: 'bg-sky-100 text-sky-700', title: '5. Sincronização', desc: 'Aba exclusiva para acompanhar boletins, alimentação e modo offline.', target: 5 },
                ].map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => onChangeStep(item.target)}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200 transition-all text-left cursor-pointer"
                  >
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.bg}`}>
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-slate-800">{item.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.desc}</p>
                    </div>
                    <ChevronRight size={14} className="text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-2.5 animate-[fadeIn_0.2s_ease-out]">
              <div className="p-3 rounded-xl border border-slate-200 bg-white flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                <div className="text-xs">
                  <p className="font-extrabold text-slate-800">Iniciar Inspeção (GPS)</p>
                  <p className="text-slate-500 mt-0.5 leading-relaxed">
                    Ao chegar no cliente, toque em <strong>"Iniciar Inspeção (GPS)"</strong>. O painel da gestão acompanha na hora e calcula sua quilometragem.
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                <div className="text-xs">
                  <p className="font-extrabold text-slate-800">+ Nova O.S. em Campo</p>
                  <p className="text-slate-500 mt-0.5 leading-relaxed">
                    Recebeu uma demanda extra no local? Toque no botão azul no topo para abrir uma Ordem de Serviço avulsa com fotos e parecer técnico.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-2.5 text-xs animate-[fadeIn_0.2s_ease-out]">
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="font-extrabold text-slate-800">1. Escolha a Pasta / Categoria</p>
                <p className="text-slate-500 mt-0.5">Filtre por tipo de serviço no topo e toque no formulário publicado pelo Gestor.</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="font-extrabold text-slate-800">2. Preencha e Anexe Fotos</p>
                <p className="text-slate-500 mt-0.5">Campos com <strong>*</strong> são obrigatórios. Fotos tiradas no app recebem data/hora e coordenadas GPS.</p>
              </div>
              <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/50">
                <p className="font-extrabold text-indigo-950">3. Assinatura Digital Obrigatória</p>
                <p className="text-indigo-800/80 mt-0.5">Ao finalizar, assine com o dedo na tela e toque em enviar. O laudo vai direto para a Central e para o Portal do Cliente!</p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3 animate-[fadeIn_0.2s_ease-out]">
              <div className="p-4 rounded-2xl bg-[#0c1b30] text-white space-y-2">
                <div className="flex items-center justify-between text-[10px] text-emerald-400 font-bold uppercase">
                  <span>● Assinatura Padrão do Laudo</span>
                  <span>Reuso Automático</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  No <strong>1º acesso</strong> você cadastra sua assinatura uma única vez e ela já sai em todos os formulários e PDFs! Se precisar mudar depois, basta tocar no ícone de caneta no topo.
                </p>
              </div>
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-xs">
                <p className="font-extrabold text-amber-950">Reabrir, Editar ou Apagar Antes de Sincronizar</p>
                <p className="text-amber-900/80 mt-0.5 leading-relaxed">
                  Enquanto o envio estiver marcado como <strong>Na fila</strong>, você pode reabrir para corrigir respostas ou apagar. Após clicar em <strong>Sincronizar</strong>, o registro fica bloqueado por segurança.
                </p>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-2.5 text-xs animate-[fadeIn_0.2s_ease-out]">
              <div className="p-3 rounded-xl border border-slate-200 bg-white flex items-start gap-3">
                <Eye size={18} className="text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-slate-800">Conferir, Editar ou Apagar Pendentes</p>
                  <p className="text-slate-500 mt-0.5">Envios ainda na fila permitem <strong>Reabrir / Editar</strong> ou <strong>Apagar</strong>. Depois de sincronizados ficam protegidos contra alterações.</p>
                </div>
              </div>
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 flex items-start gap-3">
                <Download size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-slate-800">Baixar PDF Oficial no Celular</p>
                  <p className="text-slate-600 mt-0.5">
                    Toque em <strong>Baixar PDF</strong> para salvar o laudo técnico com cabeçalho D&A, tabela, fotos e sua assinatura cadastrada diretamente em <em>Downloads</em> do Android.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-2.5 animate-[fadeIn_0.2s_ease-out]">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <Truck size={17} className="mx-auto text-amber-600 mb-1" />
                  <p className="text-[11px] font-extrabold text-amber-900">Combustível</p>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <Coffee size={17} className="mx-auto text-emerald-600 mb-1" />
                  <p className="text-[11px] font-extrabold text-emerald-900">Alimentação</p>
                </div>
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                  <Home size={17} className="mx-auto text-indigo-600 mb-1" />
                  <p className="text-[11px] font-extrabold text-indigo-900">Hotel</p>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/70 flex items-start gap-3 text-xs">
                <Wifi size={18} className="text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-slate-900">Aba Sincronização & Modo Offline</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    • <strong>Sem internet (Offline):</strong> suas O.S., formulários e gastos ficam guardados no aparelho sem travar.<br />
                    • <strong>Aba Sincronização (em baixo):</strong> mostra quantos itens faltam enviar e exibe cada etapa em tempo real (ex.: <em>Sincronizando boletins</em>, <em>Sincronizando alimentação</em>).<br />
                    • <strong>Envio leve:</strong> conclua tudo em campo e toque em <strong>Sincronizar Agora</strong> quando estiver com sinal!
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé do Guia */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => onChangeStep(step - 1)}
              className="px-4 py-2.5 rounded-xl text-xs font-extrabold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft size={14} />
              <span>Anterior</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onFinish()}
              className="px-3 py-2 text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              Fechar guia
            </button>
          )}

          {step < 5 ? (
            <button
              type="button"
              onClick={() => onChangeStep(step + 1)}
              className="px-6 py-2.5 rounded-xl text-xs font-extrabold text-white bg-[#0066cc] hover:bg-blue-700 shadow-md shadow-blue-200 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span>Próximo</span>
              <ChevronRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onFinish('rota')}
              className="flex-1 py-3 px-4 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle size={16} />
              <span>Concluir e Começar!</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
