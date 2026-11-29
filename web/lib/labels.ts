// Translations of backend codes to the Portuguese shown on the site.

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
};

const GENERIC_SAVE_ERROR = 'Não foi possível salvar. Tente de novo.';

// The API answers with { reason } and the BFF with { code } when the API is down.
export function llmSettingsErrorMessage(body: { reason?: string; code?: string }): string {
  const key = body.reason ?? body.code;
  return (key && LLM_SETTINGS_ERROR_LABEL[key]) || GENERIC_SAVE_ERROR;
}
