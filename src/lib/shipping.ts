import { supabase } from './supabase'
import { simplifyPlace } from '../data/egyptPlaces'

// Shipping prices live in the Supabase table `shipping_rates`. The admin
// writes them (RLS: admins only) and the storefront reads the same rows.
// An empty center means the governorate's general price.

export type ShippingRate = {
  governorate: string
  center: string
  fee: number
}

type Result<T> = { data: T; error: null } | { data: null; error: string }

function friendly(message: string) {
  if (/shipping_rates/.test(message) && /schema cache|does not exist/.test(message)) {
    return 'جدول أسعار الشحن غير موجود بعد. شغّل ملف SQL الخاص بالشحن في Supabase أولًا.'
  }
  if (/row-level security|permission denied/i.test(message)) return 'لا تملك صلاحية تعديل أسعار الشحن.'
  return 'تعذر حفظ أسعار الشحن. حاول مرة أخرى.'
}

export async function loadShippingRates(): Promise<Result<ShippingRate[]>> {
  if (!supabase) return { data: null, error: 'Supabase غير متصل.' }
  const { data, error } = await supabase.from('shipping_rates').select('governorate,center,fee')
  if (error) return { data: null, error: friendly(error.message) }
  return {
    data: (data ?? []).map((row) => ({ governorate: row.governorate, center: row.center ?? '', fee: Number(row.fee) })),
    error: null,
  }
}

// Saves one price. When an existing row was edited to a different place, the
// old row is removed after the new one is stored.
export async function saveShippingRate(rate: ShippingRate, previous?: ShippingRate | null): Promise<string | null> {
  if (!supabase) return 'Supabase غير متصل.'
  const { error } = await supabase
    .from('shipping_rates')
    .upsert({ governorate: rate.governorate, center: rate.center, fee: rate.fee }, { onConflict: 'governorate,center' })
  if (error) return friendly(error.message)
  if (previous && rateKey(previous) !== rateKey(rate)) return deleteShippingRate(previous)
  return null
}

export async function deleteShippingRate(rate: ShippingRate): Promise<string | null> {
  if (!supabase) return 'Supabase غير متصل.'
  const { error } = await supabase
    .from('shipping_rates')
    .delete()
    .eq('governorate', rate.governorate)
    .eq('center', rate.center)
  return error ? friendly(error.message) : null
}

export function rateKey(rate: Pick<ShippingRate, 'governorate' | 'center'>) {
  return `${simplifyPlace(rate.governorate)}|${simplifyPlace(rate.center)}`
}
