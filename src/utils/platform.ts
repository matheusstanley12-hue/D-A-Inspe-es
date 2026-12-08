import { Capacitor } from '@capacitor/core';

/**
 * Detecta se a execução atual está rodando dentro do pacote APK Android nativo (Capacitor)
 * em oposição ao navegador Web (desktop/mobile).
 */
export function detectNativeApk(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore
  }
  return (
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.port === '')
  );
}

const FEMALE_EXACT_NAMES = new Set([
  'mirella', 'mirela', 'ana', 'maria', 'juliana', 'camila', 'fernanda', 'patricia',
  'amanda', 'bruna', 'leticia', 'beatriz', 'mariana', 'larissa', 'gabriela', 'carla',
  'paula', 'renata', 'vanessa', 'daniela', 'carolina', 'caroline', 'tatiana', 'tatiane',
  'priscila', 'fabiana', 'jessica', 'natalia', 'raquel', 'aline', 'bianca', 'sabrina',
  'thais', 'tais', 'debora', 'claudia', 'sandra', 'luciana', 'simone', 'adriana',
  'monica', 'roberta', 'elaine', 'solange', 'marcia', 'cristiane', 'rosana', 'helena',
  'clara', 'alice', 'laura', 'sofia', 'sophia', 'valentina', 'isabela', 'isabella',
  'manuela', 'giovanna', 'luiza', 'luisa', 'yasmin', 'rebeca', 'michele', 'michelle',
  'eliana', 'eliane', 'flavia', 'valeria', 'denise', 'viviane', 'andressa', 'andreia',
  'andrea', 'jaqueline', 'gisele', 'karina', 'carina', 'livia', 'erica', 'erika',
  'joana', 'suelen', 'suellen', 'paloma', 'regina', 'celia', 'sonia', 'vera',
  'rosa', 'clara', 'ingrid', 'talita', 'thalita', 'stephanie', 'stefany', 'lorena',
  'eduarda', 'barbara', 'vitoria', 'victoria', 'raissa', 'samara', 'nayara', 'dayane',
]);

const MALE_A_EXCEPTIONS = new Set([
  'luca', 'lucas', 'joshua', 'nikola', 'yoshua', 'mika', 'ubirajara', 'arthur',
  'breno', 'bruno', 'fabio', 'augusto', 'matheus', 'yuri', 'anderson', 'jose',
  'junio', 'luigi', 'renan', 'paulo', 'vitor', 'victor', 'carlos', 'joao', 'pedro',
  'marcos', 'rafael', 'gabriel', 'daniel', 'rodrigo', 'ricardo', 'eduardo', 'gustavo',
  'leonardo', 'felipe', 'tiago', 'thiago', 'diego', 'guilherme', 'henrique', 'leandro',
]);

/**
 * Resolve o gênero do avatar do inspetor para o guia de primeiro acesso do APK:
 * prioriza o sexo cadastrado no usuário e, caso não definido, identifica pelo primeiro nome.
 */
export function resolveInspectorGender(
  fullName?: string,
  explicitGender?: 'masculino' | 'feminino'
): 'masculino' | 'feminino' {
  if (explicitGender === 'masculino' || explicitGender === 'feminino') {
    return explicitGender;
  }

  const first = (fullName || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)[0] || '';

  if (!first) return 'masculino';
  if (FEMALE_EXACT_NAMES.has(first)) return 'feminino';
  if (MALE_A_EXCEPTIONS.has(first)) return 'masculino';
  if (first.endsWith('a') && first.length > 2) return 'feminino';

  return 'masculino';
}
