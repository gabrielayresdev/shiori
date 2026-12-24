// Translations of backend codes to the Portuguese shown on the site.
import type { ExperimentStage, ExperimentStatus } from '@/lib/experiments';
import type { Contract, Remote, Seniority, Status } from '@/lib/job-data';

export const AUTH_ERROR_LABEL: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Email ou senha incorretos.',
  INVALID_PASSWORD: 'Senha atual incorreta.',
  USER_ALREADY_EXISTS: 'Já existe uma conta com este email.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Já existe uma conta com este email.',
  EMAIL_NOT_ALLOWED: 'Este email não tem permissão para criar conta.',
  PASSWORD_TOO_SHORT: 'A senha é curta demais.',
  PASSWORD_TOO_LONG: 'A senha é longa demais.',
  INVALID_EMAIL: 'Email inválido.',
  UPSTREAM_UNAVAILABLE: 'O servidor está indisponível. Tente de novo em instantes.',
  PAYLOAD_TOO_LARGE: 'O conteúdo enviado é grande demais.',
};

const TOO_MANY_REQUESTS = 'Muitas tentativas. Aguarde um minuto e tente de novo.';
const GENERIC_AUTH_ERROR = 'Não foi possível concluir. Tente de novo.';

export const SIGN_OUT_ERROR = 'Não foi possível sair. Tente de novo.';

export function authErrorMessage(error: { code?: string; status?: number }): string {
  if (error.status === 429) return TOO_MANY_REQUESTS;
  return (error.code && AUTH_ERROR_LABEL[error.code]) || GENERIC_AUTH_ERROR;
}

export const PROVIDER_LABEL: Record<string, string> = {
  gemini: 'Google Gemini',
};

export const LLM_SETTINGS_ERROR_LABEL: Record<string, string> = {
  invalid_api_key: 'A chave foi recusada pelo provedor. Confira e tente de novo.',
  provider_unavailable: 'Não foi possível validar a chave agora. Tente de novo em instantes.',
  api_key_required: 'Informe a chave de API.',
  invalid_body: 'Dados inválidos. Confira os campos.',
  UPSTREAM_UNAVAILABLE: AUTH_ERROR_LABEL.UPSTREAM_UNAVAILABLE,
  PAYLOAD_TOO_LARGE: AUTH_ERROR_LABEL.PAYLOAD_TOO_LARGE,
};

const GENERIC_SAVE_ERROR = 'Não foi possível salvar. Tente de novo.';

// The API answers with { reason } and the BFF with { code } when the API is down.
export function llmSettingsErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && LLM_SETTINGS_ERROR_LABEL[key]) || GENERIC_SAVE_ERROR;
}

export const STATUS_LABEL: Record<Status, string> = {
  saved: 'Salva',
  applied: 'Aplicada',
  in_process: 'Em processo',
  interview: 'Entrevista',
  offer: 'Proposta',
  rejected: 'Reprovada',
};

// Pill colors per status (tokens in globals.css). The dot takes the text color.
export const STATUS_PILL_CLASS: Record<Status, string> = {
  saved: 'bg-status-saved text-status-saved-foreground',
  applied: 'bg-status-applied text-status-applied-foreground',
  in_process: 'bg-status-in-process text-status-in-process-foreground',
  interview: 'bg-status-interview text-status-interview-foreground',
  offer: 'bg-status-offer text-status-offer-foreground',
  rejected: 'bg-status-rejected text-status-rejected-foreground',
};

// The option shown in the status select; repeating interview is a new one.
export function transitionLabel(from: Status, to: Status): string {
  return from === to && to === 'interview' ? 'Nova entrevista' : STATUS_LABEL[to];
}

// Timeline actor for actor_type 'user': the application is always the user's own.
export const USER_ACTOR_LABEL = 'Você';

export const TRANSITION_ERROR_LABEL: Record<string, string> = {
  invalid_transition:
    'Essa mudança não é permitida a partir do status atual. Os dados foram atualizados.',
  application_not_found: 'Candidatura não encontrada. Ela pode ter sido removida.',
  invalid_body: 'Dados inválidos. Confira os campos.',
  invalid_assignment:
    'Uma das variantes escolhidas não pode ser atribuída (o experimento pode ter sido encerrado). Nada foi salvo.',
  UPSTREAM_UNAVAILABLE: AUTH_ERROR_LABEL.UPSTREAM_UNAVAILABLE,
  PAYLOAD_TOO_LARGE: AUTH_ERROR_LABEL.PAYLOAD_TOO_LARGE,
};

// Same shape as extractErrorMessage: { reason } from the API, { code } from the BFF.
export function transitionErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && TRANSITION_ERROR_LABEL[key]) || GENERIC_SAVE_ERROR;
}

// RF18: editing a step date or the job deadline.
export function dateEditErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  if (key === 'event_not_found') return 'Etapa não encontrada. Os dados foram atualizados.';
  return (key && TRANSITION_ERROR_LABEL[key]) || GENERIC_SAVE_ERROR;
}

// RF15: same reasons as a transition, but a delete-specific fallback.
export function deleteErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && TRANSITION_ERROR_LABEL[key]) || 'Não foi possível excluir. Tente de novo.';
}

export const ACTIVITY_DAY_ERROR = 'Não foi possível carregar as atualizações do dia.';

export const STALE_LABEL = 'Sem resposta';
export const EXPIRED_LABEL = 'Prazo vencido';

export const SENIORITY_LABEL: Record<Seniority, string> = {
  intern: 'Estágio',
  junior: 'Júnior',
  mid: 'Pleno',
  senior: 'Sênior',
};

export const CONTRACT_LABEL: Record<Contract, string> = {
  clt: 'CLT',
  pj: 'PJ',
  internship: 'Estágio',
  temporary: 'Temporário',
  other: 'Outro',
};

export const REMOTE_LABEL: Record<Remote, string> = {
  remote: 'Remoto',
  hybrid: 'Híbrido',
  onsite: 'Presencial',
};

export const EXTRACT_ERROR_LABEL: Record<string, string> = {
  invalid_url: 'Link inválido. Confira o endereço da vaga.',
  // Not from the API: checked in the import form.
  url_too_long:
    'O link é longo demais. Apague os parâmetros de rastreio e mantenha só o identificador da vaga (no Glassdoor, jl=…).',
  // Not from the API: /import opened with #url=…&text=… (the bookmarklet, or
  // any site that links there, so the message doesn't vouch for the source).
  handoff: 'Texto recebido por um link de importação. Confira o link e o texto antes de clicar em Extrair dados.',
  handoff_no_url:
    'Texto recebido sem o link da vaga. Cole o link da vaga acima, confira o texto e clique em Extrair dados.',
  blocked: 'O site bloqueou a leitura automática. Cole o texto da vaga abaixo.',
  empty: 'Não deu para ler a vaga nesta página (ela depende de JavaScript). Cole o texto abaixo.',
  not_found:
    'A página da vaga não foi encontrada; ela pode ter sido removida. Se ainda tiver o texto, cole abaixo.',
  unreachable:
    'Não foi possível acessar o site agora. Cole o texto da vaga abaixo ou tente de novo.',
  extraction_failed:
    'Não foi possível extrair os dados automaticamente. Preencha os campos manualmente.',
  llm_not_configured: 'Configure o modelo de LLM antes de importar vagas.',
  invalid_api_key: 'A chave de API foi recusada pelo provedor. Atualize-a nas configurações.',
  llm_config_invalid:
    'O provedor recusou a configuração: o modelo pode ter sido descontinuado, ou a conta não tem acesso (região ou cobrança). Confira nas configurações.',
  llm_unavailable: 'O provedor de LLM não respondeu. Tente de novo em instantes.',
  invalid_body: 'Dados inválidos. Confira os campos.',
  UPSTREAM_UNAVAILABLE: AUTH_ERROR_LABEL.UPSTREAM_UNAVAILABLE,
  PAYLOAD_TOO_LARGE: AUTH_ERROR_LABEL.PAYLOAD_TOO_LARGE,
};

const GENERIC_EXTRACT_ERROR = 'Não foi possível concluir. Tente de novo.';

// Same shape as llmSettingsErrorMessage: { reason } from the API, { code } from the BFF.
export function extractErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && EXTRACT_ERROR_LABEL[key]) || GENERIC_EXTRACT_ERROR;
}

export const TODO_ERROR_LABEL: Record<string, string> = {
  todo_not_found: 'Esta tarefa não existe mais. Recarregue a página.',
  invalid_body: 'Tarefa inválida.',
  UPSTREAM_UNAVAILABLE: AUTH_ERROR_LABEL.UPSTREAM_UNAVAILABLE,
  PAYLOAD_TOO_LARGE: AUTH_ERROR_LABEL.PAYLOAD_TOO_LARGE,
};

// Same shape as transitionErrorMessage: { reason } from the API, { code } from the BFF.
export function todoErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && TODO_ERROR_LABEL[key]) || GENERIC_SAVE_ERROR;
}

export const TODOS_LOAD_ERROR = 'Não foi possível carregar as tarefas.';

// RF14.
export const EXPERIMENT_STAGE_LABEL: Record<ExperimentStage, string> = {
  applied: 'Candidatura enviada',
  in_process: 'Em processo',
  interview: 'Entrevista',
};
export const NO_STAGE_LABEL = 'Sem etapa';

export function experimentStageLabel(stage: ExperimentStage | null): string {
  return stage ? EXPERIMENT_STAGE_LABEL[stage] : NO_STAGE_LABEL;
}

export const EXPERIMENT_STATUS_LABEL: Record<ExperimentStatus, string> = {
  active: 'Ativo',
  closed: 'Encerrado',
};

export const EXPERIMENT_ERROR_LABEL: Record<string, string> = {
  experiment_not_found: 'Experimento não encontrado. Ele pode ter sido excluído.',
  application_not_found: TRANSITION_ERROR_LABEL.application_not_found,
  invalid_assignment:
    'Essa variante não pode ser atribuída (o experimento pode ter sido encerrado ou mudado). Recarregue a página.',
  invalid_body: 'Dados inválidos. Confira os campos.',
  UPSTREAM_UNAVAILABLE: AUTH_ERROR_LABEL.UPSTREAM_UNAVAILABLE,
  PAYLOAD_TOO_LARGE: AUTH_ERROR_LABEL.PAYLOAD_TOO_LARGE,
};

// Same shape as transitionErrorMessage: { reason } from the API, { code } from the BFF.
export function experimentErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && EXPERIMENT_ERROR_LABEL[key]) || GENERIC_SAVE_ERROR;
}

// RF17.
export const SAVED_BY_AI_LABEL = 'Salva via IA';

export const MCP_KEY_ERROR_LABEL: Record<string, string> = {
  invalid_body: 'Nome inválido. Use de 1 a 100 caracteres.',
  mcp_key_not_found: 'Chave não encontrada. Ela pode ter sido revogada.',
  UPSTREAM_UNAVAILABLE: AUTH_ERROR_LABEL.UPSTREAM_UNAVAILABLE,
  PAYLOAD_TOO_LARGE: AUTH_ERROR_LABEL.PAYLOAD_TOO_LARGE,
};

// Same shape as transitionErrorMessage: { reason } from the API, { code } from the BFF.
export function mcpKeyErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && MCP_KEY_ERROR_LABEL[key]) || GENERIC_SAVE_ERROR;
}

export const MCP_KEYS_LOAD_ERROR =
  'Não foi possível carregar as chaves. Recarregue a página para tentar de novo.';

// RF12.
export const CONTACT_ERROR_LABEL: Record<string, string> = {
  contact_not_found: 'Este contato não existe mais. A lista foi atualizada.',
  application_not_found: TRANSITION_ERROR_LABEL.application_not_found,
  invalid_body: 'Dados inválidos. Informe o nome, o email ou o LinkedIn e confira os campos.',
  UPSTREAM_UNAVAILABLE: AUTH_ERROR_LABEL.UPSTREAM_UNAVAILABLE,
  PAYLOAD_TOO_LARGE: AUTH_ERROR_LABEL.PAYLOAD_TOO_LARGE,
};

// Same shape as transitionErrorMessage: { reason } from the API, { code } from the BFF.
export function contactErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && CONTACT_ERROR_LABEL[key]) || GENERIC_SAVE_ERROR;
}

// RF05: how many applications the table shows, after the filters.
export function applicationsCountLabel(count: number, filtered: boolean): string {
  const noun = count === 1 ? 'candidatura' : 'candidaturas';
  if (!filtered) return `${count} ${noun}`;
  return `${count} ${noun} ${count === 1 ? 'encontrada' : 'encontradas'}`;
}
