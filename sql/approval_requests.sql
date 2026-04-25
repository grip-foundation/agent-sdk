create table if not exists grip_approval_requests (
  id text primary key,
  user_id text not null,
  approver_id text,
  to_address text not null,
  amount_usd numeric(18,6) not null,
  memo text not null default '',
  reasons jsonb not null default '[]'::jsonb,
  policy jsonb,
  spent_today_usd numeric(18,6),
  after_daily_usd numeric(18,6),
  principal_address text not null default '',
  status text not null check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text,
  decided_by_username text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists grip_approval_requests_status_idx
  on grip_approval_requests (status, created_at desc);

create index if not exists grip_approval_requests_user_idx
  on grip_approval_requests (user_id, created_at desc);
