# Clothing Store Admin

لوحة تحكم عربية (RTL) لمتجر الملابس، مبنية بـ React وVite وTailwind، ومتصلة بقاعدة Supabase نفسها التي يستخدمها المتجر.

Arabic RTL admin panel for the Clothing Store, built with React, Vite and Tailwind on the same Supabase project as the storefront.

## الميزات

- لوحة قيادة: المبيعات، الطلبات، تنبيهات المخزون، رسم الطلبات اليومية.
- المنتجات: إضافة وتعديل وحذف، رفع الصور إلى Supabase Storage، أسماء ووصف بالعربية والإنجليزية.
- المخزون: كمية لكل مقاس ولون، تُنشأ تلقائيًا من خيارات المنتج.
- الطلبات: القائمة حسب الحالة، التفاصيل، تغيير الحالة (الإلغاء يعيد الكمية للمخزون).
- العملاء والصلاحيات: عرض فقط، ولا يمكن تغيير الأدوار من الواجهة.

## التشغيل

```bash
npm install
cp .env.example .env.local   # ثم ضع رابط المشروع والمفتاح العام (publishable)
npm run dev
```

| المتغير | الوصف |
|---|---|
| `VITE_SUPABASE_URL` | رابط مشروع Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | المفتاح العام فقط. لا تضع Secret أو Service Role key هنا أبدًا |
| `VITE_STORE_URL` | اختياري: رابط المتجر لزر «عرض المتجر» |

## قاعدة البيانات

ملفات الترحيل في `supabase/migrations` تُنفّذ بالترتيب من SQL Editor في Supabase:

1. `20261204080000_admin_schema.sql`: الجداول الخمسة، العلاقات، الفهارس، سياسات RLS، ودوال المتجر.
2. `20261204080100_link_admin.sql`: يربط حساب المدير بدور `admin` بعد إنشائه من Authentication (يمكن تشغيله أكثر من مرة).
3. `20261204090000_product_images_storage.sql`: مساحة صور المنتجات (قراءة عامة، رفع وحذف للمدير فقط).

`supabase/seed_catalog.sql` اختياري لإضافة منتجات المتجر الحالية، و`supabase/verify.sql` فحوصات قراءة فقط.

الصلاحيات تُفرض في قاعدة البيانات وليس في الواجهة: الدخول للوحة مقصور على حساب دوره `admin` وبريده مؤكد، والزائر لا يرى إلا المنتجات النشطة ويطلب عبر الدالة `create_store_order`.
