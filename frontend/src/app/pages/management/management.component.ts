import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';

interface Professional { id: string; display_name: string; bio: string | null; active: boolean; service_ids: string[]; }
interface Category { id: string; name: string; description: string | null; sort_order: number; active: boolean; }
interface ServiceItem { id: string; category_id: string | null; name: string; description: string | null; duration_minutes: number; price: number; buffer_minutes: number; active: boolean; }
interface WorkingHour { id?: string; weekday: number; starts_at: string; ends_at: string; active: boolean; }
interface TimeOff { id: string; professional_id: string; starts_at: string; ends_at: string; reason: string | null; professionals?: { display_name: string }; }

type Tab = 'professionals' | 'services' | 'hours' | 'blocks';

@Component({
  selector: 'app-management', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './management.component.html',
  styleUrl: './management.component.css',
})
export class ManagementComponent {
  private http = inject(HttpClient);
  tab = signal<Tab>('professionals');
  professionals = signal<Professional[]>([]);
  categories = signal<Category[]>([]);
  services = signal<ServiceItem[]>([]);
  hours = signal<WorkingHour[]>([]);
  blocks = signal<TimeOff[]>([]);
  loading = signal(false); saving = signal(false); error = signal(''); success = signal('');
  editingProfessional = signal(false); editingService = signal(false); editingCategory = signal(false);
  selectedProfessionalId = '';
  professionalForm = this.emptyProfessional();
  serviceForm = this.emptyService();
  categoryForm = this.emptyCategory();
  blockForm = this.emptyBlock();
  readonly weekdays = [{value:0,label:'Domingo'},{value:1,label:'Segunda-feira'},{value:2,label:'Terça-feira'},{value:3,label:'Quarta-feira'},{value:4,label:'Quinta-feira'},{value:5,label:'Sexta-feira'},{value:6,label:'Sábado'}];

  constructor() { this.loadAll(); }
  emptyProfessional() { return { id: '', display_name: '', bio: '', active: true, service_ids: [] as string[] }; }
  emptyService() { return { id: '', category_id: '', name: '', description: '', duration_minutes: 60, price: 0, buffer_minutes: 0, active: true }; }
  emptyCategory() { return { id: '', name: '', description: '', sort_order: 0, active: true }; }
  emptyBlock() { return { professional_id: '', starts_at: '', ends_at: '', reason: '' }; }
  setTab(tab: Tab) { this.tab.set(tab); this.error.set(''); this.success.set(''); }
  loadAll() {
    this.loading.set(true); this.error.set('');
    let pending = 4;
    const done = () => { pending--; if (!pending) this.loading.set(false); };
    this.http.get<Professional[]>(`${environment.apiUrl}/management/professionals`).subscribe({next: v => { this.professionals.set(v); if (!this.selectedProfessionalId && v.length) this.selectProfessional(v[0].id); done(); }, error: () => { this.error.set('Não foi possível carregar os profissionais.'); done(); }});
    this.http.get<Category[]>(`${environment.apiUrl}/management/categories`).subscribe({next: v => { this.categories.set(v); done(); }, error: () => { this.error.set('Não foi possível carregar as categorias.'); done(); }});
    this.http.get<ServiceItem[]>(`${environment.apiUrl}/management/services`).subscribe({next: v => { this.services.set(v); done(); }, error: () => { this.error.set('Não foi possível carregar os serviços.'); done(); }});
    this.http.get<TimeOff[]>(`${environment.apiUrl}/management/time-off`).subscribe({next: v => { this.blocks.set(v); done(); }, error: () => { this.error.set('Não foi possível carregar os bloqueios.'); done(); }});
  }
  selectProfessional(id: string) {
    this.selectedProfessionalId = id;
    if (!id) { this.hours.set([]); return; }
    this.http.get<WorkingHour[]>(`${environment.apiUrl}/management/professionals/${id}/working-hours`).subscribe({next: v => this.hours.set(v), error: () => this.error.set('Não foi possível carregar o expediente.')});
  }
  newProfessional() { this.professionalForm = this.emptyProfessional(); this.editingProfessional.set(true); }
  editProfessional(item: Professional) { this.professionalForm = { ...item, bio: item.bio || '', service_ids: [...item.service_ids] }; this.editingProfessional.set(true); }
  toggleProfessionalService(id: string, checked: boolean) { this.professionalForm.service_ids = checked ? [...this.professionalForm.service_ids, id] : this.professionalForm.service_ids.filter(x => x !== id); }
  saveProfessional() {
    this.saving.set(true); this.error.set(''); const body = { ...this.professionalForm, display_name: this.professionalForm.display_name.trim(), bio: this.professionalForm.bio.trim() || null };
    const req = body.id ? this.http.put(`${environment.apiUrl}/management/professionals/${body.id}`, body) : this.http.post(`${environment.apiUrl}/management/professionals`, body);
    req.subscribe({next: () => { this.saving.set(false); this.editingProfessional.set(false); this.success.set('Profissional salvo.'); this.loadAll(); }, error: e => { this.saving.set(false); this.error.set(e?.error?.detail || 'Não foi possível salvar o profissional.'); }});
  }
  newService() { this.serviceForm = this.emptyService(); this.editingService.set(true); }
  editService(item: ServiceItem) { this.serviceForm = { ...item, category_id: item.category_id || '', description: item.description || '' }; this.editingService.set(true); }
  saveService() {
    this.saving.set(true); this.error.set(''); const body = { ...this.serviceForm, category_id: this.serviceForm.category_id || null, name: this.serviceForm.name.trim(), description: this.serviceForm.description.trim() || null };
    const req = body.id ? this.http.put(`${environment.apiUrl}/management/services/${body.id}`, body) : this.http.post(`${environment.apiUrl}/management/services`, body);
    req.subscribe({next: () => { this.saving.set(false); this.editingService.set(false); this.success.set('Serviço salvo.'); this.loadAll(); }, error: e => { this.saving.set(false); this.error.set(e?.error?.detail || 'Não foi possível salvar o serviço.'); }});
  }
  newCategory() { this.categoryForm = this.emptyCategory(); this.editingCategory.set(true); }
  editCategory(item: Category) { this.categoryForm = { ...item, description: item.description || '' }; this.editingCategory.set(true); }
  saveCategory() {
    this.saving.set(true); const body = { ...this.categoryForm, name: this.categoryForm.name.trim(), description: this.categoryForm.description.trim() || null };
    const req = body.id ? this.http.put(`${environment.apiUrl}/management/categories/${body.id}`, body) : this.http.post(`${environment.apiUrl}/management/categories`, body);
    req.subscribe({next: () => { this.saving.set(false); this.editingCategory.set(false); this.success.set('Categoria salva.'); this.loadAll(); }, error: e => { this.saving.set(false); this.error.set(e?.error?.detail || 'Não foi possível salvar a categoria.'); }});
  }
  addHour() { if (!this.selectedProfessionalId) { this.error.set('Cadastre ou selecione um profissional primeiro.'); return; } this.hours.update(v => [...v, { weekday: 1, starts_at: '09:00', ends_at: '18:00', active: true }]); }
  removeHour(index: number) { this.hours.update(v => v.filter((_, i) => i !== index)); }
  saveHours() {
    if (!this.selectedProfessionalId) return;
    this.saving.set(true); this.error.set('');
    this.http.put(`${environment.apiUrl}/management/professionals/${this.selectedProfessionalId}/working-hours`, { hours: this.hours().map(({weekday, starts_at, ends_at, active}) => ({weekday, starts_at, ends_at, active})) }).subscribe({next: () => { this.saving.set(false); this.success.set('Expediente atualizado.'); this.selectProfessional(this.selectedProfessionalId); }, error: e => { this.saving.set(false); this.error.set(e?.error?.detail || 'Não foi possível salvar o expediente.'); }});
  }
  saveBlock() {
    this.saving.set(true); this.error.set('');
    const body = { ...this.blockForm, reason: this.blockForm.reason.trim() || null, starts_at: new Date(this.blockForm.starts_at).toISOString(), ends_at: new Date(this.blockForm.ends_at).toISOString() };
    this.http.post(`${environment.apiUrl}/management/time-off`, body).subscribe({next: () => { this.saving.set(false); this.blockForm = this.emptyBlock(); this.success.set('Bloqueio cadastrado.'); this.loadAll(); }, error: e => { this.saving.set(false); this.error.set(e?.error?.detail || 'Não foi possível cadastrar o bloqueio.'); }});
  }
  deleteBlock(item: TimeOff) {
    if (!confirm('Deseja remover este bloqueio?')) return;
    this.http.delete(`${environment.apiUrl}/management/time-off/${item.id}`).subscribe({next: () => { this.success.set('Bloqueio removido.'); this.loadAll(); }, error: e => this.error.set(e?.error?.detail || 'Não foi possível remover o bloqueio.')});
  }
  categoryName(id: string | null) { return this.categories().find(c => c.id === id)?.name || 'Sem categoria'; }
}
