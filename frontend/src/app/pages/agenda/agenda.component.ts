import { Component, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';

interface ClientOption { id: string; full_name: string; phone: string; }
interface ProfessionalOption { id: string; display_name: string; }
interface ServiceOption { id: string; name: string; duration_minutes: number; price: number; buffer_minutes: number; }
interface Appointment {
  id: string; starts_at: string; ends_at: string; status: string; price_at_booking: number;
  client_notes?: string | null; clients?: {full_name: string; phone: string};
  professionals?: {display_name: string}; services?: {name: string};
}
interface Catalog { clients: ClientOption[]; professionals: ProfessionalOption[]; services: ServiceOption[]; }

@Component({
  selector: 'app-agenda', standalone: true, imports: [CommonModule, DatePipe, FormsModule, RouterLink],
  template: `
  <main class="page">
    <header class="top"><div><a routerLink="/" class="back">← Painel</a><p class="eyebrow">ORGANIZAÇÃO DO INSTITUTO</p><h1>Agenda</h1><p class="muted">Acompanhe os horários e organize os atendimentos.</p></div><button class="primary" (click)="openNew()">+ Novo agendamento</button></header>
    <section class="card">
      <div class="calendar-toolbar">
        <div class="date-nav"><button class="icon-btn" (click)="move(-1)" aria-label="Período anterior">‹</button><button class="today" (click)="goToday()">Hoje</button><button class="icon-btn" (click)="move(1)" aria-label="Próximo período">›</button><strong>{{ periodLabel() }}</strong></div>
        <div class="view-switch"><button [class.selected]="view() === 'day'" (click)="view.set('day');load()">Dia</button><button [class.selected]="view() === 'week'" (click)="view.set('week');load()">Semana</button></div>
      </div>
      @if (error()) { <div class="notice error">{{ error() }}</div> }
      @if (loading()) { <p class="muted loading">Carregando agenda...</p> }
      @else if (!appointments().length) { <div class="empty"><span>✧</span><h2>Nenhum atendimento neste período</h2><p>Quando houver agendamentos, eles aparecerão aqui.</p><button class="primary" (click)="openNew()">Criar agendamento</button></div> }
      @else {
        @for (group of groupedAppointments(); track group.day) {
          <section class="day-group"><div class="day-heading"><strong>{{ group.day | date:'EEEE, d MMMM':'':'pt-BR' }}</strong><span>{{ group.items.length }} atendimento(s)</span></div>
            @for (item of group.items; track item.id) {
              <article class="appointment"><div class="time"><strong>{{ item.starts_at | date:'HH:mm' }}</strong><span>{{ item.ends_at | date:'HH:mm' }}</span></div><div class="details"><strong>{{ item.clients?.full_name || 'Cliente' }}</strong><span>{{ item.services?.name || 'Serviço' }} · {{ item.professionals?.display_name || 'Profissional' }}</span>@if(item.client_notes){<small>{{ item.client_notes }}</small>}</div><div class="appointment-end"><span class="status" [attr.data-status]="item.status">{{ statusLabel(item.status) }}</span><strong>{{ item.price_at_booking | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</strong><select aria-label="Atualizar status" [ngModel]="item.status" (ngModelChange)="changeStatus(item,$event)"><option value="pending">Pendente</option><option value="confirmed">Confirmado</option><option value="in_progress">Em atendimento</option><option value="completed">Concluído</option><option value="cancelled">Cancelado</option><option value="no_show">Não compareceu</option></select></div></article>
            }
          </section>
        }
      }
    </section>
    @if (editing()) {
      <div class="modal-backdrop" (click)="close()"><section class="modal" (click)="$event.stopPropagation()"><div class="modal-head"><div><p class="eyebrow">RESERVA DE HORÁRIO</p><h2>Novo agendamento</h2></div><button class="icon-btn" (click)="close()">×</button></div>
        @if (!catalogReady()) { <div class="notice">Para agendar, cadastre ao menos um cliente, um profissional ativo, um serviço e vincule o serviço ao profissional. Configure também o expediente semanal.</div> }
        <form (ngSubmit)="create()">
          <label>Cliente<select name="client" [(ngModel)]="form.client_id" required><option value="">Selecione o cliente</option>@for(c of catalog().clients;track c.id){<option [value]="c.id">{{c.full_name}} · {{c.phone}}</option>}</select></label>
          <label>Profissional<select name="professional" [(ngModel)]="form.professional_id" required><option value="">Selecione o profissional</option>@for(p of catalog().professionals;track p.id){<option [value]="p.id">{{p.display_name}}</option>}</select></label>
          <label>Serviço<select name="service" [(ngModel)]="form.service_id" required><option value="">Selecione o serviço</option>@for(s of catalog().services;track s.id){<option [value]="s.id">{{s.name}} · {{s.duration_minutes}} min · {{s.price | currency:'BRL':'symbol':'1.2-2':'pt-BR'}}</option>}</select></label>
          <div class="two"><label>Data<input name="date" type="date" [(ngModel)]="form.date" [min]="todayString" required></label><label>Horário<input name="time" type="time" [(ngModel)]="form.time" required></label></div>
          <label>Observações<textarea name="notes" rows="3" maxlength="2000" [(ngModel)]="form.client_notes" placeholder="Informações para o atendimento"></textarea></label>
          @if (formError()) { <p class="error">{{ formError() }}</p> }
          <div class="modal-actions"><button type="button" class="secondary" (click)="close()">Cancelar</button><button class="primary" [disabled]="saving() || !catalogReady()">{{ saving() ? 'Salvando...' : 'Confirmar agendamento' }}</button></div>
        </form>
      </section></div>
    }
  </main>`,
  styles: [`
    :host{display:block;min-height:100vh;background:#faf7f8;color:#392a31}.page{max-width:1200px;margin:auto;padding:38px 24px 70px}.top{display:flex;justify-content:space-between;align-items:end;gap:20px;margin-bottom:28px}.back{color:#7d405b;text-decoration:none;font-size:13px}.eyebrow{margin:24px 0 7px;color:#a16c82;font-size:10px;letter-spacing:2px;font-weight:700}h1{font:500 38px Georgia,serif;margin:0}.muted{color:#887a80}.primary,.secondary,.icon-btn,.today{border:0;border-radius:9px;padding:11px 16px;cursor:pointer;font:inherit}.primary{background:#55233d;color:white;font-weight:700}.primary:disabled{opacity:.5;cursor:not-allowed}.secondary,.today{background:#f3e9ed;color:#55233d}.icon-btn{background:#f8f1f4;color:#55233d;font-size:22px;line-height:1;padding:8px 14px}.card{background:#fff;border:1px solid #eee3e7;border-radius:17px;padding:22px}.calendar-toolbar{display:flex;justify-content:space-between;align-items:center;gap:15px;padding-bottom:20px;border-bottom:1px solid #f0e8eb}.date-nav,.view-switch{display:flex;align-items:center;gap:9px}.date-nav strong{margin-left:12px;text-transform:capitalize}.view-switch{background:#f8f3f5;padding:4px;border-radius:10px}.view-switch button{border:0;background:transparent;padding:8px 14px;border-radius:7px;color:#806d76;cursor:pointer}.view-switch button.selected{background:#fff;color:#55233d;box-shadow:0 1px 5px #392a3115}.day-group{padding-top:22px}.day-heading{display:flex;justify-content:space-between;align-items:center;margin:0 0 10px;color:#604352;text-transform:capitalize}.day-heading span{font-size:12px;color:#a09298}.appointment{display:grid;grid-template-columns:82px 1fr auto;gap:18px;align-items:center;padding:16px 12px;border-top:1px solid #f1e9ec}.time{display:grid;gap:4px;color:#6e3b54}.time strong{font-size:17px}.time span{font-size:12px;color:#a09298}.details{display:grid;gap:5px}.details>strong{font-size:14px}.details>span,.details small{font-size:12px;color:#887a80}.appointment-end{display:grid;justify-items:end;gap:7px}.appointment-end>strong{font-size:13px;color:#614354}.status{font-size:10px;font-weight:700;padding:5px 8px;border-radius:20px;background:#f5edf1;color:#74445c}.status[data-status="confirmed"]{background:#e9f5ed;color:#276443}.status[data-status="completed"]{background:#edf0f8;color:#465b91}.status[data-status="cancelled"],.status[data-status="no_show"]{background:#fceeed;color:#a13b34}.status[data-status="in_progress"]{background:#fff3df;color:#94621b}.appointment-end select{border:1px solid #eee3e7;border-radius:7px;padding:6px;color:#725d67;background:white;font-size:11px}.empty{text-align:center;padding:65px 12px}.empty>span{font-size:34px;color:#b7869b}.empty h2{font:500 23px Georgia,serif}.empty p{color:#887a80;font-size:13px;margin-bottom:20px}.loading{text-align:center;padding:55px}.notice{padding:12px 15px;background:#fff7e8;color:#80591c;border-radius:9px;font-size:13px;line-height:1.5;margin:14px 0}.error{color:#a32d27;background:#fff1f0}.modal-backdrop{position:fixed;inset:0;background:#24131db0;display:grid;place-items:center;padding:18px;z-index:10}.modal{width:min(100%,560px);max-height:92vh;overflow:auto;background:#fff;border-radius:17px;padding:25px;box-shadow:0 20px 70px #24131d40}.modal-head{display:flex;justify-content:space-between;align-items:start;margin-bottom:20px}.modal-head .eyebrow{margin:0 0 7px}.modal h2{font:500 26px Georgia,serif;margin:0}.modal form{display:grid;gap:14px}.modal label{display:grid;gap:6px;font-size:12px;font-weight:700;color:#6d5661}.modal input,.modal select,.modal textarea{width:100%;min-width:0;padding:11px;border:1px solid #e6d9de;border-radius:8px;background:#fff;color:#392a31;font:inherit;font-size:13px}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.modal-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:5px}.modal .error{font-size:12px;padding:10px;border-radius:8px}@media(max-width:700px){.page{padding:25px 14px}.top{align-items:start;flex-direction:column}.top>.primary{width:100%}.card{padding:14px}.calendar-toolbar{align-items:start;flex-direction:column}.appointment{grid-template-columns:58px 1fr;gap:10px;padding:14px 3px}.appointment-end{grid-column:2;justify-items:start;display:flex;align-items:center;flex-wrap:wrap}.date-nav strong{font-size:12px;margin-left:3px}.two{grid-template-columns:1fr}.modal{padding:19px}}
  `],
})
export class AgendaComponent {
  private http = inject(HttpClient);
  appointments = signal<Appointment[]>([]); catalog = signal<Catalog>({clients:[],professionals:[],services:[]});
  loading = signal(false); editing = signal(false); saving = signal(false); error = signal(''); formError = signal(''); view = signal<'day'|'week'>('day');
  selectedDate = new Date(); todayString = this.toDateInput(new Date());
  form = this.emptyForm();
  constructor(){ this.load(); }
  emptyForm(){return {client_id:'',professional_id:'',service_id:'',date:this.toDateInput(new Date()),time:'09:00',client_notes:''};}
  toDateInput(d:Date){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return `${y}-${m}-${day}`;}
  period(){const start=new Date(this.selectedDate);start.setHours(0,0,0,0);if(this.view()==='week'){const offset=(start.getDay()+6)%7;start.setDate(start.getDate()-offset);}const end=new Date(start);end.setDate(end.getDate()+(this.view()==='week'?7:1));return {start,end};}
  periodLabel(){const {start,end}=this.period();if(this.view()==='day')return start.toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'});const last=new Date(end);last.setDate(last.getDate()-1);return `${start.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'})} – ${last.toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'})}`;}
  move(direction:number){this.selectedDate=new Date(this.selectedDate);this.selectedDate.setDate(this.selectedDate.getDate()+direction*(this.view()==='week'?7:1));this.load();}
  goToday(){this.selectedDate=new Date();this.load();}
  load(){const {start,end}=this.period();const params=new HttpParams().set('start',start.toISOString()).set('end',end.toISOString());this.loading.set(true);this.error.set('');this.http.get<Appointment[]>(`${environment.apiUrl}/appointments`,{params}).subscribe({next:v=>{this.appointments.set(v);this.loading.set(false)},error:e=>{this.error.set(e?.error?.detail||'Não foi possível carregar a agenda.');this.loading.set(false)}});}
  openNew(){this.form=this.emptyForm();this.form.date=this.toDateInput(this.selectedDate);this.formError.set('');this.editing.set(true);this.http.get<Catalog>(`${environment.apiUrl}/appointments/catalog`).subscribe({next:v=>this.catalog.set(v),error:()=>this.formError.set('Não foi possível carregar clientes, profissionais e serviços.')});}
  close(){this.editing.set(false);}
  catalogReady(){const c=this.catalog();return c.clients.length>0&&c.professionals.length>0&&c.services.length>0;}
  create(){this.saving.set(true);this.formError.set('');const starts=new Date(`${this.form.date}T${this.form.time}:00`);const payload={client_id:this.form.client_id,professional_id:this.form.professional_id,service_id:this.form.service_id,starts_at:starts.toISOString(),client_notes:this.form.client_notes.trim()||null};this.http.post(`${environment.apiUrl}/appointments`,payload).subscribe({next:()=>{this.saving.set(false);this.editing.set(false);this.selectedDate=new Date(`${this.form.date}T12:00:00`);this.load()},error:e=>{this.saving.set(false);this.formError.set(e?.error?.detail||'Não foi possível criar o agendamento.')}});}
  changeStatus(item:Appointment,status:string){this.http.patch(`${environment.apiUrl}/appointments/${item.id}/status`,{status}).subscribe({next:()=>this.load(),error:e=>{this.error.set(e?.error?.detail||'Não foi possível atualizar o status.');this.load();}});}
  statusLabel(status:string){return ({pending:'Pendente',confirmed:'Confirmado',in_progress:'Em atendimento',completed:'Concluído',cancelled:'Cancelado',no_show:'Não compareceu'} as Record<string,string>)[status]||status;}
  groupedAppointments(){const groups=new Map<string,Appointment[]>();for(const a of this.appointments()){const key=this.toDateInput(new Date(a.starts_at));groups.set(key,[...(groups.get(key)||[]),a]);}return [...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([day,items])=>({day:new Date(`${day}T12:00:00`),items}));}
}
