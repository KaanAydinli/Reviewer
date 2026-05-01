-- Migration: Add admin secret config key (no DB change needed — purely env-based)
-- This migration ensures the admins table exists and has the right structure.
-- The admins table was already added in schema.sql but this migration is
-- a safe idempotent re-creation for environments that run migrations sequentially.

create table if not exists admins (
  user_id uuid primary key references users(id) on delete cascade,
  created_at timestamptz default now()
);
