import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DashboardService, DashboardSummary } from '../../core/dashboard.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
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
