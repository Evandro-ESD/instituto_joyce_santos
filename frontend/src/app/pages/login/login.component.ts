import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { AuthService } from "../../core/auth.service";

@Component({
  selector: "app-login",
  standalone: true,
  imports: [FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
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
  }
}
