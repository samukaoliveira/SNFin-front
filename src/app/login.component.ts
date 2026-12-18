import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from './auth.service';

@Component({
  selector: 'snfin-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="login-shell">
      <section class="login-card">
        <img class="login-logo" src="/logo-snfin.png" alt="SNFin">
        <p class="eyebrow">SUAS FINANÇAS, EM ORDEM</p>
        <h1>Bem-vindo ao SNFin</h1>
        <p class="login-copy">Acompanhe suas contas, cartões e lançamentos em um só lugar.</p>
        <form class="login-form" (ngSubmit)="connect()">
          <label for="username">Usuário</label>
          <input id="username" name="username" type="text" autocomplete="username"
            [(ngModel)]="username" placeholder="Digite seu usuário" required>
          <label for="password">Senha</label>
          <input id="password" name="password" type="password" autocomplete="current-password"
            [(ngModel)]="password" placeholder="Digite sua senha" required>
          <button class="primary-button login-button" type="submit" [disabled]="busy">
            <span *ngIf="!busy">Entrar na minha conta</span>
            <span *ngIf="busy">Conectando…</span>
            <span class="button-arrow" aria-hidden="true">→</span>
          </button>
        </form>
        <p class="login-footnote"><span class="secure-dot"></span> Acesso protegido pelo servidor SNFin</p>
        <p class="alert error-alert" *ngIf="error" role="alert">{{ error }}</p>
      </section>
    </main>
  `
})
export class LoginComponent {
  username = '';
  password = '';
  busy = false;
  error = '';

  constructor(
    private readonly auth: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly changeDetector: ChangeDetectorRef
  ) {
    if (this.route.snapshot.queryParamMap.get('apiUnavailable') === 'true') {
      this.error = 'Não foi possível conectar à API. Confira se o servidor Java está em execução.';
    }
  }

  async connect(): Promise<void> {
    if (this.busy) return;
    const username = this.username.trim();
    if (!username || !this.password) {
      this.error = 'Informe usuário e senha.';
      return;
    }

    this.busy = true;
    this.error = '';
    try {
      await this.auth.login(username, this.password);
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      const destination = returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/';
      await this.router.navigateByUrl(destination);
    } catch (error) {
      this.error = (error as Error).message || 'Não foi possível entrar.';
    } finally {
      this.busy = false;
      this.changeDetector.markForCheck();
    }
  }
}
