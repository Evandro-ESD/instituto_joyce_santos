import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';

interface Client { id: string; full_name: string; phone: string; email: string | null; notes: string | null; }

@Component({
  selector: 'app-clients', standalone: true, imports: [FormsModule, RouterLink],
  template: `
  <main class="page">
    <header><a routerLink="/" class="back">← Painel</a><p class="eyebrow">RELACIONAMENTO</p><h1>Clientes</h1><p class="muted">Cadastre e mantenha os contatos do instituto organizados.</p></header>
    <section class="card">
      <div class="toolbar"><input aria-label="Buscar clientes" placeholder="Buscar por nome, telefone ou e-mail" [(ngModel)]="search" (ngModelChange)="load()"><button class="primary" (click)="newClient()">+ Novo cliente</button></div>
      @if (error()) { <p class="error">{{ error() }}</p> }
      @if (editing()) {
        <form class="editor" (ngSubmit)="save()">
          <h2>{{ form.id ? 'Editar cliente' : 'Novo cliente' }}</h2>
          <label>Nome completo<input name="name" [(ngModel)]="form.full_name" required minlength="2"></label>
          <label>Telefone<input name="phone" [(ngModel)]="form.phone" required></label>
          <label>E-mail<input name="email" type="email" [(ngModel)]="form.email"></label>
          <label>Observações<textarea name="notes" [(ngModel)]="form.notes" rows="3"></textarea></label>
          <div class="actions"><button type="button" class="secondary" (click)="editing.set(false)">Cancelar</button><button class="primary" [disabled]="saving()">{{ saving() ? 'Salvando...' : 'Salvar cliente' }}</button></div>
        </form>
      }
      @if (loading()) { <p class="muted">Carregando clientes...</p> }
      @else if (!clients().length) { <div class="empty"><strong>Nenhum cliente encontrado.</strong><p>Cadastre o primeiro cliente ou altere a busca.</p></div> }
      @else { <div class="table-wrap"><table><thead><tr><th>Nome</th><th>Telefone</th><th>E-mail</th><th></th></tr></thead><tbody>@for (client of clients(); track client.id) {<tr><td><strong>{{ client.full_name }}</strong></td><td>{{ client.phone }}</td><td>{{ client.email || '—' }}</td><td><button class="edit" (click)="edit(client)">Editar</button></td></tr>}</tbody></table></div> }
    </section>
  </main>`,
  styles: [`
    .page{max-width:1100px;margin:auto;padding:38px 22px;color:#392a31}.back{color:#7d405b;text-decoration:none;font-size:13px}.eyebrow{margin:26px 0 7px;color:#a16c82;font-size:10px;letter-spacing:2px;font-weight:700}h1{font:500 36px Georgia,serif;margin:0}.muted{color:#887a80}.card{margin-top:28px;background:#fff;border:1px solid #eee3e7;border-radius:16px;padding:22px}.toolbar{display:flex;gap:12px;justify-content:space-between;margin-bottom:20px}.toolbar input{max-width:440px;flex:1}.toolbar input,input,textarea{padding:12px;border:1px solid #e6d9de;border-radius:9px;font:inherit;min-width:0}.primary,.secondary,.edit{border:0;border-radius:9px;padding:12px 16px;cursor:pointer}.primary{background:#55233d;color:#fff;font-weight:700}.secondary{background:#f3e9ed;color:#55233d}.editor{border:1px solid #ead9df;border-radius:12px;padding:20px;margin:10px 0 24px;display:grid;gap:12px}.editor h2{font:22px Georgia,serif;margin:0 0 6px}.editor label{display:grid;gap:6px;font-size:13px;font-weight:600}.actions{display:flex;justify-content:flex-end;gap:10px}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:14px 10px;border-bottom:1px solid #f0e8eb;font-size:14px}th{color:#8a7780;font-size:12px}.edit{background:#f3e9ed;color:#6b3450}.empty{text-align:center;padding:48px 12px;color:#887a80}.empty strong{color:#49333e}.error{color:#b42318}@media(max-width:600px){.toolbar{flex-direction:column}.toolbar input{max-width:none}.card{padding:14px}h1{font-size:30px}}
  `],
})
export class ClientsComponent {
  private http = inject(HttpClient);
  clients = signal<Client[]>([]); loading = signal(false); saving = signal(false); editing = signal(false); error = signal(''); search = '';
  form: {id?: string; full_name: string; phone: string; email: string; notes: string} = this.emptyForm();
  constructor(){ this.load(); }
  emptyForm(){ return {full_name:'',phone:'',email:'',notes:''}; }
  load(){ this.loading.set(true); this.http.get<Client[]>(`${environment.apiUrl}/clients`,{params:{q:this.search}}).subscribe({next:v=>{this.clients.set(v);this.loading.set(false)},error:()=>{this.error.set('Não foi possível carregar a lista de clientes.');this.loading.set(false)}}); }
  newClient(){this.form=this.emptyForm();this.editing.set(true);this.error.set('');}
  edit(client:Client){this.form={...client,email:client.email||'',notes:client.notes||''};this.editing.set(true);this.error.set('');}
  save(){this.saving.set(true);this.error.set('');const body={full_name:this.form.full_name.trim(),phone:this.form.phone.trim(),email:this.form.email.trim()||null,notes:this.form.notes.trim()||null};const request=this.form.id?this.http.put(`${environment.apiUrl}/clients/${this.form.id}`,body):this.http.post(`${environment.apiUrl}/clients`,body);request.subscribe({next:()=>{this.saving.set(false);this.editing.set(false);this.load()},error:()=>{this.saving.set(false);this.error.set('Não foi possível salvar. Confira os dados e tente novamente.')}});}
}
