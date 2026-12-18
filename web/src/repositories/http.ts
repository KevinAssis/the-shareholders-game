import { BASE_URL, ORIGIN } from "./backend";

// Tipos de método HTTP suportados
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

// Query params: chave -> valor (string, number, boolean, null ou undefined)
export type QueryParams = Record<
  string,
  string | number | boolean | undefined | null
>;

// Corpo aceito: objeto JS comum ou array (não é JSON string)
export type RequestBody = Record<string, unknown> | unknown[] | Blob | null;

// Opções aceitas pelo método request
export interface RequestOptions {
  method: HttpMethod;
  path: string;
  query?: QueryParams;
  body?: RequestBody;
  token?: string;
  sessaoEdicao?: string;
}

// Erro customizado para respostas não-2xx
export class HttpError extends Error {
  readonly status: number;
  readonly statusText: string;
  readonly body: unknown;

  constructor(
    status: number,
    statusText: string,
    body: unknown,
  ) {
    super(`HTTP ${status} ${statusText}`);
    this.name = 'HttpError';
    this.status = status;
    this.statusText = statusText;
    this.body = body;
  }
}

/** Monta a URL final com query params opcionais (caminho relativo). */
function buildUrl(path: string, query?: QueryParams): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${BASE_URL}${normalizedPath}`, ORIGIN);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      url.searchParams.append(key, String(value));
    }
  }

  return url.toString();
}

/**
 * Método principal: faz a requisição HTTP.
 * O `body` é um objeto JavaScript comum — a serialização para JSON
 * acontece internamente.
 */
export async function request<TResponse = unknown>(
  options: RequestOptions,
): Promise<TResponse> {
  const { method, path, query, body, token, sessaoEdicao } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (sessaoEdicao) headers["X-Sessao-Edicao"] = sessaoEdicao;
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload: string | Blob | undefined;
  if (body !== undefined && body !== null && method !== 'GET') {
    headers['Content-Type'] = body instanceof Blob ? body.type : 'application/json';
    payload = body instanceof Blob ? body : JSON.stringify(body);
  }

  const response = await fetch(buildUrl(path, query), {
    method,
    headers,
    body: payload,
    signal: AbortSignal.timeout(20000),
  });

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');

  const parsedBody = isJson
    ? await response.json().catch(() => null)
    : await response.text();

  if (!response.ok) {
    throw new HttpError(response.status, response.statusText, parsedBody);
  }

  return parsedBody as TResponse;
}

/** Atalho GET. */
export function get<TResponse = unknown>(
  path: string,
  query?: QueryParams,
): Promise<TResponse> {
  return request<TResponse>({ method: 'GET', path, query });
}

/** Atalho POST. */
export function post<TResponse = unknown>(
  path: string,
  body?: RequestBody,
  query?: QueryParams,
): Promise<TResponse> {
  return request<TResponse>({ method: 'POST', path, query, body });
}

/** Atalho PUT. */
export function put<TResponse = unknown>(
  path: string,
  body?: RequestBody,
  query?: QueryParams,
): Promise<TResponse> {
  return request<TResponse>({ method: 'PUT', path, query, body });
}

/** Atalho DELETE. */
export function del<TResponse = unknown>(
  path: string,
  query?: QueryParams,
): Promise<TResponse> {
  return request<TResponse>({ method: 'DELETE', path, query });
}

export function mensagemErro(error: unknown): string {
  if (error instanceof HttpError && error.body && typeof error.body === 'object' &&
      'erro' in error.body && typeof error.body.erro === 'string') {
    return error.body.erro
  }
  return 'Falha na comunicação com o servidor. Tente novamente.'
}
