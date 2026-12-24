-- Mocha theme (Catppuccin Mocha, the Updraft family look).
-- Allows 'mocha' in settings.theme, makes it the default for new accounts, and switches every
-- existing account to Mocha once. Apply BEFORE merging the PR (Vercel deploys main
-- on merge): without it, saving theme = 'mocha' fails the check constraint and stalls sync.
alter table settings drop constraint if exists settings_theme_check;
alter table settings add constraint settings_theme_check check (theme in ('mocha','dark','light','system'));
alter table settings alter column theme set default 'mocha';
update settings set theme = 'mocha';
