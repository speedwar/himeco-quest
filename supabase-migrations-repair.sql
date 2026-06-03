-- Repair missing Supabase CLI migration metadata.
-- Run this in Supabase Dashboard > SQL Editor if logs show:
-- ERROR: relation "supabase_migrations.schema_migrations" does not exist
--
-- This does not change Himeco Quest app tables. It only restores the metadata
-- table that Supabase CLI uses to track applied migration files.

create schema if not exists supabase_migrations;

create table if not exists supabase_migrations.schema_migrations (
  version text not null primary key
);

alter table supabase_migrations.schema_migrations
  add column if not exists statements text[];

alter table supabase_migrations.schema_migrations
  add column if not exists name text;

create table if not exists supabase_migrations.seed_files (
  path text not null primary key,
  hash text not null
);

grant usage on schema supabase_migrations to postgres, service_role;
grant all privileges on all tables in schema supabase_migrations to postgres, service_role;
