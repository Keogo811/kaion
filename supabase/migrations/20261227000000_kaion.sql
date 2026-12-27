-- Kaion : une bibliothèque privée pour une seule personne.
create table public.tracks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  artist text not null default '',
  album text not null default '',
  source text not null default 'file' check (source in ('file', 'youtube')),
  youtube_id text,
  audio_path text,
  cover_path text,
  mime text,
  size bigint,
  duration real,
  color text,
  peaks text,
  lyrics text not null default '',
  tags text[] not null default '{}',
  favorite boolean not null default false,
  origin text,
  plays integer not null default 0,
  played_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table public.playlists (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  track_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  deleted boolean not null default false
);

create index tracks_sync on public.tracks (user_id, synced_at);
create index playlists_sync on public.playlists (user_id, synced_at);

-- Une modification plus ancienne ne remplace jamais une plus récente.
create function public.kaion_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.synced_at := now();
  return new;
end $$;

create trigger tracks_touch before insert or update on public.tracks
  for each row execute function public.kaion_touch();
create trigger playlists_touch before insert or update on public.playlists
  for each row execute function public.kaion_touch();

alter table public.tracks enable row level security;
alter table public.playlists enable row level security;

create policy "mes morceaux" on public.tracks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "mes playlists" on public.playlists for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.tracks, public.playlists from anon;
grant select, insert, update, delete on public.tracks, public.playlists to authenticated;

-- Fichiers : dossier privé, un sous-dossier par personne.
insert into storage.buckets (id, name, public, file_size_limit)
values ('musique', 'musique', false, 52428800);

create policy "mes fichiers" on storage.objects for all to authenticated
  using (bucket_id = 'musique' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'musique' and (storage.foldername(name))[1] = (select auth.uid())::text);
