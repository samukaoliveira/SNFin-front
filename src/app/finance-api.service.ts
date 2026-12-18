import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Identity } from './models';

interface CsrfTokenResponse {
  headerName: string;
  token: string;
}

@Injectable({ providedIn: 'root' })
export class FinanceApiService {
  space = '';
  private csrf: CsrfTokenResponse | null = null;

  constructor(private readonly http: HttpClient) {}

  clearCsrfToken(): void {
    this.csrf = null;
  }

  async login(username: string, password: string): Promise<Identity> {
    const csrf = await this.loadCsrf();
    try {
      const identity = await firstValueFrom(this.http.post<Identity>('/api/auth/login', { username, password }, {
        headers: new HttpHeaders({ [csrf.headerName]: csrf.token }),
        withCredentials: true
      }));
      this.clearCsrfToken();
      await this.loadCsrf();
      return identity;
    } catch (error) {
      throw this.toError(error);
    }
  }

  async logout(): Promise<void> {
    const csrf = await this.loadCsrf();
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', null, {
        headers: new HttpHeaders({ [csrf.headerName]: csrf.token }),
        withCredentials: true
      }));
    } catch (error) {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) throw this.toError(error);
    } finally {
      this.clearCsrfToken();
    }
  }

  async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    let headers = new HttpHeaders();
    if (this.space) headers = headers.set('X-Contas-Space', this.space);
    if (body !== undefined && !isForm) headers = headers.set('Content-Type', 'application/json');
    if (this.isUnsafe(method)) {
      const csrf = await this.loadCsrf();
      headers = headers.set(csrf.headerName, csrf.token);
    }

    try {
      const options = body === undefined
        ? { headers, withCredentials: true }
        : { headers, body, withCredentials: true };
      return await firstValueFrom(this.http.request<T>(method, `/api${path}`, options));
    } catch (error) {
      throw this.toError(error);
    }
  }

  async download(id: number): Promise<Blob> {
    let headers = new HttpHeaders();
    if (this.space) headers = headers.set('X-Contas-Space', this.space);
    try {
      return await firstValueFrom(this.http.get(`/api/attachments/${id}`, {
        headers, responseType: 'blob', withCredentials: true
      }));
    } catch (error) {
      throw this.toError(error);
    }
  }

  private async loadCsrf(): Promise<CsrfTokenResponse> {
    if (this.csrf) return this.csrf;
    try {
      this.csrf = await firstValueFrom(this.http.get<CsrfTokenResponse>('/api/auth/csrf', { withCredentials: true }));
      return this.csrf;
    } catch (error) {
      throw this.toError(error);
    }
  }

  private isUnsafe(method: string): boolean {
    return !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method.toUpperCase());
  }

  private toError(error: unknown): Error & { status?: number } {
    if (error instanceof HttpErrorResponse) {
      const payload = error.error as { message?: string; detail?: string; fields?: string[]; error?: string } | null;
      const message = payload?.message || payload?.detail || payload?.error || (error.status === 0
        ? 'Não foi possível conectar à API. Confira se o servidor Java está em execução.'
        : `A solicitação falhou (${error.status}).`);
      const fields = payload?.fields?.length ? ` ${payload.fields.join(', ')}` : '';
      const result = new Error(`${message}${fields}`) as Error & { status?: number };
      result.status = error.status;
      return result;
    }
    return error instanceof Error ? error as Error & { status?: number } : new Error('Ocorreu um erro inesperado.');
  }
}
