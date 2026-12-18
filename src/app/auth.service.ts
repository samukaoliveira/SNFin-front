import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { FinanceApiService } from './finance-api.service';
import { Identity } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private currentIdentity: Identity | null = null;

  constructor(
    private readonly api: FinanceApiService,
    private readonly router: Router
  ) {}

  get identity(): Identity | null {
    return this.currentIdentity;
  }

  async login(username: string, password: string): Promise<void> {
    this.setIdentity(await this.api.login(username, password));
  }

  async checkSession(): Promise<boolean> {
    try {
      this.setIdentity(await this.api.request<Identity>('/me'));
      return true;
    } catch (error) {
      this.clearIdentity();
      if ((error as Error & { status?: number }).status === 401) return false;
      throw error;
    }
  }

  async logout(): Promise<void> {
    try {
      await this.api.logout();
    } finally {
      this.clearIdentity();
    }
  }

  async expireSession(): Promise<void> {
    this.clearIdentity();
    await this.router.navigateByUrl('/login');
  }

  private setIdentity(identity: Identity): void {
    this.currentIdentity = identity;
    this.api.space = identity.space;
  }

  private clearIdentity(): void {
    this.currentIdentity = null;
    this.api.space = '';
    this.api.clearCsrfToken();
  }
}
