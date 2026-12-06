import { expect, test } from '@playwright/test'

test('defaults to RSA 3072, offers only ECC 384 and requires replacing an old ECC 256 selection', async ({ page }) => {
  const writes: unknown[] = []
  const order = { id: 12, mode: 'managed', keyType: 'ECC', keySize: 256, status: 'issued',
    autoRenew: true, domains: ['example.com'], account: { id: 3, type: 'acme', label: 'ACME' } }
  await page.route('**/api/web/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/session')) return route.fulfill({ json: { code: 'OK', data: {
      authenticated: true, user: { name: 'test', displayName: 'Test', type: 'user' },
      capabilities: { certificates: true }, sso: { loginPath: '/login', logoutPath: '/logout' },
      upstream: { configuredVersion: '1051', adapter: 'v1051' },
    } } })
    if (path.endsWith('/certificate-orders/form')) return route.fulfill({ json: { code: 'OK', data: {
      accounts: [{ id: 3, type: 'acme', label: 'ACME' }, { id: 4, type: 'tencent', label: 'Tencent', keyOptions: { RSA: [2048], ECC: [256] } },
        { id: 5, type: 'customacme', label: 'Other CA', keyOptions: { RSA: [2048, 4096], ECC: [384] } }], keyOptions: { RSA: [2048, 3072, 4096], ECC: [384] },
      defaults: { mode: 'managed', keyType: 'RSA', keySize: 3072 },
    } } })
    if (path.endsWith('/certificate-orders/12') && route.request().method() === 'PUT') {
      writes.push(route.request().postDataJSON())
      return route.fulfill({ json: { code: 'OK', message: '已保存' } })
    }
    if (path.endsWith('/certificate-orders/12')) return route.fulfill({ json: { code: 'OK', data: order } })
    if (path.endsWith('/certificate-orders')) return route.fulfill({ json: { code: 'OK', data: [order],
      meta: { page: 1, pageSize: 20, total: 1 } } })
    throw new Error(`Unexpected API path ${path}`)
  })

  await page.goto('/certificate-orders')
  await page.getByRole('button', { name: '新建订单', exact: true }).click()
  let editor = page.getByRole('dialog', { name: '新建证书订单', exact: true })
  let size = editor.getByRole('combobox', { name: '密钥长度' })
  await expect(size).toContainText('3072')
  await size.press('ArrowDown')
  await expect(page.getByRole('option')).toHaveText(['2048', '3072', '4096'])
  await page.getByRole('option', { name: '4096', exact: true }).click()
  await expect(size).toContainText('4096')
  const account = editor.getByRole('combobox').nth(1)
  await account.press('ArrowDown')
  await page.getByRole('option', { name: 'Tencent' }).click()
  await expect(size).toContainText('2048')
  await editor.getByRole('combobox').nth(2).press('ArrowDown')
  await page.getByRole('option', { name: 'ECC', exact: true }).click()
  await expect(size).toContainText('256')
  await editor.getByRole('combobox').nth(2).press('ArrowDown')
  await page.getByRole('option', { name: 'RSA', exact: true }).click()
  await account.press('ArrowDown')
  await page.getByRole('option', { name: 'Other CA' }).click()
  await expect(size).toContainText('4096')
  await account.press('ArrowDown')
  await page.getByRole('option', { name: 'ACME' }).click()
  await expect(size).toContainText('3072')
  const algorithm = editor.getByRole('combobox').nth(2)
  await algorithm.press('ArrowDown')
  await page.getByRole('option', { name: 'ECC', exact: true }).click()
  await expect(size).toContainText('384')
  await size.press('ArrowDown')
  await expect(page.getByRole('option')).toHaveText(['384'])
  await page.getByRole('option', { name: '384', exact: true }).click()
  await algorithm.press('ArrowDown')
  await page.getByRole('option', { name: 'RSA', exact: true }).click()
  await expect(size).toContainText('3072')
  await editor.getByRole('button', { name: '取消', exact: true }).click()

  await page.getByRole('button', { name: '管理订单 12', exact: true }).click()
  await page.getByRole('menu', { name: '管理订单 12', exact: true }).getByText('编辑', { exact: true }).click()
  editor = page.getByRole('dialog', { name: '编辑证书订单', exact: true })
  size = editor.getByRole('combobox', { name: '密钥长度' })
  const save = editor.getByRole('button', { name: '保存', exact: true })
  await expect(editor.getByText('当前长度为 256，请选择支持的长度。')).toBeVisible()
  await expect(save).toBeDisabled()
  await size.press('ArrowDown')
  await page.getByRole('option', { name: '384', exact: true }).click()
  await save.click()
  await expect.poll(() => writes).toEqual([{ mode: 'managed', accountId: 3, keyType: 'ECC', keySize: 384, domains: ['example.com'] }])
})
