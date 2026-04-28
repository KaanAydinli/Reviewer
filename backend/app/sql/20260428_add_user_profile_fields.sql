-- Add profile fields collected during onboarding to the users table
alter table users 
add column if not exists institution text,
add column if not exists research_area text,
add column if not exists language text default 'English',
add column if not exists region text default 'GMT+3 (Istanbul)';
