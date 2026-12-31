-- One row per isolated simulation. The document holds the whole shop, its
-- incident and its runs, so every save is atomic without multi-table work.
create table public.simulation_sessions (
  id uuid primary key,
  version integer not null check (version > 0),
  document jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index simulation_sessions_updated_at on public.simulation_sessions (updated_at);

-- Only the server's secret key may reach this table: RLS is on with no policies.
alter table public.simulation_sessions enable row level security;
revoke all on public.simulation_sessions from anon, authenticated;
grant select, insert, update, delete on public.simulation_sessions to service_role;
