import { RefreshCwIcon, ShieldAlertIcon } from 'lucide-react'

import { errorMessage, loginPathFromError } from '@/api/client'
import { LoginRedirect } from '@/auth/login-redirect'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

export function QueryError({ error, retry, stale = false }: { error: unknown; retry: () => void; stale?: boolean }) {
  const loginPath = loginPathFromError(error)
  const message = errorMessage(error)

  if (loginPath) return <LoginRedirect loginPath={loginPath} />

  return (
    <Alert variant="destructive" className="py-3">
      <ShieldAlertIcon />
      <AlertTitle>{stale ? '刷新失败，正在显示上次加载的数据' : '数据加载失败'}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
      <AlertAction>
        <Button size="sm" variant="outline" onClick={retry}>
          <RefreshCwIcon data-icon="inline-start" />
          重试
        </Button>
      </AlertAction>
    </Alert>
  )
}
