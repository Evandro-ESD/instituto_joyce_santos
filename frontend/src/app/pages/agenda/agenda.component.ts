import { CommonModule, DatePipe } from "@angular/common";
import {
  HttpClient,
  HttpErrorResponse,
  HttpParams,
} from "@angular/common/http";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { environment } from "../../../environments/environment";

interface ClientOption {
  id: string;
  full_name: string;
  phone: string;
}

interface ProfessionalOption {
  id: string;
  display_name: string;
}

interface ServiceOption {
  id: string;
  name: string;
  duration_minutes: number;
  price: number;
  buffer_minutes: number;
}

interface Appointment {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  price_at_booking: number;
  client_notes?: string | null;
  clients?: { full_name: string; phone: string };
  professionals?: { display_name: string };
  services?: { name: string };
}

interface Catalog {
  clients: ClientOption[];
  professionals: ProfessionalOption[];
  services: ServiceOption[];
}

interface AppointmentForm {
  client_id: string;
  professional_id: string;
  service_id: string;
  date: string;
  time: string;
  client_notes: string;
}

@Component({
  selector: "app-agenda",
  standalone: true,
  imports: [CommonModule, DatePipe, FormsModule, RouterLink],
  templateUrl: "./agenda.component.html",
  styleUrl: "./agenda.component.css",
})
export class AgendaComponent {
  private readonly http = inject(HttpClient);
  private loadSequence = 0;

  readonly appointments = signal<Appointment[]>([]);
  readonly catalog = signal<Catalog>({
    clients: [],
    professionals: [],
    services: [],
  });
  readonly loading = signal(false);
  readonly catalogLoading = signal(false);
  readonly editing = signal(false);
  readonly saving = signal(false);
  readonly error = signal("");
  readonly formError = signal("");
  readonly view = signal<"day" | "week">("day");
  readonly updatingStatusIds = signal<Set<string>>(new Set());

  selectedDate = new Date();
  readonly todayString = this.toDateInput(new Date());
  form: AppointmentForm = this.emptyForm();

  constructor() {
    this.load();
  }

  emptyForm(): AppointmentForm {
    return {
      client_id: "",
      professional_id: "",
      service_id: "",
      date: this.toDateInput(new Date()),
      time: "09:00",
      client_notes: "",
    };
  }

  toDateInput(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  period(): { start: Date; end: Date } {
    const start = new Date(this.selectedDate);
    start.setHours(0, 0, 0, 0);

    if (this.view() === "week") {
      const mondayOffset = (start.getDay() + 6) % 7;
      start.setDate(start.getDate() - mondayOffset);
    }

    const end = new Date(start);
    end.setDate(end.getDate() + (this.view() === "week" ? 7 : 1));
    return { start, end };
  }

  periodLabel(): string {
    const { start, end } = this.period();
    if (this.view() === "day") {
      return start.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
    }

    const lastDay = new Date(end);
    lastDay.setDate(lastDay.getDate() - 1);
    return `${start.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} – ${lastDay.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}`;
  }

  setView(view: "day" | "week"): void {
    if (this.view() === view) return;
    this.view.set(view);
    this.load();
  }

  move(direction: number): void {
    const nextDate = new Date(this.selectedDate);
    nextDate.setDate(
      nextDate.getDate() + direction * (this.view() === "week" ? 7 : 1),
    );
    this.selectedDate = nextDate;
    this.load();
  }

  goToday(): void {
    this.selectedDate = new Date();
    this.load();
  }

  load(): void {
    const sequence = ++this.loadSequence;
    const { start, end } = this.period();
    const params = new HttpParams()
      .set("start", start.toISOString())
      .set("end", end.toISOString());

    this.loading.set(true);
    this.error.set("");

    this.http
      .get<Appointment[]>(`${environment.apiUrl}/appointments`, { params })
      .subscribe({
        next: (appointments) => {
          if (sequence !== this.loadSequence) return;
          this.appointments.set(appointments);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          if (sequence !== this.loadSequence) return;
          this.appointments.set([]);
          this.error.set(
            this.getErrorMessage(error, "Não foi possível carregar a agenda."),
          );
          this.loading.set(false);
        },
      });
  }

  openNew(): void {
    this.form = this.emptyForm();
    this.form.date = this.toDateInput(this.selectedDate);
    this.formError.set("");
    this.editing.set(true);
    this.catalogLoading.set(true);

    this.http
      .get<Catalog>(`${environment.apiUrl}/appointments/catalog`)
      .subscribe({
        next: (catalog) => {
          this.catalog.set(catalog);
          this.catalogLoading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.catalogLoading.set(false);
          this.formError.set(
            this.getErrorMessage(
              error,
              "Não foi possível carregar clientes, profissionais e serviços.",
            ),
          );
        },
      });
  }

  close(): void {
    if (this.saving()) return;
    this.editing.set(false);
  }

  catalogReady(): boolean {
    const catalog = this.catalog();
    return (
      catalog.clients.length > 0 &&
      catalog.professionals.length > 0 &&
      catalog.services.length > 0
    );
  }

  create(): void {
    if (this.saving() || !this.catalogReady()) return;

    if (
      !this.form.client_id ||
      !this.form.professional_id ||
      !this.form.service_id
    ) {
      this.formError.set("Selecione cliente, profissional e serviço.");
      return;
    }

    this.saving.set(true);
    this.formError.set("");

    // O navegador interpreta a data/hora no fuso local antes de converter para ISO.
    const startsAt = new Date(`${this.form.date}T${this.form.time}:00`);
    if (Number.isNaN(startsAt.getTime())) {
      this.saving.set(false);
      this.formError.set("Informe uma data e um horário válidos.");
      return;
    }

    const payload = {
      client_id: this.form.client_id,
      professional_id: this.form.professional_id,
      service_id: this.form.service_id,
      starts_at: startsAt.toISOString(),
      client_notes: this.form.client_notes.trim() || null,
    };

    this.http.post(`${environment.apiUrl}/appointments`, payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(false);
        this.selectedDate = new Date(`${this.form.date}T12:00:00`);
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.formError.set(
          this.getErrorMessage(error, "Não foi possível criar o agendamento."),
        );
      },
    });
  }

  isStatusUpdating(appointmentId: string): boolean {
    return this.updatingStatusIds().has(appointmentId);
  }

  changeStatus(item: Appointment, status: string): void {
    if (status === item.status || this.isStatusUpdating(item.id)) return;

    this.updatingStatusIds.update((ids) => new Set(ids).add(item.id));
    this.error.set("");

    this.http
      .patch(`${environment.apiUrl}/appointments/${item.id}/status`, { status })
      .subscribe({
        next: () => {
          this.updatingStatusIds.update((ids) => {
            const next = new Set(ids);
            next.delete(item.id);
            return next;
          });
          this.load();
        },
        error: (error: HttpErrorResponse) => {
          this.updatingStatusIds.update((ids) => {
            const next = new Set(ids);
            next.delete(item.id);
            return next;
          });
          // Mantém o status anterior e não dispara uma segunda consulta após a falha.
          this.appointments.update((items) =>
            items.map((appointment) =>
              appointment.id === item.id
                ? { ...appointment, status: item.status }
                : appointment,
            ),
          );
          this.error.set(
            this.getErrorMessage(error, "Não foi possível atualizar o status."),
          );
        },
      });
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: "Pendente",
      confirmed: "Confirmado",
      in_progress: "Em atendimento",
      completed: "Concluído",
      cancelled: "Cancelado",
      no_show: "Não compareceu",
    };
    return labels[status] ?? status;
  }

  readonly groupedAppointments = computed(() => {
    const groups = new Map<string, Appointment[]>();

    for (const appointment of this.appointments()) {
      const key = this.toDateInput(new Date(appointment.starts_at));
      const items = groups.get(key) ?? [];
      groups.set(key, [...items, appointment]);
    }

    return [...groups.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([key, items]) => ({
        key,
        day: new Date(`${key}T12:00:00`),
        items,
      }));
  });

  private getErrorMessage(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (error.status === 0)
      return "Não foi possível conectar à API. Verifique se o backend está ativo.";
    if (error.status === 401)
      return "Sua sessão não foi aceita pela API. Saia e entre novamente; se persistir, verifique a validação do token no backend.";
    if (error.status === 403)
      return "Seu perfil não tem permissão para esta operação.";
    return fallback;
  }
}
