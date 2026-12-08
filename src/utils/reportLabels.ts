import type { FormField, FormResponse } from '../stores/formulariosStore';

const FALLBACK_FIELD_LABELS: Record<string, string> = {
  os_numero: 'Número da O.S.',
  os_cliente: 'Empresa / Cliente',
  os_cnpj: 'CNPJ / CPF',
  os_endereco: 'Endereço da Inspeção',
  os_tipo: 'Tipo de Serviço',
  os_parecer: 'Parecer Técnico',
  os_observacoes: 'Observações Técnicas',
  empresa: 'Empresa / Fornecedor',
  cliente: 'Cliente Solicitante',
  equipamento: 'Equipamento Inspecionado',
  item_inspecionado: 'Item Inspecionado',
  nome_equipamento: 'Nome do Equipamento',
  tag: 'TAG / Identificação',
  equipamento_tag: 'TAG do Equipamento',
  os_tag: 'TAG / Série',
  tag_equipamento: 'TAG / Série',
  local: 'Local / Planta',
  planta: 'Unidade / Planta',
  tipo_inspecao: 'Tipo de Inspeção',
  f1_1: 'Identificação / Pedido / Lote',
  f1_2: 'Quantidade / Equipamento',
  f1_3: 'Verificação Técnica / Medições',
  f1_4: 'Observações e Recomendações de Campo',
  f1_5: 'Norma / Procedimento Aplicado',
  f1_6: 'Parecer Técnico Final',
};

/**
 * Resolve o rótulo legível em português para cada resposta de formulário/laudo,
 * priorizando o snapshot de campos salvo com a resposta e a definição atual do formulário.
 */
export function buildResponseReadableEntries(
  resp: FormResponse | undefined,
  formFields: FormField[] = [],
  excludedKeys: string[] = []
): { label: string; value: string }[] {
  if (!resp?.answers) return [];

  const fields =
    resp.fieldsSnapshot && resp.fieldsSnapshot.length > 0
      ? resp.fieldsSnapshot
      : formFields;

  const fieldLabelMap = new Map<string, string>();
  fields.forEach(f => {
    if (f.id && f.label) {
      fieldLabelMap.set(f.id, f.label);
    }
  });

  const excluded = new Set(excludedKeys);

  return Object.entries(resp.answers)
    .filter(([key, val]) => {
      if (excluded.has(key)) return false;
      if (val === undefined || val === null) return false;
      const strVal = Array.isArray(val) ? val.join(', ') : String(val);
      return strVal.trim() !== '' && !strVal.startsWith('data:image/');
    })
    .map(([key, val]) => {
      const normalizedKey = key.trim().toLowerCase();
      const friendlyLabel =
        fieldLabelMap.get(key) ||
        FALLBACK_FIELD_LABELS[normalizedKey] ||
        key
          .replace(/^os_/, '')
          .replace(/_/g, ' ')
          .replace(/\b\w/g, c => c.toUpperCase());

      return {
        label: friendlyLabel,
        value: Array.isArray(val) ? val.join(', ') : String(val),
      };
    });
}
