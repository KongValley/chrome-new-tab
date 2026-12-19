import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const site = { id: 'a', title: '甲站', url: 'https://a.invalid/', emoji: '🍎' };
const other = { id: 'b', title: '乙站', url: 'https://b.invalid/', emoji: '🍐' };
const third = { ...other, id: 'c', title: '丙站', url: 'https://c.invalid/' };
const folder = { id: 'folder', title: '收藏', autoTitle: false, children: [other, site] };
const siteSelector = `a[href="${site.url}"]`;
const githubPagesHost = 'alice.github.io';
const githubProjects = [
  { id: 'alpha', title: '甲项目', url: `https://${githubPagesHost}/alpha/`, color: '#ff0000', rgb: [255, 0, 0] },
  { id: 'beta', title: '乙项目', url: `https://${githubPagesHost}/beta/`, color: '#0000ff', rgb: [0, 0, 255] },
];
const svgIconUrl = color => `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="${color}"/></svg>`,
)}`;

async function openTab(t, links, settings = {}, localAssets, preparePage) {
  // An empty userDataDir gives each test its own disposable Chromium profile.
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    offline: true,
    reducedMotion: 'reduce',
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  t.after(() => context.close());
  context.setDefaultTimeout(10_000);
  await context.route(/^https?:/, route => route.abort());

  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const sync = items => worker.evaluate(data => chrome.storage.sync.set({
    lumen_tab_data_v1: data,
  }), { links: items, layout: { showWeather: false }, ...settings });
  const waitForData = check => t.waitFor(async () => {
    // Read after both tabs' queued writes, even if the first already matches.
    const data = await worker.evaluate(() => navigator.locks.request('lumen_tab_data_v1', async () => {
      const { lumen_tab_data_v1 } = await chrome.storage.sync.get('lumen_tab_data_v1');
      return lumen_tab_data_v1;
    }));
    await check(data);
  }, { timeout: 10_000 });
  const waitForLinks = expected => waitForData(data => assert.deepEqual(data.links, expected));
  await sync(links);
  if (localAssets) {
    await worker.evaluate(assets => chrome.storage.local.set({ lumen_tab_local_v1: assets }), localAssets);
  }
  const page = await context.newPage();
  await preparePage?.(page);
  await page.goto(new URL('index.html', worker.url()).href);
  return { page, worker, sync, waitForLinks, waitForData };
}

async function openPair(t, links = [site, other], settings = {}, localAssets) {
  const { page, worker, sync, waitForLinks, waitForData } = await openTab(t, links, settings, localAssets);
  const second = await page.context().newPage();
  await second.goto(page.url());
  return { page, second, worker, sync, waitForLinks, waitForData };
}

async function withBlockedWrites(worker, action) {
  // Keep the release function in the worker so closing the tab cannot unlock it.
  const release = await worker.evaluateHandle(() => new Promise((acquired, reject) => {
    navigator.locks.request('lumen_tab_data_v1', () => new Promise(unlock => {
      acquired(unlock);
    })).catch(reject);
  }));
  try {
    await action();
  } finally {
    await release.evaluate(unlock => unlock());
    await release.dispose();
  }
}

async function waitForPendingWrites(t, worker, count) {
  await t.waitFor(async () => {
    const pending = await worker.evaluate(async () => {
      const locks = await navigator.locks.query();
      return locks.pending.filter(lock => lock.name === 'lumen_tab_data_v1').length;
    });
    assert.ok(pending >= count);
  }, { timeout: 10_000 });
}

async function homeCard(page, item) {
  await page.bringToFront();
  const card = page.locator('.quick-home > [draggable="true"]').filter({ hasText: item.title });
  await card.hover();
  return card;
}

async function editSite(page, item = site) {
  const card = await homeCard(page, item);
  await card.getByRole('button', { name: '编辑', exact: true }).click();
  return page.getByRole('dialog', { name: '编辑快捷方式' });
}

async function prepareRename(page, item) {
  const editor = await editSite(page, item);
  await editor.getByLabel('名称', { exact: true }).fill('修改后的' + item.title);
  return editor.getByRole('button', { name: '保存' });
}

async function mockGitHubPages(page, projects, onRequest = () => {}) {
  const byUrl = new Map(projects.map(project => [project.url, project]));
  await page.route(`https://${githubPagesHost}/**`, route => {
    const requestUrl = route.request().url();
    const project = byUrl.get(requestUrl);
    if (!project) return route.abort();
    onRequest(requestUrl);
    return route.fulfill({
      contentType: 'text/html',
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
      body: `<!doctype html><link rel="icon" type="image/svg+xml" href="${svgIconUrl(project.color)}">`,
    });
  });
}

async function expectIconPixels(t, page, projects) {
  await t.waitFor(async () => {
    for (const { url, rgb } of projects) {
      const pixel = await page.locator(`.quick-home a[href="${url}"] img`).evaluate(async image => {
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 8;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, 8, 8);
        return [...context.getImageData(4, 4, 1, 1).data];
      });
      assert.deepEqual(pixel, [...rgb, 255]);
    }
  }, { timeout: 10_000 });
}

test('从网址框拖选到弹窗外保留选区，再单击遮罩关闭编辑器', async t => {
  const link = { ...site, url: 'https://kongvalley.github.io/draw-web-online/' };
  const { page } = await openTab(t, [link]);
  const editor = await editSite(page, link);
  const input = editor.getByLabel('网址 URL');
  await input.press('Home');
  const box = await input.boundingBox();
  const y = box.y + box.height / 2;
  const outside = box.x + box.width + 80;
  await page.mouse.move(box.x + 5, y);
  await page.mouse.down();
  await page.mouse.move(outside, y, { steps: 12 });
  await page.mouse.up();

  assert.ok(await editor.isVisible());
  assert.equal(await input.evaluate(el => document.activeElement === el &&
    el.value.slice(el.selectionStart, el.selectionEnd)), link.url);

  await page.mouse.click(outside, y);
  await editor.waitFor({ state: 'detached' });
});

test('两个标签页同时保存不同网站，保留两处修改', async t => {
  const { page, second, waitForLinks } = await openPair(t);
  const saves = [await prepareRename(page, site), await prepareRename(second, other)];
  await Promise.all(saves.map(button => button.dispatchEvent('click')));
  await waitForLinks([{ ...site, title: '修改后的甲站' }, { ...other, title: '修改后的乙站' }]);
});

test('两个标签页分别修改同一网站的名称和网址，合并修改', async t => {
  const { page, second, waitForLinks } = await openPair(t);
  const rename = await prepareRename(page, site);
  const editor = await editSite(second);
  await editor.getByLabel('网址 URL').fill(third.url);
  const saveUrl = editor.getByRole('button', { name: '保存' });
  await Promise.all([rename.dispatchEvent('click'), saveUrl.dispatchEvent('click')]);
  await waitForLinks([{ ...site, title: '修改后的甲站', url: third.url }, other]);
});

test('两个标签页同时删除和保存同一网站，保存不会恢复已删除的网站', async t => {
  const { page, second, waitForLinks } = await openPair(t);
  const save = await prepareRename(page, site);
  const card = await homeCard(second, site);
  const remove = card.getByRole('button', { name: '删除', exact: true });
  await Promise.all([remove.dispatchEvent('click'), save.dispatchEvent('click')]);
  await Promise.all([page, second].map(tab => tab.locator(siteSelector).waitFor({ state: 'detached' })));
  await waitForLinks([other]);
});

test('解散确认期间同步追加网站，确认后全部移回首页', async t => {
  const { page, sync, waitForLinks } = await openTab(t, [folder]);
  const card = await homeCard(page, folder);
  await card.getByRole('button', { name: '解散文件夹并保留网站' }).click();
  const dialog = page.getByRole('dialog', { name: '解散文件夹' });
  await dialog.waitFor();
  const children = [...folder.children, third];
  const added = { ...site, id: 'd', title: '丁站', url: 'https://d.invalid/' };
  await sync([{ ...folder, children }, added]);
  await page.locator('[aria-label="收藏，文件夹，3 个网站"]').waitFor({ state: 'attached' });
  await dialog.getByRole('button', { name: '解散', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  await waitForLinks([...children, added]);
});

test('解散文件夹后关闭失效的重命名窗口并提示', async t => {
  const { page, sync } = await openTab(t, [folder]);
  const card = await homeCard(page, folder);
  await card.getByRole('button', { name: '编辑文件夹' }).click();
  await page.getByLabel('文件夹名称').fill('新名称');
  await sync(folder.children);
  await page.getByText('该文件夹已解散或删除').waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
});

test('移入新文件夹时原网站被其他标签页收纳，取消操作并提示', async t => {
  const { page, sync } = await openTab(t, [site, other]);
  const card = await homeCard(page, site);
  await card.getByRole('button', { name: '移入新文件夹' }).click();
  await page.getByLabel('文件夹名称').fill('新名称');
  await sync([folder]);
  await page.getByText('原网站已移动或删除，无法移入新文件夹').waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
});

test('添加网站时目标文件夹消失，保留输入并要求重新选择位置', async t => {
  const { page, sync, waitForLinks } = await openTab(t, [folder]);
  await page.getByRole('button', { name: '收藏，文件夹，2 个网站' }).click();
  await page.getByRole('button', { name: '添加网站' }).click();
  await page.getByLabel('网址 URL').fill(third.url);
  await sync(folder.children);
  await page.getByRole('alert').waitFor();
  const save = page.getByRole('button', { name: '保存' });
  assert.ok(await save.isDisabled());
  assert.equal(await page.getByLabel('网址 URL').inputValue(), third.url);
  await waitForLinks(folder.children);
  await page.getByLabel('所属文件夹').selectOption('');
  await save.click();
  await page.locator('.quick-home a[href="https://c.invalid/"]').waitFor();
});

test('编辑期间另一标签页删除网站，关闭编辑器并提示', async t => {
  const { page, sync } = await openTab(t, [site, other]);
  const editor = await editSite(page);
  await editor.getByLabel('名称', { exact: true }).fill('修改后的甲站');
  await sync([other]);
  await editor.waitFor({ state: 'detached' });
  await page.getByText('该网站已在其他标签页或设备上删除').waitFor();
  assert.equal(await page.locator(siteSelector).count(), 0);
});

test('编辑期间另一标签页移动网站并更换图标，保存名称时保留最新归属和图标', async t => {
  const { page, sync, waitForLinks } = await openTab(t, [site, other]);
  const editor = await editSite(page);
  await editor.getByLabel('名称', { exact: true }).fill('修改后的甲站');
  const updated = { ...site, emoji: '🍇' };
  await sync([{ ...folder, children: [other, updated] }]);
  await editor.getByLabel('所属文件夹').waitFor();
  assert.equal(await editor.getByLabel('所属文件夹').inputValue(), folder.id);
  await editor.getByRole('button', { name: '保存' }).click();
  await editor.waitFor({ state: 'detached' });
  await waitForLinks([{ ...folder, children: [other, { ...updated, title: '修改后的甲站' }] }]);
  await page.reload();
  await page.getByRole('button', { name: '收藏，文件夹，2 个网站' }).click();
  const saved = page.locator('.folder-grid').locator(siteSelector);
  assert.match(await saved.innerText(), /🍇\s*修改后的甲站/u);
  assert.equal(await page.locator('.quick-home').locator(siteSelector).count(), 0);
});

test('拖动文件夹内的网站时另一标签页解散文件夹，首页仍可编辑该网站', async t => {
  const { page, sync } = await openTab(t, [folder]);
  await page.getByRole('button', { name: '收藏，文件夹，2 个网站' }).click();
  const source = page.locator('.folder-grid > [draggable="true"]').filter({ hasText: site.title });
  // Unmounting the source can leave the page without a corresponding dragend.
  await source.dispatchEvent('dragstart', {
    dataTransfer: await page.evaluateHandle(() => new DataTransfer()),
  });
  await page.locator('.folder-grid[data-dragging] > [data-source]').waitFor();
  await sync(folder.children);
  await page.locator('.folder-grid').waitFor({ state: 'detached' });
  await page.locator('.quick-home:not([data-dragging])').waitFor();
  const editor = await editSite(page);
  assert.equal(await editor.getByLabel('网址 URL').inputValue(), site.url);
});

test('从双网站文件夹拖出后重新成组，预览名称和落点一致', async t => {
  const old = { ...folder, title: '常用网站' };
  const { page, waitForData } = await openTab(t, [old, third]);
  await page.getByRole('button', { name: '常用网站，文件夹，2 个网站' }).click();
  const source = page.locator('.folder-grid > [draggable=true]').filter({ hasText: site.title });
  const target = page.locator('.quick-home > [draggable=true]').last();
  const box = await target.boundingBox();
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  await source.dispatchEvent('dragstart', { dataTransfer });
  await page.locator('.folder-grid[data-dragging]').waitFor();
  await page.locator('dialog[open]').dispatchEvent('dragover', { dataTransfer });
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  const event = { dataTransfer, clientX: Math.round(box.x + box.width / 2) };
  await target.dispatchEvent('dragover', event);
  await target.locator('.quick-merge').waitFor();
  assert.equal(await target.locator('.quick-merge > span').last().innerText(), old.title);
  await target.dispatchEvent('drop', event);
  await waitForData(({ links }) => {
    assert.deepEqual(links[0], other);
    assert.equal(links[1].title, old.title);
    assert.deepEqual(links[1].children, [third, site]);
  });
});

async function waitForGridMotion(grid) {
  // Reordering cancels transitions on the old slots. Wait for any replacement
  // animations as well as the ones that were running at the time of the drop.
  await grid.evaluate(async node => {
    for (;;) {
      const running = node.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running');
      if (!running.length) return;
      await Promise.allSettled(running.map(animation => animation.finished));
    }
  });
}

test('文件夹跨行拖拽保存期间保留预览，排序后不会再次播放入场动画', async t => {
  const children = Array.from({ length: 8 }, (_, i) => ({ ...site, id: 'link' + i, title: '站点' + i }));
  const { page, worker, waitForLinks } = await openTab(t, [{ ...folder, children }]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: '收藏，文件夹，8 个网站' }).click();
  const grid = page.locator('.folder-grid');
  await waitForGridMotion(grid);
  const slots = grid.locator(':scope > div');
  const source = slots.nth(6);
  const target = slots.first();
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  await source.dispatchEvent('dragstart', { dataTransfer });
  await grid.locator('[data-source]').waitFor();
  await target.dispatchEvent('dragover', { dataTransfer });
  const face = source.locator('.quick-face');
  await t.waitFor(async () => assert.ok(await face.evaluate(node => node.style.transform)));
  const preview = await face.evaluate(node => node.style.transform);
  await grid.evaluate(node => {
    node.addEventListener('animationstart', event => {
      if (event.target.parentElement === node) node.dataset.replayed = event.animationName;
    });
  });
  await withBlockedWrites(worker, async () => {
    await target.dispatchEvent('drop', { dataTransfer });
    await waitForPendingWrites(t, worker, 1);
    assert.equal(await face.evaluate(node => node.style.transform), preview);
  });
  const reordered = [...children];
  reordered.unshift(...reordered.splice(6, 1));
  await waitForLinks([{ ...folder, children: reordered }]);
  await target.getByText('站点6').waitFor();
  await waitForGridMotion(grid);
  assert.equal(await grid.getAttribute('data-replayed'), null);
  assert.equal(await target.locator('.quick-face').evaluate(node => node.style.transform), '');
});

async function dropCard(page, source, target, fraction = 0.5) {
  await target.waitFor();
  const box = await target.boundingBox();
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  const event = { dataTransfer, clientX: Math.round(box.x + box.width * fraction) };
  await source.dispatchEvent('dragstart', { dataTransfer });
  await target.dispatchEvent('dragover', event);
  await target.dispatchEvent('drop', event);
}

test('首页排序和合组保存期间阻止第二次拖动，写入后按新顺序恢复拖动', async t => {
  const { page, worker, waitForLinks, waitForData } = await openTab(t, [site, other, third]);
  const cards = page.locator('.quick-home > div[draggable]');
  const enabled = page.locator('.quick-home > div[draggable=true]');
  await enabled.nth(2).waitFor();
  for (const sort of [true, false]) {
    await withBlockedWrites(worker, async () => {
      if (sort) await dropCard(page, cards.nth(2), cards.first(), 0.1);
      else await dropCard(page, cards.first(), cards.nth(1));
      await waitForPendingWrites(t, worker, 1);
      assert.equal(await enabled.count(), 0);
      await dropCard(page, cards.first(), cards.nth(1));
      assert.equal(await page.locator('.quick-home[data-dragging]').count(), 0);
    });
    if (sort) {
      await waitForLinks([third, site, other]);
      await enabled.first().getByText(third.title).waitFor();
    }
  }
  await waitForData(({ links }) => {
    assert.deepEqual(links[0].children, [site, third]);
    assert.deepEqual(links[1], other);
  });
  await enabled.nth(1).waitFor();
});

test('文件夹内拖动时目标被移走，提示并保留仍有效的弹窗', async t => {
  const fourth = { ...site, id: 'd', title: '丁站' };
  const children = [site, other, third, fourth];
  const { page, worker, sync, waitForLinks } = await openTab(t, [{ ...folder, children }]);
  await page.getByRole('button', { name: '收藏，文件夹，4 个网站' }).click();
  const grid = page.locator('.folder-grid');
  const cards = grid.locator(':scope > div[draggable]');
  const latest = [{ ...folder, children: [site, third, fourth] }, other];
  await withBlockedWrites(worker, async () => {
    await dropCard(page, cards.first(), cards.nth(1));
    await waitForPendingWrites(t, worker, 1);
    await sync(latest);
  });
  await page.locator('dialog[open]').getByText('快捷方式位置已变化，请重试').waitFor();
  await waitForLinks(latest);
  await grid.locator('[draggable=true]').nth(2).waitFor();
  await dropCard(page, cards.first(), cards.nth(1));
  await waitForLinks([{ ...folder, children: [third, site, fourth] }, other]);
});

test('首页拖动时目标已消失，提示后仍能继续拖动', async t => {
  const { page, worker, sync, waitForLinks } = await openTab(t, [site, other, third]);
  const cards = page.locator('.quick-home > div[draggable]');
  await page.locator(siteSelector).waitFor();
  await withBlockedWrites(worker, async () => {
    await dropCard(page, cards.first(), cards.nth(1));
    await waitForPendingWrites(t, worker, 1);
    await sync([site, third]);
  });
  await page.getByText('快捷方式位置已变化，请重试').waitFor();
  await waitForLinks([site, third]);
  await dropCard(page, cards.nth(1), cards.first(), 0.1);
  await waitForLinks([third, site]);
});

test('拖动提交后原文件夹已解散，在首页提示并保留最新顺序', async t => {
  const { page, worker, sync, waitForLinks } = await openTab(t, [folder]);
  await page.getByRole('button', { name: '收藏，文件夹，2 个网站' }).click();
  const cards = page.locator('.folder-grid > div[draggable]');
  await withBlockedWrites(worker, async () => {
    await dropCard(page, cards.first(), cards.nth(1));
    await waitForPendingWrites(t, worker, 1);
    await sync(folder.children);
  });
  await page.getByText('快捷方式位置已变化，请重试').waitFor();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  await waitForLinks(folder.children);
});

test('正常动画下打开文件夹后立即关闭，仍能重新打开', async t => {
  const { page } = await openTab(t, [folder]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const button = page.getByRole('button', { name: '收藏，文件夹，2 个网站' });
  await button.click();
  await page.locator('.folder-grid').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.folder-grid').waitFor({ state: 'detached' });
  await button.click();
  await page.locator('.folder-grid').locator(siteSelector).waitFor();
});

test('同一 GitHub Pages 主机的不同项目分别获取内联 SVG favicon 并离线复用', async t => {
  const links = githubProjects.map(({ id, title, url }) => ({ id, title, url }));
  const { page } = await openTab(
    t,
    links,
    {},
    {
      localWallpaperDataUrl: null,
      faviconCache: {
        [githubPagesHost]: { dataUrl: svgIconUrl('#00ff00'), source: 'chrome', updatedAt: Date.now() },
      },
    },
    page => mockGitHubPages(page, githubProjects),
  );

  await expectIconPixels(t, page, githubProjects);

  await page.unrouteAll();
  await page.reload();
  await expectIconPixels(t, page, githubProjects);
});

test('GitHub Pages 项目图标缓存 11 分钟后刷新并在 10 分钟内复用', async t => {
  const [project] = githubProjects;
  const oldIcon = svgIconUrl('#0000ff');
  const staleAt = Date.now() - 11 * 60_000;
  const requests = [];
  const { page, worker } = await openTab(
    t,
    [{ id: project.id, title: project.title, url: project.url }],
    {},
    {
      localWallpaperDataUrl: null,
      faviconCache: {
        [project.url]: { dataUrl: oldIcon, source: 'page', updatedAt: staleAt },
      },
    },
    page => mockGitHubPages(page, githubProjects, url => requests.push(url)),
  );

  await expectIconPixels(t, page, [project]);
  assert.deepEqual(requests, [project.url]);
  const src = await page.locator(`.quick-home a[href="${project.url}"] img`).getAttribute('src');
  const cached = await worker.evaluate(async key => {
    const { lumen_tab_local_v1 } = await chrome.storage.local.get('lumen_tab_local_v1');
    return lumen_tab_local_v1.faviconCache[key];
  }, project.url);
  assert.equal(cached.source, 'page');
  assert.ok(cached.updatedAt > staleAt);
  assert.equal(cached.dataUrl, src);
  assert.notEqual(cached.dataUrl, oldIcon);

  await page.reload({ waitUntil: 'networkidle' });
  await expectIconPixels(t, page, [project]);
  assert.deepEqual(requests, [project.url]);
});

for (const viaEditor of [false, true]) {
  const action = viaEditor ? '编辑所属文件夹' : '点击移回首页';
  test(action + '移出网站后收起仍有两个网站的文件夹', async t => {
    const { page, waitForLinks } = await openTab(t, [{ ...folder, children: [site, other, third] }]);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('button', { name: '收藏，文件夹，3 个网站' }).click();
    const card = page.locator('.folder-grid > [draggable="true"]').filter({ hasText: site.title });
    if (viaEditor) {
      // Hover the final slot, not the moving card passing under the pointer.
      await page.locator('dialog[open]').evaluate(dialog => Promise.all(
        dialog.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => {})),
      ));
      await card.hover();
      await card.getByRole('button', { name: '编辑', exact: true }).click();
      await page.getByLabel('所属文件夹').selectOption('');
      await page.getByRole('button', { name: '保存', exact: true }).click();
    } else {
      // Playwright's click waits for the opening animation to settle.
      await card.getByRole('button', { name: '移回首页' }).dispatchEvent('click');
    }
    await page.locator('dialog[open]').first().waitFor({ state: 'detached' });
    await page.getByRole('button', { name: '收藏，文件夹，2 个网站' }).waitFor();
    await page.locator('.quick-home').locator(siteSelector).waitFor();
    await waitForLinks([{ ...folder, children: [other, third] }, site]);
  });
}

test('首页首行排满后，添加卡片换行并与第一列对齐', async t => {
  const links = Array.from({ length: 5 }, (_, i) => ({ ...site, id: 'link' + i }));
  const { page } = await openTab(t, links);
  const cards = page.locator('.quick-home > div[draggable]');
  await cards.nth(4).getByText(site.title).waitFor();
  const first = await cards.first().boundingBox();
  const last = await cards.last().boundingBox();
  const add = await page.locator('.quick-home > button').boundingBox();
  assert.equal(last.y, first.y);
  assert.ok(add.y > first.y);
  assert.equal(add.x, first.x);
});

test('紧凑布局放大到 140% 时操作按钮和文件夹图标有足够空间', async t => {
  const links = [folder, ...Array.from({ length: 5 }, (_, i) => ({ ...site, id: 'link' + i }))];
  const { page } = await openTab(t, links, {
    font: { scale: 140 },
    layout: { showWeather: false, compactLinks: true },
  });
  await page.setViewportSize({ width: 640, height: 750 });
  const cards = page.locator('.quick-home > [draggable="true"]');
  await cards.nth(1).hover();
  const buttons = cards.nth(1).getByRole('button');
  const left = await buttons.first().boundingBox();
  const right = await buttons.last().boundingBox();
  const prev = await cards.first().boundingBox();
  const next = await cards.nth(2).boundingBox();
  assert.ok(left.x >= prev.x + prev.width && right.x + right.width <= next.x);
  const icons = cards.first().locator('[aria-hidden="true"] > span');
  assert.equal(await icons.count(), 2);
  assert.ok(await icons.evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth)));
});

async function openNotes(page) {
  await page.getByTitle('待办与便签 (T)', { exact: true }).click();
  await page.getByRole('button', { name: /^便签/ }).click();
  return page.getByPlaceholder('写下你的想法...');
}

async function failNextReads(worker, count = 1) {
  await worker.evaluate(remaining => {
    const original = chrome.storage.sync.get;
    chrome.storage.sync.get = async () => {
      if (--remaining === 0) chrome.storage.sync.get = original;
      throw new Error('Simulated storage read failure');
    };
  }, count);
}

async function openBackup(page) {
  await page.getByTitle('设置 (,)', { exact: true }).click();
  await page.getByRole('button', { name: '数据与备份', exact: true }).click();
}

async function importBackup(page, data) {
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'backup.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'lumen-tab', data })),
  });
}

test('便签快速输入时显示保存中，立即关页后后台仍保存最终内容', async t => {
  const note = { id: 'note', title: '随手记', content: '', updatedAt: Date.now() };
  const { page, worker, waitForData } = await openTab(t, [], { notes: [note] });
  const content = await openNotes(page);
  const finalText = '快速输入后的最终内容';
  await withBlockedWrites(worker, async () => {
    await content.pressSequentially(finalText);
    await page.locator('.todo-drawer').getByText('保存中').waitFor();
    await page.close();
    const stored = await worker.evaluate(() => chrome.storage.sync.get('lumen_tab_data_v1'));
    assert.equal(stored.lumen_tab_data_v1.notes[0].content, note.content);
  });
  await waitForData(({ notes }) => {
    assert.equal(notes.length, 1);
    assert.equal(notes[0].id, note.id);
    assert.equal(notes[0].content, finalText);
  });
});

test('新建便签后连续输入标题和正文，关页后两者都能保存', async t => {
  const { page, worker, waitForData } = await openTab(t, [], { notes: [] });
  const content = await openNotes(page);
  await withBlockedWrites(worker, async () => {
    await page.getByRole('button', { name: '新建', exact: true }).click();
    await page.getByPlaceholder('便签标题...').fill('新便签');
    await content.pressSequentially('0123456789abcdef');
    await page.close();
  });
  await waitForData(({ notes }) => {
    assert.equal(notes.length, 1);
    assert.equal(notes[0].title, '新便签');
    assert.equal(notes[0].content, '0123456789abcdef');
  });
});

test('后台存储失败后保留便签草稿，重试成功才显示已保存', async t => {
  const note = { id: 'note', title: '随手记', content: '', updatedAt: Date.now() };
  const { page, worker, waitForData } = await openTab(t, [], { notes: [note] });
  const content = await openNotes(page);
  await failNextReads(worker);
  await content.fill('保留输入');
  const retry = page.getByRole('button', { name: '保存失败，点击重试' });
  await retry.waitFor();
  assert.equal(await content.inputValue(), '保留输入');
  await waitForData(({ notes }) => assert.deepEqual(notes, [note]));
  await retry.click();
  await page.getByText(/已保存 ·/).waitFor();
  await waitForData(({ notes }) => assert.equal(notes[0].content, '保留输入'));
});

test('新建失败后继续编辑，重试保存成功后清理对应的恢复草稿', async t => {
  const { page, worker, waitForData } = await openTab(t, [], { notes: [] });
  const content = await openNotes(page);
  await failNextReads(worker);
  await page.getByRole('button', { name: '新建', exact: true }).click();
  const retry = page.getByText('保存失败，点击重试');
  await retry.waitFor();
  await content.fill('新建失败后的正文');
  await retry.click();
  await page.getByText(/已保存 ·/).waitFor();
  await waitForData(({ notes }) => assert.deepEqual(notes.map(note => note.content), ['新建失败后的正文']));
  assert.deepEqual(await worker.evaluate(() => chrome.storage.local.get('lumen_tab_note_drafts_v1')), {});
});

test('一批连续输入保存失败后可以直接重试，保留整批内容', async t => {
  const note = { id: 'note', title: '原标题', content: '原文', updatedAt: 1 };
  const { page, worker, waitForData } = await openTab(t, [], { notes: [note] });
  const content = await openNotes(page);
  await failNextReads(worker);
  await withBlockedWrites(worker, async () => {
    await content.press('End');
    await content.pressSequentially('继续输入');
    await waitForPendingWrites(t, worker, 1);
  });
  await page.getByText('保存失败，点击重试').click();
  await page.getByText(/已保存 ·/).waitFor();
  await waitForData(({ notes }) => assert.equal(notes[0].content, '原文继续输入'));
});

test('两个标签页同时修改便签的不同字段，分别保存并合并内容', async t => {
  const note = { id: 'note', title: '原标题', content: '原文', updatedAt: 1 };
  const { page, second, worker, waitForData } = await openPair(t, [], { notes: [note] });
  const content = await openNotes(page);
  await openNotes(second);
  await withBlockedWrites(worker, async () => {
    await content.fill('第一页面正文');
    await waitForPendingWrites(t, worker, 1);
    await second.getByPlaceholder('便签标题...').fill('第二页面标题');
    await waitForPendingWrites(t, worker, 2);
  });
  await waitForData(({ notes }) => {
    assert.equal(notes[0].title, '第二页面标题');
    assert.equal(notes[0].content, '第一页面正文');
  });
  await page.getByText(/已保存 ·/).waitFor();
  await second.getByText(/已保存 ·/).waitFor();
});

test('失败草稿重试时同一字段已被修改，确认覆盖后只提交本地修改的字段', async t => {
  const note = { id: 'note', title: '原标题', content: '原文', updatedAt: 1 };
  const { page, second, worker, waitForData } = await openPair(t, [], { notes: [note] });
  const content = await openNotes(page);
  const remote = await openNotes(second);
  await failNextReads(worker);
  await content.fill('本页草稿');
  const retry = page.getByText('保存失败，点击重试');
  await retry.waitFor();
  await remote.fill('另一页正文');
  await second.getByPlaceholder('便签标题...').fill('另一页标题');
  await second.getByText(/已保存 ·/).waitFor();
  await page.bringToFront();
  await retry.click();
  await page.getByText('存在冲突').waitFor();
  await waitForData(({ notes }) => assert.equal(notes[0].content, '另一页正文'));
  assert.equal(await content.inputValue(), '本页草稿');
  await content.fill('继续修改本页草稿');
  await page.getByRole('button', { name: '覆盖冲突内容' }).click();
  await page.getByText(/已保存 ·/).waitFor();
  await waitForData(({ notes }) => {
    assert.equal(notes[0].content, '继续修改本页草稿');
    assert.equal(notes[0].title, '另一页标题');
  });
});

test('两页同时编辑同一便签正文，后提交的草稿可另存', async t => {
  const note = { id: 'note', title: '原标题', content: '原文', updatedAt: 1 };
  const { page, second, worker, waitForData } = await openPair(t, [], { notes: [note] });
  const first = await openNotes(page);
  const last = await openNotes(second);
  await withBlockedWrites(worker, async () => {
    await first.fill('先提交的正文');
    await waitForPendingWrites(t, worker, 1);
    await last.press('End');
    await last.pressSequentially('第二页');
    await waitForPendingWrites(t, worker, 2);
  });
  await second.getByText('存在冲突').waitFor();
  await waitForData(({ notes }) => assert.equal(notes[0].content, '先提交的正文'));
  assert.equal(await last.inputValue(), '原文第二页');
  await second.getByRole('button', { name: '另存为新便签' }).click();
  await waitForData(({ notes }) => assert.deepEqual(notes.map(note => note.content), ['原文第二页', '先提交的正文']));
});

test('冲突写入排队后关闭标签页，重新打开可预览、重试另存，原文保持独立', async t => {
  const note = { id: 'note', title: '备忘', content: '原文', updatedAt: 1 };
  const { page, second, worker, waitForData } = await openPair(t, [], { notes: [note] });
  const first = await openNotes(page);
  const other = await openNotes(second);
  await withBlockedWrites(worker, async () => {
    await first.fill('先保存的内容');
    await waitForPendingWrites(t, worker, 1);
    await other.fill('关页前的草稿');
    await second.getByPlaceholder('便签标题...').fill('草稿标题');
    await waitForPendingWrites(t, worker, 2);
    await second.close();
  });
  await waitForData(({ notes }) => assert.equal(notes[0].content, '先保存的内容'));
  await page.reload();
  const content = await openNotes(page);
  const recovered = page.getByRole('region', { name: '待恢复的便签草稿' });
  await recovered.getByText('草稿标题').click();
  await recovered.getByText('关页前的草稿').waitFor();
  assert.equal(await content.inputValue(), '先保存的内容');
  const save = recovered.getByText('另存为新便签');
  await failNextReads(worker);
  await save.click();
  await page.getByText(/草稿仍保留/).waitFor();
  await save.click();
  await recovered.waitFor({ state: 'detached' });
  await waitForData(({ notes }) => {
    assert.equal(notes.length, 2);
    assert.equal(notes[0].title, '草稿标题');
    assert.equal(notes[0].content, '关页前的草稿');
    assert.equal(notes[1].content, '先保存的内容');
  });
  await page.reload();
  await openNotes(page);
  assert.equal(await recovered.count(), 0);
  assert.deepEqual(await worker.evaluate(() => chrome.storage.local.get('lumen_tab_note_drafts_v1')), {});
});

test('继续编辑冲突草稿后立即关页，重新打开可放弃最后的草稿', async t => {
  const note = { id: 'note', title: '备忘', content: '原文', updatedAt: 1 };
  const { page, second, worker, waitForData } = await openPair(t, [], { notes: [note] });
  const first = await openNotes(page);
  const other = await openNotes(second);
  await withBlockedWrites(worker, async () => {
    await first.fill('保存的内容');
    await waitForPendingWrites(t, worker, 1);
    await other.fill('冲突内容');
    await waitForPendingWrites(t, worker, 2);
  });
  await second.getByText('存在冲突').waitFor();
  await withBlockedWrites(worker, async () => {
    await other.fill('继续编辑的草稿');
    await second.close();
  });
  await page.reload();
  await openNotes(page);
  const recovered = page.getByRole('region', { name: '待恢复的便签草稿' });
  await recovered.getByText('备忘').click();
  await recovered.getByText('继续编辑的草稿').waitFor();
  await recovered.getByText('放弃草稿').click();
  await recovered.waitFor({ state: 'detached' });
  await waitForData(({ notes }) => assert.deepEqual(notes.map(item => item.content), ['保存的内容']));
});

for (const field of ['标题', '正文']) {
  test('删除排队时另一页修改了便签' + field + '，显示最新内容并要求重新确认', async t => {
    const note = { id: 'note', title: '备忘', content: '原文', updatedAt: 1 };
    const { page, second, worker, waitForData } = await openPair(t, [], { notes: [note] });
    const first = await openNotes(page);
    const other = await openNotes(second);
    const remove = second.getByTitle('删除便签');
    await withBlockedWrites(worker, async () => {
      const input = field === '标题' ? page.getByPlaceholder('便签标题...') : first;
      await input.fill('更新后的' + field);
      await waitForPendingWrites(t, worker, 1);
      await remove.click();
      await waitForPendingWrites(t, worker, 2);
    });
    await second.getByText('便签已在其他页面修改，请确认最新内容后再删除').waitFor();
    const latest = field === '标题' ? second.getByPlaceholder('便签标题...') : other;
    await t.waitFor(async () => assert.equal(await latest.inputValue(), '更新后的' + field));
    await waitForData(({ notes }) => assert.equal(notes.length, 1));
    await remove.click();
    await waitForData(({ notes }) => assert.deepEqual(notes, []));
  });
}

for (const afterDelete of [false, true]) {
  test((afterDelete ? '删除后' : '初次加载后') + '另一页新建便签时保持当前编辑对象和焦点', async t => {
    const note = { id: 'note', title: '保留', content: '原文', updatedAt: 1 };
    const notes = afterDelete ? [{ ...note, id: 'remove', title: '临时' }, note] : [note];
    const { page, second, waitForData } = await openPair(t, [], { notes });
    const content = await openNotes(page);
    await openNotes(second);
    await page.bringToFront();
    if (afterDelete) {
      await page.getByTitle('删除便签').click();
      await page.getByRole('button', { name: '临时' }).waitFor({ state: 'detached' });
    }
    await content.fill('输入中');
    await page.getByText(/已保存 ·/).waitFor();
    await second.getByRole('button', { name: '新建', exact: true }).dispatchEvent('click');
    await page.getByRole('button', { name: '未命名便签' }).waitFor();
    assert.equal(await content.inputValue(), '输入中');
    assert.ok(await content.evaluate(node => document.activeElement === node));
    await page.keyboard.insertText('继续');
    await waitForData(({ notes }) => {
      assert.equal(notes[0].content, '');
      assert.equal(notes[1].id, note.id);
      assert.equal(notes[1].content, '输入中继续');
    });
  });
}

test('另一页导入同 ID 便签后，失败草稿只能另存，原文和新文保持独立', async t => {
  const note = { id: 'note', title: '原标题', content: '正文', updatedAt: 1 };
  const imported = { ...note, title: '备份标题', content: '备份正文' };
  const { page, second, worker, waitForData } = await openPair(t, [], { notes: [note] });
  const content = await openNotes(page);
  await failNextReads(worker);
  await content.fill('保留的草稿');
  await page.getByText('保存失败，点击重试').waitFor();
  await openBackup(second);
  await importBackup(second, { links: [], notes: [imported] });
  await second.getByText('配置导入成功').waitFor();
  await page.bringToFront();
  await page.getByText('存在冲突').waitFor();
  assert.equal(await page.getByText('保存失败，点击重试').count(), 0);
  assert.equal(await page.getByText('覆盖冲突内容').count(), 0);
  assert.equal(await page.getByPlaceholder('便签标题...').inputValue(), note.title);
  assert.equal(await content.inputValue(), '保留的草稿');
  await content.fill('继续编辑草稿');
  await page.getByRole('button', { name: '另存为新便签' }).click();
  await waitForData(({ notes }) => {
    assert.equal(notes.length, 2);
    assert.notEqual(notes[0].id, note.id);
    assert.equal(notes[0].content, '继续编辑草稿');
    assert.deepEqual(notes[1], imported);
  });
});

test('删除失败后仍能找回并重试之前未保存的便签正文', async t => {
  const note = { id: 'note', title: '原标题', content: '原文', updatedAt: 1 };
  const { page, worker, waitForData } = await openTab(t, [], { notes: [note] });
  const content = await openNotes(page);
  await failNextReads(worker);
  await content.fill('未保存的正文');
  const retry = page.getByText('保存失败，点击重试');
  await retry.waitFor();
  await failNextReads(worker);
  await withBlockedWrites(worker, async () => {
    await page.getByTitle('删除便签').click();
    await waitForPendingWrites(t, worker, 1);
  });
  await waitForData(data => assert.deepEqual(data.notes, [note]));
  await page.getByTitle('删除便签').waitFor();
  assert.equal(await content.inputValue(), '未保存的正文');
  await retry.click();
  await waitForData(data => assert.equal(data.notes[0].content, '未保存的正文'));
});

test('标题写入失败后正文保存成功，保留标题并只重试失败字段', async t => {
  const note = { id: 'note', title: '原标题', content: '', updatedAt: Date.now() };
  const { page, worker, waitForData } = await openTab(t, [], { notes: [note] });
  const content = await openNotes(page);
  const title = page.getByPlaceholder('便签标题...');
  // Delay the first commit after its read so the body queues as a separate write.
  await worker.evaluate(() => {
    const syncSet = chrome.storage.sync.set;
    const localSet = chrome.storage.local.set;
    chrome.storage.sync.set = async () => {
      chrome.storage.sync.set = syncSet;
      await new Promise(resolve => { self.rejectTitle = resolve; });
      throw new Error('Sync unavailable');
    };
    chrome.storage.local.set = async () => {
      chrome.storage.local.set = localSet;
      throw new Error('Local unavailable');
    };
  });
  await title.fill('新标题');
  await t.waitFor(async () => assert.ok(await worker.evaluate(() => !!self.rejectTitle)));
  await content.fill('正文已写入');
  await waitForPendingWrites(t, worker, 1);
  await worker.evaluate(() => self.rejectTitle());
  await waitForData(({ notes }) => {
    assert.equal(notes[0].title, note.title);
    assert.equal(notes[0].content, '正文已写入');
  });
  const retry = page.getByRole('button', { name: '保存失败，点击重试' });
  await retry.waitFor();
  assert.equal(await title.inputValue(), '新标题');
  await worker.evaluate(async () => {
    const { lumen_tab_data_v1: data } = await chrome.storage.sync.get('lumen_tab_data_v1');
    data.notes[0].content = '其他页面修改的正文';
    await chrome.storage.sync.set({ lumen_tab_data_v1: data });
  });
  await t.waitFor(async () => assert.equal(await content.inputValue(), '其他页面修改的正文'));
  await retry.click();
  await page.getByText(/已保存 ·/).waitFor();
  await waitForData(({ notes }) => {
    assert.equal(notes[0].title, '新标题');
    assert.equal(notes[0].content, '其他页面修改的正文');
  });
});

for (const action of ['另存为新便签', '放弃本地修改']) {
  test('另一标签页已删除便签，保留草稿并支持' + action, async t => {
    const note = { id: 'note', title: '随手记', content: '', updatedAt: Date.now() };
    const { page, second, worker, waitForData } = await openPair(t, [], { notes: [note] });
    const content = await openNotes(page);
    await openNotes(second);
    await withBlockedWrites(worker, async () => {
      await second.getByTitle('删除便签').click();
      await waitForPendingWrites(t, worker, 1);
      await page.bringToFront();
      await content.fill('未提交的正文');
      await waitForPendingWrites(t, worker, 2);
    });
    await page.getByText('存在冲突').waitFor();
    assert.equal(await content.inputValue(), '未提交的正文');
    assert.equal(await page.getByText('保存失败，点击重试').count(), 0);
    // Intercept clipboard writes so this test leaves the system clipboard alone.
    await page.evaluate(() => {
      navigator.clipboard.writeText = async value => { window.copiedNote = value; };
    });
    await page.getByRole('button', { name: '复制当前内容' }).click();
    await page.getByText('已复制到剪贴板').waitFor();
    assert.equal(await page.evaluate(() => window.copiedNote), '随手记\n\n未提交的正文');
    await page.getByRole('button', { name: action }).click();
    if (action === '放弃本地修改') {
      await page.getByText('还没有便签').waitFor();
      await waitForData(({ notes }) => assert.deepEqual(notes, []));
    } else {
      await page.getByText(/已保存 ·/).waitFor();
      await waitForData(({ notes }) => {
        assert.equal(notes.length, 1);
        assert.notEqual(notes[0].id, note.id);
        assert.equal(notes[0].title, note.title);
        assert.equal(notes[0].content, '未提交的正文');
      });
    }
  });
}

test('恢复默认配置阻塞时不提前提示成功，关页后仍重置用户名和本地壁纸', async t => {
  const userName = '自定义用户';
  const localWallpaperDataUrl = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const { page, worker, waitForData } = await openTab(t, [site], {
    userName, wallpaper: { type: 'local' },
  }, { localWallpaperDataUrl });
  await page.getByText(userName).waitFor();
  await page.locator(`img[src="${localWallpaperDataUrl}"]`).waitFor({ state: 'attached' });
  await page.getByTitle('设置 (,)', { exact: true }).click();
  await page.getByRole('button', { name: '数据与备份' }).click();
  await page.getByRole('button', { name: '恢复默认配置' }).click();
  await withBlockedWrites(worker, async () => {
    await page.getByRole('button', { name: '确认重置' }).click();
    await t.waitFor(async () => {
      const queued = await worker.evaluate(async () => {
        const { pending } = await navigator.locks.query();
        return pending.some(lock => lock.name === 'lumen_tab_data_v1');
      });
      assert.ok(queued);
    }, { timeout: 10_000 });
    assert.equal(await page.getByText('已恢复默认配置').count(), 0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('t');
    await page.mouse.click(2, 2);
    assert.ok(await page.getByRole('button', { name: '关闭设置' }).isDisabled());
    assert.ok(await page.getByRole('button', { name: '组件与偏好' }).isDisabled());
    assert.equal(await page.locator('.todo-drawer').count(), 0);
    assert.ok(await page.locator('main').evaluate(node => node.inert));
    await page.close();
    const stored = await worker.evaluate(() => chrome.storage.sync.get('lumen_tab_data_v1'));
    assert.equal(stored.lumen_tab_data_v1.userName, userName);
    const assets = await worker.evaluate(() => chrome.storage.local.get('lumen_tab_local_v1'));
    assert.equal(assets.lumen_tab_local_v1.localWallpaperDataUrl, localWallpaperDataUrl);
  });
  await waitForData(async data => {
    assert.equal(data.userName, '');
    assert.equal(data.wallpaper.type, 'gradient');
    const assets = await worker.evaluate(() => chrome.storage.local.get('lumen_tab_local_v1'));
    assert.equal(assets.lumen_tab_local_v1.localWallpaperDataUrl, null);
  });
});

test('拒绝内容损坏的备份，原有网站和待办不会被覆盖', async t => {
  const { page, worker, waitForLinks } = await openTab(t, [folder], { todos: [] });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openBackup(page);
  for (const data of [
    { theme: 42 },
    { theme: 'unknown' },
    { layout: { linkColumns: 'broken' } },
    { font: { scale: { value: 'bad' } } },
    { font: { greetingSize: '12' } },
    { wallpaper: { pattern: 'missing' } },
    { pomodoro: { focusMinutes: 0 } },
    { activeEngineId: 'missing' },
    { links: [{ ...folder, children: [{ ...site, children: [third] }, other] }] },
    { links: [], todos: [null] },
    { links: [{ ...folder, children: [site, null] }] },
    { links: [], notes: [{ id: 'bad', title: '空正文', content: null }] },
    { links: [], userName: 123 },
    { links: [], searchEngines: [{}] },
    { links: [], weatherLocation: { latitude: '未知' } },
    { links: [], wallpaper: { type: 'online', onlineIndex: 1.5 } },
    {},
  ]) {
    await importBackup(page, data);
    await page.waitForFunction(() => document.querySelector('input[accept*="json"]')?.value === ''
      || !document.querySelector('.settings-panel'));
    assert.deepEqual(errors, []);
    assert.equal(await page.getByText(/导入失败/).count(), 1);
    await waitForLinks([folder]);
  }
  const stored = await worker.evaluate(() => chrome.storage.sync.get('lumen_tab_data_v1'));
  assert.deepEqual(stored.lumen_tab_data_v1.todos, []);
  await page.reload();
  await page.getByRole('button', { name: '收藏，文件夹，2 个网站' }).waitFor();
});

test('兼容旧版未包装备份、预设字号和缺少可选行政区的地点', async t => {
  const { page, waitForData } = await openTab(t, [site]);
  await openBackup(page);
  const weatherLocation = { name: '东京', latitude: 35.68, longitude: 139.69 };
  const data = { version: 1, links: [other], layout: { showWeather: false }, font: { scale: 'lg' }, weatherLocation };
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'legacy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.getByText('配置导入成功').waitFor();
  await waitForData(stored => {
    assert.deepEqual(stored.links, [other]);
    assert.equal(stored.font.scale, 106);
    assert.equal(stored.layout.linkColumns, null);
    assert.deepEqual(stored.weatherLocation, weatherLocation);
  });
});

test('更改卡片列数后缺少时间戳的旧待办和便签仍可读写', async t => {
  const legacyNote = { id: 'legacy', title: '旧便签', content: '重要内容' };
  const legacyTodo = { id: 'todo', text: '旧待办', completed: false };
  const { page, waitForData } = await openTab(t, [site], {
    notes: [{ ...legacyNote, id: 'first', title: '普通便签', updatedAt: 10 }, legacyNote],
    todos: [{ ...legacyTodo, id: 'first', text: '普通待办', createdAt: 10 }, legacyTodo],
  });
  await page.getByTitle('设置 (,)', { exact: true }).click();
  await page.getByRole('button', { name: '组件与偏好', exact: true }).click();
  await page.locator('#link-columns-select').selectOption('4');
  await waitForData(data => {
    assert.equal(data.layout.linkColumns, 4);
    assert.equal(data.notes[1].content, legacyNote.content);
    assert.equal(data.todos[1].text, legacyTodo.text);
  });
  await page.reload();
  const content = await openNotes(page);
  await page.getByRole('button', { name: legacyNote.title }).click();
  assert.equal(await content.inputValue(), legacyNote.content);
  await content.fill('修改后内容');
  await waitForData(data => {
    assert.equal(data.notes[1].content, '修改后内容');
    assert.equal(data.todos[1].text, legacyTodo.text);
  });
});

test('导入失败后解除编辑限制，重试成功后按新配置继续编辑', async t => {
  const { page, worker, waitForData } = await openTab(t, [site]);
  await openBackup(page);
  const backup = { userName: '备份用户名', links: [site] };
  await failNextReads(worker);
  await withBlockedWrites(worker, async () => {
    await importBackup(page, backup);
    await waitForPendingWrites(t, worker, 1);
    await page.keyboard.press(',');
    assert.ok(await page.getByRole('button', { name: '关闭设置' }).isDisabled());
    assert.ok(await page.getByRole('button', { name: '组件与偏好' }).isDisabled());
  });
  await page.getByText('保存失败，请重试').waitFor();
  assert.ok(await page.getByRole('button', { name: '导入配置 JSON' }).isEnabled());
  await importBackup(page, backup);
  await page.getByText('配置导入成功').waitFor();
  await page.getByRole('button', { name: '组件与偏好' }).click();
  const name = page.getByPlaceholder('例如：Alex');
  assert.equal(await name.inputValue(), backup.userName);
  await name.fill('导入后修改');
  await waitForData(data => assert.equal(data.userName, '导入后修改'));
});

for (const action of ['移回首页', '解散']) {
  test(action + '保存中禁止重复提交，失败后可在原弹窗重试', async t => {
    const { page, worker, waitForLinks } = await openTab(t, [folder]);
    const card = await homeCard(page, folder);
    const dissolve = action === '解散';
    await card.getByRole('button', { name: dissolve ? '解散文件夹并保留网站' : '收藏，文件夹，2 个网站' }).click();
    const dialog = page.getByRole('dialog');
    const submit = dialog.getByRole('button', { name: action, exact: true }).first();
    await failNextReads(worker);
    await withBlockedWrites(worker, async () => {
      await submit.dispatchEvent('click');
      await waitForPendingWrites(t, worker, 1);
      assert.ok(await submit.isDisabled());
      await page.keyboard.press('Escape');
      assert.ok(await dialog.isVisible());
    });
    await dialog.getByRole('alert').waitFor();
    await waitForLinks([folder]);
    await submit.dispatchEvent('click');
    await dialog.waitFor({ state: 'detached' });
    await waitForLinks(dissolve ? folder.children : [site, other]);
    assert.equal(await page.getByText('该文件夹已解散或删除').count(), 0);
  });
}

test('文件夹内删除失败后保留弹窗，可原地重试并自动解散', async t => {
  const { page, worker, waitForLinks } = await openTab(t, [folder]);
  await page.getByRole('button', { name: '收藏，文件夹，2 个网站' }).click();
  const card = page.locator('.folder-grid > [draggable="true"]').filter({ hasText: site.title });
  await card.hover();
  const remove = card.getByRole('button', { name: '删除', exact: true });
  await failNextReads(worker);
  await remove.click();
  await page.getByText('保存失败，请重试').waitFor();
  await page.getByRole('dialog').getByRole('alert').waitFor();
  await waitForLinks([folder]);
  assert.ok(await card.isVisible());
  await remove.click();
  await page.locator('.folder-grid').waitFor({ state: 'detached' });
  await waitForLinks([other]);
});

test('删除操作等待期间文件夹已主动解散，保留两个网站并提示位置变化', async t => {
  const { page, worker, sync, waitForLinks } = await openTab(t, [folder]);
  await page.getByRole('button', { name: '收藏，文件夹，2 个网站' }).click();
  const card = page.locator('.folder-grid > [draggable="true"]').filter({ hasText: site.title });
  await withBlockedWrites(worker, async () => {
    await card.getByRole('button', { name: '删除', exact: true }).dispatchEvent('click');
    await sync(folder.children);
  });
  await page.getByText('该网站已移动，请在新位置确认删除').waitFor();
  await waitForLinks(folder.children);
});

test('两个标签页分别删除双网站文件夹中的甲站和乙站，自动解散后两站都删除', async t => {
  const { page, second, worker, waitForLinks } = await openPair(t, [folder, third]);
  async function prepareDelete(tab, item) {
    await tab.bringToFront();
    await tab.getByRole('button', { name: '收藏，文件夹，2 个网站' }).click();
    const card = tab.locator('.folder-grid > [draggable="true"]').filter({ hasText: item.title });
    await card.hover();
    return card.getByRole('button', { name: '删除', exact: true });
  }
  const deletes = [await prepareDelete(page, site), await prepareDelete(second, other)];
  // Both handlers must see the original folder before either deletion commits.
  await withBlockedWrites(worker, async () => {
    await Promise.all(deletes.map(button => button.dispatchEvent('click')));
  });
  await waitForLinks([third]);
  for (const tab of [page, second]) {
    await tab.locator('.folder-grid').waitFor({ state: 'detached' });
    await tab.locator(`a[href="${site.url}"], a[href="${other.url}"]`).waitFor({ state: 'detached' });
  }
});

test('快捷方式保存中不能编辑、取消或按 Escape 关闭，解锁并保存后关闭', async t => {
  const { page, worker, waitForLinks } = await openTab(t, [third, folder]);
  const editor = await editSite(page, third);
  const title = '修改后的丙站';
  const name = editor.getByLabel('名称', { exact: true });
  await name.fill(title);
  await withBlockedWrites(worker, async () => {
    await editor.getByRole('button', { name: '保存' }).click();
    await editor.locator('button[type="submit"]:disabled').waitFor();
    assert.equal(await editor.locator('input:enabled, select:enabled, button:enabled').count(), 0);
    await editor.getByRole('button', { name: '取消' }).evaluate(button => button.click());
    assert.ok(await editor.isVisible());
    await page.keyboard.press('Escape');
    assert.ok(await editor.isVisible());
    assert.equal(await name.inputValue(), title);
  });
  await editor.waitFor({ state: 'detached' });
  await waitForLinks([{ ...third, title }, folder]);
});

test('阻塞锁后快速设置用户名与每行卡片数并关页，解阻后两项都保存', async t => {
  const { page, worker, waitForData } = await openTab(t, [site]);
  const userName = '关页前的用户';
  await page.getByTitle('设置 (,)', { exact: true }).click();
  await page.getByRole('button', { name: '组件与偏好', exact: true }).click();
  const name = page.getByPlaceholder('例如：Alex');
  const columns = page.locator('#link-columns-select');
  await withBlockedWrites(worker, async () => {
    await name.pressSequentially(userName);
    await columns.selectOption('3');
    assert.equal(await name.inputValue(), userName);
    assert.equal(await columns.inputValue(), '3');
    await page.close();
    const stored = await worker.evaluate(() => chrome.storage.sync.get('lumen_tab_data_v1'));
    assert.notEqual(stored.lumen_tab_data_v1.userName, userName);
    assert.notEqual(stored.lumen_tab_data_v1.layout?.linkColumns, 3);
  });
  await waitForData(data => {
    assert.equal(data.userName, userName);
    assert.equal(data.layout.linkColumns, 3);
  });
});

test('阻塞锁后新增待办并关页，解阻后待办仍保存', async t => {
  const { page, worker, waitForData } = await openTab(t, [site], { todos: [] });
  const todo = '关页前快速新增的待办';
  await page.getByTitle('待办与便签 (T)', { exact: true }).click();
  const input = page.getByPlaceholder('添加新的待办事项...');
  await withBlockedWrites(worker, async () => {
    await input.fill(todo);
    await input.press('Enter');
    await page.locator('.todo-drawer').getByText(todo, { exact: true }).waitFor();
    await page.close();
    const stored = await worker.evaluate(() => chrome.storage.sync.get('lumen_tab_data_v1'));
    assert.deepEqual(stored.lumen_tab_data_v1.todos, []);
  });
  await waitForData(({ todos }) => {
    assert.equal(todos.length, 1);
    assert.equal(todos[0].text, todo);
    assert.equal(todos[0].completed, false);
  });
});

test('清除已完成只删除点击时已完成且提交时仍完成的待办', async t => {
  const todos = ['保持完成', '撤销完成', '刚刚完成'].map((text, i) => ({
    id: String(i), text, completed: i !== 2, createdAt: i,
  }));
  const { page, second, worker, waitForData } = await openPair(t, [], { todos });
  for (const tab of [page, second]) {
    await tab.getByTitle('待办与便签 (T)', { exact: true }).click();
    await tab.locator('.todo-drawer').getByText('刚刚完成', { exact: true }).waitFor();
  }
  await withBlockedWrites(worker, async () => {
    for (const text of ['撤销完成', '刚刚完成']) {
      const row = second.locator('.todo-drawer').getByText(text, { exact: true }).locator('..');
      await row.getByRole('button').first().click();
    }
    await waitForPendingWrites(t, worker, 2);
    await page.bringToFront();
    await page.getByText('清除已完成').click();
    await waitForPendingWrites(t, worker, 3);
  });
  await waitForData(data => assert.deepEqual(data.todos, [
    { ...todos[1], completed: false }, { ...todos[2], completed: true },
  ]));
});

for (const entry of ['首页', '抽屉']) {
  test(entry + '连续添加待办失败时逐条恢复和重试，保留正在输入的内容', async t => {
    const initial = { id: 'old', text: '已有待办', completed: false, createdAt: 1 };
    const { page, worker, waitForData } = await openTab(t, [], { todos: [initial] });
    const home = entry === '首页';
    const panel = page.locator(home ? 'section[aria-label="待办事项"]' : '.todo-drawer');
    await page.getByTitle(home ? '快速添加待办' : '待办与便签 (T)', { exact: true }).click();
    const input = panel.getByPlaceholder(/^添加新的待办事项/);
    await failNextReads(worker, 2);
    await withBlockedWrites(worker, async () => {
      for (const text of ['第一条', '第二条']) {
        await input.fill(text);
        await input.press('Enter');
      }
      await input.fill('还在输入');
      await waitForPendingWrites(t, worker, 2);
    });
    await panel.getByText('2 条待办保存失败').waitFor();
    assert.equal(await input.inputValue(), '还在输入');
    await waitForData(({ todos }) => assert.deepEqual(todos, [initial]));
    const failures = panel.getByRole('list', { name: '保存失败的待办' });
    for (const text of ['第二条', '第一条']) {
      await failures.getByRole('listitem').filter({ hasText: text }).getByText('重试').click();
    }
    await failures.waitFor({ state: 'detached' });
    await waitForData(({ todos }) => assert.deepEqual(todos.map(todo => todo.text), ['第一条', '第二条', initial.text]));
    assert.equal(await input.inputValue(), '还在输入');
  });
}

test('预览模式仅在导入和重置时覆盖损坏的本地数据', async t => {
  const { preview } = await import('vite');
  const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(10_000);
  const url = server.resolvedUrls.local[0];
  await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  await page.goto(url);
  await page.evaluate(() => localStorage.setItem('lumen_tab_data_v1', '{bad'));
  await page.reload();
  await page.getByTitle('设置 (,)', { exact: true }).click();
  await page.getByRole('button', { name: '组件与偏好' }).click();
  await page.getByPlaceholder('例如：Alex').fill('普通修改');
  await page.getByText('保存失败，请重试').waitFor();
  const stored = () => page.evaluate(() => localStorage.getItem('lumen_tab_data_v1'));
  assert.equal(await stored(), '{bad');
  await page.getByRole('button', { name: '数据与备份' }).click();
  await importBackup(page, { links: [], userName: '导入的用户' });
  await page.getByText('配置导入成功').waitFor();
  assert.equal(JSON.parse(await stored()).userName, '导入的用户');
  await page.evaluate(() => {
    localStorage.setItem('lumen_tab_data_v1', '{bad');
    localStorage.setItem('lumen_tab_local_v1', '{bad');
  });
  await page.getByRole('button', { name: '恢复默认配置' }).click();
  await page.getByRole('button', { name: '确认重置' }).click();
  await page.getByText('已恢复默认配置').waitFor();
  assert.equal(JSON.parse(await stored()).userName, '');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('lumen_tab_local_v1'))), {
    localWallpaperDataUrl: null,
  });
});

test('添加自定义引擎时等待持久化成功后再提示成功', async t => {
  const { page, worker, waitForData } = await openTab(t, [site]);
  const name = '离线测试引擎';
  const urlTemplate = 'https://search.invalid/?q={query}';
  await page.getByTitle('设置 (,)', { exact: true }).click();
  await page.getByRole('button', { name: '搜索引擎', exact: true }).click();
  await page.getByPlaceholder('名称（如 Perplexity）').fill(name);
  await page.getByPlaceholder('前缀（如 px）').fill('off');
  await page.getByPlaceholder('https://www.perplexity.ai/search?q={query}').fill(urlTemplate);
  const form = page.locator('form').filter({ has: page.getByPlaceholder('名称（如 Perplexity）') });
  await withBlockedWrites(worker, async () => {
    await form.getByRole('button', { name: '添加', exact: true }).evaluate(button => button.click());
    await waitForPendingWrites(t, worker, 1);
    assert.equal(await page.getByText(`已添加搜索引擎「${name}」`).count(), 0);
    const stored = await worker.evaluate(() => chrome.storage.sync.get('lumen_tab_data_v1'));
    assert.equal(stored.lumen_tab_data_v1.searchEngines, undefined);
  });
  await waitForData(({ searchEngines }) => {
    assert.ok(searchEngines.some(engine => engine.name === name && engine.urlTemplate === urlTemplate));
  });
  await page.getByText(`已添加搜索引擎「${name}」`).waitFor();
});

test('两个标签页依次上传图片和重置时按顺序排队，最终不会出现本地类型但无图片', async t => {
  const tinyGif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
  const { page, second, worker, waitForData } = await openPair(
    t,
    [site],
    { wallpaper: { type: 'local' } },
    { localWallpaperDataUrl: null },
  );
  await page.getByTitle('设置 (,)', { exact: true }).click();
  await second.getByTitle('设置 (,)', { exact: true }).click();
  await second.getByRole('button', { name: '数据与备份', exact: true }).click();
  await second.getByRole('button', { name: '恢复默认配置', exact: true }).click();
  const upload = page.locator('input[type="file"][accept="image/*"]');
  await withBlockedWrites(worker, async () => {
    const selecting = upload.setInputFiles({
      name: 'wallpaper.gif',
      mimeType: 'image/gif',
      buffer: tinyGif,
    });
    await waitForPendingWrites(t, worker, 1);
    await second.getByRole('button', { name: '确认重置', exact: true }).click();
    await waitForPendingWrites(t, worker, 2);
    await selecting;
  });
  await Promise.all([
    page.getByText('本地壁纸已应用', { exact: true }).waitFor(),
    second.getByText('已恢复默认配置', { exact: true }).waitFor(),
  ]);
  await waitForData(async data => {
    assert.equal(data.wallpaper.type, 'gradient');
    const assets = await worker.evaluate(() => chrome.storage.local.get('lumen_tab_local_v1'));
    assert.equal(assets.lumen_tab_local_v1.localWallpaperDataUrl, null);
  });
});

for (const mode of ['重置', '导入']) {
  test(`${mode}排队时删除旧文件夹内的网站不会误删恢复的同 ID 卡片`, async t => {
    const restoredId = 'lnk-github';
    const oldFolder = { ...folder, children: [other, { ...site, id: restoredId }] };
    const restoredCard = { ...site, id: restoredId, title: '恢复的甲站' };
    const { page, second, worker, waitForData } = await openPair(t, [oldFolder]);
    await second.getByRole('button', { name: '收藏，文件夹，2 个网站' }).click();
    await page.getByTitle('设置 (,)', { exact: true }).click();
    await page.getByRole('button', { name: '数据与备份', exact: true }).click();
    if (mode === '重置') {
      await page.getByRole('button', { name: '恢复默认配置', exact: true }).click();
    }
    await withBlockedWrites(worker, async () => {
      if (mode === '重置') {
        await page.getByRole('button', { name: '确认重置', exact: true }).click();
      } else {
        const backup = {
          app: 'lumen-tab',
          exportedAt: new Date().toISOString(),
          data: { links: [restoredCard] },
        };
        await page.locator('input[type="file"][accept*="json"]').setInputFiles({
          name: 'backup.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(backup)),
        });
      }
      await waitForPendingWrites(t, worker, 1);
      await second.bringToFront();
      const card = second.locator('.folder-grid > [draggable="true"]').filter({ hasText: site.title });
      await card.hover();
      await card.getByRole('button', { name: '删除', exact: true }).click();
      await waitForPendingWrites(t, worker, 2);
    });
    await second.getByText('配置已经更新，请确认后重试').waitFor();
    if (mode === '重置') {
      await waitForData(({ links }) => {
        assert.ok(links.some(link => link.id === restoredId && link.title === 'GitHub'));
      });
    } else {
      await waitForData(({ links }) => assert.deepEqual(links, [restoredCard]));
    }
  });
}

test('拒绝仅含通用配置字段的未包装 JSON', async t => {
  const { page, waitForData } = await openTab(t, [site], { theme: 'dark' });
  await openBackup(page);
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'legacy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, theme: 'light', foo: 'bar' })),
  });
  await page.getByText(/导入失败/).waitFor();
  await waitForData(data => {
    assert.equal(data.theme, 'dark');
    assert.deepEqual(data.links, [site]);
  });
});

test('编辑便签和待办后保留同数组中的异常与不可恢复条目', async t => {
  const note = { id: 'note', title: '正常便签', content: '原文', updatedAt: 1 };
  const legacyNote = { id: 'legacy-note', title: '旧便签', content: '旧内容' };
  const brokenNote = { id: 'broken-note', title: '损坏便签', content: 42, updatedAt: 2 };
  const anonymousNote = { title: '无 ID 便签', content: '不可恢复', updatedAt: 2 };
  const todo = { id: 'todo', text: '正常待办', completed: false, createdAt: 1 };
  const legacyTodo = { id: 'legacy-todo', text: '旧待办', completed: false };
  const brokenTodo = { id: 'broken-todo', text: 42, completed: false, createdAt: 2 };
  const anonymousTodo = { text: '无 ID 待办', completed: false, createdAt: 2 };
  const notes = [note, legacyNote, null, brokenNote, anonymousNote,
    { ...note, id: 'dated', title: '带旧日期的便签', updatedAt: '2025-01-01' }, { ...note, content: '重复 ID' }];
  const todos = [todo, legacyTodo, null, brokenTodo, anonymousTodo,
    { ...todo, id: 'dated', text: '日期缺失', createdAt: null }, { ...todo, text: '重复 ID' }];
  const { page, waitForData } = await openTab(t, [site], { notes, todos });

  const todoRow = page.locator('section[aria-label="待办事项"] li').filter({ hasText: todo.text });
  await todoRow.getByRole('checkbox').click();
  await waitForData(data => {
    assert.equal(data.todos.find(entry => entry?.id === todo.id)?.completed, true);
  });

  const content = await openNotes(page);
  await content.fill('修改后正文');
  await waitForData(data => {
    assert.equal(data.notes.find(entry => entry?.id === note.id)?.content, '修改后正文');
    assert.deepEqual(data.notes.slice(1), notes.slice(1));
    assert.deepEqual(data.todos.slice(1), todos.slice(1));
  });
  await page.getByTitle('删除便签').click();
  await waitForData(data => assert.deepEqual(data.notes, notes.slice(1, -1)));
  await page.getByRole('button', { name: '带旧日期的便签' }).click();
  await content.fill('已恢复');
  await waitForData(data => assert.equal(data.notes.at(-1).content, '已恢复'));
});

test('旧番茄钟读取和导入时取整并限制到有效范围', async t => {
  const legacyPomodoro = { focusMinutes: 25.5, shortBreakMinutes: 150 };
  const { page, waitForData } = await openTab(t, [site], { pomodoro: legacyPomodoro });

  await page.getByTitle('设置 (,)', { exact: true }).click();
  await page.getByRole('button', { name: '组件与偏好', exact: true }).click();
  const timerInputs = page.locator('.settings-panel input[type="number"][max="120"]');
  await t.waitFor(async () => {
    assert.equal(await timerInputs.nth(0).inputValue(), '26');
    assert.equal(await timerInputs.nth(1).inputValue(), '120');
  });

  await page.getByRole('button', { name: '数据与备份', exact: true }).click();
  await importBackup(page, { links: [site], pomodoro: legacyPomodoro });
  await page.getByText('配置导入成功').waitFor();
  await waitForData(({ pomodoro }) => {
    assert.equal(pomodoro.focusMinutes, 26);
    assert.equal(pomodoro.shortBreakMinutes, 120);
  });
  await page.getByRole('button', { name: '组件与偏好', exact: true }).click();
  await t.waitFor(async () => {
    assert.equal(await timerInputs.nth(0).inputValue(), '26');
    assert.equal(await timerInputs.nth(1).inputValue(), '120');
  });
});

test('跨页先删除引擎再选择该引擎时提示重新选择', async t => {
  const removed = {
    id: 'removed',
    name: '已删引擎',
    urlTemplate: 'https://removed.invalid/?q={query}',
    shortcut: 'rm',
    accent: '#111111',
  };
  const kept = {
    id: 'kept',
    name: '保留引擎',
    urlTemplate: 'https://kept.invalid/?q={query}',
    shortcut: 'kp',
    accent: '#222222',
  };
  const { page, second, worker, waitForData } = await openPair(t, [site], {
    searchEngines: [removed, kept],
    activeEngineId: kept.id,
  });

  await page.bringToFront();
  await page.getByTitle('设置 (,)', { exact: true }).click();
  await page.getByRole('button', { name: '搜索引擎', exact: true }).click();
  await page.locator('.settings-panel').getByText(removed.name, { exact: true }).waitFor();
  await second.bringToFront();
  const engineButton = second.getByTitle('切换搜索引擎（输入框中按 Tab 快速切换）', { exact: true });
  await engineButton.filter({ hasText: kept.name }).waitFor();
  await engineButton.click();
  const engineOption = second.locator('button').filter({ hasText: removed.name })
    .filter({ has: second.locator('kbd') });
  await engineOption.waitFor();
  await withBlockedWrites(worker, async () => {
    await page.bringToFront();
    await page.locator('.settings-panel').getByTitle('删除', { exact: true }).first().click();
    await waitForPendingWrites(t, worker, 1);
    await second.bringToFront();
    await engineOption.click();
    await waitForPendingWrites(t, worker, 2);
  });

  await second.bringToFront();
  await second.getByText('该搜索引擎已被删除，请重新选择').waitFor();
  await waitForData(({ searchEngines, activeEngineId }) => {
    assert.deepEqual(searchEngines, [kept]);
    assert.equal(activeEngineId, kept.id);
  });
});
