-- Stop without changing data if historical codes collide after normalization.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.inventory_unit GROUP BY upper(btrim(asset_tag)) HAVING count(*)>1) THEN
  RAISE EXCEPTION 'Duplicate inventory codes after trimming and uppercasing. Resolve historical duplicates before applying inventory QR migration.';
 END IF;
END $$;

ALTER TABLE public.inventory_unit ADD COLUMN asset_name text NOT NULL DEFAULT '';
ALTER TABLE public.inventory_unit ADD COLUMN source_inventory_id text;
CREATE UNIQUE INDEX inventory_unit_normalized_tag_key ON public.inventory_unit (upper(btrim(asset_tag)));
CREATE UNIQUE INDEX inventory_unit_source_id_key ON public.inventory_unit (source_inventory_id) WHERE source_inventory_id IS NOT NULL;
ALTER TABLE public.inventory_unit ADD CONSTRAINT inventory_source_matches_tag CHECK(source_inventory_id IS NULL OR (source_inventory_id=upper(btrim(asset_tag)) AND source_inventory_id<>''));
