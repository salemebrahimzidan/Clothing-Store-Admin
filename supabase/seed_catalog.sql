-- Seed the storefront's current catalog into public.products.
-- Optional. Run once after the admin schema migration, from the SQL Editor.
-- Inserts only: products whose slug already exists are skipped, nothing is updated or deleted.
-- Stock rows are created with quantity 0. Set real quantities from the admin Inventory page.

begin;

insert into public.products (slug, name, name_ar, price, category, description, description_ar, image, sizes, colors, featured, active)
values ('linen-wrap-dress', 'Linen Wrap Dress', 'فستان كتان ملتف', 148, 'Women', 'A fluid wrap silhouette in washed linen. Soft drape, adjustable tie waist, and a midi length that moves with you.', 'قصّة ملتفة انسيابية من كتان مغسول. انسدال ناعم، رباط خصر قابل للتعديل، وطول متوسط يتحرك معك.', 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=1200&q=80',
  '{"XS","S","M","L"}'::text[], '[{"name":"Sand","hex":"#c4b198","image":"https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=1200&q=80"},{"name":"Olive","hex":"#6b7340","image":"https://images.unsplash.com/photo-1496747611176-843222e1e57c?auto=format&fit=crop&w=1200&q=80"},{"name":"Ivory","hex":"#f2ebe0","image":"https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?auto=format&fit=crop&w=1200&q=80"}]'::jsonb, true, true)
on conflict (slug) do nothing;

insert into public.products (slug, name, name_ar, price, category, description, description_ar, image, sizes, colors, featured, active)
values ('wool-tailored-blazer', 'Wool Tailored Blazer', 'بليزر صوف مفصّل', 228, 'Women', 'Structured shoulders, a nipped waist, and a lightly padded lapel. Cut from Italian wool for everyday polish.', 'أكتاف منظمة، خصر مضبوط، وطية ياقة مبطنة بخفة. مقصوص من صوف إيطالي لإطلالة يومية أنيقة.', 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=1200&q=80',
  '{"XS","S","M","L","XL"}'::text[], '[{"name":"Black","hex":"#1a1a1a","image":"https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=1200&q=80"},{"name":"Camel","hex":"#c08a4f","image":"https://images.unsplash.com/photo-1591369822096-ffd140ec948f?auto=format&fit=crop&w=1200&q=80"},{"name":"Navy","hex":"#1f2a44","image":"https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=1200&q=80"}]'::jsonb, true, true)
on conflict (slug) do nothing;

insert into public.products (slug, name, name_ar, price, category, description, description_ar, image, sizes, colors, featured, active)
values ('wide-leg-denim', 'Wide-Leg Denim', 'جينز واسع الساق', 118, 'Women', 'High-rise wide-leg jeans in a vintage wash. Rigid cotton that softens with wear and holds a clean crease.', 'جينز بخصر مرتفع وساق واسعة بغسلة كلاسيكية. قطن صلب يلين مع الارتداء ويحافظ على ثنية نظيفة.', 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=1200&q=80',
  '{"24","25","26","27","28","29"}'::text[], '[{"name":"Light Wash","hex":"#9bb5c9","image":"https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=1200&q=80"},{"name":"Indigo","hex":"#2f4a6d","image":"https://images.unsplash.com/photo-1582418702050-061b3a0f0c0a?auto=format&fit=crop&w=1200&q=80"}]'::jsonb, false, true)
on conflict (slug) do nothing;

insert into public.products (slug, name, name_ar, price, category, description, description_ar, image, sizes, colors, featured, active)
values ('cashmere-crew', 'Cashmere Crew Knit', 'كنزة كشمير دائرية', 196, 'Women', 'A weightless crewneck in Scottish cashmere. Ribbed cuffs and a relaxed body for layering through the season.', 'رقبة دائرية خفيفة من كشمير اسكتلندي. أساور مضلعة وجسم مريح للطبقات طوال الموسم.', 'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=1200&q=80',
  '{"XS","S","M","L"}'::text[], '[{"name":"Cream","hex":"#efe6d6","image":"https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=1200&q=80"},{"name":"Grey","hex":"#8a8a8a","image":"https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=1200&q=80"},{"name":"Black","hex":"#1a1a1a","image":"https://images.unsplash.com/photo-1618354691373-d851c5c3a990?auto=format&fit=crop&w=1200&q=80"}]'::jsonb, false, true)
on conflict (slug) do nothing;

insert into public.products (slug, name, name_ar, price, category, description, description_ar, image, sizes, colors, featured, active)
values ('camel-overcoat', 'Camel Overcoat', 'معطف كاميل', 312, 'Men', 'A classic single-breasted overcoat in camel hair. Notch lapel, welt pockets, and a full lining for cool evenings.', 'معطف كلاسيكي أحادي الصدر من شعر الجمل. ياقة محززة، جيوب جانبية، وبطانة كاملة للأمسيات الباردة.', 'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=1200&q=80',
  '{"S","M","L","XL"}'::text[], '[{"name":"Camel","hex":"#c08a4f","image":"https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=1200&q=80"},{"name":"Charcoal","hex":"#3d3d3d","image":"https://images.unsplash.com/photo-1544923246-77307dd628ce?auto=format&fit=crop&w=1200&q=80"}]'::jsonb, true, true)
on conflict (slug) do nothing;

insert into public.products (slug, name, name_ar, price, category, description, description_ar, image, sizes, colors, featured, active)
values ('oxford-shirt', 'Oxford Shirt', 'قميص أكسفورد', 89, 'Men', 'Button-down oxford cloth with a boxy, slightly cropped cut. Washed for a lived-in hand from the first wear.', 'قماش أكسفورد بأزرار وقصة مريحة مقصوصة قليلًا. مغسول لملمس مستخدم منذ أول ارتداء.', 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=1200&q=80',
  '{"S","M","L","XL"}'::text[], '[{"name":"White","hex":"#f5f5f5","image":"https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=1200&q=80"},{"name":"Sky Blue","hex":"#9ec5e8","image":"https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=1200&q=80"},{"name":"Stripe","hex":"#c9d6e3","image":"https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=1200&q=80"}]'::jsonb, true, true)
on conflict (slug) do nothing;

insert into public.products (slug, name, name_ar, price, category, description, description_ar, image, sizes, colors, featured, active)
values ('pleated-trousers', 'Pleated Trousers', 'بنطلون بكسرات', 154, 'Men', 'Single-pleat trousers in a drapey wool blend. Tapered from the knee with a clean break at the shoe.', 'بنطلون بكسرات أمامية من مزيج صوف انسيابي. يضيق من الركبة مع نهاية نظيفة عند الحذاء.', 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=1200&q=80',
  '{"30","32","34","36"}'::text[], '[{"name":"Black","hex":"#1a1a1a","image":"https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=1200&q=80"},{"name":"Beige","hex":"#d2b48c","image":"https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?auto=format&fit=crop&w=1200&q=80"},{"name":"Olive","hex":"#6b7340","image":"https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=1200&q=80"}]'::jsonb, false, true)
on conflict (slug) do nothing;

insert into public.products (slug, name, name_ar, price, category, description, description_ar, image, sizes, colors, featured, active)
values ('heavyweight-hoodie', 'Heavyweight Hoodie', 'هودي ثقيل', 98, 'Men', 'Brushed fleece hoodie with a generous hood and dropped shoulders. Cut for warmth without bulk.', 'هودي من فروص ناعم بغطاء رأس واسع وأكتاف منخفضة. مقصوص للدفء دون حجم زائد.', 'https://images.unsplash.com/photo-1556821840-3a69f8430b99?auto=format&fit=crop&w=1200&q=80',
  '{"S","M","L","XL"}'::text[], '[{"name":"Black","hex":"#1a1a1a","image":"https://images.unsplash.com/photo-1556821840-3a69f8430b99?auto=format&fit=crop&w=1200&q=80"},{"name":"Heather Grey","hex":"#a8a8a8","image":"https://images.unsplash.com/photo-1509942772902-268acb76cce7?auto=format&fit=crop&w=1200&q=80"},{"name":"Forest","hex":"#2f4f3e","image":"https://images.unsplash.com/photo-1578768079052-aa76e52ff62e?auto=format&fit=crop&w=1200&q=80"}]'::jsonb, false, true)
on conflict (slug) do nothing;

-- One stock row per size and color for the seeded products, starting at 0.
insert into public.product_stock (product_id, size, color_name, color_hex, image, quantity)
select product.id, size_option, color->>'name', nullif(color->>'hex', ''), nullif(color->>'image', ''), 0
from public.products as product
cross join lateral unnest(product.sizes) as size_option
cross join lateral jsonb_array_elements(product.colors) as color
where product.slug in ('linen-wrap-dress', 'wool-tailored-blazer', 'wide-leg-denim', 'cashmere-crew', 'camel-overcoat', 'oxford-shirt', 'pleated-trousers', 'heavyweight-hoodie')
on conflict (product_id, size, color_name) do nothing;

commit;
