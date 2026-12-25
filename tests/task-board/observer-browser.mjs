/** Optional real browser check. Pass an existing Playwright directory and Chromium executable.
 * No downloads, no host profile or Codex configuration, no running dashboard required.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createObserver } from '../../skills/team-core/runtime/task-board/src/observer/controller.mjs';

const [playwrightPath, executablePath, output] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)(path.resolve(playwrightPath));
const originalDirectory = process.cwd();
const screenshots = output && path.resolve(output);
const executable = path.resolve(executablePath);
const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'observer-ui-')));
const config = path.join(projectRoot, 'settings.json');
const hook = path.resolve(import.meta.dirname, '../../skills/team-core/runtime/task-board/src/observer/hook.mjs');
const key = { projectRoot, sessionId: 'demo-observer' };
const observer = createObserver(config, projectRoot);
const task = { ...key, taskId: 'pricing', title: '核对优惠券后的订单运费', role: 'lead' };
const report = fields => observer.call('report_task', { ...task, ...fields }, key.sessionId);
let browser;
try {
  fs.writeFileSync(config, JSON.stringify({ schema: 1, enabled: true, presentation: 'auto',
    home: path.join(projectRoot, 'data') }));
  const view = await observer.call('ensure_view', { ...task, projectName: '订单示例',
    sessionName: '运费核算', execution: true, child: false, existing: false, coordinated: false },
    key.sessionId);
  await report({ status: 'running', progress: '正在检查折后金额和免邮门槛。', next: '复核临界金额',
    refs: [{ label: '运费规则', preview: '优惠后满 100 元免运费。<b>仅作测试</b>' }] });
  await report({ taskId: 'verify', title: '核对结算金额', status: 'verify', role: 'team-tester' });
  await report({ taskId: 'manual', title: '试用结算页', status: 'manual',
    next: '在结算页核对运费', manual: {
    start: '选择 105 元商品', action: '使用 10 元优惠券', expected: '折后 95 元，显示运费',
    pending: '实际支付前的结算页',
  } });
  // Windows Chromium helpers may write debug.log into their inherited working directory.
  process.chdir(projectRoot);
  browser = await chromium.launch({ executablePath: executable, headless: true,
    args: ['--log-file=' + path.join(projectRoot, 'chromium.log')] });
  const page = await browser.newPage();
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(view.url, { waitUntil: 'domcontentloaded' });
  await page.getByText('实时更新').waitFor();
  await page.getByText(/未接入实时 Agent 活动/).waitFor();
  // Synthetic tool receipts verify the installed Hook boundary without using a live model.
  for (const [hook_event_name, extra] of [
    ['UserPromptSubmit', {}], ['SubagentStart', { agent_id: 'worker' }],
    ['PreToolUse', { tool_name: 'exec_command', tool_use_id: 'sample' }],
  ]) {
    const result = spawnSync(process.execPath, [hook, config], { windowsHide: true,
      input: JSON.stringify({ session_id: key.sessionId, cwd: projectRoot,
        hook_event_name, turn_id: 'turn-one', ...extra }) });
    assert.equal(result.status, 0);
  }
  await page.getByText(/开始调用工具/).waitFor();
  // A narrow side panel, a tablet and desktop must show the next step and instructions.
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    const first = await page.locator('#task-list > li').first().innerText();
    assert.ok(first.includes(task.title));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const expected = page.getByText('折后 95 元，显示运费');
    await expected.scrollIntoViewIfNeeded();
    assert.ok(await expected.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && el.scrollHeight <= el.clientHeight;
    }));
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'observer-' + width + '.png'),
      fullPage: true });
  }
  // Keyboard access opens only the approved snippet as inert text and restores focus.
  const preview = page.getByRole('button', { name: /运费规则/ });
  await preview.focus();
  await page.keyboard.press('Enter');
  await page.locator('#preview[open]').waitFor();
  assert.equal(await page.locator('#preview-content b').count(), 0);
  assert.match(await page.locator('#preview-content').innerText(), /仅作测试/);
  await page.keyboard.press('Escape');
  await page.locator('#preview[open]').waitFor({ state: 'hidden' });
  assert.ok(await preview.evaluate(el => el === document.activeElement));

  // Feed the installed Hook executable a real-shaped event, then change the business outcome.
  const receipt = spawnSync(process.execPath, [hook, config], { windowsHide: true,
    input: JSON.stringify({ session_id: key.sessionId, cwd: projectRoot, hook_event_name: 'Interrupt',
      turn_id: 'turn-one' }) });
  assert.equal(receipt.status, 0);
  await page.getByText(/本轮中断/).first().waitFor();
  await report({ status: 'blocked', progress: '核对发现运费不一致' });
  await page.getByText('核对发现运费不一致').waitFor();

  // Loss of connectivity must be visible, and reconnect must retrieve changes missed offline.
  await page.context().setOffline(true);
  await page.getByText(/连接中断/).waitFor();
  await report({ status: 'done', progress: '定向回归已通过' });
  await page.context().setOffline(false);
  await page.getByText('定向回归已通过').waitFor();
  assert.deepEqual(errors, []);
  console.log('Observer browser: 3 layouts, preview, focus, Hook, SSE and offline recovery passed.');
} finally {
  await browser?.close();
  process.chdir(originalDirectory);
  observer.close();
  fs.rmSync(projectRoot, { recursive: true, force: true });
}
