-- Commit the enum value before the next migration uses it.
alter type public.catalog_type add value if not exists 'quality';
