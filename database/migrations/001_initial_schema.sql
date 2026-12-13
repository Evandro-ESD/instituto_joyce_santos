-- Instituto Joyce Santos — schema inicial (MVP)
-- Aplicar somente em um projeto Supabase novo/de desenvolvimento.
-- O backend FastAPI será a única camada de acesso às tabelas nesta primeira versão.

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create type public.app_role as enum ('admin', 'receptionist', 'professional', 'client');
create type public.appointment_status as enum (
  'pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Perfil associado ao Supabase Auth. O papel inicial é sempre client.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role public.app_role not null default 'client',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'client'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_auth_user();

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  full_name text not null,
  phone text not null,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.professionals (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  display_name text not null,
  bio text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.service_categories(id) on delete set null,
  name text not null,
  description text,
  duration_minutes integer not null check (duration_minutes > 0),
  price numeric(10,2) not null check (price >= 0),
  buffer_minutes integer not null default 0 check (buffer_minutes >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.professional_services (
  professional_id uuid not null references public.professionals(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  primary key (professional_id, service_id)
);

-- Expediente semanal: weekday 0 = domingo ... 6 = sábado.
create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  active boolean not null default true,
  check (ends_at > starts_at),
  unique (professional_id, weekday, starts_at)
);

create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  check (ends_at > starts_at)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete restrict,
  professional_id uuid not null references public.professionals(id) on delete restrict,
  service_id uuid not null references public.services(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'pending',
  price_at_booking numeric(10,2) not null check (price_at_booking >= 0),
  duration_at_booking integer not null check (duration_at_booking > 0),
  client_notes text,
  internal_notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- Impede sobreposição de horários do mesmo profissional.
-- Cancelados e faltas não bloqueiam a agenda.
alter table public.appointments
  add constraint appointments_no_professional_overlap
  exclude using gist (
    professional_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (status not in ('cancelled', 'no_show'));

create index appointments_starts_at_idx on public.appointments (starts_at);
create index appointments_client_idx on public.appointments (client_id);
create index appointments_professional_idx on public.appointments (professional_id, starts_at);
create index services_active_idx on public.services (active);
create index professionals_active_idx on public.professionals (active);

-- Configuração única do salão.
create table public.salon_settings (
  id boolean primary key default true check (id = true),
  salon_name text not null default 'Instituto Joyce Santos',
  phone text,
  whatsapp text,
  email text,
  address text,
  timezone text not null default 'America/Sao_Paulo',
  booking_advance_days integer not null default 30 check (booking_advance_days > 0),
  cancellation_limit_hours integer not null default 24 check (cancellation_limit_hours >= 0),
  updated_at timestamptz not null default now()
);

insert into public.salon_settings (id) values (true)
on conflict (id) do nothing;

-- Atualização automática de updated_at.
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

create trigger clients_updated_at before update on public.clients
for each row execute function public.set_updated_at();

create trigger professionals_updated_at before update on public.professionals
for each row execute function public.set_updated_at();

create trigger services_updated_at before update on public.services
for each row execute function public.set_updated_at();

create trigger appointments_updated_at before update on public.appointments
for each row execute function public.set_updated_at();

create trigger salon_settings_updated_at before update on public.salon_settings
for each row execute function public.set_updated_at();

-- RLS habilitado em todas as tabelas expostas.
-- Nesta arquitetura, o frontend não consulta estas tabelas diretamente:
-- as operações passam pelo FastAPI, que valida JWT e permissões.
-- A chave secreta do Supabase só existe no servidor; nunca no Angular.
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.professionals enable row level security;
alter table public.service_categories enable row level security;
alter table public.services enable row level security;
alter table public.professional_services enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.appointments enable row level security;
alter table public.salon_settings enable row level security;

-- Não conceder acesso direto ao navegador nesta primeira versão.
revoke all on public.profiles from anon, authenticated;
revoke all on public.clients from anon, authenticated;
revoke all on public.professionals from anon, authenticated;
revoke all on public.service_categories from anon, authenticated;
revoke all on public.services from anon, authenticated;
revoke all on public.professional_services from anon, authenticated;
revoke all on public.working_hours from anon, authenticated;
revoke all on public.time_off from anon, authenticated;
revoke all on public.appointments from anon, authenticated;
revoke all on public.salon_settings from anon, authenticated;

grant all on public.profiles to service_role;
grant all on public.clients to service_role;
grant all on public.professionals to service_role;
grant all on public.service_categories to service_role;
grant all on public.services to service_role;
grant all on public.professional_services to service_role;
grant all on public.working_hours to service_role;
grant all on public.time_off to service_role;
grant all on public.appointments to service_role;
grant all on public.salon_settings to service_role;
