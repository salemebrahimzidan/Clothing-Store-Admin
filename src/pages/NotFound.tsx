import { Link } from 'react-router-dom'
import { Page } from '../components/ui'

export default function NotFound() {
  return (
    <Page title="الصفحة غير موجودة" description="هذا المسار غير موجود في لوحة التحكم.">
      <div className="panel grid place-items-center gap-4 px-6 py-16 text-center">
        <p className="text-sm text-muted">تحقق من الرابط، أو ارجع إلى صفحة تعرفها.</p>
        <Link to="/" className="btn btn-primary">العودة للرئيسية</Link>
      </div>
    </Page>
  )
}
