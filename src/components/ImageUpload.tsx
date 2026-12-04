import { useId, useRef, useState } from 'react'
import { ImagePlus, Link2, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

export const PRODUCT_IMAGES_BUCKET = 'product-images'
const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']

/** Uploads one image to the public product bucket and returns its public URL. */
export async function uploadProductImage(file: File): Promise<string> {
  if (!supabase) throw new Error('الاتصال بقاعدة البيانات غير مهيأ.')
  if (!ALLOWED.includes(file.type)) throw new Error('الصيغ المسموحة: JPG أو PNG أو WEBP أو AVIF أو GIF.')
  if (file.size > MAX_BYTES) throw new Error('حجم الصورة أكبر من 5 ميجابايت.')
  const ext = (file.name.split('.').pop() || file.type.split('/')[1] || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
  const path = `products/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).upload(path, file, {
    cacheControl: '31536000',
    contentType: file.type,
    upsert: false,
  })
  if (error) {
    if (/row-level security|unauthorized|403/i.test(error.message)) throw new Error('ليست لديك صلاحية رفع الصور.')
    throw new Error(error.message)
  }
  return supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl
}

type Props = {
  label: string
  value: string
  onChange: (url: string) => void
  onBusyChange?: (busy: boolean) => void
  compact?: boolean
  required?: boolean
}

export default function ImageUpload({ label, value, onChange, onBusyChange, compact = false, required = false }: Props) {
  const inputId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showUrl, setShowUrl] = useState(false)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError(null)
    setBusy(true)
    onBusyChange?.(true)
    try {
      onChange(await uploadProductImage(file))
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'تعذّر رفع الصورة.')
    } finally {
      setBusy(false)
      onBusyChange?.(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const size = compact ? 'h-16 w-16' : 'h-32 w-28'

  return (
    <div className="space-y-2">
      <span className="block text-sm font-medium" id={`${inputId}-label`}>
        {label}
        {required ? <span className="text-clay"> *</span> : null}
      </span>
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            void handleFile(event.dataTransfer.files[0])
          }}
          className={`${size} relative grid shrink-0 place-items-center overflow-hidden rounded-2xl border border-dashed border-line bg-paper text-muted transition hover:border-ink/40`}
          aria-labelledby={`${inputId}-label`}
          title="اختر صورة أو اسحبها هنا"
          disabled={busy}
        >
          {value ? <img src={value} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <ImagePlus size={compact ? 18 : 22} />}
          {busy ? <span className="absolute inset-0 grid place-items-center bg-white/75 text-xs text-ink">جارٍ الرفع…</span> : null}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()} disabled={busy}>
              <ImagePlus size={15} /> {value ? 'تغيير الصورة' : 'رفع صورة'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setShowUrl((current) => !current)}>
              <Link2 size={15} /> رابط
            </button>
            {value ? (
              <button type="button" className="btn btn-ghost" onClick={() => onChange('')} disabled={busy}>
                <Trash2 size={15} /> إزالة
              </button>
            ) : null}
          </div>
          {showUrl ? (
            <input
              className="field"
              dir="ltr"
              placeholder="https://…"
              value={value}
              onChange={(event) => onChange(event.target.value)}
            />
          ) : null}
          {error ? <p className="text-xs text-clay">{error}</p> : null}
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={ALLOWED.join(',')}
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
    </div>
  )
}
