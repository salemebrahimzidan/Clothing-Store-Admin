export type Category = 'Women' | 'Men'
export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled'
export type Role = 'admin' | 'customer'

export type ProductColor = {
  name: string
  hex?: string
  image?: string
}

export type Product = {
  id: string
  slug: string | null
  name: string
  name_ar: string | null
  description_ar: string | null
  price: number
  category: Category
  description: string
  image: string
  sizes: string[]
  colors: ProductColor[]
  featured: boolean
  active: boolean
  created_at: string
  updated_at: string
}

export type StockRow = {
  id: string
  product_id: string
  size: string
  color_name: string
  color_hex: string | null
  image: string | null
  quantity: number
  created_at: string
  updated_at: string
  products?: { id: string; name: string; category: Category } | { id: string; name: string; category: Category }[] | null
}

export type OrderItem = {
  id: string
  order_id: string
  product_id: string | null
  product_name: string
  unit_price: number
  quantity: number
  size: string | null
  color_name: string | null
  image: string | null
}

export type Order = {
  id: string
  user_id: string | null
  customer_name: string
  email: string | null
  phone: string | null
  address: string
  city: string
  postal_code: string | null
  status: OrderStatus
  total: number
  shipping_fee?: number | string | null
  notes: string | null
  stock_committed: boolean
  created_at: string
  updated_at: string
  // Delivery location columns (only after the proposed migration is applied).
  latitude?: number | string | null
  longitude?: number | string | null
  district?: string | null
  building?: string | null
  address_details?: string | null
}

export type Profile = {
  id: string
  email: string | null
  role: Role
  created_at: string
}

export const categories: Category[] = ['Women', 'Men']
export const orderStatuses: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']

const categoryLabels: Record<Category, string> = {
  Women: 'نسائي',
  Men: 'رجالي',
}

const statusLabels: Record<OrderStatus, string> = {
  pending: 'قيد المراجعة',
  confirmed: 'مؤكد',
  shipped: 'تم الشحن',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
}

const roleLabels: Record<Role, string> = {
  admin: 'مدير',
  customer: 'عميل',
}

const errorMessages: Record<string, string> = {
  duplicate_or_blank_size: 'المقاسات مكررة أو فارغة.',
  duplicate_color: 'أسماء الألوان مكررة.',
  color_name_required: 'كل لون يحتاج اسمًا.',
  invalid_color_hex: 'صيغة اللون يجب أن تكون مثل #1A1A1A.',
  size_not_on_product: 'المقاس غير مسجّل على المنتج. أضفه في صفحة المنتج أولًا.',
  color_not_on_product: 'اللون غير مسجّل على المنتج. أضفه في صفحة المنتج أولًا.',
  options_in_use: 'لا يمكن حذف مقاس أو لون ما دام مستخدمًا في المخزون.',
  role_change_forbidden: 'لا يمكن تغيير الدور من لوحة التحكم.',
  email_change_forbidden: 'لا يمكن تغيير البريد من لوحة التحكم.',
  order_status_backward: 'لا يمكن إرجاع حالة الطلب إلى خطوة سابقة.',
  not_allowed: 'هذه البيانات متاحة لمدير المتجر فقط.',
  customer_not_found: 'حساب العميل غير موجود.',
  reason_too_long: 'سبب الحظر طويل جدًا (300 حرف كحد أقصى).',
  account_blocked: 'هذا الحساب محظور.',
  customer_name_required: 'اكتب اسم العميل.',
  phone_required: 'رقم الهاتف غير صحيح.',
  address_required: 'المدينة أو العنوان أطول من المسموح.',
  insufficient_stock_to_reopen: 'الكمية الحالية لا تكفي لإعادة فتح الطلب.',
  product_not_found: 'المنتج غير موجود.',
}

export function categoryLabel(category: string) {
  return categoryLabels[category as Category] ?? category
}

export function statusLabel(status: string) {
  return statusLabels[status as OrderStatus] ?? status
}

export function roleLabel(role: string) {
  return roleLabels[role as Role] ?? role
}

export function money(value: number | string) {
  const amount = Number(value) || 0
  const hasFraction = Math.round(amount * 100) % 100 !== 0
  const formatted = new Intl.NumberFormat('ar-EG', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount)
  return `${formatted} جنيه`
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export function shortId(id: string) {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase()
  return compact.length > 4 ? `${compact.slice(0, 4)}-${compact.slice(4)}` : compact
}

export function orderNo(index: number) {
  return String(index).padStart(4, '0')
}

export function asColors(value: unknown): ProductColor[] {
  const source = typeof value === 'string' ? safeJson(value) : value
  if (!Array.isArray(source)) return []
  return source
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => {
      const color = entry as Record<string, unknown>
      return {
        name: String(color.name ?? ''),
        hex: color.hex ? String(color.hex) : '',
        image: color.image ? String(color.image) : '',
      }
    })
    .filter((color) => color.name)
}

export function asSizes(value: unknown) {
  return Array.isArray(value) ? value.map(String) : []
}

export function relatedProduct(
  value: StockRow['products'],
) {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

export function translateError(error: { message?: string; code?: string } | null) {
  const message = error?.message ?? 'حدث خطأ غير متوقع.'
  const known = Object.keys(errorMessages).find((key) => message.includes(key))
  if (known) return errorMessages[known]
  if (error?.code === 'PGRST205' || message.includes('schema cache')) {
    return 'جداول لوحة التحكم غير موجودة بعد. نفّذ ملف الترحيل في Supabase أولًا.'
  }
  if (message.includes('Invalid login credentials')) return 'البريد أو كلمة المرور غير صحيحة.'
  if (message.includes('Email not confirmed')) return 'يجب تأكيد البريد قبل الدخول.'
  if (message.includes('row-level security')) return 'ليست لديك صلاحية لهذا الإجراء.'
  if (error?.code === '23505' && message.includes('slug')) return 'رابط المنتج مستخدم لمنتج آخر.'
  if (error?.code === '23505') return 'هذا المقاس واللون مسجّلان بالفعل لهذا المنتج.'
  if (error?.code === '23514') return 'البيانات لا تطابق شروط الحفظ.'
  return message
}

function safeJson(value: string) {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return []
  }
}

export function searchTerm(value: string) {
  return value.trim().replace(/[%_,]/g, '')
}
