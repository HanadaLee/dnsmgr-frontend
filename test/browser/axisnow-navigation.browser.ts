import { expect, test, type Page } from '@playwright/test'

const session = { authenticated: true, user: { name: 'test', displayName: 'Test', type: 'user' },
  capabilities: { domains: true, domainAccounts: true, axisNow: true },
  sso: { loginPath: '/login', logoutPath: '/logout' }, upstream: { configuredVersion: '1051', adapter: 'v1051' } }
const addresses = [{ address: '192.0.2.1', score: 72.35, tagNames: [] }, { address: '192.0.2.2', score: 0, tagNames: [] }]
const rule = { uuid: 'rule', type: 'A', domainUuid: 'domain', status: 'active', autoPauseOnEmpty: true,
  geoIsp: 'default', geoIspName: '默认线路', strategy: 'random', strategyQuantity: 2,
  poolGroups: [], poolAddressCount: 2, poolAddresses: addresses, resolvedAddresses: addresses, probeStatuses: [],
  action: { conf: { address_pool: { mode: 'all_valid_eips' }, response_strategy: { election_strategy: 'random', ip_quantity: 2 } } } }
const tags = [{ uuid: 'tag-a', name: '香港 & 海外', accountId: 17, boundCount: 1, accountName: '测试账户' },
  { uuid: 'tag-b', name: '新加坡', accountId: 17, boundCount: 0, accountName: '测试账户' }]
const rulePath = '/axisnow?accountId=17&domainUuid=domain&domain=example.test'

async function mock(page: Page) {
  const calls: URL[] = []
  const writes: Record<string, unknown>[] = []
  await page.route('**/api/web/v1/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const respond = (data: unknown) => route.fulfill({ json: { code: 'OK', data,
      meta: { page: 1, pageSize: 20, total: Array.isArray(data) ? data.length : 1 } } })
    calls.push(url)
    if (route.request().method() !== 'GET') { writes.push(route.request().postDataJSON()); return respond({ message: '已保存' }) }
    if (path.endsWith('/session')) return respond(session)
    if (path.endsWith('/axisnow/accounts')) return respond([{ id: 17, name: '测试账户' }])
    if (path.endsWith('/tags')) return respond(tags)
    if (path.endsWith('/eips')) return respond([])
    if (path.endsWith('/options')) return respond({ tags, edges: [{uuid: 'edge',name:'边缘'}], clusters: [], eips: [], probeTemplates: [], geoIspOptions: [{ value: 'default', name: '默认线路', depth: 0 }] })
    if (path.endsWith('/domains/domain')) return respond({ uuid: 'domain', domain: 'example.test', recordType: 'A' })
    if (path.endsWith('/rules')) return respond([rule])
    if (path.endsWith('/rules/rule')) return respond(rule)
    if (path.endsWith('/automation')) return respond({ configured: false, tideEnabled: false, activePool: 'primary', probeStatuses: [] })
    if (path.endsWith('/domains') || path.endsWith('/domain-accounts')) return respond([])
    throw new Error('Unexpected endpoint: ' + path)
  })
  return { calls, writes }
}

test('sidebar groups preserve deep links and load only the active CloudFlare section', async ({ page }) => {
  const { calls } = await mock(page)
  await page.goto('/cloudflare?tab=tunnels&accountId=9')
  await expect(page.getByRole('heading', { name: 'Tunnel' })).toBeVisible()
  await expect(page.getByText('第三方高级功能')).toHaveCount(0)
  expect(calls.some((url) => url.pathname.endsWith('/domains'))).toBe(false)
  await page.getByRole('link', { name: '自定义主机名' }).click()
  await expect(page.getByRole('heading', { name: '自定义主机名' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('link', { name: 'Tunnel' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: '路由调度' }).click()
  await expect(page.getByRole('heading', { name: '路由调度' })).toBeVisible()
})

test('a tag opens the scoped EIP list, persists on refresh and is removable', async ({ page }) => {
  const { calls } = await mock(page)
  await page.goto('/axisnow?tab=tags')
  await page.getByRole('link', {name: tags[0].name}).click()
  await expect(page.getByRole('tab', {name:'EIP 管理'})).toHaveAttribute('aria-selected','true')
  await expect(page.getByText('标签：香港 & 海外')).toBeVisible()
  await page.reload()
  await expect(page.getByText('暂无 EIP')).toBeVisible()
  const request = calls.filter((url) => url.pathname.endsWith('/eips')).at(-1)!
  expect(request.searchParams.get('accountId')).toBe('17')
  expect(request.searchParams.get('tagUuid')).toBe('tag-a')
  await page.getByRole('button',{name:'清除标签筛选'}).click()
  await expect(page).not.toHaveURL(/tagUuid/)
  await expect(page).toHaveURL(/accountId=17/)
})

test('random strategy scores and zero values render; multiselect saves only selected IDs', async ({ page }) => {
  const { writes } = await mock(page)
  await page.goto(rulePath)
  await expect(page.getByText('72.35')).toBeVisible()
  await expect(page.getByText('0', {exact:true})).toBeVisible()
  await expect(page.getByText('2个', {exact:true})).toBeVisible()
  await expect(page.getByRole('columnheader',{name:'记录类型'})).toHaveCount(0)
  await page.getByRole('button', {name:'管理 默认线路'}).click()
  await page.getByRole('menu').getByText('编辑',{exact:true}).click()
  const dialog = page.getByRole('dialog', { name: /^(新增|编辑)路由规则$/ })
  await expect(dialog.getByRole('switch', {name:'自动暂停'})).toBeChecked()
  await expect(dialog.getByText(/故障备份|重新布防|恢复主地址池/)).toHaveCount(0)
  await dialog.evaluate(async (element) => { await Promise.all(element.getAnimations().map((animation) => animation.finished)) })
  const strategy = await dialog.getByRole('combobox',{name:'选取策略'}).boundingBox()
  const quantity = await dialog.getByLabel('返回地址数量').boundingBox()
  const ttl = await dialog.getByLabel('TTL（秒）').boundingBox()
  const probe = await dialog.getByRole('combobox',{name:'地址监控模板'}).boundingBox()
  expect([strategy?.x, strategy?.width, quantity?.x, quantity?.width]).toEqual([ttl?.x, ttl?.width, probe?.x, probe?.width])
  await dialog.getByRole('combobox', {name:'地址池',exact:true}).click()
  await page.getByRole('option',{name:'EIP 标签'}).click()
  const input = dialog.getByRole('combobox', {name:'选择 EIP 标签'})
  await input.fill('香港')
  await page.getByRole('option',{name:tags[0].name}).click()
  await input.fill('新加')
  await page.getByRole('option',{name:'新加坡'}).click()
  await input.press('Escape')
  await expect(input).toHaveValue('')
  await expect(dialog.getByText('新加坡',{exact:true})).toBeVisible()
  await dialog.getByRole('switch',{name:'启用潮汐调度'}).click()
  await expect(dialog.getByText('潮汐地址池',{exact:true})).toBeVisible()
  await dialog.getByRole('switch',{name:'启用潮汐调度'}).click()
  await expect(dialog.getByText('潮汐地址池',{exact:true})).toHaveCount(0)
  await dialog.getByRole('button',{name:'保存'}).click()
  await expect(dialog).toHaveCount(0)
  expect(writes).toHaveLength(1)
  expect(writes[0]).not.toHaveProperty('failoverEnabled')
  expect(writes[0]).toMatchObject({poolType:'eip_tag',poolValues:['tag-a','tag-b'],autoPauseOnEmpty:true})
})

test('mobile forms fit the viewport and keep save accessible', async ({ page }) => {
  await page.setViewportSize({width:375,height:580})
  await mock(page)
  await page.goto(rulePath)
  await page.getByRole('button',{name:'添加规则'}).click()
  const dialog = page.getByRole('dialog', { name: /^(新增|编辑)路由规则$/ })
  await expect(dialog.getByRole('button',{name:'保存'})).toBeInViewport()
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await dialog.getByRole('button',{name:'取消'}).click()
  await expect(dialog).toHaveCount(0)
})

test('EIP form lets the user remove a selected tag before saving', async ({ page }) => {
  const { writes } = await mock(page)
  await page.goto('/axisnow/resources')
  await page.getByRole('button', {name:'添加', exact:true}).click()
  const dialog = page.getByRole('dialog',{name:'新增 EIP'})
  const input = dialog.getByRole('combobox',{name:'EIP 标签'})
  await input.fill('香港')
  await page.getByRole('option',{name:tags[0].name}).click()
  await page.getByRole('option',{name:tags[1].name}).click()
  await input.press('Escape')
  await dialog.getByRole('button',{name:'移除 '+tags[0].name}).click()
  await dialog.getByLabel('EIP 地址').fill('192.0.2.1')
  await dialog.getByRole('button',{name:'保存'}).click()
  await expect(dialog).toHaveCount(0)
  expect(writes[0]).toMatchObject({ accountId: 17, tagUuids:['tag-b'] })
})

test('tide scheduling keeps overnight hours and selected tags without any backup fields', async ({ page }) => {
  const { writes } = await mock(page)
  await page.goto(rulePath)
  await page.getByRole('button', {name:'管理 默认线路'}).click()
  await page.getByRole('menu').getByText('编辑',{exact:true}).click()
  const dialog = page.getByRole('dialog',{name:'编辑路由规则'})
  await dialog.getByRole('switch',{name:'启用潮汐调度'}).click()
  await dialog.getByLabel('开始时间').fill('22:00')
  await dialog.getByLabel('结束时间').fill('22:00')
  await expect(dialog.getByText('请选择不同的开始和结束时间。')).toBeVisible()
  await dialog.getByLabel('结束时间').fill('06:00')
  await dialog.getByRole('combobox',{name:'潮汐地址池'}).click()
  await page.getByRole('option',{name:'EIP 标签'}).click()
  const input = dialog.getByRole('combobox',{name:'潮汐 EIP 标签'})
  await input.fill('香港')
  await page.getByRole('option',{name:tags[0].name}).click()
  await input.press('Escape')
  await dialog.getByRole('button',{name:'保存'}).click()
  await expect(dialog).toHaveCount(0)
  expect(writes[1]).toEqual({tideEnabled:true,tideStart:'22:00',tideEnd:'06:00',tidePool:{mode:'customize',groups:[{type:'eip_tag',tag_uuids:['tag-a']}]}})
})

test('cancel and reopen returns to the saved rule and selecting an EIP tag never deletes it', async ({ page }) => {
  const { writes } = await mock(page)
  await page.goto(rulePath)
  const open = async () => {
    if (!await page.getByRole('menu').isVisible()) await page.getByRole('button', { name: '管理 默认线路' }).click()
    await page.getByRole('menu').getByText('编辑',{exact:true}).click()
  }
  const dialog = page.getByRole('dialog',{name:'编辑路由规则'})
  await open()
  await dialog.getByLabel('说明').fill('discard')
  await dialog.getByRole('button',{name:'取消'}).click()
  await expect(dialog).toHaveCount(0)
  await open()
  await expect(dialog.getByLabel('说明')).toHaveValue('')
  await expect(dialog.getByLabel('返回地址数量')).toHaveValue('2')
  await page.route('**/axisnow/eips?*', (route) => route.fulfill({ json:{ code:'OK', data:[{
    accountId:17, uuid:'eip-1', address:'192.0.2.1', geo:{}, tagUuids:['tag-a'], tagNames:[tags[0].name], canManage:true,
  }], meta:{page:1,pageSize:20,total:1} } }))
  await page.goto('/axisnow/resources')
  await page.getByRole('link',{name:tags[0].name}).click()
  await expect(page).toHaveURL(/tagUuid=tag-a/)
  expect(writes).toHaveLength(0)
})
