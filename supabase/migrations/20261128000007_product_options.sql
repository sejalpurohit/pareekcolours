-- Pareek workbook import. Existing accounts, catalog deletions, orders, and
-- shared shade/pack management stay in place. Null variants use legacy choices.
begin;

alter table public.catalog add column variants jsonb;
alter table public.order_items add column quality text
  check (quality is null or char_length(trim(quality)) between 1 and 100);
alter table public.order_items alter column shade drop not null;

create function public.valid_product_variants(p_variants jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  variant jsonb;
  option_value jsonb;
  quality_names text[] := '{}';
  quality_name text;
begin
  if p_variants is null then return true; end if;
  if jsonb_typeof(p_variants) is distinct from 'array' then return false; end if;
  if jsonb_array_length(p_variants) not between 1 and 100 then return false; end if;
  for variant in select value from jsonb_array_elements(p_variants) loop
    if jsonb_typeof(variant) is distinct from 'object'
       or jsonb_typeof(variant->'shades') is distinct from 'array'
       or jsonb_typeof(variant->'packSizes') is distinct from 'array' then
      return false;
    end if;
    if jsonb_array_length(variant->'shades') > 500
       or jsonb_array_length(variant->'packSizes') not between 1 and 500 then
      return false;
    end if;
    if variant ? 'quality' and jsonb_typeof(variant->'quality') not in ('null', 'string') then return false; end if;
    quality_name := variant->>'quality';
    if quality_name is not null and (
      char_length(quality_name) not between 1 and 100
      or quality_name <> regexp_replace(btrim(quality_name), '\s+', ' ', 'g')
    ) then return false; end if;
    if jsonb_array_length(p_variants) > 1 and quality_name is null then return false; end if;
    if coalesce(lower(quality_name), '') = any(quality_names) then return false; end if;
    quality_names := array_append(quality_names, coalesce(lower(quality_name), ''));
    for option_value in select value from jsonb_array_elements((variant->'shades') || (variant->'packSizes')) loop
      if jsonb_typeof(option_value) is distinct from 'string' then return false; end if;
      if char_length(option_value #>> '{}') not between 1 and 100
         or (option_value #>> '{}') <> regexp_replace(btrim(option_value #>> '{}'), '\s+', ' ', 'g') then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end $$;

alter table public.catalog add constraint catalog_product_variants_check
  check ((type = 'product' or variants is null) and public.valid_product_variants(variants));
revoke execute on function public.valid_product_variants(jsonb) from public, anon;
grant execute on function public.valid_product_variants(jsonb) to authenticated, service_role;

-- Product labels keep their exact workbook spelling. Case-only differences in
-- packing labels share one directory entry under the existing unique index.
-- A deleted option is never restored implicitly by configuring a product.
create function public.ensure_product_option_directory(p_variants jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  choice record;
begin
  if p_variants is null then return; end if;
  for choice in
    select distinct source.type, source.name
    from (
      select 'shade'::public.catalog_type as type, shade.value as name
      from jsonb_array_elements(p_variants) variant
      cross join lateral jsonb_array_elements_text(variant->'shades') shade
      union all
      select 'pack_size'::public.catalog_type, pack.value
      from jsonb_array_elements(p_variants) variant
      cross join lateral jsonb_array_elements_text(variant->'packSizes') pack
    ) source
  loop
    if not exists (select 1 from public.catalog where type = choice.type and lower(name) = lower(choice.name)) then
      insert into public.catalog (type, name, sort_order)
      values (choice.type, choice.name, case when choice.type = 'pack_size' then
        (select coalesce(max(sort_order), -1) + 1 from public.catalog where type = 'pack_size') else 0 end)
      on conflict (type, lower(name)) where deleted_at is null do nothing;
    end if;
  end loop;
end $$;
revoke execute on function public.ensure_product_option_directory(jsonb) from public, anon, authenticated;

-- Admin configuration and directory additions commit together. Existing simple
-- name-only product creation continues to use the original catalog endpoint.
create function public.save_catalog_product(p_product_id uuid, p_name text, p_variants jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  product_id uuid;
  clean_name text := regexp_replace(btrim(p_name), '\s+', ' ', 'g');
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if clean_name is null or char_length(clean_name) not between 1 and 100
     or not public.valid_product_variants(p_variants) then
    raise exception 'invalid_product_options' using errcode = '22023';
  end if;
  if p_product_id is null then
    insert into public.catalog (type, name, variants) values ('product', clean_name, p_variants)
    returning id into product_id;
  else
    update public.catalog set name = clean_name, variants = p_variants
    where id = p_product_id and type = 'product' and deleted_at is null
    returning id into product_id;
    if not found then raise exception 'product_unavailable' using errcode = '22023'; end if;
  end if;
  perform public.ensure_product_option_directory(p_variants);
  return product_id;
end $$;
revoke execute on function public.save_catalog_product(uuid, text, jsonb) from public, anon;
grant execute on function public.save_catalog_product(uuid, text, jsonb) to authenticated;

-- Add the workbook to the existing admin catalog. Do not reset sample or real
-- data, reactivate removed entries, or overwrite an existing configuration.
do $import$
declare
  source_product jsonb;
  existing_product public.catalog%rowtype;
begin
  for source_product in select value from jsonb_array_elements($catalog$[{"id":"pareek-product-01","name":"Aluminum Paint","variants":[{"quality":"Aluminum Paint Premium","shades":[],"packSizes":["200ml x20pc box","500ml x12pc box","1ltr x6pc box","4ltr x4pc box","20ltr Drum & Paste"]},{"quality":"Aluminum Paint BQ","shades":[],"packSizes":["200ml x20pc box","500ml x12pc box","1ltr x6pc box","4ltr x4pc box","20ltr Drum & Paste"]}]},{"id":"pareek-product-02","name":"PAREEKCEM PLUS","variants":[{"quality":null,"shades":["Super White","Aquamarine","Blush Pink","Dove Grey","Ivory","Light Buscuit","Lime","Mid Cream","New Apricot","New Peach","Pale Rose","Peach","Pl. Pink","Sand Dune","Sky Blue","SPL. Brick Red","SPL. Duck Egg","SPL. Green","SPL. Light Olive","SPL. New Golden Brown","SPL. Pale Blue","SPL. Rose","SPL. Taj Grey","Spring Green","Sweet Clover"],"packSizes":["25kg Bag"]}]},{"id":"pareek-product-03","name":"P.C.CEM","variants":[{"quality":null,"shades":["Super White","Aquamarine","Blush Pink","Dove Grey","Ivory","Light Buscuit","Lime","Mid Cream","New Apricot","New Peach","Pale Rose","Peach","Pl. Pink","Sand Dune","Sky Blue","SPL. Brick Red","SPL. Duck Egg","SPL. Green","SPL. Light Olive","SPL. New Golden Brown","SPL. Pale Blue","SPL. Rose","SPL. Taj Grey","Spring Green","Sweet Clover"],"packSizes":["25kg Bag"]}]},{"id":"pareek-product-04","name":"Polycem Gypmix","variants":[{"quality":null,"shades":["Super White","Aquamarine","Blush Pink","Dove Grey","Ivory","Light Buscuit","Lime","Mid Cream","New Apricot","New Peach","Pale Rose","Peach","Pl. Pink","Sand Dune","Sky Blue","SPL. Brick Red","SPL. Duck Egg","SPL. Green","SPL. Light Olive","SPL. New Golden Brown","SPL. Pale Blue","SPL. Taj Grey","Spring Green","Sweet Clover"],"packSizes":["25kg Bag"]}]},{"id":"pareek-product-05","name":"WHITENER","variants":[{"quality":null,"shades":["Super White"],"packSizes":["25kg Bag"]}]},{"id":"pareek-product-06","name":"Deco Wall White [ECO DWC Gyp.]","variants":[{"quality":null,"shades":["Super White"],"packSizes":["25Kg Bag","50Kg Bag"]}]},{"id":"pareek-product-07","name":"PARCON LATEX+ [SBR]","variants":[{"quality":null,"shades":[],"packSizes":["10Kgs","1kg X15pc","200Kgs","20Kgs","500grms X24pc","5kgs X4pc"]}]},{"id":"pareek-product-08","name":"PARCON IWC+","variants":[{"quality":null,"shades":[],"packSizes":["10Kgs","1kg X15pc","200Kgs","20Kgs","500grms X24pc","5kgs X4pc"]}]},{"id":"pareek-product-09","name":"DISTEMPER","variants":[{"quality":null,"shades":["Aasmani","Aquamarine","Bahar","Butter Scotch","Electric Blue","Golden Age","Green Wood","Jaipuri","Jamuni","Kamal","Mayur","Merrie Pink","Pista","Romance","Sunrise","Super White","Suraj","Toran","Vasant"],"packSizes":["1kg x20pc Box","1kg x20pc Bucket","5kg x4pc Box","10kg Bucket","20kg Bucket"]}]},{"id":"pareek-product-10","name":"FLOOR PAINT COLOUR","variants":[{"quality":null,"shades":["Black","Brilliant White","Forest Green","Geranium","Grey Tinge","G.Yellow","Ming Red","Oak Brown QC 1191","Peacock Blue","QC 0311","Signal Red","Terracotta"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-11","name":"FLOOR PAINT MT BASE","variants":[{"quality":null,"shades":["FP BASE 3%","FP BASE N"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-12","name":"Emul GLAMOUR COLOUR","variants":[{"quality":null,"shades":["Bone White","Barley","Brown Stone","Talc","Burnt Yellowstone","Tropical Tan","Cold Coffee","Apricot","Copper Leaf","Spice","Light Biscuit","Old Brick","Sand Stone","Twilight Hush","Brandy","Marigold","Pasquant Pink","Young Wine","Bali Blue","Merry Pink","Violet Range","Morning Frost","Amur Lilac","Tempest Violet","Summer Sky","Lingering Brew","Plum Dandy","Electric Blue","Pale Pink","Blue Horizon","Soothing Sapphire","Always Adele","Alliance","Revel","Sporty Yellow","Sultry","Maroon","Mid Cream","Green Gold","Wedge Wood","Paddy Field","Mehandi","Steel","Pista","Dark Green","Steel Grey","Jolly Holly","Terracotta","Aluminium","Sea Green","Signal Red","Stone Path","Lemon Suffel","Autum Vally","Antique White","Orange Vision","Sunrise","New Ivory","Mango Shake","Morning Dream","Enlighten","Wine Red","Old Lace","Fossil","SPECIAL COLOUR"],"packSizes":["500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-13","name":"Emul GLAMOUR MT BASE","variants":[{"quality":null,"shades":["GLAM BASE 1","GLAM BASE 2","GLAM BASE 3","GLAM BASE 4 YELLOW OX.","GLAM BASE 5 RED OX.","GLAM BASE 6 VIB YELLOW"],"packSizes":["500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-14","name":"Emul PX GOLD COLOUR","variants":[{"quality":null,"shades":["Bone White","Barley","Brown Stone","Talc","Burnt Yellowstone","Tropical Tan","Cold Coffee","Apricot","Copper Leaf","Spice","Light Biscuit","Old Brick","Sand Stone","Twilight Hush","Brandy","Marigold","Pasquant Pink","Young Wine","Bali Blue","Merry Pink","Violet Range","Morning Frost","Amur Lilac","Tempest Violet","Summer Sky","Lingering Brew","Plum Dandy","Electric Blue","Pale Pink","Blue Horizon","Soothing Sapphire","Always Adele","Alliance","Revel","Sporty Yellow","Sultry","Maroon","Mid Cream","Green Gold","Wedge Wood","Paddy Field","Mehandi","Steel","Pista","Dark Green","Steel Grey","Jolly Holly","Terracotta","Aluminium","Sea Green","Signal Red","Stone Path","Lemon Suffel","Autum Vally","Antique White","Orange Vision","Sunrise","New Ivory","Mango Shake","Morning Dream","Enlighten","Wine Red","Old Lace","Fossil","SPECIAL COLOUR"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-15","name":"Emul PX GOLD MT BASE","variants":[{"quality":null,"shades":["PXG BASE 1","PXG BASE 2","PXG BASE 3","PXG BASE 4 YELLOW OX.","PXG BASE 5 RED OX.","PXG BASE 6 VIB YELLOW"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-16","name":"Emul PARE-X COLOUR","variants":[{"quality":null,"shades":["Bone White","Barley","Brown Stone","Talc","Burnt Yellowstone","Tropical Tan","Cold Coffee","Apricot","Copper Leaf","Spice","Light Biscuit","Old Brick","Sand Stone","Twilight Hush","Brandy","Marigold","Pasquant Pink","Young Wine","Bali Blue","Merry Pink","Violet Range","Morning Frost","Amur Lilac","Tempest Violet","Summer Sky","Lingering Brew","Plum Dandy","Electric Blue","Pale Pink","Blue Horizon","Soothing Sapphire","Always Adele","Alliance","Revel","Sporty Yellow","Sultry","Maroon","Mid Cream","Green Gold","Wedge Wood","Paddy Field","Mehandi","Steel","Pista","Dark Green","Steel Grey","Jolly Holly","Terracotta","Aluminium","Sea Green","Signal Red","Stone Path","Lemon Suffel","Autum Vally","Antique White","Orange Vision","Sunrise","New Ivory","Mango Shake","Morning Dream","Enlighten","Wine Red","Old Lace","Fossil","SPECIAL COLOUR"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-17","name":"Emul PARE-X MT BASE","variants":[{"quality":null,"shades":["PAR BASE 1","PAR BASE 2","PAR BASE 3","PAR BASE 4 YELLOW OX.","PAR BASE 5 RED OX.","PAR BASE 6 VIB YELLOW"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-18","name":"Emu Lux REGALE SHYNE","variants":[{"quality":null,"shades":["Bone White","Barley","Brown Stone","Talc","Burnt Yellowstone","Tropical Tan","Cold Coffee","Apricot","Copper Leaf","Spice","Light Biscuit","Old Brick","Sand Stone","Twilight Hush","Brandy","Marigold","Pasquant Pink","Young Wine","Bali Blue","Merry Pink","Violet Range","Morning Frost","Amur Lilac","Tempest Violet","Summer Sky","Lingering Brew","Plum Dandy","Electric Blue","Pale Pink","Blue Horizon","Soothing Sapphire","Always Adele","Alliance","Revel","Sporty Yellow","Sultry","Maroon","Mid Cream","Green Gold","Wedge Wood","Paddy Field","Mehandi","Steel","Pista","Dark Green","Steel Grey","Jolly Holly","Terracotta","Aluminium","Sea Green","Signal Red","Stone Path","Lemon Suffel","Autum Vally","Antique White","Orange Vision","Sunrise","New Ivory","Mango Shake","Morning Dream","Enlighten","Wine Red","Old Lace","Fossil","SPECIAL COLOUR"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-19","name":"Emul Lux REGAL SHYNE MT BASE","variants":[{"quality":null,"shades":["RSB BASE 1","RSB BASE 2","RSB BASE 3","RSB BASE 4 RED OX.","RSB BASE 5 VIB YELLOW"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-20","name":"Anti Fungal Bio Wash","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-21","name":"CLEAR COAT LAMINATION","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-22","name":"HEAT PROOF THERMAL PAINT","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-23","name":"METALLIC PAINT [Water Base]","variants":[{"quality":null,"shades":["GOLD","SILVER"],"packSizes":["100ml x12pc Box","200ml x12pc Box","500ml x12pc Box","1ltr x6pc Box","20ltr Bucket"]}]},{"id":"pareek-product-24","name":"Synthetic Enamel","variants":[{"quality":null,"shades":["Off White","Milky White","H.M. Shell White","Royal Ivory","Pale Cream","Dawn","Lemon Yellow","Golden Yellow","Pale Rose","Deep Orange","Jaipuri Pink","Signal Red","P.O.Red","Magenta","Eicher Brown","Golden Brown","Wild Lilac","Wild Purple","Sky Blue","Satin Blue","Tata Blue","Oxford Blue","Deep Violet","Phiroza","Mint Green","C.N.G. Green","Jade Green","Water Green","Bus Green","Pista","Aquamarine","Smoke Grey","Tata Grey"],"packSizes":["100ml x12pc Box","200ml x12pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-25","name":"PU QUICK DRY ENAMEL","variants":[{"quality":null,"shades":["Off White","Milky White","Royal Ivory","Pale Cream","Lemon Yellow","Golden Yellow","Pale Rose","Deep Orange","Jaipuri Pink","Signal Red","P.O.Red","Magenta","Golden Brown","Wild Lilac","Wild Purple","Sky Blue","Tata Blue","Oxford Blue","Deep Violet","Phiroza","Mint Green","Bus Green","Pista","Aquamarine","Smoke Grey","Tata Grey"],"packSizes":["100ml x12pc Box","200ml x12pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-26","name":"METALLIC [Oil Base]","variants":[{"quality":null,"shades":["Metallic Imperial Gold"],"packSizes":["200ml x12pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-27","name":"FURNITURE ENAMEL","variants":[{"quality":null,"shades":["Light Grey","Nickel Grey","Foam Grey","Steel Grey","Raw Silk","Mushroom","Light ADM Grey","Azure Blue","Turquoise Blue","Sunshine Green","Chocolate","Magenta"],"packSizes":["20ltr Drum"]}]},{"id":"pareek-product-28","name":"BLACK JAPAN","variants":[{"quality":null,"shades":[],"packSizes":["200ml x12pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-29","name":"RED OXIDE METAL PRIMER","variants":[{"quality":"Premium","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]},{"quality":"Rallies","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-30","name":"BLUE PRIMER","variants":[{"quality":"Premium","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]},{"quality":"Rallies","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-31","name":"WHITE / WOOD PRIMER","variants":[{"quality":"Premium","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]},{"quality":"Rallies","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-32","name":"YELLOW PRIMER","variants":[{"quality":"Premium","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]},{"quality":"Rallies","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-33","name":"ZINCROME PRIMER","variants":[{"quality":"Premium","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-34","name":"P.S. GREY PRIMER","variants":[{"quality":"Premium","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]},{"quality":"Rallies","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-35","name":"RED LEAD PRIMER","variants":[{"quality":"Premium","shades":[],"packSizes":["200ml x20pc Box","500ml x12pc Box","1ltr x6pc Box","4ltr x4pc Box","20ltr Drum"]}]},{"id":"pareek-product-36","name":"NC THINNER","variants":[{"quality":"NC THINNER","shades":[],"packSizes":["200ltr Barrel"]}]},{"id":"pareek-product-37","name":"TARPIN","variants":[{"quality":"TARPIN","shades":[],"packSizes":["20ltr Drum"]}]},{"id":"pareek-product-38","name":"TILES ADHESIVE","variants":[{"quality":"Easy Fix V4","shades":[],"packSizes":["20kg Bag","25kg Bag"]},{"quality":"Easy Fix V7","shades":[],"packSizes":["20kg Bag","25kg Bag"]},{"quality":"Easy Fix V8","shades":[],"packSizes":["20kg Bag","25kg Bag"]}]},{"id":"pareek-product-39","name":"TILES GROUTS","variants":[{"quality":null,"shades":["Choco Brown","Dark Blue","Grey","Ivory","Jet Black","Light Brown","Super White","Terracotta"],"packSizes":["1kg Pouch x25pc Bag","25kg Bag Loose"]}]},{"id":"pareek-product-40","name":"PASTE PUTTY","variants":[{"quality":null,"shades":[],"packSizes":["1kg x6pc box","5kg x4pc Box","10kg Bucket","20kg Bucket"]}]},{"id":"pareek-product-41","name":"Wall Putty Gyp. Mix.","variants":[{"quality":"Pareek Grade","shades":[],"packSizes":["20kg Bag","40Kg Bag"]},{"quality":"P.C. Grade","shades":[],"packSizes":["20kg Bag","40Kg Bag"]}]},{"id":"pareek-product-42","name":"Plaster Coat Gyp. Mix.","variants":[{"quality":"Plaster Coat Gyp. Mix.","shades":[],"packSizes":["40Kg Bag"]}]},{"id":"pareek-product-43","name":"BASE COAT PRIMER [BCP]","variants":[{"quality":"PRIMER","shades":["PRIMER"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]},{"quality":"COLOUR","shades":["Aquamarine","Bright Pink","Bright White","Bright Yellow","Electric Blue","Jamuni","Lemon Suffle","Megenta","Orange","Pista","Signal Red","Special Rose","Sunrise","Teracotta"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-44","name":"PRIME SH. PREMIUM [Damp Proof]","variants":[{"quality":null,"shades":["Violet"],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-45","name":"PRIME SH. PLUS [Damp Proof]","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-46","name":"PRIME SH. SPL [Damp Proof]","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-47","name":"WBC Exterior Primer Premium","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-48","name":"WBC Interior Primer Premium","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-49","name":"WBC Exterior Primer SPL","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]},{"id":"pareek-product-50","name":"WBC Interior Primer SPL","variants":[{"quality":null,"shades":[],"packSizes":["1ltr x6pc Box","4ltr x4pc Box","10ltr Bucket","20ltr Bucket"]}]}]$catalog$::jsonb) loop
    select * into existing_product from public.catalog
    where type = 'product' and lower(name) = lower(source_product->>'name')
    order by (deleted_at is null) desc, created_at, id limit 1;
    if found then
      if existing_product.variants is null then
        update public.catalog set variants = source_product->'variants' where id = existing_product.id;
      end if;
    else
      insert into public.catalog (type, name, variants)
      values ('product', source_product->>'name', source_product->'variants');
    end if;
    perform public.ensure_product_option_directory(source_product->'variants');
  end loop;
end;
$import$;

-- Preserve transactional order creation, role checks, quantity/line limits,
-- historical snapshots and the original order-ID collision retry behavior.
create or replace function public.create_order(p_delivery_type public.delivery_type, p_remark text, p_items jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id text;
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_item jsonb;
  v_product public.catalog%rowtype;
  v_variant jsonb;
  v_quality text;
  v_shade text;
begin
  if not exists (select 1 from public.users where id = v_uid and deleted_at is null and role in ('dealer', 'salesman')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'invalid_items' using errcode = '22023'; end if;
  if jsonb_array_length(p_items) not between 1 and 200 then raise exception 'invalid_items' using errcode = '22023'; end if;
  if p_delivery_type is null or char_length(coalesce(p_remark, '')) > 1000 then raise exception 'invalid_order' using errcode = '22023'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) is distinct from 'object'
       or jsonb_typeof(v_item->'product') is distinct from 'string'
       or jsonb_typeof(v_item->'packSize') is distinct from 'string'
       or jsonb_typeof(v_item->'quantity') is distinct from 'number'
       or (v_item ? 'quality' and jsonb_typeof(v_item->'quality') not in ('null', 'string'))
       or (v_item ? 'shade' and jsonb_typeof(v_item->'shade') not in ('null', 'string')) then
      raise exception 'invalid_items' using errcode = '22023';
    end if;
    if (v_item->>'quantity')::numeric <> trunc((v_item->>'quantity')::numeric)
       or (v_item->>'quantity')::numeric not between 1 and 100000 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    v_quality := v_item->>'quality';
    v_shade := v_item->>'shade';
    if (v_quality is not null and char_length(btrim(v_quality)) not between 1 and 100)
       or (v_shade is not null and char_length(btrim(v_shade)) not between 1 and 100) then
      raise exception 'invalid_items' using errcode = '22023';
    end if;

    select * into v_product from public.catalog
    where type = 'product' and deleted_at is null and name = v_item->>'product' for share;
    if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;

    if v_product.variants is null then
      if v_quality is not null then raise exception 'item_unavailable' using errcode = '22023'; end if;
      perform 1 from public.catalog where type = 'shade' and deleted_at is null and name = v_shade for share;
      if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
      perform 1 from public.catalog where type = 'pack_size' and deleted_at is null and name = v_item->>'packSize' for share;
      if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
    else
      select value into v_variant from jsonb_array_elements(v_product.variants)
      where (value->>'quality') is not distinct from v_quality;
      if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
      if jsonb_array_length(v_variant->'shades') = 0 then
        if v_shade is not null then raise exception 'item_unavailable' using errcode = '22023'; end if;
      else
        if v_shade is null or not ((v_variant->'shades') ? v_shade) then raise exception 'item_unavailable' using errcode = '22023'; end if;
        perform 1 from public.catalog where type = 'shade' and deleted_at is null and lower(name) = lower(v_shade) for share;
        if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
      end if;
      if not ((v_variant->'packSizes') ? (v_item->>'packSize')) then raise exception 'item_unavailable' using errcode = '22023'; end if;
      perform 1 from public.catalog where type = 'pack_size' and deleted_at is null and lower(name) = lower(v_item->>'packSize') for share;
      if not found then raise exception 'item_unavailable' using errcode = '22023'; end if;
    end if;
  end loop;

  loop
    v_id := 'ORD-' || (select string_agg(substr(v_alphabet, 1 + floor(random() * char_length(v_alphabet))::int, 1), '') from generate_series(1, 6));
    begin
      insert into public.orders (order_id, placed_by, delivery_type, remark)
      values (v_id, v_uid, p_delivery_type, nullif(trim(p_remark), ''));
      exit;
    exception when unique_violation then
      -- Extremely rare: try another ID, as in the original ordering function.
    end;
  end loop;
  insert into public.order_items (order_id, product, quality, shade, pack_size, quantity, position)
  select v_id, i->>'product', i->>'quality', i->>'shade', i->>'packSize', (i->>'quantity')::int, t.ord
  from jsonb_array_elements(p_items) with ordinality as t(i, ord);
  return v_id;
end $$;
revoke execute on function public.create_order(public.delivery_type, text, jsonb) from public, anon;
grant execute on function public.create_order(public.delivery_type, text, jsonb) to authenticated;

commit;
