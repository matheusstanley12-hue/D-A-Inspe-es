import { supabase } from '../supabaseClient';
import { idbGet, idbSet } from '../utils/idbStorage';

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
  ];
}

// -------- API pública de Formulários --------
export function getAllRawForms(): InspectionForm[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored) as InspectionForm[];
  } catch { /* ignore */ }
  const defaults = getDefaultForms();
  try {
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

export function saveForms(forms: InspectionForm[]): void {
  const current = getActiveUnit();
  const all = getAllRawForms();
  const otherUnitsForms = current === 'TODAS'
    ? []
    : all.filter(f => !matchesUnit(f.unit, current));

  const stamped = forms.map(f => ({
    ...f,
    unit: f.unit || (current === 'TODAS' ? 'TODAS' : current),
  }));

  const map = new Map<string, InspectionForm>();
  otherUnitsForms.forEach(f => map.set(f.id, f));
  stamped.forEach(f => map.set(f.id, f));
  const finalForms = Array.from(map.values());

  idbSet(STORAGE_KEY, finalForms).catch(() => {});
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(finalForms));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(FORMS_CHANGE_EVENT));
  pushSyncToServer({ forms: finalForms, replaceForms: true });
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

let memoryResponses: FormResponse[] | null = null;
let memoryExpenses: InspectorExpense[] | null = null;
let memoryClients: SystemClient[] | null = null;
let memoryOrders: ServiceOrder[] | null = null;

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
  ];
}

export function getAllRawFormResponses(): FormResponse[] {
  if (memoryResponses) return memoryResponses;
  const defaults = getDefaultFormResponses();
  try {
    const stored = localStorage.getItem(RESPONSES_STORAGE_KEY);
    if (stored) {
      const all = (JSON.parse(stored) as FormResponse[]).filter(r => r && r.id !== 'resp_default_001');
      const map = new Map<string, FormResponse>();
      defaults.forEach(d => map.set(d.id, d));
      all.forEach(r => map.set(r.id, r));
      const merged = Array.from(map.values());
      memoryResponses = merged;
      return merged;
    }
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
  if (!response.unit) {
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
  pushSyncToServer({ responses: updated });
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
  if (!expense.unit) {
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
  pushSyncToServer({ expenses: updated });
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

export function getAllRawClients(): SystemClient[] {
  if (memoryClients) return memoryClients;
  try {
    const stored = localStorage.getItem(CLIENTS_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as SystemClient[];
      memoryClients = parsed;
      return parsed;
    }
  } catch { /* ignore */ }
  memoryClients = [];
  return [];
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
    unit: c.unit || (current === 'TODAS' ? 'SP' : current),
  }));

  const map = new Map<string, SystemClient>();
  otherUnitsClients.forEach(c => map.set(c.id, c));
  stamped.forEach(c => map.set(c.id, c));
  if (deletedClientIds && deletedClientIds.length > 0) {
    deletedClientIds.forEach(id => map.delete(id));
  }
  const finalClients = Array.from(map.values());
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

export function getAllRawServiceOrders(): ServiceOrder[] {
  if (memoryOrders) return memoryOrders;
  try {
    const stored = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as ServiceOrder[];
      memoryOrders = parsed;
      return parsed;
    }
  } catch { /* ignore */ }
  memoryOrders = [];
  return [];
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
    unit: o.unit || (current === 'TODAS' ? 'SP' : current),
  }));

  const map = new Map<string, ServiceOrder>();
  otherUnitsOrders.forEach(o => map.set(o.id, o));
  stamped.forEach(o => map.set(o.id, o));
  if (deletedOrderIds && deletedOrderIds.length > 0) {
    deletedOrderIds.forEach(id => map.delete(id));
  }
  const finalOrders = Array.from(map.values());
  memoryOrders = finalOrders;
  idbSet(ORDERS_STORAGE_KEY, finalOrders).catch(() => {});
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(finalOrders));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
  pushSyncToServer({ orders: finalOrders, replaceOrders: true, deletedOrderIds });
}

export function upsertServiceOrder(order: ServiceOrder): void {
  if (!order.unit) {
    const current = getActiveUnit();
    order.unit = current === 'TODAS' ? 'SP' : current;
  }
  const existing = getAllRawServiceOrders();
  const updated = [order, ...existing.filter(o => o.id !== order.id && o.code !== order.code)];
  saveServiceOrders(updated);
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
  role: 'gestor' | 'financeiro' | 'inspetor' | 'cliente';
  status: 'ativo' | 'inativo';
  company?: string;
  unit?: OperationalUnit;
  mustChangePassword: boolean;
  passwordChangedAt?: string;
  updatedAt?: number;
}

export const MASTER_DEV_EMAIL = 'matheus.stanley12@gmail.com';
export const MASTER_DEV_PASSWORD = '35215415';

export const DEFAULT_SYSTEM_USERS: SystemUser[] = [
  {
    id: 'usr_1',
    name: 'Matheus Stanley',
    email: MASTER_DEV_EMAIL,
    password: MASTER_DEV_PASSWORD,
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
  {
    id: 'usr_cliente_mg',
    name: 'Gestão de Qualidade Corporativa',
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
      map.set(key, u);
    } else if (getUserRank(u) >= getUserRank(prev)) {
      map.set(key, u);
    }
  }

  if (map.has(MASTER_DEV_EMAIL)) {
    const prev = map.get(MASTER_DEV_EMAIL)!;
    map.set(MASTER_DEV_EMAIL, {
      ...prev,
      name: 'Matheus Stanley',
      email: MASTER_DEV_EMAIL,
      password: MASTER_DEV_PASSWORD,
      role: 'gestor',
      unit: 'TODAS',
      status: 'ativo',
      mustChangePassword: false,
      updatedAt: Math.max(Number(prev?.updatedAt) || 0, 1),
    });
  }

  return Array.from(map.values());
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
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(DEFAULT_SYSTEM_USERS));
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
  memoryUsers = finalUsers;
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(finalUsers));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
  pushSyncToServer({ users: finalUsers, replaceUsers: replaceOnServer, deletedUserIds });
}

export function findSystemUserByEmail(emailOrUsername: string): SystemUser | undefined {
  const clean = emailOrUsername.trim().toLowerCase();
  if (!clean) return undefined;
  if (clean === MASTER_DEV_EMAIL || clean === 'matheus.stanley12' || clean === 'matheus') {
    return {
      id: 'usr_1',
      name: 'Matheus Stanley',
      email: MASTER_DEV_EMAIL,
      password: MASTER_DEV_PASSWORD,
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

  // 2. Busca por nome completo ou parcial (ex: "Bruno", "Bruno Ribeiro")
  return allUsers.find(u => {
    const uName = (u.name || '').trim().toLowerCase();
    const uEmail = (u.email || '').trim().toLowerCase();
    return (
      uName === clean ||
      (clean.length >= 3 && (uName.startsWith(clean) || uEmail.startsWith(clean)))
    );
  });
}

export function updateUserPassword(email: string, newPassword: string): SystemUser | null {
  const clean = email.trim().toLowerCase();
  const current = getSystemUsers();
  const nowIso = new Date().toISOString();
  const nowTs = Date.now();
  let updatedUser: SystemUser | null = null;

  const exists = current.some(u => {
    const uEmail = u.email.trim().toLowerCase();
    return uEmail === clean || uEmail.split('@')[0] === clean;
  });
  let nextUsers: SystemUser[];

  if (exists) {
    nextUsers = current.map(u => {
      const uEmail = u.email.trim().toLowerCase();
      if (uEmail === clean || uEmail.split('@')[0] === clean) {
        updatedUser = {
          ...u,
          password: newPassword,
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
      password: newPassword,
      role: inferredRole,
      status: 'ativo',
      mustChangePassword: false,
      passwordChangedAt: nowIso,
      updatedAt: nowTs,
    };
    nextUsers = [...current, updatedUser];
  }

  saveSystemUsers(nextUsers, true);
  return updatedUser;
}

export function resetUserPasswordToDefault(userId: string): SystemUser | null {
  const current = getSystemUsers();
  const nowTs = Date.now();
  let resetTarget: SystemUser | null = null;
  const nextUsers = current.map(u => {
    if (String(u.id) === String(userId)) {
      resetTarget = {
        ...u,
        password: DEFAULT_INITIAL_PASSWORD,
        mustChangePassword: true,
        passwordChangedAt: undefined,
        updatedAt: nowTs,
      };
      return resetTarget;
    }
    return u;
  });
  saveSystemUsers(nextUsers, true);
  return resetTarget;
}

// ============================================================
// Sincronização em Tempo Real (Supabase Cloud + App Mobile + Sistema Web)
// ============================================================
const DEFAULT_SERVER_URLS = [
  typeof window !== 'undefined' && window.location.origin.startsWith('http') && !window.location.origin.includes('localhost')
    ? `${window.location.origin}/api/sync`
    : null,
  'http://10.10.130.93:5173/api/sync',
  'http://10.10.131.201:5173/api/sync',
  'http://10.10.131.136:5173/api/sync',
  'http://10.10.131.94:5173/api/sync',
  'http://10.0.2.2:5173/api/sync',
  'http://localhost:5173/api/sync',
].filter(Boolean) as string[];

export function getSyncServerUrl(): string {
  return localStorage.getItem('da_sync_server_url') || 'http://10.10.130.93:5173';
}

export function setSyncServerUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, '').replace(/\/api\/sync$/, '');
  localStorage.setItem('da_sync_server_url', clean);
  syncFromServer();
}

function getCandidateSyncEndpoints(): string[] {
  const custom = localStorage.getItem('da_sync_server_url');
  const list: string[] = [];
  if (custom) {
    const clean = custom.trim().replace(/\/+$/, '').replace(/\/api\/sync$/, '');
    list.push(`${clean}/api/sync`);
  }
  for (const u of DEFAULT_SERVER_URLS) {
    if (!list.includes(u)) list.push(u);
  }
  return list;
}

// Sincronização direta com o Supabase Cloud
async function syncToSupabase(payload: {
  forms?: InspectionForm[];
  responses?: FormResponse[];
  expenses?: InspectorExpense[];
  clients?: SystemClient[];
  orders?: ServiceOrder[];
  users?: SystemUser[];
}): Promise<void> {
  try {
    if (payload.responses && payload.responses.length > 0) {
      const rows = payload.responses.map(r => ({
        id: r.id,
        form_id: r.formId,
        form_name: r.formName,
        category: r.category || 'Geral',
        unit: r.unit || 'SP',
        inspector_name: r.inspectorName,
        inspector_signature: r.inspectorSignature || null,
        submitted_at: r.submittedAt,
        answers: r.answers || {},
        fields_snapshot: r.fieldsSnapshot || [],
        attachments: r.attachments || [],
        updated_at: new Date().toISOString(),
      }));
      await supabase.from('form_responses').upsert(rows);
    }
    if (payload.expenses && payload.expenses.length > 0) {
      const rows = payload.expenses.map(e => ({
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
      await supabase.from('expenses').upsert(rows);
    }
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
      await supabase.from('service_orders').upsert(rows);
    }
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
      await supabase.from('clients').upsert(rows);
    }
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
      await supabase.from('forms').upsert(rows);
    }
  } catch (err) {
    // Silencia erros caso as tabelas do Supabase ainda não tenham sido criadas ou esteja offline
  }
}

async function syncFromSupabase(): Promise<boolean> {
  try {
    let hasData = false;
    const incoming: any = {};

    const [respRes, expRes, ordRes, cliRes, formRes] = await Promise.allSettled([
      supabase.from('form_responses').select('*').order('submitted_at', { ascending: false }).limit(200),
      supabase.from('expenses').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('service_orders').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('clients').select('*').limit(200),
      supabase.from('forms').select('*').limit(100),
    ]);

    if (respRes.status === 'fulfilled' && !respRes.value.error && Array.isArray(respRes.value.data) && respRes.value.data.length > 0) {
      incoming.responses = respRes.value.data.map((r: any) => ({
        id: r.id,
        formId: r.form_id,
        formName: r.form_name,
        category: r.category,
        unit: (r.unit as OperationalUnit) || 'SP',
        inspectorName: r.inspector_name,
        inspectorSignature: r.inspector_signature,
        submittedAt: r.submitted_at,
        answers: r.answers || {},
        fieldsSnapshot: r.fields_snapshot || [],
        attachments: r.attachments || [],
      }));
      hasData = true;
    }

    if (expRes.status === 'fulfilled' && !expRes.value.error && Array.isArray(expRes.value.data) && expRes.value.data.length > 0) {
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

    if (ordRes.status === 'fulfilled' && !ordRes.value.error && Array.isArray(ordRes.value.data) && ordRes.value.data.length > 0) {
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

    if (cliRes.status === 'fulfilled' && !cliRes.value.error && Array.isArray(cliRes.value.data) && cliRes.value.data.length > 0) {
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

    if (formRes.status === 'fulfilled' && !formRes.value.error && Array.isArray(formRes.value.data) && formRes.value.data.length > 0) {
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

    if (hasData) {
      applyServerSyncData(incoming);
      return true;
    }
  } catch {
    // Offline ou tabelas ainda não criadas
  }
  return false;
}

export async function pushSyncToServer(payload: {
  forms?: InspectionForm[];
  replaceForms?: boolean;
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
}): Promise<boolean> {
  // 1. Tenta sincronizar com Supabase Cloud imediatamente
  syncToSupabase(payload).catch(() => {});

  // 2. Tenta endpoints de rede local / LAN
  const endpoints = getCandidateSyncEndpoints();
  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        applyServerSyncData(data);
        return true;
      }
    } catch {
      // Tenta o próximo endpoint
    }
  }
  return false;
}

export async function syncFromServer(): Promise<boolean> {
  // 1. Puxa dados do Supabase Cloud
  const supabaseOk = await syncFromSupabase();

  // 2. Puxa dos endpoints locais se disponíveis
  const endpoints = getCandidateSyncEndpoints();
  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        applyServerSyncData(data);
        const localUsers = getSystemUsers();
        const serverUsers: SystemUser[] = Array.isArray(data.users) ? data.users : [];
        const hasNewerLocalUser = localUsers.some(lu => {
          const luRank = getUserRank(lu);
          if (luRank <= 0) return false;
          const su = serverUsers.find(s => s.email?.trim().toLowerCase() === lu.email?.trim().toLowerCase());
          return !su || luRank > getUserRank(su);
        });

        if (((!data.forms || data.forms.length === 0) && getAllRawForms().length > 0) || hasNewerLocalUser || serverUsers.length === 0) {
          await fetch(url, {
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
          });
        }
        return true;
      }
    } catch {
      // Tenta o próximo endpoint
    }
  }
  return supabaseOk;
}

function applyServerSyncData(data: any): void {
  if (!data) return;

  if (Array.isArray(data.forms) && data.forms.length > 0) {
    const rawForms = data.forms.map((f: any) => ({ ...f, unit: f.unit || 'TODAS' }));
    idbSet(STORAGE_KEY, rawForms).catch(() => {});
    const currentStr = localStorage.getItem(STORAGE_KEY);
    const nextStr = JSON.stringify(rawForms);
    if (currentStr !== nextStr) {
      try { localStorage.setItem(STORAGE_KEY, nextStr); } catch { /* ignore */ }
      window.dispatchEvent(new Event(FORMS_CHANGE_EVENT));
    }
  }

  if (Array.isArray(data.users) && data.users.length > 0) {
    const currentLocal = memoryUsers || DEFAULT_SYSTEM_USERS;
    const mergedUsers = mergeSystemUsersList(currentLocal, data.users);
    memoryUsers = mergedUsers;
    try {
      const currentStr = localStorage.getItem(USERS_STORAGE_KEY);
      const nextStr = JSON.stringify(mergedUsers);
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
    const map = new Map<string, FormResponse>();
    for (const r of localResponses) {
      if (r && r.id !== 'resp_default_001') map.set(r.id, { ...r, unit: r.unit || 'SP' });
    }
    for (const r of data.responses) {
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
    const map = new Map<string, InspectorExpense>();
    for (const e of localExpenses) map.set(e.id, { ...e, unit: e.unit || 'SP' });
    for (const e of data.expenses) map.set(e.id, { ...e, unit: e.unit || 'SP' });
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
    const localClients = getAllRawClients();
    const map = new Map<string, SystemClient>();
    for (const c of localClients) map.set(c.id, { ...c, unit: c.unit || 'SP' });
    for (const c of data.clients) map.set(c.id, { ...c, unit: c.unit || 'SP' });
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
    const localOrders = getAllRawServiceOrders();
    const map = new Map<string, ServiceOrder>();
    for (const o of localOrders) map.set(o.id, { ...o, unit: o.unit || 'SP' });
    for (const o of data.orders) map.set(o.id, { ...o, unit: o.unit || 'SP' });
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
    if (e.key === RESPONSES_STORAGE_KEY) window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
    if (e.key === EXPENSES_STORAGE_KEY) window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
    if (e.key === CLIENTS_STORAGE_KEY) window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
    if (e.key === ORDERS_STORAGE_KEY) window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
    if (e.key === USERS_STORAGE_KEY) window.dispatchEvent(new Event(USERS_CHANGE_EVENT));
  });

  // Hidratação assíncrona inicial a partir do IndexedDB (suporte a fotos e laudos pesados)
  (async () => {
    try {
      const [idbResp, idbExp, idbOrd, idbCli] = await Promise.all([
        idbGet<FormResponse[]>(RESPONSES_STORAGE_KEY),
        idbGet<InspectorExpense[]>(EXPENSES_STORAGE_KEY),
        idbGet<ServiceOrder[]>(ORDERS_STORAGE_KEY),
        idbGet<SystemClient[]>(CLIENTS_STORAGE_KEY),
      ]);
      if (Array.isArray(idbResp) && idbResp.length > 0) {
        const local = getFormResponses();
        const map = new Map<string, FormResponse>();
        for (const r of local) if (r && r.id !== 'resp_default_001') map.set(r.id, r);
        for (const r of idbResp) if (r && r.id !== 'resp_default_001') map.set(r.id, r);
        memoryResponses = Array.from(map.values()).sort(
          (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
        );
        window.dispatchEvent(new Event(RESPONSES_CHANGE_EVENT));
      }
      if (Array.isArray(idbExp) && idbExp.length > 0) {
        const local = getExpenses();
        const map = new Map<string, InspectorExpense>();
        for (const e of local) map.set(e.id, e);
        for (const e of idbExp) map.set(e.id, e);
        memoryExpenses = Array.from(map.values());
        window.dispatchEvent(new Event(EXPENSES_CHANGE_EVENT));
      }
      if (Array.isArray(idbOrd) && idbOrd.length > 0) {
        const local = getServiceOrders();
        const map = new Map<string, ServiceOrder>();
        for (const o of local) map.set(o.id, o);
        for (const o of idbOrd) map.set(o.id, o);
        memoryOrders = Array.from(map.values());
        window.dispatchEvent(new Event(ORDERS_CHANGE_EVENT));
      }
      if (Array.isArray(idbCli) && idbCli.length > 0) {
        const local = getClients();
        const map = new Map<string, SystemClient>();
        for (const c of local) map.set(c.id, c);
        for (const c of idbCli) map.set(c.id, c);
        memoryClients = Array.from(map.values());
        window.dispatchEvent(new Event(CLIENTS_CHANGE_EVENT));
      }
    } catch {
      // ignore
    }

    // Sincronizar dados imediatamente
    syncFromServer();
  })();

  // Polling a cada 3 segundos
  setInterval(() => { syncFromServer(); }, 3000);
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
