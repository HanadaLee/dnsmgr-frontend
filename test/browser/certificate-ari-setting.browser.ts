import { expect, test } from '@playwright/test'

test('ARI is optional and saving the switch preserves the fixed renewal fallback', async ({ page }) => {
  let enabled = false
  const writes: unknown[] = []
  await page.route('**/api/web/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    let data: unknown
    if (path.endsWith('/session')) data = { authenticated: true, user: { name: 'test', displayName: 'Test', type: 'user' }, capabilities: { systemSettings: true, certificates: true }, sso: { loginPath: '/login', logoutPath: '/logout' }, upstream: { configuredVersion: '1051', adapter: 'v1051' } }
    else if (path.endsWith('/certificate-cnames/form')) data = { domains: [] }
    else if (path.endsWith('/certificate-settings')) {
      if (route.request().method() === 'PUT') { const payload=route.request().postDataJSON(); writes.push(payload); enabled=payload.useAri; data={ message:'saved' } }
      else data = { useAri: enabled, renewBeforeDays: 14, deploymentWindow: {startHour:0,endHour:23}, notifications: {}, localDeployment: {defaultTemplateId:'',templates:[]}, dcvDelegation: {defaultTemplateId:'',templates:[]} }
    } else throw Error('Unexpected route: ' + path)
    await route.fulfill({json:{code:'OK',data}})
  })
  await page.goto('/system?tab=certificates')
  const toggle=page.getByRole('switch',{name:'使用 ARI 续期窗口'})
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(page.getByLabel('提前续签天数')).toHaveValue('14')
  await page.getByRole('button',{name:'保存证书设置'}).click()
  await expect.poll(()=>writes).toEqual([expect.objectContaining({useAri:true,renewBeforeDays:14})])
  await page.reload(); await expect(toggle).toBeChecked()
})
