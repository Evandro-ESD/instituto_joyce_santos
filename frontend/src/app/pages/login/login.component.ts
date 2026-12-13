import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { AuthService } from "../../core/auth.service";

@Component({
  selector: "app-login",
  standalone: true,
  imports: [FormsModule],
  template: ` <main class="login-shell">
    <section class="login-card">
      <div class="brand-mark">IJS</div>
      <p class="eyebrow">BELEZA • CUIDADO • BEM-ESTAR</p>
      <h1>Instituto <em>Joyce Santos</em></h1>
      <p class="muted">Acesse o painel de gestão do instituto.</p>
      <form (ngSubmit)="submit()">
        <label for="email">E-mail</label>
        <input
          id="email"
          name="email"
          type="email"
          [(ngModel)]="email"
          required
          autocomplete="username"
        />
        <label for="password">Senha</label>
        <input
          id="password"
          name="password"
          type="password"
          [(ngModel)]="password"
          required
          autocomplete="current-password"
        />
        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
        <button type="submit" [disabled]="loading()">
          {{ loading() ? "Entrando..." : "Entrar no painel" }}
        </button>
      </form>
      <small>Área restrita à equipe autorizada.</small>
    </section>
  </main>`,
  styles: [
    `
      .login-shell {
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 24px;
        background: linear-gradient(135deg, #f8f1f3, #efe2e7);
      }
      .login-card {
        width: min(100%, 430px);
        padding: 42px;
        background: #fff;
        border: 1px solid #ead9df;
        border-radius: 24px;
        box-shadow: 0 22px 60px #4b1d3020;
      }
      .brand-mark {
        width: 54px;
        height: 54px;
        display: grid;
        place-items: center;
        border-radius: 50%;
        background: #55233d;
        color: #fff;
        font-family: Georgia, serif;
        font-size: 20px;
      }
      .eyebrow {
        margin: 22px 0 8px;
        color: #a16c82;
        font-size: 10px;
        letter-spacing: 2px;
        font-weight: 700;
      }
      h1 {
        margin: 0;
        color: #3a2630;
        font:
          500 30px Georgia,
          serif;
      }
      h1 em {
        color: #8c4966;
      }
      .muted {
        color: #887a80;
        margin: 12px 0 28px;
      }
      form {
        display: grid;
        gap: 10px;
      }
      label {
        font-size: 13px;
        font-weight: 600;
        color: #57434c;
      }
      input {
        padding: 13px 14px;
        border: 1px solid #e6d9de;
        border-radius: 10px;
        font: inherit;
        outline-color: #9b5a75;
      }
      button {
        margin-top: 10px;
        padding: 14px;
        border: 0;
        border-radius: 10px;
        background: #55233d;
        color: #fff;
        font-weight: 700;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.6;
        cursor: wait;
      }
      .error {
        color: #b42318;
        font-size: 13px;
      }
      small {
        display: block;
        margin-top: 24px;
        text-align: center;
        color: #9b8d93;
      }
    `,
  ],
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  email = "";
  password = "";
  loading = signal(false);
  error = signal("");

  async submit() {
    this.loading.set(true);
    this.error.set("");
    try {
      await this.auth.signIn(this.email, this.password);
      await this.router.navigateByUrl("/");
    } catch (e) {
      this.error.set(
        e instanceof Error ? e.message : "Não foi possível entrar.",
      );
    } finally {
      this.loading.set(false);
    }
    // Teste erros
    await this.auth.diagnosticarSessao();
  }
}
