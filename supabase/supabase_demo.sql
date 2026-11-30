-- ============================================================================
-- Mekka Fitness Control · Versión demo (50 socios)            [demo-v1]
-- Ejecútalo una vez en Supabase > SQL Editor.
-- ============================================================================

-- Códigos de demo: uno por correo. Se activan UNA sola vez en UNA computadora.
create table if not exists public.demos (
  huella        text primary key,                 -- sha256 del código normalizado (el código no se guarda)
  correo        text not null unique,
  nombre        text not null,
  gimnasio      text not null,
  whatsapp      text not null,
  creada        timestamptz not null default now(),
  correo_enviado timestamptz,
  envios        int not null default 0,
  equipo        text,                             -- computadora donde se activó
  activada_el   timestamptz,
  activaciones  int not null default 0,
  limite        int not null default 50,
  nota          text
);
create index if not exists demos_whatsapp on public.demos (whatsapp);
alter table public.demos enable row level security;      -- sin políticas: solo las funciones del servidor la leen

-- Llave para firmar los paquetes de la demo. La crea sola la función demo-activar la primera vez.
create table if not exists public.demo_llave (
  id        int primary key default 1 check (id = 1),
  privada   text not null,                        -- pkcs8 en base64: nunca sale de Supabase
  publica   text not null,                        -- 32 bytes en base64: va dentro de Mekka para comprobar la firma
  creada    timestamptz not null default now()
);
alter table public.demo_llave enable row level security;

-- Latido: GitHub lo llama una vez al día para que el plan gratuito no pause el proyecto.
create or replace function public.latido()
returns timestamptz
language sql
security definer
set search_path = public
as $$ select now() + (select count(*) from public.licencias where false) * interval '0 s' $$;
revoke all on function public.latido() from public;
grant execute on function public.latido() to anon, authenticated;
