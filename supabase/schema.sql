-- คบส.เทพา Smart App — Supabase PostgreSQL Schema
-- วิธีใช้: คัดลอกโค้ดทั้งหมดนี้ไปวางใน Supabase -> SQL Editor -> กด Run

create table if not exists public.app_tables (
  table_name text primary key,
  updated_at timestamptz default now()
);

-- ใช้โครงสร้าง JSONB + id เพื่อรองรับคอลัมน์ภาษาไทยทั้งหมดจากไฟล์ Excel ได้ 100% โดยไม่ติดปัญหาชื่อคอลัมน์
create table if not exists public.accounts (
  id bigserial primary key,
  phone text not null,
  data jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.stores (
  id bigserial primary key,
  store_id text,
  data jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.surveys (
  id bigserial primary key,
  data jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.surveys_vhv (
  id bigserial primary key,
  data jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.home_visits (
  id bigserial primary key,
  data jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- เปิด Row Level Security (RLS) และอนุญาตให้เว็บแอปอ่าน/เขียนได้ผ่าน Anon Key
alter table public.accounts enable row level security;
alter table public.stores enable row level security;
alter table public.surveys enable row level security;
alter table public.surveys_vhv enable row level security;
alter table public.home_visits enable row level security;

create policy "Allow all access accounts" on public.accounts for all using (true) with check (true);
create policy "Allow all access stores" on public.stores for all using (true) with check (true);
create policy "Allow all access surveys" on public.surveys for all using (true) with check (true);
create policy "Allow all access surveys_vhv" on public.surveys_vhv for all using (true) with check (true);
create policy "Allow all access home_visits" on public.home_visits for all using (true) with check (true);
