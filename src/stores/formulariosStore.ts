import { supabase } from '../supabaseClient';
import { idbGet, idbSet, idbRemove } from '../utils/idbStorage';
import { hashUserPassword } from '../utils/passwordHash';

// ============================================================
// Multi-Unidades Operacionais: SP (São Paulo) & MG (Minas Gerais)
// ============================================================
export type OperationalUnit = 'SP' | 'MG' | 'TODAS';
export const UNIT_CHANGE_EVENT = 'da_unit_changed';
const ACTIVE_UNIT_KEY = 'da_active_operational_unit';

let currentOperationalUnit: OperationalUnit = 'SP';

export function getActiveUnit(): OperationalUnit {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(ACTIVE_UNIT_KEY) as OperationalUnit | null;
    if (saved === 'SP' || saved === 'MG' || saved === 'TODAS') {
      currentOperationalUnit = saved;
      return saved;
    }
  }
  return currentOperationalUnit;
}

export function setActiveUnit(unit: OperationalUnit): void {
  currentOperationalUnit = unit;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ACTIVE_UNIT_KEY, unit);
    } catch {}
    window.dispatchEvent(new CustomEvent(UNIT_CHANGE_EVENT, { detail: unit }));
    window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
    window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
    window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
    window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
    window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
    window.dispatchEvent(new Event(FORMS_CHANGE_EVENT));
  }
}

export function matchesUnit(itemUnit?: OperationalUnit | string, targetUnit?: OperationalUnit | 'ALL'): boolean {
  const active = targetUnit || getActiveUnit();
  if (active === 'TODAS' || active === 'ALL') return true;
  // Todo e qualquer registro existente sem unidade explícita pertence tacitamente a São Paulo (SP)
  const effective = (itemUnit as OperationalUnit) || 'SP';
  if (effective === 'TODAS') return true;
  return effective === active;
}

// ============================================================
// Formulários & Operação Store — fonte única de verdade em Produção
// ============================================================
export type FieldType =
  | 'text'
  | 'textarea'
  | 'radio'
  | 'checkbox'
  | 'select'
  | 'photo'
  | 'video'
  | 'file'
  | 'date'
  | 'number';

export interface FieldOption {
  id: string;
  label: string;
}

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  required: boolean;
  options: FieldOption[];
  placeholder?: string;
  description?: string;
  stampGpsTimestamp?: boolean;
}

export interface InspectionForm {
  id: string;
  name: string;
  description: string;
  category: string;
  createdAt: string;
  fields: FormField[];
  status: 'draft' | 'published';
  color: string;
  unit?: OperationalUnit;
}

export const FORMS_CHANGE_EVENT = 'da_forms_changed';
const STORAGE_KEY = 'da_inspecoes_forms_prod_v1';

// Limpeza automática de dados antigos de teste/homologação ao iniciar produção
const PROD_CLEANUP_KEY = 'da_inspecoes_prod_cleanup_done_v1';
if (typeof window !== 'undefined') {
  try {
    if (!localStorage.getItem(PROD_CLEANUP_KEY)) {
      const legacyKeys = [
        'da_inspecoes_form_responses_v1',
        'da_inspecoes_expenses_v1',
        'da_inspecoes_users_v1',
        'da_inspecoes_users_v2',
        'da_user_pwd_changed_v1',
      ];
      legacyKeys.forEach(k => localStorage.removeItem(k));
      localStorage.setItem(PROD_CLEANUP_KEY, 'true');
    }
  } catch { /* ignore */ }
}

// -------- Modelos de Formulários Padrão da Operação --------
function getDefaultForms(): InspectionForm[] {
  return [
    {
      id: 'f1',
      name: 'Diligenciamento Q (Fabricação e Solda)',
      description: 'Acompanhamento de processos fabris, controle de ordens de venda e rastreabilidade de materiais.',
      category: 'Qualidade & Fabricação',
      createdAt: new Date().toISOString(),
      status: 'published',
      color: 'blue',
      fields: [
        { id: 'f1_1', type: 'text', label: 'Nº do Pedido / OV', required: true, options: [], placeholder: 'Ex: OV-2026-001' },
        { id: 'f1_2', type: 'number', label: 'Quantidade Inspecionada', required: true, options: [], placeholder: 'Ex: 100' },
        { id: 'f1_3', type: 'text', label: 'Nº do Desenho / Revisão', required: false, options: [], placeholder: 'Ex: A754615 rev.0' },
        { id: 'f1_4', type: 'text', label: 'Código da Peça', required: false, options: [], placeholder: 'Ex: 705275' },
        {
          id: 'f1_5', type: 'radio', label: 'Inspeção Visual de Solda', required: true,
          options: [
            { id: 'o1', label: 'Conforme' },
            { id: 'o2', label: 'Não Conforme' },
            { id: 'o3', label: 'N/A' },
          ], placeholder: '',
        },
        {
          id: 'f1_6', type: 'radio', label: 'Relato Final de Conformidade', required: true,
          options: [
            { id: 'o1', label: 'Aprovado' },
            { id: 'o2', label: 'Reprovado' },
            { id: 'o3', label: 'Aprovado com Ressalvas' },
          ], placeholder: '',
        },
        { id: 'f1_7', type: 'photo', label: 'Fotos de Evidência', required: false, options: [], placeholder: '' },
        { id: 'f1_8', type: 'textarea', label: 'Observações Gerais', required: false, options: [], placeholder: 'Descreva qualquer observação relevante...' },
      ],
    },
    {
      id: 'f2',
      name: 'Inspeção de Estrutura Metálica (NR-12)',
      description: 'Avaliação de integridade estrutural conforme norma NR-12.',
      category: 'Segurança & Estruturas',
      createdAt: new Date().toISOString(),
      status: 'published',
      color: 'emerald',
      fields: [
        { id: 'f2_1', type: 'text', label: 'Identificação do Equipamento', required: true, options: [], placeholder: 'Ex: Prensa Hidráulica PH-001' },
        { id: 'f2_2', type: 'date', label: 'Data da Inspeção', required: true, options: [], placeholder: '' },
        {
          id: 'f2_3', type: 'radio', label: 'Proteções Mecânicas Móveis', required: true,
          options: [
            { id: 'o1', label: 'Conforme' },
            { id: 'o2', label: 'Não Conforme' },
            { id: 'o3', label: 'N/A' },
          ], placeholder: '',
        },
        {
          id: 'f2_4', type: 'radio', label: 'Intertravamento de Segurança', required: true,
          options: [
            { id: 'o1', label: 'Conforme' },
            { id: 'o2', label: 'Não Conforme' },
            { id: 'o3', label: 'N/A' },
          ], placeholder: '',
        },
        {
          id: 'f2_5', type: 'checkbox', label: 'Itens Verificados', required: false,
          options: [
            { id: 'o1', label: 'Parafusos e fixações' },
            { id: 'o2', label: 'Corrosão / Pintura' },
            { id: 'o3', label: 'Sinalização de Risco' },
            { id: 'o4', label: 'Alinhamento de Pilares' },
          ], placeholder: '',
        },
        { id: 'f2_6', type: 'photo', label: 'Fotos do Equipamento', required: true, options: [], placeholder: '' },
        { id: 'f2_7', type: 'file', label: 'Anexar Certificado / Laudo', required: false, options: [], placeholder: '' },
      ],
    },
    {
      id: 'f3',
      name: 'Relatório Fotográfico de Campo',
      description: 'Coleta de evidências fotográficas com timestamp.',
      category: 'Evidências & Registro',
      createdAt: new Date().toISOString(),
      status: 'published',
      color: 'amber',
      fields: [
        { id: 'f3_1', type: 'text', label: 'Local da Inspeção', required: true, options: [], placeholder: 'Ex: Unidade Industrial - Setor 1' },
        { id: 'f3_2', type: 'photo', label: 'Foto Geral do Equipamento', required: true, options: [], placeholder: '' },
        { id: 'f3_3', type: 'photo', label: 'Foto de Plaqueta de Identificação', required: true, options: [], placeholder: '' },
        { id: 'f3_4', type: 'video', label: 'Vídeo de Funcionamento (opcional)', required: false, options: [], placeholder: '' },
        { id: 'f3_5', type: 'textarea', label: 'Descrição das Evidências', required: true, options: [], placeholder: 'Descreva detalhadamente...' },
        {
          id: 'f3_6', type: 'radio', label: 'Recomendação', required: true,
          options: [
            { id: 'o1', label: 'Ação Imediata Necessária' },
            { id: 'o2', label: 'Manutenção Preventiva' },
            { id: 'o3', label: 'Sem Pendências' },
          ], placeholder: '',
        },
      ],
    },
    {
      id: 'f4',
      name: 'Inspeção de Modelos',
      description: 'Checklist completo de inspeção de modelos, caixas de macho, RFID, reparos e registro fotográfico.',
      category: 'Modelos & Fundição',
      createdAt: new Date().toISOString(),
      status: 'published',
      color: 'violet',
      unit: 'TODAS',
      fields: [
        { id: 'f4_1', type: 'text', label: 'CÓDIGO DO MODELO', required: true, options: [], placeholder: 'Informe o código do modelo' },
        {
          id: 'f4_2', type: 'radio', label: 'QUAL LINHA DE MODELO?', required: true,
          options: [
            { id: 'o1', label: 'WARMAN' },
            { id: 'o2', label: 'HERO' },
            { id: 'o3', label: 'CAVEX' },
            { id: 'o4', label: 'HAZLETON' },
            { id: 'o5', label: 'VULCO' },
          ], placeholder: '',
        },
        {
          id: 'f4_3', type: 'checkbox', label: 'TIPO DE INSPEÇÃO REALIZADA', required: true,
          options: [
            { id: 'o1', label: 'DIMENSIONAL' },
            { id: 'o2', label: 'VISUAL' },
            { id: 'o3', label: 'INSPEÇÃO COM TRI-DIMENSIONAL' },
            { id: 'o4', label: 'INSPEÇÃO COM SCANNER' },
          ], placeholder: '',
        },
        { id: 'f4_4', type: 'text', label: 'NÚMERO DO DESENHO', required: true, options: [], placeholder: 'Informe o número do desenho' },
        {
          id: 'f4_5', type: 'radio', label: 'SITUAÇÃO DO MODELO', required: true,
          options: [
            { id: 'o1', label: 'LIBERADO' },
            { id: 'o2', label: 'BLOQUEADO' },
          ], placeholder: '',
        },
        {
          id: 'f4_6', type: 'radio', label: 'MODELO NECESSITA DE REPARO?', required: true,
          options: [
            { id: 'o1', label: 'SIM' },
            { id: 'o2', label: 'NÃO' },
          ], placeholder: '',
        },
        {
          id: 'f4_7',
          type: 'number',
          label: 'QUANTIDADE DE PARTES (MODELO+CAIXA DE MACHO)',
          description: 'Colocar o número total de partes que inclui: modelo e suas caixas de macho se houver.',
          required: true,
          options: [],
          placeholder: 'Ex: 3',
        },
        { id: 'f4_8', type: 'number', label: 'NÚMERO DE CAIXA DE MACHO', required: true, options: [], placeholder: '0' },
        { id: 'f4_9', type: 'text', label: 'RFID CAIXA DE MACHO', required: false, options: [], placeholder: 'Código RFID da caixa de macho' },
        { id: 'f4_10', type: 'text', label: 'RFID MODELO', required: false, options: [], placeholder: 'Código RFID do modelo' },
        { id: 'f4_11', type: 'text', label: 'LOCALIZAÇÃO', required: false, options: [], placeholder: 'Ex: Galpão / Setor / Prateleira' },
        {
          id: 'f4_12', type: 'radio', label: 'TIPO DE MATERIAL', required: true,
          options: [
            { id: 'o1', label: 'AÇO (CARBONO E INOX)' },
            { id: 'o2', label: 'FERRO FUNDIDO' },
          ], placeholder: '',
        },
        {
          id: 'f4_13', type: 'radio', label: 'FALTAM PARTES?', required: true,
          options: [
            { id: 'o1', label: 'SIM' },
            { id: 'o2', label: 'NÃO' },
          ], placeholder: '',
        },
        { id: 'f4_14', type: 'text', label: 'QUAIS PARTES FALTAM?', required: false, options: [], placeholder: 'Descreva as partes faltantes, se houver' },
        { id: 'f4_15', type: 'photo', label: 'FOTOS', required: true, options: [], placeholder: '', stampGpsTimestamp: true },
      ],
    },
  ];
}

const BUILTIN_F4_SEEDED_KEY = 'da_builtin_form_f4_seeded_v1';

function ensureBuiltInForms(list: InspectionForm[]): InspectionForm[] {
  if (typeof window === 'undefined') return list;
  const hasF4 = list.some(
    f => f.id === 'f4' || f.name?.trim().toLowerCase() === 'inspeção de modelos'
  );
  if (hasF4) {
    try { localStorage.setItem(BUILTIN_F4_SEEDED_KEY, 'true'); } catch {}
    return list;
  }
  try {
    if (localStorage.getItem(BUILTIN_F4_SEEDED_KEY)) {
      return list;
    }
  } catch { /* ignore */ }
  const f4 = getDefaultForms().find(f => f.id === 'f4');
  if (!f4) return list;
  const next = [...list, f4];
  try {
    localStorage.setItem(BUILTIN_F4_SEEDED_KEY, 'true');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
  return next;
}

// -------- API pública de Formulários --------
export function getAllRawForms(): InspectionForm[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return ensureBuiltInForms(JSON.parse(stored) as InspectionForm[]);
    }
  } catch { /* ignore */ }
  const defaults = getDefaultForms();
  try {
    localStorage.setItem(BUILTIN_F4_SEEDED_KEY, 'true');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
  } catch { /* ignore */ }
  return defaults;
}

export function getForms(unitFilter?: OperationalUnit | 'ALL'): InspectionForm[] {
  const all = getAllRawForms();
  const active = unitFilter || getActiveUnit();
  if (active === 'TODAS' || unitFilter === 'ALL') return all;
  return all.filter(f => matchesUnit(f.unit, active));
}

let formsMutationLockUntil = 0;
let pushingFormsInFlight = 0;

export function saveForms(forms: InspectionForm[], deletedFormIds?: string[]): void {
  formsMutationLockUntil = Date.now() + 6000;
  const current = getActiveUnit();
  const all = getAllRawForms();
  const otherUnitsForms = current === 'TODAS'
    ? []
    : all.filter(f => !matchesUnit(f.unit, current));

  const stamped = forms.map(f => ({
    ...f,
    unit: f.unit || 'TODAS',
  }));

  const map = new Map<string, InspectionForm>();
  otherUnitsForms.forEach(f => map.set(f.id, f));
  stamped.forEach(f => map.set(f.id, f));
  if (deletedFormIds && deletedFormIds.length > 0) {
    deletedFormIds.forEach(id => map.delete(id));
  }
  const finalForms = Array.from(map.values());
  updateDeletedRegistry('forms', deletedFormIds, finalForms.map(f => f.id));

  idbSet(STORAGE_KEY, finalForms).catch(() => {});
  try {
    localStorage.setItem(BUILTIN_F4_SEEDED_KEY, 'true');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(finalForms));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(FORMS_CHANGE_EVENT));
  pushSyncToServer({ forms: finalForms, replaceForms: true, deletedFormIds });
}

// ============================================================
// Respostas / Laudos Enviados de Campo
// ============================================================
export interface FormResponse {
  id: string;
  formId: string;
  formName: string;
  category?: string;
  unit?: OperationalUnit;
  inspectorName: string;
  inspectorEmail?: string;
  inspectorSignature?: string;
  submittedAt: string;
  answers: Record<string, any>;
  fieldsSnapshot?: FormField[];
  attachments?: {
    fieldId: string;
    type: 'photo' | 'video' | 'file';
    name: string;
    url: string;
  }[];
}

export const RESPONSES_CHANGE_EVENT = 'da_form_responses_changed';
const RESPONSES_STORAGE_KEY = 'da_inspecoes_form_responses_prod_v1';
const SEEDED_DEFAULTS_KEY = 'da_inspecoes_seeded_defaults_v1';
const DELETED_IDS_KEY = 'da_inspecoes_deleted_ids_v1';

interface DeletedRegistry {
  forms: string[];
  responses: string[];
  expenses: string[];
  clients: string[];
  orders: string[];
  users: string[];
}

function getSeededFlags(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SEEDED_DEFAULTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function markSeeded(entity: string): void {
  if (typeof window === 'undefined') return;
  try {
    const flags = getSeededFlags();
    if (!flags[entity]) {
      flags[entity] = true;
      localStorage.setItem(SEEDED_DEFAULTS_KEY, JSON.stringify(flags));
    }
  } catch {
    // ignore
  }
}

function getDeletedRegistry(): DeletedRegistry {
  const empty: DeletedRegistry = { forms: [], responses: [], expenses: [], clients: [], orders: [], users: [] };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(DELETED_IDS_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    return {
      forms: Array.isArray(parsed.forms) ? parsed.forms.map(String) : [],
      responses: Array.isArray(parsed.responses) ? parsed.responses.map(String) : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses.map(String) : [],
      clients: Array.isArray(parsed.clients) ? parsed.clients.map(String) : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders.map(String) : [],
      users: Array.isArray(parsed.users) ? parsed.users.map(String) : [],
    };
  } catch {
    return empty;
  }
}

function updateDeletedRegistry(entity: keyof DeletedRegistry, addIds?: string[], removeIds?: string[]): void {
  if (typeof window === 'undefined') return;
  if ((!addIds || addIds.length === 0) && (!removeIds || removeIds.length === 0)) return;
  try {
    const reg = getDeletedRegistry();
    const set = new Set(reg[entity]);
    addIds?.forEach(id => set.add(String(id)));
    removeIds?.forEach(id => set.delete(String(id)));
    reg[entity] = Array.from(set).slice(-300);
    localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(reg));
  } catch {
    // ignore
  }
}

let memoryResponses: FormResponse[] | null = null;
let memoryExpenses: InspectorExpense[] | null = null;
let memoryClients: SystemClient[] | null = null;
let memoryOrders: ServiceOrder[] | null = null;
let memoryOsSequence: { year: number; seq: number } | null = null;

function getDefaultFormResponses(): FormResponse[] {
  return [
    {
      id: 'resp_laudo_2026_11_01',
      formId: 'form_1',
      formName: 'Inspeção NR-13 - Caldeiras e Vasos',
      category: 'Equipamentos Estáticos',
      unit: 'MG',
      inspectorName: 'Carlos Mendes',
      submittedAt: '2026-11-10T14:30:00.000Z',
      answers: {
        os_numero: 'OS-2026-9041',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Caldeira Aquotubular B-02',
        tag: 'CALD-02-B',
        local: 'Setor de Utilidades - Pátio Central',
        os_parecer: 'Aprovado',
        f1_1: 'CALD-02-B',
        f1_2: 'Caldeira Aquotubular B-02',
        f1_3: '100% Conforme',
        f1_4: 'Pressão de Trabalho 42 kgf/cm² - Espessura de chapa conforme memorial.',
        os_observacoes: 'Válvula de segurança calibrada e teste hidrostático sem anomalias.',
      },
    },
    {
      id: 'resp_laudo_2026_11_02',
      formId: 'form_2',
      formName: 'Inspeção de Pontes Rolantes e Içamentos',
      category: 'Equipamentos de Carga',
      unit: 'MG',
      inspectorName: 'Rodrigo Alves',
      submittedAt: '2026-11-08T09:15:00.000Z',
      answers: {
        os_numero: 'OS-2026-8812',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Ponte Rolante Principal PR-15',
        tag: 'PR-15-SET3',
        local: 'Galpão de Manutenção Pesada',
        os_parecer: 'Aprovado com Ressalvas',
        f1_1: 'PR-15-SET3',
        f1_2: 'Ponte Rolante Principal PR-15',
        f1_3: 'Conforme com apontamentos',
        f1_4: 'Cabo de aço principal em bom estado. Recomendada lubrificação da polia guia.',
        os_observacoes: 'Substituição preventiva das sapatas de freio recomendada no próximo ciclo.',
      },
    },
    {
      id: 'resp_laudo_2026_11_03',
      formId: 'form_1',
      formName: 'Ensaio Não Destrutivo - Ultrassom e Espessura',
      category: 'Integridade Mecânica',
      unit: 'MG',
      inspectorName: 'Carlos Mendes',
      submittedAt: '2026-11-04T16:00:00.000Z',
      answers: {
        os_numero: 'OS-2026-8730',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Vaso de Pressão VP-104',
        tag: 'VP-104-ALTA',
        local: 'Planta de Beneficiamento',
        os_parecer: 'Aprovado',
        f1_1: 'VP-104-ALTA',
        f1_2: 'Vaso de Pressão VP-104',
        f1_3: 'Conforme',
        f1_4: 'Medição por ultrassom indicou espessura média de 14.8mm, dentro do limite de projeto.',
        os_observacoes: 'Equipamento liberado para operação contínua sob pressão máxima de 18 bar.',
      },
    },
    {
      id: 'resp_laudo_2026_10_01',
      formId: 'form_2',
      formName: 'Inspeção Estrutural de Transportadores',
      category: 'Estruturas Dinâmicas',
      unit: 'MG',
      inspectorName: 'Fernando Torres',
      submittedAt: '2026-10-22T11:00:00.000Z',
      answers: {
        os_numero: 'OS-2026-7640',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Transportador de Correia TC-08',
        tag: 'TC-08-MIN',
        local: 'Frente de Lavra 2',
        os_parecer: 'Aprovado',
        f1_1: 'TC-08-MIN',
        f1_2: 'Transportador de Correia TC-08',
        f1_3: 'Conforme',
        f1_4: 'Alinhamento de roletes e tensão da correia verificados sem desvios.',
        os_observacoes: 'Limpeza de raspadores realizada com sucesso.',
      },
    },
    {
      id: 'resp_laudo_2026_10_02',
      formId: 'form_1',
      formName: 'Inspeção de Compressores e Sistemas Pneumáticos',
      category: 'Equipamentos Rotativos',
      unit: 'MG',
      inspectorName: 'Rodrigo Alves',
      submittedAt: '2026-10-14T10:30:00.000Z',
      answers: {
        os_numero: 'OS-2026-7422',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Compressor de Parafuso CP-01',
        tag: 'COMP-01-PAR',
        local: 'Casa de Compressores',
        os_parecer: 'Aprovado',
        f1_1: 'COMP-01-PAR',
        f1_2: 'Compressor de Parafuso CP-01',
        f1_3: 'Conforme',
        f1_4: 'Níveis de vibração e temperatura de mancais dentro dos padrões ISO 10816.',
        os_observacoes: 'Filtros de admissão e óleo substituídos.',
      },
    },
    {
      id: 'resp_laudo_2026_09_01',
      formId: 'form_1',
      formName: 'Inspeção Termográfica e Ultrassom',
      category: 'Tubulações e Dutos',
      unit: 'MG',
      inspectorName: 'Carlos Mendes',
      submittedAt: '2026-09-18T15:45:00.000Z',
      answers: {
        os_numero: 'OS-2026-6810',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Linha de Vapor Superaquecido LV-04',
        tag: 'LV-04-A',
        local: 'Interligação Bloco 1 ao Bloco 2',
        os_parecer: 'Aprovado',
        f1_1: 'LV-04-A',
        f1_2: 'Linha de Vapor Superaquecido LV-04',
        f1_3: 'Conforme',
        f1_4: 'Ausência de pontos quentes ou vazamentos na isolação térmica.',
        os_observacoes: 'Purgadores de vapor operando corretamente.',
      },
    },
    {
      id: 'resp_laudo_2025_12_01',
      formId: 'form_2',
      formName: 'Inspeção de Desgaste e Moinhos Industriais',
      category: 'Moagem e Fragmentação',
      unit: 'MG',
      inspectorName: 'Fernando Torres',
      submittedAt: '2025-12-15T13:20:00.000Z',
      answers: {
        os_numero: 'OS-2025-9920',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Moinho de Bolas MB-02',
        tag: 'MB-02-IND',
        local: 'Prédio de Moagem Primária',
        os_parecer: 'Aprovado com Ressalvas',
        f1_1: 'MB-02-IND',
        f1_2: 'Moinho de Bolas MB-02',
        f1_3: 'Conforme com apontamentos',
        f1_4: 'Espessura dos revestimentos internos com 65% de vida útil.',
        os_observacoes: 'Planejar reposição de corpos moedores no primeiro trimestre de 2026.',
      },
    },
    {
      id: 'resp_laudo_2025_12_02',
      formId: 'form_1',
      formName: 'Inspeção Estrutural de Silos e Tremonhas',
      category: 'Estruturas Metálicas',
      unit: 'MG',
      inspectorName: 'Carlos Mendes',
      submittedAt: '2025-12-05T08:45:00.000Z',
      answers: {
        os_numero: 'OS-2025-9780',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Silo de Armazenamento SL-01',
        tag: 'SILO-01-EXP',
        local: 'Pátio de Expedição',
        os_parecer: 'Aprovado',
        f1_1: 'SILO-01-EXP',
        f1_2: 'Silo de Armazenamento SL-01',
        f1_3: 'Conforme',
        f1_4: 'Soldas de união dos anéis cilíndricos e colunas de sustentação íntegras.',
        os_observacoes: 'Pintura externa em bom estado de conservação.',
      },
    },
    {
      id: 'resp_laudo_2025_11_01',
      formId: 'form_1',
      formName: 'Inspeção de Tanques de Armazenamento API 653',
      category: 'Equipamentos Estáticos',
      unit: 'MG',
      inspectorName: 'Rodrigo Alves',
      submittedAt: '2025-11-20T17:10:00.000Z',
      answers: {
        os_numero: 'OS-2025-9110',
        os_cliente: 'Vale S.A.',
        empresa: 'Vale S.A.',
        equipamento: 'Tanque de Armazenamento TQ-201',
        tag: 'TQ-201-RES',
        local: 'Parque de Tancagem Sul',
        os_parecer: 'Aprovado',
        f1_1: 'TQ-201-RES',
        f1_2: 'Tanque de Armazenamento TQ-201',
        f1_3: 'Conforme',
        f1_4: 'Medição de recalque de fundação e estanqueidade do fundo conforme API 653.',
        os_observacoes: 'Bacia de contenção íntegra e sem trincas.',
      },
    },
    // Laudos Técnicos - Polo São Paulo (SP)
    {
      id: 'resp_laudo_sp_2026_11_01',
      formId: 'form_1',
      formName: 'Inspeção NR-13 - Caldeiras e Vasos de Pressão',
      category: 'Equipamentos Estáticos',
      unit: 'SP',
      inspectorName: 'Matheus Stanley',
      submittedAt: '2026-11-15T16:30:00.000Z',
      answers: {
        os_numero: 'OS-2026-SP-204',
        os_cliente: 'CORACORTHE Indústria Mecânica',
        empresa: 'CORACORTHE Indústria Mecânica',
        equipamento: 'Vaso de Pressão Pulmão VP-01',
        tag: 'VP-01-CORA',
        local: 'Setor de Laminação - SP',
        os_parecer: 'Aprovado',
        f1_1: 'VP-01-CORA',
        f1_2: 'Vaso de Pressão Pulmão VP-01',
        f1_3: 'Conforme',
        f1_4: 'Espessura de chapa e teste hidrostático dentro dos limites da NR-13.',
        os_observacoes: 'Válvula de segurança calibrada com certificado válido até 11/2027.',
      },
    },
    {
      id: 'resp_laudo_sp_2026_10_01',
      formId: 'form_2',
      formName: 'Inspeção de Pontes Rolantes e Equipamentos de Carga',
      category: 'Equipamentos de Carga',
      unit: 'SP',
      inspectorName: 'Lucas Silveira',
      submittedAt: '2026-10-28T15:00:00.000Z',
      answers: {
        os_numero: 'OS-2026-SP-205',
        os_cliente: 'CORACORTHE Indústria Mecânica',
        empresa: 'CORACORTHE Indústria Mecânica',
        equipamento: 'Ponte Rolante de Carga 20T',
        tag: 'PR-20T-CORA',
        local: 'Galpão Principal - ABC/SP',
        os_parecer: 'Aprovado',
        f1_1: 'PR-20T-CORA',
        f1_2: 'Ponte Rolante de Carga 20T',
        f1_3: '100% Conforme',
        f1_4: 'Cabos de aço, freios de elevação e translação em perfeito estado.',
        os_observacoes: 'Equipamento apto para operação contínua com capacidade nominal de 20 toneladas.',
      },
    },
    {
      id: 'resp_laudo_sp_2026_09_01',
      formId: 'form_1',
      formName: 'Ensaio Não Destrutivo - Ultrassom e Partículas Magnéticas',
      category: 'Integridade Mecânica',
      unit: 'SP',
      inspectorName: 'Matheus Stanley',
      submittedAt: '2026-09-20T11:30:00.000Z',
      answers: {
        os_numero: 'OS-2026-SP-188',
        os_cliente: 'CSN - Companhia Siderúrgica Nacional',
        empresa: 'CSN - Companhia Siderúrgica Nacional',
        equipamento: 'Duto de Alta Pressão DP-04',
        tag: 'DP-04-CSN',
        local: 'Pátio Industrial - Polo SP',
        os_parecer: 'Aprovado',
        f1_1: 'DP-04-CSN',
        f1_2: 'Duto de Alta Pressão DP-04',
        f1_3: 'Conforme',
        f1_4: 'Juntas soldadas inspecionadas por partículas magnéticas sem trincas.',
        os_observacoes: 'Integridade mecânica comprovada sem descontinuidades.',
      },
    },
  ];
}

export function getAllRawFormResponses(): FormResponse[] {
  if (memoryResponses) return memoryResponses;
  const deleted = new Set(getDeletedRegistry().responses);
  try {
    const stored = localStorage.getItem(RESPONSES_STORAGE_KEY);
    if (stored) {
      const parsed = (JSON.parse(stored) as FormResponse[]).filter(
        r => r && r.id !== 'resp_default_001' && !deleted.has(String(r.id))
      );
      if (getSeededFlags().responses) {
        memoryResponses = parsed;
        return parsed;
      }
      const defaults = getDefaultFormResponses().filter(d => !deleted.has(String(d.id)));
      const map = new Map<string, FormResponse>();
      defaults.forEach(d => map.set(d.id, d));
      parsed.forEach(r => map.set(r.id, r));
      const merged = Array.from(map.values());
      markSeeded('responses');
      memoryResponses = merged;
      return merged;
    }
  } catch { /* ignore */ }
  const defaults = getDefaultFormResponses().filter(d => !deleted.has(String(d.id)));
  markSeeded('responses');
  try {
    localStorage.setItem(RESPONSES_STORAGE_KEY, JSON.stringify(defaults));
  } catch { /* ignore */ }
  memoryResponses = defaults;
  return defaults;
}

export function getFormResponses(formId?: string, unitFilter?: OperationalUnit | 'ALL'): FormResponse[] {
  const all = getAllRawFormResponses();
  const active = unitFilter || getActiveUnit();
  const byUnit = (active === 'TODAS' || unitFilter === 'ALL')
    ? all
    : all.filter(r => matchesUnit(r.unit, active));
  if (formId) return byUnit.filter(r => r.formId === formId);
  return byUnit;
}

export function saveFormResponse(response: FormResponse): void {
  if (!response.unit || response.unit === 'TODAS') {
    const current = getActiveUnit();
    response.unit = current === 'TODAS' ? 'SP' : current;
  }
  const existing = getAllRawFormResponses();
  const updated = [response, ...existing.filter(r => r.id !== response.id)];
  memoryResponses = updated;

  // Persistência em IndexedDB (suporta centenas de MB de fotos/laudos)
  idbSet(RESPONSES_STORAGE_KEY, updated).catch(() => {});

  try {
    localStorage.setItem(RESPONSES_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    try {
      localStorage.setItem(RESPONSES_STORAGE_KEY, JSON.stringify(updated.slice(0, 15)));
    } catch { /* ignore */ }
  }

  window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
  pushSyncToServer({ responses: [response] });
}

function getSignatureStorageKey(emailOrKey?: string): string {
  const clean = (emailOrKey || 'default').trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  return `da_inspector_saved_signature_${clean || 'default'}`;
}

function normalizeSignatureValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (!trimmed || trimmed === '""' || trimmed === "''" || trimmed === 'null') {
    return '';
  }
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    try {
      const parsed = JSON.parse(trimmed);
      trimmed = typeof parsed === 'string' ? parsed.trim() : '';
    } catch {
      trimmed = trimmed.slice(1, -1).trim();
    }
  }
  return trimmed.startsWith('data:image/') ? trimmed : '';
}

export function getSavedInspectorSignature(emailOrKey?: string): string {
  if (typeof window === 'undefined') return '';
  const key = getSignatureStorageKey(emailOrKey);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return '';
    const clean = normalizeSignatureValue(raw);
    if (!clean) {
      localStorage.removeItem(key);
      return '';
    }
    return clean;
  } catch {
    return '';
  }
}

export async function loadSavedInspectorSignatureAsync(emailOrKey?: string): Promise<string> {
  const key = getSignatureStorageKey(emailOrKey);
  const localVal = getSavedInspectorSignature(emailOrKey);
  if (localVal) return localVal;
  try {
    const idbVal = normalizeSignatureValue(await idbGet<string>(key));
    if (idbVal) {
      try {
        localStorage.setItem(key, JSON.stringify(idbVal));
      } catch { /* ignore */ }
      return idbVal;
    }
  } catch { /* ignore */ }
  return '';
}

export function saveInspectorSignature(emailOrKey: string | undefined, signatureDataUrl: string): void {
  if (typeof window === 'undefined') return;
  const key = getSignatureStorageKey(emailOrKey);
  const clean = normalizeSignatureValue(signatureDataUrl);
  if (!clean) {
    clearSavedInspectorSignature(emailOrKey);
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(clean));
  } catch { /* ignore */ }
  idbSet(key, clean).catch(() => {});
}

export function clearSavedInspectorSignature(emailOrKey?: string): void {
  if (typeof window === 'undefined') return;
  const key = getSignatureStorageKey(emailOrKey);
  try {
    localStorage.removeItem(key);
  } catch { /* ignore */ }
  idbRemove(key).catch(() => {});
}

// ============================================================
// Gastos de Campo (Combustível, Alimentação, Hotel)
// ============================================================
export type ExpenseCategory = 'combustivel' | 'alimentacao' | 'hotel';

export interface InspectorExpense {
  id: string;
  category: ExpenseCategory;
  valor: number;
  description: string;
  inspectorName: string;
  unit?: OperationalUnit;
  createdAt: string;
  receipt: boolean;
  receiptUrl?: string;
  receiptName?: string;
}

export const EXPENSES_CHANGE_EVENT = 'da_expenses_changed';
const EXPENSES_STORAGE_KEY = 'da_inspecoes_expenses_prod_v1';

export function getAllRawExpenses(): InspectorExpense[] {
  if (memoryExpenses) return memoryExpenses;
  try {
    const stored = localStorage.getItem(EXPENSES_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as InspectorExpense[];
      memoryExpenses = parsed;
      return parsed;
    }
  } catch { /* ignore */ }
  memoryExpenses = [];
  return [];
}

export function getExpenses(unitFilter?: OperationalUnit | 'ALL'): InspectorExpense[] {
  const all = getAllRawExpenses();
  const active = unitFilter || getActiveUnit();
  if (active === 'TODAS' || unitFilter === 'ALL') return all;
  return all.filter(e => matchesUnit(e.unit, active));
}

export function saveExpense(expense: InspectorExpense): void {
  if (!expense.unit || expense.unit === 'TODAS') {
    const current = getActiveUnit();
    expense.unit = current === 'TODAS' ? 'SP' : current;
  }
  const existing = getAllRawExpenses();
  const updated = [expense, ...existing.filter(e => e.id !== expense.id)];
  memoryExpenses = updated;

  idbSet(EXPENSES_STORAGE_KEY, updated).catch(() => {});

  try {
    localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    try {
      localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(updated.slice(0, 20)));
    } catch { /* ignore */ }
  }
  window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
  pushSyncToServer({ expenses: [expense] });
}

// ============================================================
// Clientes Cadastrados no Sistema
// ============================================================
export interface SystemClient {
  id: string;
  companyName: string;
  cnpj: string;
  contactName: string;
  email: string;
  phone: string;
  address?: string;
  activeOvs: number;
  unit?: OperationalUnit;
  status: 'ativo' | 'inativo';
  createdAt?: string;
}

export const CLIENTS_CHANGE_EVENT = 'da_clients_changed';
const CLIENTS_STORAGE_KEY = 'da_inspecoes_clients_prod_v1';

export function getDefaultClients(): SystemClient[] {
  return [
    {
      id: 'cli_vale_mg',
      companyName: 'Vale S.A.',
      cnpj: '33.592.510/0001-54',
      contactName: 'Carlos Drummond (Engenharia & Qualidade)',
      email: 'gestao.qualidade@vale.com',
      phone: '(31) 3218-4000',
      address: 'Complexo Operacional de Minas Gerais - Belo Horizonte/MG',
      activeOvs: 5,
      unit: 'MG',
      status: 'ativo',
      createdAt: '2026-01-15T08:00:00.000Z',
    },
    {
      id: 'cli_usiminas_mg',
      companyName: 'Usiminas S.A.',
      cnpj: '60.872.504/0001-23',
      contactName: 'Renato Silveira (Manutenção Industrial)',
      email: 'manutencao@usiminas.com',
      phone: '(31) 3499-8000',
      address: 'Usina Intendente Câmara - Ipatinga/MG',
      activeOvs: 2,
      unit: 'MG',
      status: 'ativo',
      createdAt: '2026-02-10T09:00:00.000Z',
    },
    {
      id: 'cli_gerdau_mg',
      companyName: 'Gerdau Açominas',
      cnpj: '17.279.796/0001-04',
      contactName: 'Mariana Duarte (Inspeção & Ensaios)',
      email: 'inspecao.acominas@gerdau.com',
      phone: '(31) 3749-1100',
      address: 'Usina de Ouro Branco - Ouro Branco/MG',
      activeOvs: 1,
      unit: 'MG',
      status: 'ativo',
      createdAt: '2026-03-05T10:00:00.000Z',
    },
    {
      id: 'cli_coracorthe_sp',
      companyName: 'CORACORTHE Indústria Mecânica',
      cnpj: '45.123.890/0001-12',
      contactName: 'Marcos Vinicius (Gerência de Operações)',
      email: 'cliente@deainspecoes.com.br',
      phone: '(11) 4344-9000',
      address: 'Av. Industrial, 1250 - São Bernardo do Campo/SP',
      activeOvs: 3,
      unit: 'SP',
      status: 'ativo',
      createdAt: '2026-01-20T08:30:00.000Z',
    },
    {
      id: 'cli_petrobras_sp',
      companyName: 'Petrobras Transpetro',
      cnpj: '02.709.449/0001-59',
      contactName: 'André Santos (Supervisão de Dutos & Terminais)',
      email: 'operacoes.sp@transpetro.com.br',
      phone: '(13) 3202-7000',
      address: 'Terminal Aquaviário de Santos / Cubatão - SP',
      activeOvs: 2,
      unit: 'SP',
      status: 'ativo',
      createdAt: '2026-02-01T08:00:00.000Z',
    },
    {
      id: 'cli_csn_sp',
      companyName: 'CSN - Companhia Siderúrgica Nacional',
      cnpj: '33.042.730/0001-04',
      contactName: 'Patrícia Guimarães (Qualidade Corporativa)',
      email: 'qualidade.sp@csn.com.br',
      phone: '(11) 3049-7000',
      address: 'Pátio Industrial de Laminação - Polo São Paulo/SP',
      activeOvs: 2,
      unit: 'SP',
      status: 'ativo',
      createdAt: '2026-02-15T09:30:00.000Z',
    },
  ];
}

export function getAllRawClients(): SystemClient[] {
  if (memoryClients) return memoryClients;
  const deleted = new Set(getDeletedRegistry().clients);
  try {
    const stored = localStorage.getItem(CLIENTS_STORAGE_KEY);
    if (stored) {
      const parsed = (JSON.parse(stored) as SystemClient[]).filter(c => c && !deleted.has(String(c.id)));
      if (getSeededFlags().clients) {
        memoryClients = parsed;
        return parsed;
      }
      const defaults = getDefaultClients().filter(d => !deleted.has(String(d.id)));
      const map = new Map<string, SystemClient>();
      defaults.forEach(d => map.set(d.id, d));
      parsed.forEach(c => map.set(c.id, c));
      const merged = Array.from(map.values());
      markSeeded('clients');
      memoryClients = merged;
      return merged;
    }
  } catch { /* ignore */ }
  const defaults = getDefaultClients().filter(d => !deleted.has(String(d.id)));
  markSeeded('clients');
  try {
    localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(defaults));
  } catch { /* ignore */ }
  memoryClients = defaults;
  return defaults;
}

export function getClients(unitFilter?: OperationalUnit | 'ALL'): SystemClient[] {
  const all = getAllRawClients();
  const active = unitFilter || getActiveUnit();
  if (active === 'TODAS' || unitFilter === 'ALL') return all;
  return all.filter(c => matchesUnit(c.unit, active));
}

export function saveClients(clients: SystemClient[], deletedClientIds?: string[]): void {
  const current = getActiveUnit();
  const all = getAllRawClients();
  const otherUnitsClients = current === 'TODAS'
    ? []
    : all.filter(c => !matchesUnit(c.unit, current));

  const stamped = clients.map(c => ({
    ...c,
    unit: c.unit && c.unit !== 'TODAS' ? c.unit : (current === 'TODAS' ? 'SP' : current),
  }));

  const map = new Map<string, SystemClient>();
  otherUnitsClients.forEach(c => map.set(c.id, c));
  stamped.forEach(c => map.set(c.id, c));
  if (deletedClientIds && deletedClientIds.length > 0) {
    deletedClientIds.forEach(id => map.delete(id));
  }
  const finalClients = Array.from(map.values());
  updateDeletedRegistry('clients', deletedClientIds, finalClients.map(c => c.id));
  memoryClients = finalClients;
  idbSet(CLIENTS_STORAGE_KEY, finalClients).catch(() => {});
  try {
    localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(finalClients));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
  pushSyncToServer({ clients: finalClients, replaceClients: true, deletedClientIds });
}

// ============================================================
// Ordens de Serviço / Demandas de Campo
// ============================================================
export interface ServiceOrder {
  id: string;
  code: string;
  client: string;
  location: string;
  inspector: string;
  inspectorEmail?: string;
  type: string;
  formId?: string;
  unit?: OperationalUnit;
  status: 'Concluída' | 'Em Andamento' | 'Agendada' | 'Pendente' | 'Cancelada';
  date: string; // YYYY-MM-DD ou DD/MM/YYYY
  StartTime?: string;
  EndTime?: string;
  progress: number;
  notes?: string;
  responseId?: string;
  createdAt?: string;
  recordedGpsTrail?: [number, number][]; // Pontos GPS reais percorridos pelo inspetor
  traveledKm?: number; // Total de KM percorrido via GPS
  startedAt?: string;
  finishedAt?: string;
}

export const ORDERS_CHANGE_EVENT = 'da_orders_changed';
const ORDERS_STORAGE_KEY = 'da_inspecoes_orders_prod_v1';

export function getDefaultServiceOrders(): ServiceOrder[] {
  return [
    {
      id: 'ord_bh_01',
      code: 'OS-2026-BH-101',
      client: 'Vale S.A.',
      location: 'Complexo Operacional de Minas Gerais - Belo Horizonte',
      inspector: 'Bruno Ribeiro',
      type: 'Inspeção NR-13 Periódica em Caldeiras e Vasos de Pressão',
      unit: 'MG',
      status: 'Agendada',
      date: '2026-11-26',
      StartTime: '08:30',
      EndTime: '17:00',
      progress: 0,
      notes: 'Equipe técnica de Belo Horizonte mobilizada com instrumentos calibrados.'
    },
    {
      id: 'ord_bh_02',
      code: 'OS-2026-BH-102',
      client: 'Vale S.A.',
      location: 'Terminal de Cargas e Pátio Industrial - BH/MG',
      inspector: 'Bruno Ribeiro',
      type: 'Inspeção NR-11 em Pontes Rolantes e Talhas',
      unit: 'MG',
      status: 'Agendada',
      date: '2026-11-29',
      StartTime: '09:00',
      EndTime: '16:30',
      progress: 0,
      notes: 'Verificação estrutural completa, cabos de tração e freios de elevação.'
    },
    {
      id: 'ord_bh_03',
      code: 'OS-2026-BH-103',
      client: 'Vale S.A.',
      location: 'Planta de Beneficiamento Primário - Polo BH',
      inspector: 'Bruno Ribeiro',
      type: 'Medição de Espessura por Ultrassom e Termografia Elétrica',
      unit: 'MG',
      status: 'Em Andamento',
      date: '2026-11-23',
      StartTime: '08:00',
      EndTime: '18:00',
      progress: 60,
      notes: 'Inspeção em andamento no setor primário.'
    },
    {
      id: 'ord_bh_04',
      code: 'OS-2026-BH-104',
      client: 'Vale S.A.',
      location: 'Casa de Compressores e Utilidades - Belo Horizonte',
      inspector: 'Bruno Ribeiro',
      type: 'Inspeção Técnica de Compressores e Vasos Pulmão',
      unit: 'MG',
      status: 'Concluída',
      date: '2026-11-12',
      StartTime: '08:30',
      EndTime: '16:00',
      progress: 100,
      notes: 'Laudo técnico conclusivo emitido e assinado digitalmente.'
    },
    {
      id: 'ord_bh_05',
      code: 'OS-2026-BH-105',
      client: 'Vale S.A.',
      location: 'Parque de Tancagem e Silos Industriais - Polo BH',
      inspector: 'Bruno Ribeiro',
      type: 'Inspeção de Integridade Estrutural e Soldagem API 653',
      unit: 'MG',
      status: 'Concluída',
      date: '2026-10-20',
      StartTime: '08:00',
      EndTime: '17:30',
      progress: 100,
      notes: 'Ensaios por partículas magnéticas e ultrassom aprovados.'
    },
    // Ordens de Serviço - Polo São Paulo (SP)
    {
      id: 'ord_sp_01',
      code: 'OS-2026-SP-201',
      client: 'CORACORTHE Indústria Mecânica',
      location: 'Unidade Industrial ABC - São Bernardo do Campo/SP',
      inspector: 'Matheus Stanley',
      type: 'Inspeção NR-13 Periódica em Caldeiras e Vasos de Pressão',
      unit: 'SP',
      status: 'Agendada',
      date: '2026-11-27',
      StartTime: '08:30',
      EndTime: '17:00',
      progress: 0,
      notes: 'Calibração de instrumentos de segurança e inspeção visual externa.'
    },
    {
      id: 'ord_sp_02',
      code: 'OS-2026-SP-202',
      client: 'CORACORTHE Indústria Mecânica',
      location: 'Linha de Montagem e Usinagem - São Paulo/SP',
      inspector: 'Matheus Stanley',
      type: 'Diligenciamento Técnico de Fabricação e Pintura Industrial',
      unit: 'SP',
      status: 'Em Andamento',
      date: '2026-11-24',
      StartTime: '09:00',
      EndTime: '17:30',
      progress: 65,
      notes: 'Acompanhamento de ensaios e controle dimensional das peças.'
    },
    {
      id: 'ord_sp_03',
      code: 'OS-2026-SP-203',
      client: 'Petrobras Transpetro',
      location: 'Terminal Aquaviário de Santos / Cubatão - SP',
      inspector: 'Lucas Silveira',
      type: 'Ensaio Não Destrutivo por Ultrassom e Partículas Magnéticas',
      unit: 'SP',
      status: 'Agendada',
      date: '2026-11-30',
      StartTime: '08:00',
      EndTime: '16:30',
      progress: 0,
      notes: 'Inspeção de tubulações de transferência e juntas soldadas.'
    },
    {
      id: 'ord_sp_04',
      code: 'OS-2026-SP-204',
      client: 'CSN - Companhia Siderúrgica Nacional',
      location: 'Pátio de Bobinas e Laminação - Polo SP',
      inspector: 'Matheus Stanley',
      type: 'Inspeção NR-11 em Pontes Rolantes e Equipamentos de Carga',
      unit: 'SP',
      status: 'Concluída',
      date: '2026-11-15',
      StartTime: '08:30',
      EndTime: '16:00',
      progress: 100,
      notes: 'Laudo técnico conclusivo aprovado sem pendências.'
    },
    {
      id: 'ord_sp_05',
      code: 'OS-2026-SP-205',
      client: 'CORACORTHE Indústria Mecânica',
      location: 'Parque de Utilidades e Compressores - SP',
      inspector: 'Lucas Silveira',
      type: 'Medição de Espessura por Ultrassom e Termografia Elétrica',
      unit: 'SP',
      status: 'Concluída',
      date: '2026-10-28',
      StartTime: '08:00',
      EndTime: '17:00',
      progress: 100,
      notes: 'Termografia e ultrassom conformes conforme normas ABNT.'
    }
  ];
}

export function getAllRawServiceOrders(): ServiceOrder[] {
  if (memoryOrders) return memoryOrders;
  const deleted = new Set(getDeletedRegistry().orders);
  try {
    const stored = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (stored) {
      const parsed = (JSON.parse(stored) as ServiceOrder[]).filter(o => o && !deleted.has(String(o.id)));
      if (getSeededFlags().orders) {
        memoryOrders = parsed;
        return parsed;
      }
      const defaults = getDefaultServiceOrders().filter(d => !deleted.has(String(d.id)));
      const map = new Map<string, ServiceOrder>();
      defaults.forEach(d => map.set(d.id, d));
      parsed.forEach(o => map.set(o.id, o));
      const merged = Array.from(map.values());
      markSeeded('orders');
      memoryOrders = merged;
      return merged;
    }
  } catch { /* ignore */ }
  const defaults = getDefaultServiceOrders().filter(d => !deleted.has(String(d.id)));
  markSeeded('orders');
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(defaults));
  } catch { /* ignore */ }
  memoryOrders = defaults;
  return defaults;
}

export function getServiceOrders(unitFilter?: OperationalUnit | 'ALL'): ServiceOrder[] {
  const all = getAllRawServiceOrders();
  const active = unitFilter || getActiveUnit();
  if (active === 'TODAS' || unitFilter === 'ALL') return all;
  return all.filter(o => matchesUnit(o.unit, active));
}

export function saveServiceOrders(orders: ServiceOrder[], deletedOrderIds?: string[]): void {
  const current = getActiveUnit();
  const all = getAllRawServiceOrders();
  const otherUnitsOrders = current === 'TODAS'
    ? []
    : all.filter(o => !matchesUnit(o.unit, current));

  const stamped = orders.map(o => ({
    ...o,
    unit: o.unit && o.unit !== 'TODAS' ? o.unit : (current === 'TODAS' ? 'SP' : current),
  }));

  const map = new Map<string, ServiceOrder>();
  otherUnitsOrders.forEach(o => map.set(o.id, o));
  stamped.forEach(o => map.set(o.id, o));
  if (deletedOrderIds && deletedOrderIds.length > 0) {
    deletedOrderIds.forEach(id => map.delete(id));
  }
  const finalOrders = Array.from(map.values());
  updateDeletedRegistry('orders', deletedOrderIds, finalOrders.map(o => o.id));
  memoryOrders = finalOrders;
  idbSet(ORDERS_STORAGE_KEY, finalOrders).catch(() => {});
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(finalOrders));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
  pushSyncToServer({ orders: finalOrders, replaceOrders: true, deletedOrderIds });
}

export const OS_SEQUENCE_STORAGE_KEY = 'da_inspecoes_os_seq_v1';

function formatSequentialOsCode(year: number, seq: number): string {
  return `OS-${year}-${String(seq).padStart(4, '0')}`;
}

function loadOsSequence(): { year: number; seq: number } {
  const currentYear = new Date().getFullYear();
  if (memoryOsSequence && memoryOsSequence.year === currentYear && memoryOsSequence.seq >= 0) {
    return memoryOsSequence;
  }
  try {
    const raw = localStorage.getItem(OS_SEQUENCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { year?: number; seq?: number };
      if (parsed && parsed.year === currentYear && typeof parsed.seq === 'number' && Number.isFinite(parsed.seq) && parsed.seq >= 0) {
        const clean = { year: currentYear, seq: Math.floor(parsed.seq) };
        memoryOsSequence = clean;
        return clean;
      }
    }
  } catch { /* ignore */ }
  const initial = { year: currentYear, seq: 0 };
  memoryOsSequence = initial;
  return initial;
}

function persistOsSequence(state: { year: number; seq: number }): void {
  memoryOsSequence = state;
  idbSet(OS_SEQUENCE_STORAGE_KEY, state).catch(() => {});
  try {
    localStorage.setItem(OS_SEQUENCE_STORAGE_KEY, JSON.stringify(state));
  } catch { /* ignore */ }
}

function syncOsSequenceFromCode(code?: string): void {
  const trimmed = (code || '').trim();
  if (!trimmed) return;
  const currentYear = new Date().getFullYear();
  const match = trimmed.match(new RegExp(`^OS-${currentYear}-(\\d{4})$`, 'i'));
  if (!match) return;
  const parsedSeq = Number(match[1]);
  if (!Number.isFinite(parsedSeq) || parsedSeq <= 0) return;
  const state = loadOsSequence();
  if (parsedSeq > state.seq && parsedSeq <= state.seq + 25) {
    persistOsSequence({ year: state.year, seq: parsedSeq });
  }
}

function collectExistingOsCodes(): Set<string> {
  const codes = new Set<string>();
  for (const o of getAllRawServiceOrders()) {
    if (o?.code) codes.add(o.code.trim().toUpperCase());
  }
  for (const r of getAllRawFormResponses()) {
    const num = r?.answers?.os_numero ?? r?.answers?.f1_1;
    if (typeof num === 'string' && num.trim()) {
      codes.add(num.trim().toUpperCase());
    }
  }
  return codes;
}

export function peekNextSequentialOsCode(): string {
  const state = loadOsSequence();
  const existing = collectExistingOsCodes();
  let candidateSeq = state.seq + 1;
  let candidateCode = formatSequentialOsCode(state.year, candidateSeq);
  while (existing.has(candidateCode.toUpperCase())) {
    candidateSeq += 1;
    candidateCode = formatSequentialOsCode(state.year, candidateSeq);
  }
  return candidateCode;
}

export function reserveNextSequentialOsCode(preferredCode?: string): string {
  const trimmedPreferred = (preferredCode || '').trim();
  if (trimmedPreferred) {
    syncOsSequenceFromCode(trimmedPreferred);
    return trimmedPreferred;
  }
  const state = loadOsSequence();
  const existing = collectExistingOsCodes();
  let candidateSeq = state.seq + 1;
  let candidateCode = formatSequentialOsCode(state.year, candidateSeq);
  while (existing.has(candidateCode.toUpperCase())) {
    candidateSeq += 1;
    candidateCode = formatSequentialOsCode(state.year, candidateSeq);
  }
  persistOsSequence({ year: state.year, seq: candidateSeq });
  return candidateCode;
}

export function upsertServiceOrder(order: ServiceOrder): void {
  syncOsSequenceFromCode(order.code);
  if (!order.unit || order.unit === 'TODAS') {
    const matchedClient = getAllRawClients().find(
      c => (c.companyName || '').trim().toLowerCase() === (order.client || '').trim().toLowerCase()
    );
    const current = getActiveUnit();
    order.unit =
      matchedClient?.unit && matchedClient.unit !== 'TODAS'
        ? matchedClient.unit
        : (current === 'TODAS' ? 'SP' : current);
  }
  const existing = getAllRawServiceOrders();
  const updated = [order, ...existing.filter(o => o.id !== order.id && o.code !== order.code)];
  updateDeletedRegistry('orders', undefined, [order.id]);
  memoryOrders = updated;
  idbSet(ORDERS_STORAGE_KEY, updated).catch(() => {});
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(updated));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
  pushSyncToServer({ orders: [order] });
}

// ============================================================
// Usuários Cadastrados no Sistema (com Senha Padrão 123456 e Troca no 1º Acesso)
// ============================================================
export const DEFAULT_INITIAL_PASSWORD = '123456';
export const USERS_CHANGE_EVENT = 'da_users_changed';
const USERS_STORAGE_KEY = 'da_inspecoes_users_prod_v1';

export interface SystemUser {
  id: string;
  name: string;
  email: string;
  password: string;
  passwordHash?: string;
  role: 'gestor' | 'financeiro' | 'inspetor' | 'cliente';
  status: 'ativo' | 'inativo';
  company?: string;
  unit?: OperationalUnit;
  gender?: 'masculino' | 'feminino';
  mustChangePassword: boolean;
  passwordChangedAt?: string;
  updatedAt?: number;
}

export const MASTER_DEV_EMAIL = 'matheus.stanley12@gmail.com';

export const DEFAULT_SYSTEM_USERS: SystemUser[] = [
  {
    id: 'usr_1',
    name: 'Matheus Stanley',
    email: MASTER_DEV_EMAIL,
    password: '',
    role: 'gestor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: false,
    updatedAt: 1,
  },
  {
    id: 'usr_1792782362978',
    name: 'Bruno Ribeiro',
    email: 'bruno.ribeiro@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'SP',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 1792782362978,
  },
  {
    id: 'usr_1792780650649',
    name: 'Yuri Duarte',
    email: 'yuri.duarte@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'gestor',
    unit: 'SP',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 1793041336685,
  },
  {
    id: 'usr_1792782317781',
    name: 'Augusto',
    email: 'contato@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'gestor',
    unit: 'SP',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 1792782317781,
  },
  {
    id: 'usr_1792782337473',
    name: 'Fabio',
    email: 'fabio.reis@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'gestor',
    unit: 'SP',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 1792782337473,
  },
  {
    id: 'usr_inspetor_default',
    name: 'Inspetor D&A',
    email: 'inspetor@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'SP',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_anderson_aguiar',
    name: 'Anderson Aguiar',
    email: 'anderson.aguiar@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_bruno_marques',
    name: 'Bruno Marques',
    email: 'bruno.marques@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_fabio_souza',
    name: 'Fabio Souza',
    email: 'fabio.souza@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_jose_vitor',
    name: 'José Vitor',
    email: 'jose.vitor@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_junio_vagner',
    name: 'Junio Vagner',
    email: 'junio.vagner@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_luigi_assis',
    name: 'Luigi Assis',
    email: 'luigi.assis@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_mirella_taissa',
    name: 'Mirella Taissa',
    email: 'mirella.taissa@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    gender: 'feminino',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_renan_mariano',
    name: 'Renan Mariano',
    email: 'renan.mariano@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_paulo_zozimo',
    name: 'Paulo Zozimo',
    email: 'paulo.zozimo@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_insp_vitor_hugo',
    name: 'Vitor Hugo',
    email: 'vitor.hugo@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'TODAS',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_admin',
    name: 'Administrador D&A',
    email: 'admin@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'gestor',
    unit: 'SP',
    status: 'ativo',
    mustChangePassword: false,
    updatedAt: 0,
  },
  // Usuários Operacionais de Minas Gerais (MG)
  {
    id: 'usr_gestor_mg',
    name: 'Gestor Minas Gerais',
    email: 'gestor.mg@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'gestor',
    unit: 'MG',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_inspetor_mg',
    name: 'Inspetor Minas Gerais',
    email: 'inspetor.mg@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'inspetor',
    unit: 'MG',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  // Usuários de Clientes (São Paulo e Minas Gerais / BH)
  {
    id: 'usr_cliente_sp',
    name: 'Marcos Vinicius (Operações)',
    email: 'cliente@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'cliente',
    unit: 'SP',
    company: 'CORACORTHE',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
  {
    id: 'usr_cliente_mg',
    name: 'Matheus Stanley',
    email: 'cliente.mg@deainspecoes.com.br',
    password: DEFAULT_INITIAL_PASSWORD,
    role: 'cliente',
    unit: 'MG',
    company: 'Vale S.A.',
    status: 'ativo',
    mustChangePassword: true,
    updatedAt: 0,
  },
];

const LEGACY_TEST_EMAILS = new Set([
  'testecliente@gmail.com',
  'testeinspetor@gmail.com',
]);

let memoryUsers: SystemUser[] | null = null;

function getUserRank(u: SystemUser): number {
  if (typeof u.updatedAt === 'number' && u.updatedAt > 0) return u.updatedAt;
  if (u.passwordChangedAt) {
    const parsed = Date.parse(u.passwordChangedAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (u.mustChangePassword === false) return 1;
  return 0;
}

export function mergeSystemUsersList(existing: SystemUser[] = [], incoming: SystemUser[] = []): SystemUser[] {
  const map = new Map<string, SystemUser>();
  const getKey = (u: SystemUser) => (u?.email ? u.email.trim().toLowerCase() : String(u?.id || ''));

  for (const u of existing) {
    if (!u) continue;
    const key = getKey(u);
    if (LEGACY_TEST_EMAILS.has(key) && (!u.updatedAt || u.updatedAt === 0)) continue;
    if (key) map.set(key, u);
  }

  for (const u of incoming) {
    if (!u) continue;
    const key = getKey(u);
    if (!key) continue;
    if (LEGACY_TEST_EMAILS.has(key) && (!u.updatedAt || u.updatedAt === 0)) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, {
        ...u,
        password: '',
        passwordHash: u.passwordHash || (u.password && !u.mustChangePassword ? hashUserPassword(key, u.password) : undefined),
      });
    } else if (getUserRank(u) >= getUserRank(prev)) {
      map.set(key, {
        ...u,
        password: '',
        passwordHash:
          u.mustChangePassword
            ? undefined
            : u.passwordHash ||
              (u.password ? hashUserPassword(key, u.password) : prev.passwordHash),
      });
    }
  }

  if (map.has(MASTER_DEV_EMAIL)) {
    const prev = map.get(MASTER_DEV_EMAIL)!;
    map.set(MASTER_DEV_EMAIL, {
      ...prev,
      name: 'Matheus Stanley',
      email: MASTER_DEV_EMAIL,
      password: '',
      passwordHash: undefined,
      role: 'gestor',
      unit: 'TODAS',
      status: 'ativo',
      mustChangePassword: false,
      updatedAt: Math.max(Number(prev?.updatedAt) || 0, 1),
    });
  }

  return Array.from(map.values());
}

function sanitizeUsersForStorage(users: SystemUser[]): SystemUser[] {
  return users.map(u => {
    const email = (u.email || '').trim().toLowerCase();
    if (email === MASTER_DEV_EMAIL) {
      return { ...u, password: '', passwordHash: undefined };
    }
    if (u.mustChangePassword) {
      return { ...u, password: '', passwordHash: undefined };
    }
    const passwordHash =
      u.passwordHash || (u.password ? hashUserPassword(email, u.password) : undefined);
    return { ...u, password: '', passwordHash };
  });
}

export function getAllRawSystemUsers(): SystemUser[] {
  if (memoryUsers && memoryUsers.length > 0) {
    return memoryUsers;
  }
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const merged = mergeSystemUsersList(DEFAULT_SYSTEM_USERS, parsed);
        memoryUsers = merged;
        return merged;
      }
    }
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(sanitizeUsersForStorage(DEFAULT_SYSTEM_USERS)));
  } catch {
    // ignore
  }
  memoryUsers = DEFAULT_SYSTEM_USERS;
  return DEFAULT_SYSTEM_USERS;
}

export function getSystemUsers(unitFilter?: OperationalUnit | 'ALL'): SystemUser[] {
  const all = getAllRawSystemUsers();
  const active = unitFilter || getActiveUnit();
  if (active === 'TODAS' || unitFilter === 'ALL') return all;
  return all.filter(u => {
    if (u.email?.trim().toLowerCase() === MASTER_DEV_EMAIL) return true;
    return matchesUnit(u.unit, active);
  });
}

export function saveSystemUsers(users: SystemUser[], replaceOnServer = true, deletedUserIds?: string[]): void {
  const current = getActiveUnit();
  const all = getAllRawSystemUsers();
  const otherUnitsUsers = current === 'TODAS'
    ? []
    : all.filter(u => u.email?.trim().toLowerCase() !== MASTER_DEV_EMAIL && !matchesUnit(u.unit, current));

  const stamped = users.map(u => ({
    ...u,
    unit: u.unit || (u.email?.trim().toLowerCase() === MASTER_DEV_EMAIL ? 'TODAS' : (current === 'TODAS' ? 'SP' : current)),
  }));

  const map = new Map<string, SystemUser>();
  otherUnitsUsers.forEach(u => map.set(u.email ? u.email.trim().toLowerCase() : String(u.id), u));
  stamped.forEach(u => map.set(u.email ? u.email.trim().toLowerCase() : String(u.id), u));
  if (deletedUserIds && deletedUserIds.length > 0) {
    deletedUserIds.forEach(id => {
      for (const [k, v] of map.entries()) {
        if (String(v.id) === String(id)) map.delete(k);
      }
    });
  }
  const finalUsers = Array.from(map.values());
  const storageSafeUsers = sanitizeUsersForStorage(finalUsers);
  memoryUsers = finalUsers;
  idbSet(USERS_STORAGE_KEY, storageSafeUsers).catch(() => {});
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(storageSafeUsers));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
  pushSyncToServer({ users: storageSafeUsers, replaceUsers: replaceOnServer, deletedUserIds });
}

export function findSystemUserByEmail(emailOrUsername: string, allowPartial = false): SystemUser | undefined {
  const clean = emailOrUsername.trim().toLowerCase();
  if (!clean) return undefined;
  if (clean === MASTER_DEV_EMAIL || clean === 'matheus.stanley12' || clean === 'matheus') {
    return {
      id: 'usr_1',
      name: 'Matheus Stanley',
      email: MASTER_DEV_EMAIL,
      password: '',
      role: 'gestor',
      unit: 'TODAS',
      status: 'ativo',
      mustChangePassword: false,
      updatedAt: 1,
    };
  }
  const allUsers = getAllRawSystemUsers();
  // 1. Busca por correspondência exata de e-mail ou prefixo de login (antes do @)
  const exact = allUsers.find(u => {
    const uEmail = (u.email || '').trim().toLowerCase();
    const uLogin = uEmail.split('@')[0];
    return uEmail === clean || uLogin === clean;
  });
  if (exact) return exact;

  // 2. Busca por nome completo (ou parcial apenas quando explicitamente permitido)
  return allUsers.find(u => {
    const uName = (u.name || '').trim().toLowerCase();
    const uEmail = (u.email || '').trim().toLowerCase();
    return (
      uName === clean ||
      (allowPartial && clean.length >= 3 && (uName.startsWith(clean) || uEmail.startsWith(clean)))
    );
  });
}

export function updateUserPassword(email: string, newPassword: string): SystemUser | null {
  const clean = email.trim().toLowerCase();
  const current = getAllRawSystemUsers();
  const nowIso = new Date().toISOString();
  const nowTs = Date.now();
  let updatedUser: SystemUser | null = null;

  const exists = current.some(u => {
    const uEmail = u.email.trim().toLowerCase();
    return uEmail === clean || uEmail.split('@')[0] === clean;
  });
  let nextUsers: SystemUser[];

  const passwordHash = hashUserPassword(clean, newPassword);

  if (exists) {
    nextUsers = current.map(u => {
      const uEmail = u.email.trim().toLowerCase();
      if (uEmail === clean || uEmail.split('@')[0] === clean) {
        updatedUser = {
          ...u,
          password: '',
          passwordHash,
          mustChangePassword: false,
          passwordChangedAt: nowIso,
          updatedAt: nowTs,
        };
        return updatedUser;
      }
      return u;
    });
  } else {
    const inferredRole: SystemUser['role'] = clean.includes('inspetor')
      ? 'inspetor'
      : clean.includes('cliente')
      ? 'cliente'
      : 'gestor';
    const localName = clean.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || 'Usuário D&A';
    updatedUser = {
      id: 'usr_' + nowTs,
      name: localName,
      email: email.trim(),
      password: '',
      passwordHash,
      role: inferredRole,
      unit: 'SP',
      status: 'ativo',
      mustChangePassword: false,
      passwordChangedAt: nowIso,
      updatedAt: nowTs,
    };
    nextUsers = [...current, updatedUser];
  }

  const storageSafeUsers = sanitizeUsersForStorage(nextUsers);
  memoryUsers = nextUsers;
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(storageSafeUsers));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
  pushSyncToServer({ users: storageSafeUsers, replaceUsers: true });
  return updatedUser;
}

export function resetUserPasswordToDefault(userId: string): SystemUser | null {
  const current = getAllRawSystemUsers();
  const nowTs = Date.now();
  let resetTarget: SystemUser | null = null;
  const nextUsers = current.map(u => {
    if (String(u.id) === String(userId)) {
      resetTarget = {
        ...u,
        password: '',
        passwordHash: undefined,
        mustChangePassword: true,
        passwordChangedAt: undefined,
        updatedAt: nowTs,
      };
      return resetTarget;
    }
    return u;
  });
  const storageSafeUsers = sanitizeUsersForStorage(nextUsers);
  memoryUsers = nextUsers;
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(storageSafeUsers));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
  pushSyncToServer({ users: storageSafeUsers, replaceUsers: true });
  return resetTarget;
}

// ============================================================
// Sincronização em Tempo Real (Supabase Cloud + Outbox Offline + Rede Local LAN)
// ============================================================
export const OUTBOX_CHANGE_EVENT = 'da_outbox_changed';
const OUTBOX_STORAGE_KEY = 'da_inspecoes_sync_outbox_v1';
const MANUAL_OUTBOX_STORAGE_KEY = 'da_inspector_manual_outbox_v1';

export interface SyncPayload {
  forms?: InspectionForm[];
  replaceForms?: boolean;
  deletedFormIds?: string[];
  responses?: FormResponse[];
  expenses?: InspectorExpense[];
  clients?: SystemClient[];
  replaceClients?: boolean;
  deletedClientIds?: string[];
  orders?: ServiceOrder[];
  replaceOrders?: boolean;
  deletedOrderIds?: string[];
  users?: SystemUser[];
  replaceUsers?: boolean;
  deletedUserIds?: string[];
}

function createEmptyOutbox(): SyncPayload {
  return {};
}

function hasOutboxEntries(box: SyncPayload): boolean {
  return Boolean(
    (box.forms && box.forms.length > 0) ||
    (box.deletedFormIds && box.deletedFormIds.length > 0) ||
    (box.responses && box.responses.length > 0) ||
    (box.expenses && box.expenses.length > 0) ||
    (box.clients && box.clients.length > 0) ||
    (box.deletedClientIds && box.deletedClientIds.length > 0) ||
    (box.orders && box.orders.length > 0) ||
    (box.deletedOrderIds && box.deletedOrderIds.length > 0) ||
    (box.users && box.users.length > 0) ||
    (box.deletedUserIds && box.deletedUserIds.length > 0)
  );
}

let memoryOutbox: SyncPayload | null = null;
let memoryManualOutbox: SyncPayload | null = null;
let manualSyncOnlyMode = false;

export function setManualSyncOnlyMode(enabled: boolean): void {
  manualSyncOnlyMode = enabled;
}

export function isManualSyncOnlyMode(): boolean {
  return manualSyncOnlyMode;
}

function loadOutbox(kind: 'auto' | 'manual' = 'auto'): SyncPayload {
  if (typeof window === 'undefined') return createEmptyOutbox();
  if (kind === 'manual' && memoryManualOutbox !== null) return memoryManualOutbox;
  if (kind === 'auto' && memoryOutbox !== null) return memoryOutbox;

  const storageKey = kind === 'manual' ? MANUAL_OUTBOX_STORAGE_KEY : OUTBOX_STORAGE_KEY;
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? (JSON.parse(raw) as SyncPayload) : createEmptyOutbox();
    if (kind === 'manual') {
      memoryManualOutbox = parsed;
    } else {
      memoryOutbox = parsed;
    }
    return parsed;
  } catch {
    const empty = createEmptyOutbox();
    if (kind === 'manual') {
      memoryManualOutbox = empty;
    } else {
      memoryOutbox = empty;
    }
    return empty;
  }
}

function loadCombinedOutbox(): SyncPayload {
  return mergeOutboxPayloads(loadOutbox('auto'), loadOutbox('manual'));
}

function saveOutbox(box: SyncPayload, kind: 'auto' | 'manual' = 'auto'): void {
  if (typeof window === 'undefined') return;
  const storageKey = kind === 'manual' ? MANUAL_OUTBOX_STORAGE_KEY : OUTBOX_STORAGE_KEY;
  if (kind === 'manual') {
    memoryManualOutbox = box;
  } else {
    memoryOutbox = box;
  }
  idbSet(storageKey, box).catch(() => {});
  try {
    if (hasOutboxEntries(box)) {
      localStorage.setItem(storageKey, JSON.stringify(box));
    } else {
      localStorage.removeItem(storageKey);
    }
  } catch {
    // ignore se fotos no outbox excederem cota do localStorage (IndexedDB e memória já persistiram)
  }
  window.dispatchEvent(new Event(OUTBOX_CHANGE_EVENT));
}

export type SyncStageKey =
  | 'boletins'
  | 'ordens'
  | 'combustivel'
  | 'alimentacao'
  | 'hotel'
  | 'outros'
  | 'atualizacoes';

export type SyncStageStatus = 'pending' | 'running' | 'done' | 'skipped' | 'error';

export interface SyncStageProgress {
  stage: SyncStageKey;
  label: string;
  activeLabel: string;
  status: SyncStageStatus;
  count: number;
  syncedCount?: number;
  detail?: string;
}

export interface PendingSyncItemDetail {
  id: string;
  stage: SyncStageKey;
  title: string;
  subtitle: string;
}

export interface PendingSyncBreakdown {
  total: number;
  boletins: number;
  ordens: number;
  combustivel: number;
  alimentacao: number;
  hotel: number;
  outros: number;
  items: PendingSyncItemDetail[];
}

export function getPendingSyncBreakdown(): PendingSyncBreakdown {
  const box = loadCombinedOutbox();
  const responses = box.responses || [];
  const orders = box.orders || [];
  const deletedOrders = box.deletedOrderIds || [];
  const expenses = box.expenses || [];
  const combustivelList = expenses.filter(e => e.category === 'combustivel');
  const alimentacaoList = expenses.filter(e => e.category === 'alimentacao');
  const hotelList = expenses.filter(e => e.category === 'hotel');
  const outrosCount =
    (box.forms?.length || 0) +
    (box.deletedFormIds?.length || 0) +
    (box.clients?.length || 0) +
    (box.deletedClientIds?.length || 0) +
    (box.users?.length || 0) +
    (box.deletedUserIds?.length || 0);

  const items: PendingSyncItemDetail[] = [];

  responses.forEach(r => {
    items.push({
      id: `resp_${r.id}`,
      stage: 'boletins',
      title: r.formName || 'Boletim de Inspeção',
      subtitle: `${r.category || 'Boletim'} • ${r.inspectorName || 'Inspetor'}`,
    });
  });

  orders.forEach(o => {
    items.push({
      id: `ord_${o.id}`,
      stage: 'ordens',
      title: `${o.code || 'O.S.'} • ${o.client || 'Cliente'}`,
      subtitle: `${o.status || 'Atualizada'} • ${(o.traveledKm || 0).toFixed(1)} km`,
    });
  });

  combustivelList.forEach(e => {
    items.push({
      id: `exp_${e.id}`,
      stage: 'combustivel',
      title: `Combustível • R$ ${Number(e.valor || 0).toFixed(2)}`,
      subtitle: e.description || e.inspectorName || 'Despesa registrada',
    });
  });

  alimentacaoList.forEach(e => {
    items.push({
      id: `exp_${e.id}`,
      stage: 'alimentacao',
      title: `Alimentação • R$ ${Number(e.valor || 0).toFixed(2)}`,
      subtitle: e.description || e.inspectorName || 'Despesa registrada',
    });
  });

  hotelList.forEach(e => {
    items.push({
      id: `exp_${e.id}`,
      stage: 'hotel',
      title: `Hotel / Hospedagem • R$ ${Number(e.valor || 0).toFixed(2)}`,
      subtitle: e.description || e.inspectorName || 'Despesa registrada',
    });
  });

  const total =
    responses.length +
    orders.length +
    deletedOrders.length +
    expenses.length +
    outrosCount;

  return {
    total,
    boletins: responses.length,
    ordens: orders.length + deletedOrders.length,
    combustivel: combustivelList.length,
    alimentacao: alimentacaoList.length,
    hotel: hotelList.length,
    outros: outrosCount,
    items,
  };
}

export function getPendingSyncCount(): number {
  const box = loadCombinedOutbox();
  return (
    (box.forms?.length || 0) +
    (box.deletedFormIds?.length || 0) +
    (box.responses?.length || 0) +
    (box.expenses?.length || 0) +
    (box.clients?.length || 0) +
    (box.deletedClientIds?.length || 0) +
    (box.orders?.length || 0) +
    (box.deletedOrderIds?.length || 0) +
    (box.users?.length || 0) +
    (box.deletedUserIds?.length || 0)
  );
}

export function getPendingResponseIds(): Set<string> {
  const box = loadCombinedOutbox();
  return new Set((box.responses || []).map(r => r.id));
}

export function isResponsePendingSync(responseId: string): boolean {
  return getPendingResponseIds().has(responseId);
}

/**
 * Atualiza um formulário já preenchido APENAS enquanto ele ainda estiver na fila pendente
 * (antes da sincronização). Depois de sincronizado, retorna false e impede alteração.
 */
export function updatePendingFormResponse(updatedResponse: FormResponse): boolean {
  if (!isResponsePendingSync(updatedResponse.id)) {
    return false;
  }

  if (!updatedResponse.unit || updatedResponse.unit === 'TODAS') {
    const current = getActiveUnit();
    updatedResponse.unit = current === 'TODAS' ? 'SP' : current;
  }

  const existing = getAllRawFormResponses();
  const updatedList = existing.map(r => (r.id === updatedResponse.id ? updatedResponse : r));
  if (!updatedList.some(r => r.id === updatedResponse.id)) {
    updatedList.unshift(updatedResponse);
  }
  memoryResponses = updatedList;
  idbSet(RESPONSES_STORAGE_KEY, updatedList).catch(() => {});
  try {
    localStorage.setItem(RESPONSES_STORAGE_KEY, JSON.stringify(updatedList));
  } catch {
    try {
      localStorage.setItem(RESPONSES_STORAGE_KEY, JSON.stringify(updatedList.slice(0, 15)));
    } catch { /* ignore */ }
  }
  window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));

  for (const kind of ['manual', 'auto'] as const) {
    const box = loadOutbox(kind);
    if (box.responses?.some(r => r.id === updatedResponse.id)) {
      const nextBox: SyncPayload = {
        ...box,
        responses: box.responses.map(r => (r.id === updatedResponse.id ? updatedResponse : r)),
      };
      saveOutbox(nextBox, kind);
    }
  }

  return true;
}

/**
 * Remove um formulário preenchido APENAS enquanto ainda não foi sincronizado.
 * Depois de sincronizado, retorna false e impede exclusão.
 */
export function deletePendingFormResponse(responseId: string): boolean {
  if (!isResponsePendingSync(responseId)) {
    return false;
  }

  const existing = getAllRawFormResponses();
  const updatedList = existing.filter(r => r.id !== responseId);
  memoryResponses = updatedList;
  idbSet(RESPONSES_STORAGE_KEY, updatedList).catch(() => {});
  try {
    localStorage.setItem(RESPONSES_STORAGE_KEY, JSON.stringify(updatedList));
  } catch {
    try {
      localStorage.setItem(RESPONSES_STORAGE_KEY, JSON.stringify(updatedList.slice(0, 15)));
    } catch { /* ignore */ }
  }
  window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));

  for (const kind of ['manual', 'auto'] as const) {
    const box = loadOutbox(kind);
    if (box.responses?.some(r => r.id === responseId)) {
      const filtered = box.responses.filter(r => r.id !== responseId);
      const nextBox: SyncPayload = {
        ...box,
        responses: filtered.length > 0 ? filtered : undefined,
      };
      saveOutbox(nextBox, kind);
    }
  }

  return true;
}

function mergeByKey<T extends Record<string, any>>(
  base: T[] | undefined,
  incoming: T[] | undefined,
  keyFn: (item: T) => string,
  deletedIds?: Set<string>
): T[] | undefined {
  if ((!base || base.length === 0) && (!incoming || incoming.length === 0)) return undefined;
  const map = new Map<string, T>();
  base?.forEach(item => {
    const k = keyFn(item);
    if (k && !deletedIds?.has(k)) map.set(k, item);
  });
  incoming?.forEach(item => {
    const k = keyFn(item);
    if (k && !deletedIds?.has(k)) map.set(k, item);
  });
  return map.size > 0 ? Array.from(map.values()) : undefined;
}

function mergeIdLists(a?: string[], b?: string[], resurrectIds?: Set<string>): string[] | undefined {
  const set = new Set<string>();
  a?.forEach(id => set.add(String(id)));
  b?.forEach(id => set.add(String(id)));
  resurrectIds?.forEach(id => set.delete(String(id)));
  return set.size > 0 ? Array.from(set) : undefined;
}

function mergeOutboxPayloads(existing: SyncPayload, incoming: SyncPayload): SyncPayload {
  const delForms = mergeIdLists(existing.deletedFormIds, incoming.deletedFormIds, new Set((incoming.forms || []).map(f => f.id)));
  const delClients = mergeIdLists(existing.deletedClientIds, incoming.deletedClientIds, new Set((incoming.clients || []).map(c => c.id)));
  const delOrders = mergeIdLists(existing.deletedOrderIds, incoming.deletedOrderIds, new Set((incoming.orders || []).map(o => o.id)));
  const delUsers = mergeIdLists(existing.deletedUserIds, incoming.deletedUserIds, new Set((incoming.users || []).map(u => String(u.id))));

  return {
    forms: incoming.replaceForms ? incoming.forms : mergeByKey(existing.forms, incoming.forms, f => f.id, new Set(delForms)),
    replaceForms: Boolean(existing.replaceForms || incoming.replaceForms),
    deletedFormIds: delForms,
    responses: mergeByKey(existing.responses, incoming.responses, r => r.id),
    expenses: mergeByKey(existing.expenses, incoming.expenses, e => e.id),
    clients: incoming.replaceClients ? incoming.clients : mergeByKey(existing.clients, incoming.clients, c => c.id, new Set(delClients)),
    replaceClients: Boolean(existing.replaceClients || incoming.replaceClients),
    deletedClientIds: delClients,
    orders: incoming.replaceOrders ? incoming.orders : mergeByKey(existing.orders, incoming.orders, o => o.id, new Set(delOrders)),
    replaceOrders: Boolean(existing.replaceOrders || incoming.replaceOrders),
    deletedOrderIds: delOrders,
    users: mergeByKey(existing.users, incoming.users, u => (u.email || String(u.id)).trim().toLowerCase(), new Set(delUsers)),
    replaceUsers: Boolean(existing.replaceUsers || incoming.replaceUsers),
    deletedUserIds: delUsers,
  };
}

function enqueueSyncOutbox(payload: SyncPayload): SyncPayload {
  const kind: 'auto' | 'manual' = manualSyncOnlyMode ? 'manual' : 'auto';
  const merged = mergeOutboxPayloads(loadOutbox(kind), payload);
  saveOutbox(merged, kind);
  return merged;
}

const DEFAULT_LAN_URLS = [
  'http://10.10.130.93:5173/api/sync',
  'http://10.10.131.201:5173/api/sync',
  'http://10.10.131.136:5173/api/sync',
  'http://10.10.131.94:5173/api/sync',
  'http://10.0.2.2:5173/api/sync',
  'http://localhost:5173/api/sync',
];

export function getSyncServerUrl(): string {
  return localStorage.getItem('da_sync_server_url') || 'http://10.10.130.93:5173';
}

export function setSyncServerUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, '').replace(/\/api\/sync$/, '');
  if (!clean) {
    localStorage.removeItem('da_sync_server_url');
  } else {
    localStorage.setItem('da_sync_server_url', clean);
  }
  syncFromServer(true);
}

function isLocalDevOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return window.location.port === '5173' && (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
  );
}

function isNativeCapacitorOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.port !== '5173')
  );
}

function getCandidateSyncEndpoints(includeDefaultLanFallback = false): string[] {
  if (typeof window === 'undefined') return [];
  const isHttpsPage = window.location.protocol === 'https:';
  const custom = localStorage.getItem('da_sync_server_url')?.trim();
  const list: string[] = [];

  if (isLocalDevOrigin()) {
    list.push(`${window.location.origin}/api/sync`);
  }

  if (custom) {
    const clean = custom.replace(/\/+$/, '').replace(/\/api\/sync$/, '');
    const full = `${clean}/api/sync`;
    if (!(isHttpsPage && full.startsWith('http://'))) {
      list.push(full);
    }
  }

  if (includeDefaultLanFallback && !isHttpsPage) {
    for (const u of DEFAULT_LAN_URLS) {
      if (isNativeCapacitorOrigin() && u.startsWith('http://localhost:5173')) continue;
      if (!list.includes(u)) list.push(u);
    }
  }
  return list;
}

// Sincronização direta com o Supabase Cloud retornando quais blocos tiveram sucesso e quais devem permanecer na fila offline
async function syncToSupabase(
  payload: SyncPayload,
  onStage?: (progress: SyncStageProgress) => void
): Promise<SyncPayload> {
  const remaining: SyncPayload = {};

  if (payload.responses && payload.responses.length > 0) {
    const count = payload.responses.length;
    onStage?.({
      stage: 'boletins',
      label: 'Boletins, Laudos e Fotos',
      activeLabel: `Sincronizando boletins (${count})...`,
      status: 'running',
      count,
    });
    try {
      const rows = payload.responses.map(r => ({
        id: r.id,
        form_id: r.formId,
        form_name: r.formName,
        category: r.category || 'Geral',
        unit: r.unit || 'SP',
        inspector_name: r.inspectorName,
        inspector_email: r.inspectorEmail || null,
        inspector_signature: r.inspectorSignature || null,
        submitted_at: r.submittedAt,
        answers: r.answers || {},
        fields_snapshot: r.fieldsSnapshot || [],
        attachments: r.attachments || [],
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from('form_responses').upsert(rows);
      if (error) {
        remaining.responses = payload.responses;
        onStage?.({
          stage: 'boletins',
          label: 'Boletins, Laudos e Fotos',
          activeLabel: 'Falha ao sincronizar boletins',
          status: 'error',
          count,
          detail: error.message,
        });
      } else {
        onStage?.({
          stage: 'boletins',
          label: 'Boletins, Laudos e Fotos',
          activeLabel: `${count} boletim(ns) sincronizado(s)`,
          status: 'done',
          count,
          syncedCount: count,
        });
      }
    } catch {
      remaining.responses = payload.responses;
      onStage?.({
        stage: 'boletins',
        label: 'Boletins, Laudos e Fotos',
        activeLabel: 'Falha ao sincronizar boletins',
        status: 'error',
        count,
      });
    }
  }

  const failedExpenses: InspectorExpense[] = [];
  const expenseCategories: Array<{
    key: ExpenseCategory;
    stage: 'combustivel' | 'alimentacao' | 'hotel';
    label: string;
    activeText: string;
    doneText: string;
  }> = [
    {
      key: 'combustivel',
      stage: 'combustivel',
      label: 'Combustível',
      activeText: 'Sincronizando combustível',
      doneText: 'Combustível sincronizado',
    },
    {
      key: 'alimentacao',
      stage: 'alimentacao',
      label: 'Alimentação',
      activeText: 'Sincronizando alimentação',
      doneText: 'Alimentação sincronizada',
    },
    {
      key: 'hotel',
      stage: 'hotel',
      label: 'Hotel / Hospedagem',
      activeText: 'Sincronizando hospedagem / hotel',
      doneText: 'Hotel sincronizado',
    },
  ];

  for (const cat of expenseCategories) {
    const slice = (payload.expenses || []).filter(e => e.category === cat.key);
    if (slice.length === 0) continue;

    onStage?.({
      stage: cat.stage,
      label: cat.label,
      activeLabel: `${cat.activeText} (${slice.length})...`,
      status: 'running',
      count: slice.length,
    });

    try {
      const rows = slice.map(e => ({
        id: e.id,
        category: e.category,
        valor: e.valor,
        description: e.description || '',
        unit: e.unit || 'SP',
        inspector_name: e.inspectorName,
        receipt: !!e.receipt,
        receipt_url: e.receiptUrl || null,
        receipt_name: e.receiptName || null,
        created_at: e.createdAt,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from('expenses').upsert(rows);
      if (error) {
        failedExpenses.push(...slice);
        onStage?.({
          stage: cat.stage,
          label: cat.label,
          activeLabel: `Erro ao enviar ${cat.label.toLowerCase()}`,
          status: 'error',
          count: slice.length,
          detail: error.message,
        });
      } else {
        onStage?.({
          stage: cat.stage,
          label: cat.label,
          activeLabel: `${cat.doneText} (${slice.length})`,
          status: 'done',
          count: slice.length,
          syncedCount: slice.length,
        });
      }
    } catch {
      failedExpenses.push(...slice);
      onStage?.({
        stage: cat.stage,
        label: cat.label,
        activeLabel: `Erro ao enviar ${cat.label.toLowerCase()}`,
        status: 'error',
        count: slice.length,
      });
    }
  }

  // Fallback para qualquer categoria de despesa fora das 3 principais
  const otherExpenses = (payload.expenses || []).filter(
    e => e.category !== 'combustivel' && e.category !== 'alimentacao' && e.category !== 'hotel'
  );
  if (otherExpenses.length > 0) {
    try {
      const rows = otherExpenses.map(e => ({
        id: e.id,
        category: e.category,
        valor: e.valor,
        description: e.description || '',
        unit: e.unit || 'SP',
        inspector_name: e.inspectorName,
        receipt: !!e.receipt,
        receipt_url: e.receiptUrl || null,
        receipt_name: e.receiptName || null,
        created_at: e.createdAt,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from('expenses').upsert(rows);
      if (error) failedExpenses.push(...otherExpenses);
    } catch {
      failedExpenses.push(...otherExpenses);
    }
  }
  if (failedExpenses.length > 0) {
    remaining.expenses = failedExpenses;
  }

  const orderOpsCount = (payload.orders?.length || 0) + (payload.deletedOrderIds?.length || 0);
  if (orderOpsCount > 0) {
    onStage?.({
      stage: 'ordens',
      label: 'Ordens de Serviço e Rotas GPS',
      activeLabel: `Sincronizando ordens de serviço (${orderOpsCount})...`,
      status: 'running',
      count: orderOpsCount,
    });
  }
  let ordersHadError = false;

  try {
    if (payload.orders && payload.orders.length > 0) {
      const rows = payload.orders.map(o => ({
        id: o.id,
        code: o.code,
        client: o.client,
        location: o.location,
        inspector: o.inspector,
        inspector_email: o.inspectorEmail || null,
        type: o.type || 'Inspeção',
        form_id: o.formId || null,
        unit: o.unit || 'SP',
        status: o.status,
        date: o.date,
        start_time: o.StartTime || null,
        end_time: o.EndTime || null,
        progress: o.progress || 0,
        notes: o.notes || null,
        response_id: o.responseId || null,
        recorded_gps_trail: o.recordedGpsTrail || [],
        traveled_km: o.traveledKm || 0,
        started_at: o.startedAt || null,
        finished_at: o.finishedAt || null,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from('service_orders').upsert(rows);
      if (error) {
        ordersHadError = true;
        remaining.orders = payload.orders;
        remaining.replaceOrders = payload.replaceOrders;
      }
    }
  } catch {
    if (payload.orders?.length) {
      ordersHadError = true;
      remaining.orders = payload.orders;
      remaining.replaceOrders = payload.replaceOrders;
    }
  }

  try {
    if (payload.deletedOrderIds && payload.deletedOrderIds.length > 0) {
      const { error } = await supabase.from('service_orders').delete().in('id', payload.deletedOrderIds);
      if (error) {
        ordersHadError = true;
        remaining.deletedOrderIds = payload.deletedOrderIds;
      }
    }
  } catch {
    if (payload.deletedOrderIds?.length) {
      ordersHadError = true;
      remaining.deletedOrderIds = payload.deletedOrderIds;
    }
  }

  if (orderOpsCount > 0) {
    onStage?.({
      stage: 'ordens',
      label: 'Ordens de Serviço e Rotas GPS',
      activeLabel: ordersHadError
        ? 'Erro ao enviar ordens de serviço'
        : `${orderOpsCount} ordem(ns) sincronizada(s)`,
      status: ordersHadError ? 'error' : 'done',
      count: orderOpsCount,
      syncedCount: ordersHadError ? 0 : orderOpsCount,
    });
  }

  try {
    if (payload.clients && payload.clients.length > 0) {
      const rows = payload.clients.map(c => ({
        id: c.id,
        company_name: c.companyName,
        cnpj: c.cnpj || null,
        contact_name: c.contactName || null,
        email: c.email || null,
        phone: c.phone || null,
        address: c.address || null,
        active_ovs: c.activeOvs || 0,
        unit: c.unit || 'SP',
        status: c.status || 'ativo',
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from('clients').upsert(rows);
      if (error) {
        remaining.clients = payload.clients;
        remaining.replaceClients = payload.replaceClients;
      }
    }
  } catch {
    if (payload.clients?.length) {
      remaining.clients = payload.clients;
      remaining.replaceClients = payload.replaceClients;
    }
  }

  try {
    if (payload.deletedClientIds && payload.deletedClientIds.length > 0) {
      const { error } = await supabase.from('clients').delete().in('id', payload.deletedClientIds);
      if (error) remaining.deletedClientIds = payload.deletedClientIds;
    }
  } catch {
    if (payload.deletedClientIds?.length) remaining.deletedClientIds = payload.deletedClientIds;
  }

  if ((payload.forms && payload.forms.length > 0) || (payload.deletedFormIds && payload.deletedFormIds.length > 0)) {
    pushingFormsInFlight += 1;
    try {
      if (payload.forms && payload.forms.length > 0) {
        const rows = payload.forms.map(f => ({
          id: f.id,
          name: f.name,
          description: f.description || '',
          category: f.category || 'Geral',
          unit: f.unit || 'TODAS',
          status: f.status || 'published',
          color: f.color || 'blue',
          fields: f.fields || [],
          updated_at: new Date().toISOString(),
        }));
        const { error } = await supabase.from('forms').upsert(rows);
        if (error) {
          remaining.forms = payload.forms;
          remaining.replaceForms = payload.replaceForms;
        }
      }
      if (payload.deletedFormIds && payload.deletedFormIds.length > 0) {
        const { error } = await supabase.from('forms').delete().in('id', payload.deletedFormIds);
        if (error) remaining.deletedFormIds = payload.deletedFormIds;
      }
    } catch {
      if (payload.forms?.length) {
        remaining.forms = payload.forms;
        remaining.replaceForms = payload.replaceForms;
      }
      if (payload.deletedFormIds?.length) remaining.deletedFormIds = payload.deletedFormIds;
    } finally {
      pushingFormsInFlight = Math.max(0, pushingFormsInFlight - 1);
    }
  }

  try {
    if (payload.users && payload.users.length > 0) {
      const syncableUsers = payload.users.filter(u => u && u.email && u.updatedAt && u.updatedAt > 0);
      if (syncableUsers.length > 0) {
        const results = await Promise.allSettled(
          syncableUsers.map(u =>
            supabase
              .from('profiles')
              .update({
                name: u.name,
                role: u.role,
                status: u.status,
                company: u.company || null,
                unit: u.unit || 'SP',
                must_change_password: u.mustChangePassword,
                password_changed_at: u.passwordChangedAt || null,
                updated_at: new Date().toISOString(),
              })
              .eq('email', u.email.trim().toLowerCase())
          )
        );
        const failedUsers = syncableUsers.filter((_, idx) => {
          const r = results[idx];
          return r.status === 'rejected' || Boolean(r.value?.error);
        });
        if (failedUsers.length > 0) {
          remaining.users = failedUsers;
        }
      }
    }
    if (payload.deletedUserIds && payload.deletedUserIds.length > 0) {
      const { error } = await supabase.from('profiles').delete().in('id', payload.deletedUserIds);
      if (error) remaining.deletedUserIds = payload.deletedUserIds;
    }
  } catch {
    if (payload.users?.length) remaining.users = payload.users;
    if (payload.deletedUserIds?.length) remaining.deletedUserIds = payload.deletedUserIds;
  }

  return remaining;
}

let flushInFlight: Promise<boolean> | null = null;

async function flushOutboxToSupabase(
  onStage?: (progress: SyncStageProgress) => void,
  includeManual = false
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (flushInFlight) {
    if (!includeManual) return flushInFlight;
    await flushInFlight.catch(() => {});
  }
  flushInFlight = (async () => {
    const autoOutbox = loadOutbox('auto');
    const manualOutbox = includeManual ? loadOutbox('manual') : createEmptyOutbox();
    const combinedOutbox = includeManual ? mergeOutboxPayloads(autoOutbox, manualOutbox) : autoOutbox;
    if (!hasOutboxEntries(combinedOutbox)) return true;

    const remaining = await syncToSupabase(combinedOutbox, onStage);

    // Preserva mutações que possam ter entrado durante o await
    const latestAuto = loadOutbox('auto');
    saveOutbox(subtractCompletedFromOutbox(latestAuto, autoOutbox, remaining), 'auto');

    if (includeManual) {
      const latestManual = loadOutbox('manual');
      saveOutbox(subtractCompletedFromOutbox(latestManual, manualOutbox, remaining), 'manual');
    }

    return !hasOutboxEntries(remaining);
  })().finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}

function subtractCompletedFromOutbox(latest: SyncPayload, attempted: SyncPayload, remaining: SyncPayload): SyncPayload {
  const filterPending = <T extends Record<string, any>>(
    latestArr: T[] | undefined,
    attemptedArr: T[] | undefined,
    remainingArr: T[] | undefined,
    keyFn: (x: T) => string
  ): T[] | undefined => {
    if (!latestArr || latestArr.length === 0) return remainingArr;
    const remKeys = new Set((remainingArr || []).map(keyFn));
    const attKeys = new Set((attemptedArr || []).map(keyFn));
    const kept = latestArr.filter(item => {
      const k = keyFn(item);
      if (remKeys.has(k)) return true;
      if (!attKeys.has(k)) return true;
      const attItem = attemptedArr?.find(a => keyFn(a) === k);
      return attItem !== undefined && JSON.stringify(attItem) !== JSON.stringify(item);
    });
    return kept.length > 0 ? kept : undefined;
  };

  const filterDelIds = (latestIds?: string[], attemptedIds?: string[], remainingIds?: string[]): string[] | undefined => {
    const rem = new Set((remainingIds || []).map(String));
    const att = new Set((attemptedIds || []).map(String));
    const set = new Set<string>(rem);
    latestIds?.forEach(id => {
      const s = String(id);
      if (!att.has(s) || rem.has(s)) set.add(s);
    });
    return set.size > 0 ? Array.from(set) : undefined;
  };

  return {
    forms: filterPending(latest.forms, attempted.forms, remaining.forms, f => f.id),
    replaceForms: remaining.replaceForms,
    deletedFormIds: filterDelIds(latest.deletedFormIds, attempted.deletedFormIds, remaining.deletedFormIds),
    responses: filterPending(latest.responses, attempted.responses, remaining.responses, r => r.id),
    expenses: filterPending(latest.expenses, attempted.expenses, remaining.expenses, e => e.id),
    clients: filterPending(latest.clients, attempted.clients, remaining.clients, c => c.id),
    replaceClients: remaining.replaceClients,
    deletedClientIds: filterDelIds(latest.deletedClientIds, attempted.deletedClientIds, remaining.deletedClientIds),
    orders: filterPending(latest.orders, attempted.orders, remaining.orders, o => o.id),
    replaceOrders: remaining.replaceOrders,
    deletedOrderIds: filterDelIds(latest.deletedOrderIds, attempted.deletedOrderIds, remaining.deletedOrderIds),
    users: filterPending(latest.users, attempted.users, remaining.users, u => (u.email || String(u.id)).trim().toLowerCase()),
    replaceUsers: remaining.replaceUsers,
    deletedUserIds: filterDelIds(latest.deletedUserIds, attempted.deletedUserIds, remaining.deletedUserIds),
  };
}

function getSupabaseSeenMap(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('da_supabase_tables_seen_v1');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function markSupabaseTableSeen(table: string): void {
  if (typeof window === 'undefined') return;
  try {
    const map = getSupabaseSeenMap();
    if (!map[table]) {
      map[table] = true;
      localStorage.setItem('da_supabase_tables_seen_v1', JSON.stringify(map));
    }
  } catch {
    // ignore
  }
}

async function syncFromSupabase(options?: { flushOutbox?: boolean }): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    // 1. Garante envio de pendências antes de puxar estado do servidor (salvo quando modo manual aguarda clique do inspetor)
    const shouldFlush = options?.flushOutbox ?? !manualSyncOnlyMode;
    if (shouldFlush) {
      await flushOutboxToSupabase();
    }

    let hasData = false;
    const incoming: any = { authoritativeFromSupabase: true };
    const seen = getSupabaseSeenMap();

    const [respRes, expRes, ordRes, cliRes, formRes, profRes] = await Promise.allSettled([
      supabase.from('form_responses').select('*').order('submitted_at', { ascending: false }).limit(200),
      supabase.from('expenses').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('service_orders').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('clients').select('*').limit(200),
      supabase.from('forms').select('*').limit(100),
      supabase.from('profiles').select('*').limit(200),
    ]);

    if (respRes.status === 'fulfilled' && !respRes.value.error && Array.isArray(respRes.value.data)) {
      if (respRes.value.data.length > 0 || seen.responses) {
        if (respRes.value.data.length > 0) markSupabaseTableSeen('responses');
        incoming.responses = respRes.value.data.map((r: any) => ({
          id: r.id,
          formId: r.form_id,
          formName: r.form_name,
          category: r.category,
          unit: (r.unit as OperationalUnit) || 'SP',
          inspectorName: r.inspector_name,
          inspectorEmail: r.inspector_email || undefined,
          inspectorSignature: r.inspector_signature,
          submittedAt: r.submitted_at,
          answers: r.answers || {},
          fieldsSnapshot: r.fields_snapshot || [],
          attachments: r.attachments || [],
        }));
        hasData = true;
      }
    }

    if (expRes.status === 'fulfilled' && !expRes.value.error && Array.isArray(expRes.value.data)) {
      if (expRes.value.data.length > 0 || seen.expenses) {
        if (expRes.value.data.length > 0) markSupabaseTableSeen('expenses');
        incoming.expenses = expRes.value.data.map((e: any) => ({
          id: e.id,
          category: e.category,
          valor: Number(e.valor) || 0,
          description: e.description || '',
          unit: (e.unit as OperationalUnit) || 'SP',
          inspectorName: e.inspector_name,
          createdAt: e.created_at,
          receipt: !!e.receipt,
          receiptUrl: e.receipt_url,
          receiptName: e.receipt_name,
        }));
        hasData = true;
      }
    }

    if (ordRes.status === 'fulfilled' && !ordRes.value.error && Array.isArray(ordRes.value.data)) {
      if (ordRes.value.data.length > 0 || seen.orders) {
        if (ordRes.value.data.length > 0) markSupabaseTableSeen('orders');
        incoming.orders = ordRes.value.data.map((o: any) => ({
          id: o.id,
          code: o.code,
          client: o.client,
          location: o.location,
          inspector: o.inspector,
          inspectorEmail: o.inspector_email,
          type: o.type,
          formId: o.form_id,
          unit: (o.unit as OperationalUnit) || 'SP',
          status: o.status,
          date: o.date,
          StartTime: o.start_time,
          EndTime: o.end_time,
          progress: Number(o.progress) || 0,
          notes: o.notes,
          responseId: o.response_id,
          recordedGpsTrail: o.recorded_gps_trail || [],
          traveledKm: Number(o.traveled_km) || 0,
          startedAt: o.started_at,
          finishedAt: o.finished_at,
        }));
        hasData = true;
      }
    }

    if (cliRes.status === 'fulfilled' && !cliRes.value.error && Array.isArray(cliRes.value.data)) {
      if (cliRes.value.data.length > 0 || seen.clients) {
        if (cliRes.value.data.length > 0) markSupabaseTableSeen('clients');
        incoming.clients = cliRes.value.data.map((c: any) => ({
          id: c.id,
          companyName: c.company_name,
          cnpj: c.cnpj,
          contactName: c.contact_name,
          email: c.email,
          phone: c.phone,
          address: c.address,
          activeOvs: Number(c.active_ovs) || 0,
          unit: (c.unit as OperationalUnit) || 'SP',
          status: c.status,
          createdAt: c.created_at,
        }));
        hasData = true;
      }
    }

    if (
      pushingFormsInFlight === 0 &&
      Date.now() >= formsMutationLockUntil &&
      formRes.status === 'fulfilled' &&
      !formRes.value.error &&
      Array.isArray(formRes.value.data) &&
      formRes.value.data.length > 0
    ) {
      incoming.forms = formRes.value.data.map((f: any) => ({
        id: f.id,
        name: f.name,
        description: f.description || '',
        category: f.category || 'Geral',
        unit: (f.unit as OperationalUnit) || 'TODAS',
        createdAt: f.created_at,
        fields: f.fields || [],
        status: f.status || 'published',
        color: f.color || 'blue',
      }));
      hasData = true;
    }

    if (profRes.status === 'fulfilled' && !profRes.value.error && Array.isArray(profRes.value.data) && profRes.value.data.length > 0) {
      incoming.users = profRes.value.data.map((p: any) => {
        const updatedTs = p.updated_at ? Date.parse(p.updated_at) : 0;
        const changedTs = p.password_changed_at ? Date.parse(p.password_changed_at) : 0;
        return {
          id: p.id,
          name: p.name,
          email: p.email,
          password: '',
          role: p.role || 'inspetor',
          status: p.status || 'ativo',
          company: p.company || undefined,
          unit: (p.unit as OperationalUnit) || 'SP',
          mustChangePassword: Boolean(p.must_change_password),
          passwordChangedAt: p.password_changed_at || undefined,
          updatedAt: !Number.isNaN(updatedTs) && updatedTs > 0 ? updatedTs : (!Number.isNaN(changedTs) ? changedTs : 0),
        };
      });
      hasData = true;
    }

    if (hasData) {
      applyServerSyncData(incoming);
      return true;
    }
  } catch {
    // Offline ou tabelas ainda não criadas
  }
  return false;
}

export async function pushSyncToServer(
  payload: SyncPayload,
  options?: { force?: boolean }
): Promise<boolean> {
  const safePayload: SyncPayload = payload.users
    ? { ...payload, users: sanitizeUsersForStorage(payload.users) }
    : payload;

  enqueueSyncOutbox(safePayload);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  // No modo manual do Inspetor, mantém na fila local até o usuário clicar em "Sincronizar"
  if (manualSyncOnlyMode && !options?.force) {
    return false;
  }

  // 1. Tenta enviar fila acumulada ao Supabase Cloud
  const supabaseOk = await flushOutboxToSupabase();

  // 2. Envia também para servidor local LAN caso ativo
  const endpoints = getCandidateSyncEndpoints(isLocalDevOrigin());
  let lanOk = false;
  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(safePayload),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        applyServerSyncData(data);
        lanOk = true;
        break;
      }
    } catch {
      // Tenta o próximo endpoint
    }
  }
  return supabaseOk || lanOk;
}

let activeSyncPromise: Promise<boolean> | null = null;

export async function syncFromServer(
  optionsOrForce: boolean | { forceLanDiscovery?: boolean; flushOutbox?: boolean } = false
): Promise<boolean> {
  const forceLanDiscovery = typeof optionsOrForce === 'boolean' ? optionsOrForce : Boolean(optionsOrForce.forceLanDiscovery);
  const flushOutbox = typeof optionsOrForce === 'boolean' ? undefined : optionsOrForce.flushOutbox;

  if (typeof navigator !== 'undefined' && navigator.onLine === false && !forceLanDiscovery) {
    return false;
  }

  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    // 1. Puxa dados do Supabase Cloud (e envia pendências se autorizado)
    const supabaseOk = await syncFromSupabase({ flushOutbox });

    // 2. Somente consulta endpoints LAN se estiver em ambiente local/configurado ou se Supabase falhou no APK
    const includeFallback = forceLanDiscovery || (!supabaseOk && isNativeCapacitorOrigin());
    const endpoints = getCandidateSyncEndpoints(includeFallback);
    if (endpoints.length === 0) {
      return supabaseOk;
    }

    try {
      const results = await Promise.allSettled(
        endpoints.map(async (url) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 700);
          try {
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) throw new Error('not ok');
            const data = await res.json();
            return { url, data };
          } finally {
            clearTimeout(timer);
          }
        })
      );

      const winner = results.find(
        (r): r is PromiseFulfilledResult<{ url: string; data: any }> => r.status === 'fulfilled'
      );

      if (winner) {
        const { url, data } = winner.value;
        applyServerSyncData(data);
        const localUsers = sanitizeUsersForStorage(getAllRawSystemUsers());
        const serverUsers: SystemUser[] = Array.isArray(data.users) ? data.users : [];
        const hasNewerLocalUser = localUsers.some(lu => {
          const luRank = getUserRank(lu);
          if (luRank <= 0) return false;
          const su = serverUsers.find(s => s.email?.trim().toLowerCase() === lu.email?.trim().toLowerCase());
          return !su || luRank > getUserRank(su);
        });

        if (((!data.forms || data.forms.length === 0) && getAllRawForms().length > 0) || hasNewerLocalUser || serverUsers.length === 0) {
          fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              forms: getAllRawForms(),
              responses: getAllRawFormResponses(),
              expenses: getAllRawExpenses(),
              clients: getAllRawClients(),
              orders: getAllRawServiceOrders(),
              users: localUsers,
            }),
          }).catch(() => {});
        }
        return true;
      }
    } catch {
      // Offline ou sem servidor LAN ativo
    }
    return supabaseOk;
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

/**
 * Executa sincronização explícita disparada pelo botão "Sincronizar":
 * envia toda a fila acumulada por etapas (boletins, O.S., combustível, alimentação, hotel)
 * e baixa atualizações do servidor.
 */
export async function syncPendingNow(
  forceLanDiscovery = false,
  onStage?: (progress: SyncStageProgress) => void
): Promise<{ ok: boolean; syncedCount: number; remainingCount: number; offline: boolean }> {
  const beforeCount = getPendingSyncCount();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      syncedCount: 0,
      remainingCount: beforeCount,
      offline: true,
    };
  }

  let pushOk = true;
  if (beforeCount > 0) {
    const pendingBox = loadCombinedOutbox();
    pushOk = await flushOutboxToSupabase(onStage, true);

    // Também tenta servidor LAN configurado caso ativo
    const endpoints = getCandidateSyncEndpoints(forceLanDiscovery || isLocalDevOrigin());
    for (const url of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pendingBox),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          applyServerSyncData(data);
          pushOk = true;
          break;
        }
      } catch {
        // tenta próximo endpoint
      }
    }
  }

  onStage?.({
    stage: 'atualizacoes',
    label: 'Atualizações da Central',
    activeLabel: 'Baixando atualizações e novas O.S. da Central...',
    status: 'running',
    count: 1,
  });
  const pullOk = await syncFromServer({ forceLanDiscovery, flushOutbox: false });
  onStage?.({
    stage: 'atualizacoes',
    label: 'Atualizações da Central',
    activeLabel: pullOk ? 'Central atualizada' : 'Sem novidades ou servidor indisponível',
    status: pullOk ? 'done' : 'error',
    count: 1,
    syncedCount: pullOk ? 1 : 0,
  });

  const remainingCount = getPendingSyncCount();
  const syncedCount = Math.max(0, beforeCount - remainingCount);

  return {
    ok: (pushOk || pullOk) && remainingCount === 0,
    syncedCount,
    remainingCount,
    offline: false,
  };
}

function applyServerSyncData(data: any): void {
  if (!data) return;
  const outbox = loadCombinedOutbox();
  const isAuthoritative = Boolean(data.authoritativeFromSupabase);
  const deleted = getDeletedRegistry();

  if (
    pushingFormsInFlight === 0 &&
    Date.now() >= formsMutationLockUntil &&
    Array.isArray(data.forms) &&
    data.forms.length > 0
  ) {
    const deletedFormSet = new Set(deleted.forms);
    const pendingForms = outbox.forms || [];
    const formMap = new Map<string, InspectionForm>();
    data.forms.forEach((f: any) => {
      if (f && !deletedFormSet.has(String(f.id))) {
        formMap.set(f.id, { ...f, unit: f.unit || 'TODAS' });
      }
    });
    pendingForms.forEach(f => {
      if (f && !deletedFormSet.has(String(f.id))) {
        formMap.set(f.id, { ...f, unit: f.unit || 'TODAS' });
      }
    });
    const rawForms = ensureBuiltInForms(Array.from(formMap.values()));
    idbSet(STORAGE_KEY, rawForms).catch(() => {});
    const currentStr = localStorage.getItem(STORAGE_KEY);
    const nextStr = JSON.stringify(rawForms);
    if (currentStr !== nextStr) {
      try { localStorage.setItem(STORAGE_KEY, nextStr); } catch { /* ignore */ }
      window.dispatchEvent(new Event(FORMS_CHANGE_EVENT));
    }
  }

  if (Array.isArray(data.users) && data.users.length > 0) {
    const deletedUserSet = new Set(deleted.users);
    const currentLocal = getAllRawSystemUsers();
    const mergedUsers = mergeSystemUsersList(currentLocal, data.users).filter(
      u => !deletedUserSet.has(String(u.id))
    );
    const storageSafe = sanitizeUsersForStorage(mergedUsers);
    memoryUsers = mergedUsers;
    try {
      const currentStr = localStorage.getItem(USERS_STORAGE_KEY);
      const nextStr = JSON.stringify(storageSafe);
      if (currentStr !== nextStr) {
        localStorage.setItem(USERS_STORAGE_KEY, nextStr);
        window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
      }
    } catch {
      window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
    }
  }

  if (Array.isArray(data.responses)) {
    const localResponses = getAllRawFormResponses();
    const pendingResp = outbox.responses || [];
    const map = new Map<string, FormResponse>();
    if (!isAuthoritative) {
      for (const r of localResponses) {
        if (r && r.id !== 'resp_default_001') map.set(r.id, { ...r, unit: r.unit || 'SP' });
      }
    }
    for (const r of data.responses) {
      if (r && r.id !== 'resp_default_001') map.set(r.id, { ...r, unit: r.unit || 'SP' });
    }
    for (const r of pendingResp) {
      if (r && r.id !== 'resp_default_001') map.set(r.id, { ...r, unit: r.unit || 'SP' });
    }
    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
    const prevCount = memoryResponses ? memoryResponses.length : 0;
    memoryResponses = merged;
    idbSet(RESPONSES_STORAGE_KEY, merged).catch(() => {});
    try {
      const currentStr = localStorage.getItem(RESPONSES_STORAGE_KEY);
      const nextStr = JSON.stringify(merged);
      if (currentStr !== nextStr) {
        localStorage.setItem(RESPONSES_STORAGE_KEY, nextStr);
        window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
      } else if (merged.length !== prevCount) {
        window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
      }
    } catch {
      window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
    }
  }

  if (Array.isArray(data.expenses)) {
    const localExpenses = getAllRawExpenses();
    const pendingExp = outbox.expenses || [];
    const map = new Map<string, InspectorExpense>();
    if (!isAuthoritative) {
      for (const e of localExpenses) map.set(e.id, { ...e, unit: e.unit || 'SP' });
    }
    for (const e of data.expenses) map.set(e.id, { ...e, unit: e.unit || 'SP' });
    for (const e of pendingExp) map.set(e.id, { ...e, unit: e.unit || 'SP' });
    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const prevCount = memoryExpenses ? memoryExpenses.length : 0;
    memoryExpenses = merged;
    idbSet(EXPENSES_STORAGE_KEY, merged).catch(() => {});
    try {
      const currentStr = localStorage.getItem(EXPENSES_STORAGE_KEY);
      const nextStr = JSON.stringify(merged);
      if (currentStr !== nextStr) {
        localStorage.setItem(EXPENSES_STORAGE_KEY, nextStr);
        window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
      } else if (merged.length !== prevCount) {
        window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
      }
    } catch {
      window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
    }
  }

  if (Array.isArray(data.clients)) {
    const deletedCliSet = new Set([...deleted.clients, ...(outbox.deletedClientIds || []).map(String)]);
    const localClients = getAllRawClients();
    const pendingCli = outbox.clients || [];
    const map = new Map<string, SystemClient>();
    if (!isAuthoritative && !outbox.replaceClients) {
      for (const c of localClients) {
        if (c && !deletedCliSet.has(String(c.id))) map.set(c.id, { ...c, unit: c.unit || 'SP' });
      }
    }
    for (const c of data.clients) {
      if (c && !deletedCliSet.has(String(c.id))) map.set(c.id, { ...c, unit: c.unit || 'SP' });
    }
    for (const c of pendingCli) {
      if (c && !deletedCliSet.has(String(c.id))) map.set(c.id, { ...c, unit: c.unit || 'SP' });
    }
    const merged = Array.from(map.values());
    const prevCount = memoryClients ? memoryClients.length : 0;
    memoryClients = merged;
    idbSet(CLIENTS_STORAGE_KEY, merged).catch(() => {});
    try {
      const currentStr = localStorage.getItem(CLIENTS_STORAGE_KEY);
      const nextStr = JSON.stringify(merged);
      if (currentStr !== nextStr) {
        localStorage.setItem(CLIENTS_STORAGE_KEY, nextStr);
        window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
      } else if (merged.length !== prevCount) {
        window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
      }
    } catch {
      window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
    }
  }

  if (Array.isArray(data.orders)) {
    const deletedOrdSet = new Set([...deleted.orders, ...(outbox.deletedOrderIds || []).map(String)]);
    const localOrders = getAllRawServiceOrders();
    const pendingOrd = outbox.orders || [];
    const map = new Map<string, ServiceOrder>();
    if (!isAuthoritative && !outbox.replaceOrders) {
      for (const o of localOrders) {
        if (o && !deletedOrdSet.has(String(o.id))) map.set(o.id, { ...o, unit: o.unit || 'SP' });
      }
    }
    for (const o of data.orders) {
      if (o && !deletedOrdSet.has(String(o.id))) map.set(o.id, { ...o, unit: o.unit || 'SP' });
    }
    for (const o of pendingOrd) {
      if (o && !deletedOrdSet.has(String(o.id))) map.set(o.id, { ...o, unit: o.unit || 'SP' });
    }
    const merged = Array.from(map.values());
    const prevCount = memoryOrders ? memoryOrders.length : 0;
    memoryOrders = merged;
    idbSet(ORDERS_STORAGE_KEY, merged).catch(() => {});
    try {
      const currentStr = localStorage.getItem(ORDERS_STORAGE_KEY);
      const nextStr = JSON.stringify(merged);
      if (currentStr !== nextStr) {
        localStorage.setItem(ORDERS_STORAGE_KEY, nextStr);
        window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
      } else if (merged.length !== prevCount) {
        window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
      }
    } catch {
      window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
    }
  }
}

// Iniciar carregamento IndexedDB, polling automático e escuta entre abas
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) window.dispatchEvent(new Event(FORMS_CHANGE_EVENT));
    if (e.key === RESPONSES_STORAGE_KEY) {
      memoryResponses = null;
      window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
    }
    if (e.key === EXPENSES_STORAGE_KEY) {
      memoryExpenses = null;
      window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
    }
    if (e.key === CLIENTS_STORAGE_KEY) {
      memoryClients = null;
      window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
    }
    if (e.key === ORDERS_STORAGE_KEY) {
      memoryOrders = null;
      window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
    }
    if (e.key === USERS_STORAGE_KEY) {
      memoryUsers = null;
      window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
    }
    if (e.key === OUTBOX_STORAGE_KEY) {
      memoryOutbox = null;
      window.dispatchEvent(new Event(OUTBOX_CHANGE_EVENT));
    }
    if (e.key === MANUAL_OUTBOX_STORAGE_KEY) {
      memoryManualOutbox = null;
      window.dispatchEvent(new Event(OUTBOX_CHANGE_EVENT));
    }
  });

  // Hidratação assíncrona inicial a partir do IndexedDB (suporte a outbox offline, fila manual e laudos pesados)
  (async () => {
    try {
      const [idbForms, idbOutbox, idbManualOutbox, idbResp, idbExp, idbOrd, idbCli, idbUsers, idbOsSeq] = await Promise.all([
        idbGet<InspectionForm[]>(STORAGE_KEY),
        idbGet<SyncPayload>(OUTBOX_STORAGE_KEY),
        idbGet<SyncPayload>(MANUAL_OUTBOX_STORAGE_KEY),
        idbGet<FormResponse[]>(RESPONSES_STORAGE_KEY),
        idbGet<InspectorExpense[]>(EXPENSES_STORAGE_KEY),
        idbGet<ServiceOrder[]>(ORDERS_STORAGE_KEY),
        idbGet<SystemClient[]>(CLIENTS_STORAGE_KEY),
        idbGet<SystemUser[]>(USERS_STORAGE_KEY),
        idbGet<{ year: number; seq: number }>(OS_SEQUENCE_STORAGE_KEY),
      ]);
      if (idbOsSeq && typeof idbOsSeq.year === 'number' && typeof idbOsSeq.seq === 'number') {
        const localSeq = loadOsSequence();
        if (idbOsSeq.year === localSeq.year && idbOsSeq.seq > localSeq.seq) {
          persistOsSequence({ year: localSeq.year, seq: Math.floor(idbOsSeq.seq) });
        }
      }
      if (idbOutbox && hasOutboxEntries(idbOutbox)) {
        const mergedOutbox = mergeOutboxPayloads(idbOutbox, loadOutbox('auto'));
        saveOutbox(mergedOutbox, 'auto');
      }
      if (idbManualOutbox && hasOutboxEntries(idbManualOutbox)) {
        const mergedManual = mergeOutboxPayloads(idbManualOutbox, loadOutbox('manual'));
        saveOutbox(mergedManual, 'manual');
      }
      if (Array.isArray(idbUsers) && idbUsers.length > 0) {
        const mergedUsers = mergeSystemUsersList(getAllRawSystemUsers(), idbUsers);
        memoryUsers = mergedUsers;
        try { localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(sanitizeUsersForStorage(mergedUsers))); } catch {}
        window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
      }
      if (Array.isArray(idbForms) && idbForms.length > 0) {
        const currentRaw = getAllRawForms();
        const formMap = new Map<string, InspectionForm>();
        for (const f of currentRaw) if (f) formMap.set(f.id, f);
        for (const f of idbForms) if (f) formMap.set(f.id, f);
        const mergedForms = ensureBuiltInForms(Array.from(formMap.values()));
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(mergedForms)); } catch {}
        window.dispatchEvent(new Event(FORMS_CHANGE_EVENT));
      }
      if (Array.isArray(idbResp) && idbResp.length > 0) {
        const local = getAllRawFormResponses();
        const map = new Map<string, FormResponse>();
        for (const r of local) if (r && r.id !== 'resp_default_001') map.set(r.id, r);
        for (const r of idbResp) if (r && r.id !== 'resp_default_001') map.set(r.id, r);
        memoryResponses = Array.from(map.values()).sort(
          (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
        );
        window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
      }
      if (Array.isArray(idbExp) && idbExp.length > 0) {
        const local = getAllRawExpenses();
        const map = new Map<string, InspectorExpense>();
        for (const e of local) map.set(e.id, e);
        for (const e of idbExp) map.set(e.id, e);
        memoryExpenses = Array.from(map.values());
        window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
      }
      if (Array.isArray(idbOrd) && idbOrd.length > 0) {
        const local = getAllRawServiceOrders();
        const map = new Map<string, ServiceOrder>();
        for (const o of local) map.set(o.id, o);
        for (const o of idbOrd) map.set(o.id, o);
        memoryOrders = Array.from(map.values());
        window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
      }
      if (Array.isArray(idbCli) && idbCli.length > 0) {
        const local = getAllRawClients();
        const map = new Map<string, SystemClient>();
        for (const c of local) map.set(c.id, c);
        for (const c of idbCli) map.set(c.id, c);
        memoryClients = Array.from(map.values());
        window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
      }
    } catch {
      // ignore
    }

    // Sincronizar dados iniciais (pula se offline ou no modo manual do inspetor)
    if (!manualSyncOnlyMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      syncFromServer();
    }
  })();

  // Sincronização em tempo real via Supabase Realtime + retomada de foco/rede (suspensa no modo manual do inspetor)
  try {
    supabase
      .channel('da-realtime-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'forms' }, () => {
        if (!manualSyncOnlyMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) syncFromServer();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_orders' }, () => {
        if (!manualSyncOnlyMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) syncFromServer();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'form_responses' }, () => {
        if (!manualSyncOnlyMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) syncFromServer();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, () => {
        if (!manualSyncOnlyMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) syncFromServer();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, () => {
        if (!manualSyncOnlyMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) syncFromServer();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        if (!manualSyncOnlyMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) syncFromServer();
      })
      .subscribe();
  } catch {
    // ignore se Realtime estiver indisponível
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !manualSyncOnlyMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      syncFromServer();
    }
  });
  window.addEventListener('online', () => {
    if (!manualSyncOnlyMode) {
      syncFromServer();
    }
  });

  // Polling de retaguarda leve (15s) ativo apenas fora do modo manual do inspetor e quando online e visível
  setInterval(() => {
    if (
      !manualSyncOnlyMode &&
      document.visibilityState === 'visible' &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      syncFromServer();
    }
  }, 15000);
}

export function newFormField(type: FieldType = 'text'): FormField {
  const hasOptions = ['radio', 'checkbox', 'select'].includes(type);
  return {
    id: 'field_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    type,
    label: '',
    required: false,
    placeholder: '',
    options: hasOptions
      ? [
          { id: 'opt_a_' + Date.now(), label: 'Opção 1' },
          { id: 'opt_b_' + Date.now(), label: 'Opção 2' },
        ]
      : [],
  };
}
