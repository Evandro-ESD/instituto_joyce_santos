import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DashboardService, DashboardSummary } from '../../core/dashboard.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [DatePipe, RouterLink],
  template: `
  <div class="layout">
    <aside class="sidebar">
      <div class="brand"><span>IJS</span><div>Instituto<strong>Joyce Santos</strong></div></div>
      <p class="section-label">GESTÃO</p>
      <a class="active">▦ <span>Painel</span></a>
      <a routerLink="/agenda">▣ <span>Agenda</span></a>
      <a routerLink="/clientes">♙ <span>Clientes</span></a>
      <a routerLink="/gestao">✧ <span>Cadastros e configurações</span></a>
      <div class="side-bottom"><button (click)="logout()">Sair da conta</button></div>
    </aside>
    <main>
      <header><div><p class="eyebrow">VISÃO GERAL</p><h1>Bom ter você por aqui.</h1><p class="muted">Resumo da operação do Instituto Joyce Santos.</p></div><div class="date">{{ today | date:'EEEE, d MMMM':'':'pt-BR' }}</div></header>
      @if (error()) { <div class="notice">{{ error() }}</div> }
      <section class="stats">
        <article><span>Agendamentos hoje</span><strong>{{ data()?.appointments_today ?? '—' }}</strong><small>Compromissos do dia</small></article>
        <article><span>Aguardando confirmação</span><strong>{{ data()?.pending_today ?? '—' }}</strong><small>Precisam de atenção</small></article>
        <article><span>Clientes cadastrados</span><strong>{{ data()?.clients_total ?? '—' }}</strong><small>Base de clientes</small></article>
        <article><span>Profissionais ativos</span><strong>{{ data()?.professionals_active ?? '—' }}</strong><small>Equipe disponível</small></article>
      </section>
      <section class="welcome"><div><p class="eyebrow">PRÓXIMA ETAPA</p><h2>Organize os próximos atendimentos.</h2><p>A agenda já está disponível. Acompanhe os atendimentos por dia ou semana e registre novos horários com validação de disponibilidade.</p></div><div class="welcome-action"><a routerLink="/agenda">Abrir agenda →</a><span class="flower">✧</span></div></section>
      <footer>Instituto Joyce Santos <span>•</span> Sistema de gestão</footer>
    </main>
  </div>`,
  styles: [`
    .layout{min-height:100vh;background:#faf7f8;color:#392a31;display:grid;grid-template-columns:245px 1fr}
    .sidebar{background:#492038;color:#f8edf1;padding:28px 20px;display:flex;flex-direction:column;gap:12px}
    .brand{display:flex;align-items:center;gap:12px;font:14px Georgia,serif;margin-bottom:46px}.brand span{width:42px;height:42px;border:1px solid #c99aae;border-radius:50%;display:grid;place-items:center}.brand strong{display:block;color:#e3b9c9;font-weight:500;font-size:18px}
    .section-label,.eyebrow{font-size:10px;letter-spacing:2px;color:#b7869b;font-weight:700}
    a{padding:13px;border-radius:9px;color:#e9d9e0;display:flex;gap:12px}a.active{background:#70405a;color:white}
    .side-bottom{margin-top:auto}.side-bottom button{width:100%;background:transparent;border:1px solid #896278;color:#f5e9ee;padding:11px;border-radius:8px}
    main{padding:44px clamp(22px,5vw,70px);max-width:1500px;width:100%;margin:auto}
    header{display:flex;justify-content:space-between;gap:20px;align-items:end;margin-bottom:34px}
    h1{font:500 clamp(27px,3vw,38px) Georgia,serif;margin:8px 0;color:#3b2731}.muted{color:#887a80}.date{color:#806b75;text-transform:capitalize;font-size:13px}
    .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
    article{background:white;border:1px solid #eee3e7;border-radius:15px;padding:22px;display:grid;gap:10px}
    article span{font-size:13px;color:#796b72}article strong{font:500 34px Georgia,serif;color:#6d3450}article small{color:#a09298}
    .welcome{margin-top:24px;background:#f1e4e9;border-radius:18px;padding:30px;display:flex;justify-content:space-between;align-items:center}
    h2{font:500 27px Georgia,serif;margin:8px 0}.welcome p:not(.eyebrow){max-width:620px;line-height:1.7;color:#725d67}.flower{font-size:76px;color:#9b627b;padding:0 24px}.welcome-action{display:flex;align-items:center;gap:16px}.welcome-action a{background:#55233d;color:#fff;text-decoration:none;padding:12px 16px;border-radius:9px;font-size:13px;font-weight:700}
    footer{margin-top:50px;color:#a3949b;font-size:12px}footer span{padding:0 8px}
    .notice{padding:12px 16px;background:#fff1f0;color:#a32d27;border-radius:9px;margin-bottom:16px}
    @media(max-width:900px){.layout{grid-template-columns:1fr}.sidebar{padding:14px 18px;display:flex;flex-direction:row;align-items:center;overflow:auto}.brand{margin:0 auto 0 0}.brand strong{font-size:14px}.section-label,.side-bottom{display:none}a{white-space:nowrap;padding:10px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}main{padding:28px 18px}}
    @media(max-width:520px){header{display:block}.date{margin-top:14px}.stats{grid-template-columns:1fr 1fr}article{padding:15px}article strong{font-size:28px}.welcome{padding:22px}.flower{display:none}}
  `],
})
export class DashboardComponent {
  private auth = inject(AuthService);
  private api = inject(DashboardService);
  private router = inject(Router);
  data = signal<DashboardSummary | null>(null);
  error = signal('');
  today = new Date();

  constructor() {
    this.auth.ready.then(() => {
      if (!this.auth.session()) {
        this.router.navigateByUrl('/login');
        return;
      }
      this.api.summary().subscribe({
        next: value => this.data.set(value),
        error: () => this.error.set('Não foi possível carregar os indicadores. Confira o backend e o perfil de acesso.'),
      });
    });
  }

  async logout() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
