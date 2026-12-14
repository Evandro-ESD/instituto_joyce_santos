import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';

interface Client { id: string; full_name: string; phone: string; email: string | null; notes: string | null; }

@Component({
  selector: 'app-clients', standalone: true, imports: [FormsModule, RouterLink],
  templateUrl: './clients.component.html',
  styleUrl: './clients.component.css',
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
