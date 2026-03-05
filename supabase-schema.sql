-- ============================================================
-- Run this SQL in Supabase → SQL Editor → New Query
-- ============================================================

create table if not exists checklists (
  id         text primary key,
  title      text not null,
  created_at timestamptz default now()
);

create table if not exists tasks (
  id           text primary key,
  checklist_id text not null references checklists(id) on delete cascade,
  text         text not null,
  completed    boolean default false,
  section      text,
  order_index  integer default 0,
  created_at   timestamptz default now()
);

-- Enable Row Level Security (open access — add auth later if needed)
alter table checklists enable row level security;
alter table tasks       enable row level security;

create policy "Public read checklists"  on checklists for select using (true);
create policy "Public insert checklists" on checklists for insert with check (true);
create policy "Public update checklists" on checklists for update using (true);
create policy "Public delete checklists" on checklists for delete using (true);

create policy "Public read tasks"   on tasks for select using (true);
create policy "Public insert tasks" on tasks for insert with check (true);
create policy "Public update tasks" on tasks for update using (true);
create policy "Public delete tasks" on tasks for delete using (true);
