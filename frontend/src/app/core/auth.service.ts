import { Injectable, signal } from "@angular/core";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase.client";

@Injectable({ providedIn: "root" })
export class AuthService {
  readonly session = signal<Session | null>(null);
  readonly user = signal<User | null>(null);

  readonly ready: Promise<void>;

  constructor() {
    this.ready = supabase.auth.getSession().then(({ data }) => {
      this.session.set(data.session);
      this.user.set(data.session?.user ?? null);
    });
    supabase.auth.onAuthStateChange((_event, session) => {
      this.session.set(session);
      this.user.set(session?.user ?? null);
    });
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  }

  async signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }

  // Teste de erro
  async diagnosticarSessao(): Promise<void> {
    const { data, error } = await supabase.auth.getSession();

    console.log({
      hasSession: !!data.session,
      hasAccessToken: !!data.session?.access_token,
      expiresAt: data.session?.expires_at,
      error: error?.message ?? null,
    });
  }
}
