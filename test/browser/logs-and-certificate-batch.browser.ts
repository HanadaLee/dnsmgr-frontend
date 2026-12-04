import { expect, test } from '@playwright/test'

const session = { code: 'OK', data: {
  authenticated: true, user: { name: 'test', displayName: 'Test', type: 'user' },
  capabilities: { logs: true, users: true, certificates: true },
  sso: { loginPath: '/login', logoutPath: '/logout' },
  upstream: { configuredVersion: '1051', adapter: 'v1051' },
} }

test('a failed log refresh keeps the current results but a permission error hides them', async ({ page }) => {
  let responseStatus = 200
  let detail = '首批日志'
  await page.route('**/api/web/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/session')) return route.fulfill({ json: session })
    if (!path.endsWith('/logs')) throw new Error(`Unexpected API path ${path}`)
    if (responseStatus !== 200) return route.fulfill({ status: responseStatus, json: { code: 'TEST_ERROR', message: '请求失败' } })
    return route.fulfill({ json: { code: 'OK', data: [
      { id: 3, actor: { kind: 'user', userId: 7, username: 'operator' }, action: '更新记录', detail },
    ], meta: { page: 1, pageSize: 20, total: 21 } } })
  })
  await page.goto('/logs')
  await expect(page.getByRole('cell', { name: '首批日志' })).toBeVisible()
  responseStatus = 502
  await page.getByRole('button', { name: '筛选', exact: true }).click()
  await expect(page.getByText('刷新失败，正在显示上次加载的数据')).toBeVisible()
  await expect(page.getByRole('cell', { name: '首批日志' })).toBeVisible()
  await expect(page.getByText(/共 21 项/)).toBeVisible()

  responseStatus = 200
  detail = '重新加载的日志'
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await expect(page.getByRole('cell', { name: '重新加载的日志' })).toBeVisible()
  await expect(page.getByText('刷新失败，正在显示上次加载的数据')).toHaveCount(0)

  responseStatus = 403
  await page.getByRole('button', { name: '筛选', exact: true }).click()
  await expect(page.getByText('数据加载失败')).toBeVisible()
  await expect(page.getByRole('cell', { name: '重新加载的日志' })).toHaveCount(0)
})

test('batch process skips ineligible orders, does not reset, and reports partial failures', async ({ page }) => {
  const order = { keyType: 'RSA', keySize: 3072, autoRenew: true, processing: false, mode: 'managed', status: 'pending' }
  const orders = [
    { id: 11, ...order, domains: ['first.example.com'] },
    { id: 12, ...order, status: 'awaiting-validation', domains: ['second.example.com'] },
    { id: 13, ...order, status: 'issued', domains: ['issued.example.com'] },
    { id: 14, ...order, mode: 'manual', domains: ['manual.example.com'] },
    { id: 15, ...order, processing: true, domains: ['busy.example.com'] },
    { id: 16, ...order, status: 'revoked', domains: ['revoked.example.com'] },
  ]
  const requests: { path: string; body: unknown }[] = []
  await page.route('**/api/web/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/session')) return route.fulfill({ json: session })
    if (path.endsWith('/certificate-orders/form')) return route.fulfill({ json: { code: 'OK', data: { accounts: [] } } })
    if (path.endsWith('/certificate-orders')) return route.fulfill({ json: { code: 'OK', data: orders, meta: { page: 1, pageSize: 20, total: 6 } } })
    if (route.request().method() === 'POST') {
      requests.push({ path, body: route.request().postDataJSON() })
      if (path.endsWith('/11/process')) return route.fulfill({ status: 422, json: { code: 'TEST_ERROR', message: '校验记录暂不可用' } })
      if (path.endsWith('/12/process')) return route.fulfill({ json: { code: 'OK' } })
    }
    throw new Error(`Unexpected API path ${path}`)
  })
  await page.goto('/certificate-orders')
  await page.getByRole('row', { name: /issued\.example\.com/ }).getByRole('checkbox').click()
  const process = page.getByRole('button', { name: '立即处理', exact: true })
  await expect(process).toBeDisabled()
  await page.getByRole('checkbox', { name: '选择当前页全部项目' }).click()
  await process.click()
  const confirmation = page.getByRole('alertdialog', { name: '立即处理所选证书订单？' })
  await expect(confirmation).toContainText('将依次处理 2 个托管订单')
  await expect(confirmation).toContainText('其余 4 项不符合条件')
  await confirmation.getByRole('button', { name: '取消' }).click()
  expect(requests).toEqual([])
  await process.click()
  await confirmation.getByRole('button', { name: '开始处理' }).click()
  await expect(page.getByText('已处理 1 项，失败或未确认 1 项')).toBeVisible()
  await expect(page.getByText('订单 #11：校验记录暂不可用')).toBeVisible()
  expect(requests).toEqual([
    { path: '/api/web/v1/certificate-orders/11/process', body: { reset: false } },
    { path: '/api/web/v1/certificate-orders/12/process', body: { reset: false } },
  ])
})
