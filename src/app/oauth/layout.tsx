import { geist } from '../admin/admin-font'
import '../admin/admin-theme.css'

export default function OAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style>{`body:has([data-admin-theme]){font-family:${geist.style.fontFamily}}`}</style>
      <div data-admin-theme className={geist.variable}>
        {children}
      </div>
    </>
  )
}
