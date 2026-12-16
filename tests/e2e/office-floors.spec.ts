import { expect, test, type Page } from 'playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Employee, Snapshot, Task } from '../../src/lib/contracts';
import { floorMaterials } from '../../src/components/office/office-materials';

const origin = 'http://127.0.0.1:3107';

function requireIsolatedServer(page: Page) {
  if (new URL(page.url()).origin !== origin)
    throw new Error('Office fixtures may run only against the isolated Playwright server on port 3107.');
}

async function snapshot(page: Page): Promise<Snapshot> {
  requireIsolatedServer(page);
  const response = await page.request.get('/api/state?view=workspace');
  expect(response.ok()).toBe(true);
  return response.json() as Promise<Snapshot>;
}

async function action<T>(page: Page, type: string, payload: unknown): Promise<T> {
  requireIsolatedServer(page);
  const response = await page.request.post('/api/action', {
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    data: { type, payload },
  });
  const body = await response.json() as { result?: T; error?: string };
  expect(response.ok(), body.error || `Could not perform ${type}`).toBe(true);
  return body.result as T;
}

async function expectFloor(page: Page, id: string) {
  await expect(page.getByRole('navigation', { name: 'Office floors' })).toBeVisible();
  const select = page.getByRole('combobox', { name: 'Office floor', exact: true });
  if (await select.isVisible()) await expect(select).toHaveValue(id);
  else await expect(page.locator(`[data-floor-choice="${id}"]`)).toHaveAttribute('aria-pressed', 'true');
  const floor = page.getByRole('region', { name: 'Interactive floor plan', exact: true });
  await expect(floor).toHaveAttribute('data-floor-id', id);
  await expect(floor.locator('[data-office-floor-id]')).toHaveAttribute('data-office-floor-id', id);
  await expect(floor.locator('canvas')).toBeVisible();
  await expect(floor.getByRole('button', { name: 'Zoom in', exact: true })).toBeEnabled({ timeout: 15000 });
}

async function noHorizontalOverflow(page: Page) {
  const size = await page.evaluate(() => ({
    viewport: innerWidth,
    page: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(size.page, JSON.stringify(size)).toBeLessThanOrEqual(size.viewport + 1);
  expect(size.body, JSON.stringify(size)).toBeLessThanOrEqual(size.viewport + 1);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  requireIsolatedServer(page);
  await page.getByLabel('Local access code').fill(
    readFileSync(path.resolve('.test-runtime/data/local-access-code'), 'utf8').trim(),
  );
  await page.getByRole('button', { name: 'Open headquarters', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back, Priyansh', exact: true })).toBeVisible();
});

test('the floor plan keeps selected desks across reloads and clipped rows inside the roster', async ({ page }) => {
  await page.goto('/office?floor=lab');
  await expectFloor(page, 'lab');
  // Screen-reader descriptions for clipped rows must not lengthen the page.
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollHeight - Math.max(innerHeight, document.body.scrollHeight),
  )).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Go to floor 2: Engineering studio' }).click();
  await expectFloor(page, 'engineering');
  const desk = page.getByRole('button', { name: 'Focus on Alex Morgan', exact: true });
  await desk.click();
  const selected = page.getByRole('region', { name: 'Selected colleague' });
  await expect(selected).toContainText('Alex Morgan');
  await selected.getByRole('button', { name: 'Show Alex Morgan on floor' }).click();
  await expect(desk).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expectFloor(page, 'engineering');
  await expect(selected).toContainText('Alex Morgan');
  await expect(desk).toHaveAttribute('aria-pressed', 'true');
  await noHorizontalOverflow(page);
});

test('floor routes, keyboard switching and arrangement preserve the selected view and company records', async ({ page }) => {
  const before = await snapshot(page);
  const submitted: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/action') submitted.push(request.postData() || '');
  });
  const seats = (data: Snapshot) => data.employees.map(employee => ({
    id: employee.id, version: employee.version, departmentId: employee.departmentId,
    workstation: employee.workstation,
  })).sort((left, right) => left.id.localeCompare(right.id));
  await page.goto('/office?floor=studio');
  await expectFloor(page, 'studio');
  const floors = page.getByRole('navigation', { name: 'Office floors' });
  await expect(floors.getByRole('button')).toHaveCount(4);
  await floors.locator('[data-floor-choice="studio"]').focus();
  await page.keyboard.press('ArrowRight');
  await expectFloor(page, 'engineering');
  await expect.poll(() => new URL(page.url()).searchParams.get('floor')).toBe('engineering');
  const roster = page.getByTestId('office-roster');
  await roster.getByRole('button', { name: /^This floor/ }).click();
  await expect(roster.getByRole('button', { name: 'Focus on Alex Morgan' })).toBeVisible();
  await expect(roster.getByRole('button', { name: 'Focus on Priyansh Jadon' })).toHaveCount(0);
  await roster.getByRole('button', { name: /^Whole team/ }).click();
  await expect(roster.getByRole('button', { name: 'Focus on Priyansh Jadon' })).toBeVisible();
  const camera = page.getByRole('group', { name: 'Floor camera', exact: true });
  await camera.focus();
  await page.keyboard.press('Equal');
  await expect(page.getByLabel('Office zoom 118 percent')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(page.getByLabel('Office zoom 100 percent')).toBeVisible();
  await floors.locator('[data-floor-choice="lab"]').click();
  await expectFloor(page, 'lab');
  await page.reload();
  await expectFloor(page, 'lab');
  await page.getByRole('link', { name: 'Arrange desks', exact: true }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/office/editor');
  await expectFloor(page, 'lab');
  await page.getByRole('link', { name: 'Finish arranging', exact: true }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/office');
  await expectFloor(page, 'lab');
  await floors.locator('[data-floor-choice="studio"]').click();
  await expectFloor(page, 'studio');
  expect(seats(await snapshot(page))).toEqual(seats(before));
  expect(submitted).toEqual([]);
});

test('invalid floor links recover to the remembered floor and browser history restores choices', async ({ page }) => {
  await page.goto('/office?floor=lab');
  await expectFloor(page, 'lab');
  await page.goto('/office?floor=missing-floor');
  await expectFloor(page, 'lab');
  await expect.poll(() => new URL(page.url()).searchParams.get('floor')).toBe('lab');
  await page.locator('[data-floor-choice="studio"]').click();
  await expectFloor(page, 'studio');
  await page.goBack();
  await expectFloor(page, 'lab');
  await page.goForward();
  await expectFloor(page, 'studio');
});

for (const width of [320, 390, 768, 1440]) {
  test(`cross-floor colleague selection and locate stay usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/office?floor=lab');
    await expectFloor(page, 'lab');
    const floorSelector = width <= 768
      ? page.getByRole('combobox', { name: 'Office floor', exact: true })
      : page.locator('[data-floor-choice="lab"]');
    await floorSelector.scrollIntoViewIfNeeded();
    const box = await floorSelector.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    if (width <= 768) expect(box!.height).toBeGreaterThanOrEqual(43.5);
    const jump = page.getByRole('button', { name: 'Team desk', exact: true });
    if (await jump.isVisible()) await jump.click();
    const team = page.getByTestId('office-roster');
    await team.getByRole('textbox', { name: 'Search office team', exact: true }).fill('Alex Morgan');
    const person = team.getByRole('button', { name: 'Focus on Alex Morgan', exact: true });
    await person.focus();
    await page.keyboard.press('Enter');
    await expectFloor(page, 'engineering');
    await expect(person).toHaveAttribute('aria-pressed', 'true');
    const details = team.getByRole('region', { name: 'Selected colleague', exact: true });
    await expect(details).toContainText('Senior Software Engineer');
    await details.getByRole('button', { name: 'Show Alex Morgan on floor', exact: true }).click();
    await expectFloor(page, 'engineering');
    await expect(page.getByRole('region', { name: 'Interactive floor plan', exact: true })).toBeInViewport();
    await noHorizontalOverflow(page);
    await details.getByRole('button', { name: 'Open profile for Alex Morgan', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Alex Morgan', exact: true })).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

test('a persisted simulated assignment updates the office without reloading or enabling Claude', async ({ page }) => {
  const initial = await snapshot(page);
  expect(initial.settings.runtimeEnabled).toBe(false);
  expect(initial.settings.emergencyStop).toBe(false);
  let employee: Employee | undefined;
  let task: Task | undefined;
  let changedPause = false;
  try {
    await action(page, 'settings.update', { paused: true });
    changedPause = true;
    [employee] = await action<Employee[]>(page, 'employee.hire', {
      name: `Elena Brooks · E2E ${Date.now()}`, templateId: 'software-engineer', approved: true,
    });
    await page.goto('/office?floor=engineering');
    const team = page.getByTestId('office-roster');
    await team.getByRole('textbox', { name: 'Search office team' }).fill(employee.name);
    await team.getByRole('button', { name: `Focus on ${employee.name}`, exact: true }).click();
    await page.getByRole('link', { name: 'Arrange desks', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Arrange workstations', exact: true })).toBeVisible();
    await expectFloor(page, 'engineering');
    await team.getByRole('button', { name: `Focus on ${employee.name}`, exact: true }).click();
    const position = team.getByRole('form', { name: `Position desk for ${employee.name}` });
    await position.getByLabel('Across (x)').fill('346');
    await position.getByLabel('Depth (y)').fill('490');
    await position.getByRole('button', { name: 'Move desk', exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).employees.find(item => item.id === employee!.id)?.workstation).toEqual({ x: 346, y: 490 });
    task = await action<Task>(page, 'task.create', {
      title: `Office state fixture ${Date.now()}`,
      instructions: 'Create a short, explicitly simulated fixture note for an office UI regression.',
      acceptanceCriteria: 'Preserve simulation labeling and save the local fixture output.',
      employeeId: employee.id, simulated: true,
    });
    const details = team.getByRole('region', { name: 'Selected colleague', exact: true });
    await expect(details).toContainText(task.title);
    await expect(details.getByText('Queued', { exact: true })).toBeVisible();
    await expect(details).toContainText('This is not genuine Claude work.');
    await action(page, 'settings.update', { paused: false });
    await expect.poll(async () => (await snapshot(page)).tasks.find(item => item.id === task!.id)?.status,
      { timeout: 30000 }).toBe('completed');
    await expect(details.getByText('No active assignment', { exact: true })).toBeVisible();
    const after = await snapshot(page);
    const saved = after.artifacts.find(artifact => artifact.taskId === task!.id);
    expect(saved?.simulated).toBe(true);
    expect(after.settings.runtimeEnabled).toBe(false);
  } finally {
    try {
      if (task) await action(page, 'task.cancel', { id: task.id });
    } finally {
      try {
        if (employee) await action(page, 'employee.update', { id: employee.id, status: 'archived', activeTaskPolicy: 'cancel', reason: 'Archive the isolated office E2E fixture.' });
      } finally {
        if (changedPause) await action(page, 'settings.update', { paused: initial.settings.paused });
      }
    }
  }
});

test('reduced-motion activity preview is explicit, finite and does not submit company actions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/office?floor=executive');
  const submitted: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/action') submitted.push(request.postData() || '');
  });
  await page.getByRole('button', { name: 'Preview activity', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'Office activity preview', exact: true });
  await expect(preview).toContainText('Fictional people. Local animation only. No assignments or AI requests.');
  await expect(preview.getByText('Simulated preview', { exact: true }).first()).toBeVisible();
  const stages = preview.getByRole('list', { name: 'Illustrative activity stages', exact: true });
  await expect(stages.locator('[aria-current="step"]')).toContainText('Queued');
  const next = preview.getByRole('button', { name: 'Next step', exact: true });
  for (let index = 0; index < 4; index++) await next.click();
  await expect(stages.locator('[aria-current="step"]')).toContainText('Complete');
  await expect(next).toBeDisabled();
  expect(submitted).toEqual([]);
  await preview.getByRole('button', { name: 'Restart preview', exact: true }).click();
  await expect(stages.locator('[aria-current="step"]')).toContainText('Queued');
  await page.keyboard.press('Escape');
  await expect(preview).not.toBeVisible();
});

test("room search locates an empty room on another floor and opens an assigned desk", async ({ page }) => {
  await page.goto("/office?floor=studio");
  await expectFloor(page, "studio");
  await page.getByRole("button", {name: "Room directory", exact: true}).click();
  const directory = page.getByRole("region", {name: "Office room directory"});
  const search = directory.getByRole("searchbox", {name: "Search rooms across all floors"});
  await search.fill("Boardroom");
  const boardroom = directory.locator("details").filter({has: page.locator("summary strong", {hasText: "Executive boardroom"})});
  await boardroom.locator("summary").click();
  await expect(boardroom.getByText("No assigned desks.")).toBeVisible();
  await boardroom.getByRole("button", {name: "Show Executive boardroom on the map"}).click();
  await expectFloor(page, "executive");
  await expect(page.getByText(/daylight, Executive boardroom/)).toBeVisible();
  await expect(page.getByLabel(/^Office zoom \d+ percent$/)).not.toHaveText("100%");
  await page.getByRole("button", {name: "Room directory", exact: true}).click();
  await search.fill("Alex Morgan");
  await directory.locator("summary").click();
  await directory.getByRole("button", {name: "Alex Morgan", exact: true}).click();
  await expectFloor(page, "engineering");
  await expect(page.getByRole("region", {name: "Selected colleague"})).toContainText("Alex Morgan");
});

test("when canvas graphics are unavailable the room directory can still open a colleague", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "gpu", { configurable: true, value: undefined });
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { configurable: true, value: () => null });
  });
  await page.goto("/office?floor=studio");
  const directory = page.getByRole("region", {name: "Office room directory"});
  await expect(directory.getByText(/The floor map is unavailable/)).toBeVisible();
  const search = directory.getByRole("searchbox");
  await search.fill("Kuchu Puchu");
  await directory.locator("summary").click();
  await directory.getByRole("button", {name: "Kuchu Puchu", exact: true}).click();
  await expect(page.getByRole("region", {name: "Selected colleague"})).toContainText("Kuchu Puchu");
  await expect(page.getByRole("button", {name: "Show Kuchu Puchu on floor"})).toHaveCount(0);
});

test('each rendered floor shows its own materials and evening lighting reaches the workspace', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/office?floor=studio');
  const map = page.getByRole('region', { name: 'Interactive floor plan', exact: true });
  const canvas = map.locator('canvas');

  // Sample the browser's composited pixels. Renderer setup and floor metadata alone
  // cannot detect a blank WebGL texture, swapped floor finishes or stale lighting.
  // Returns the matching positions, so evening is compared on the same pixels. The
  // darkened wood floor can otherwise pass for the daytime wool.
  async function matching(color: number) {
    const png = (await canvas.screenshot()).toString('base64');
    return page.evaluate(async ({ png, color }) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + png;
      await image.decode();
      const sample = document.createElement('canvas');
      sample.width = 160;
      sample.height = 120;
      const ctx = sample.getContext('2d')!;
      ctx.drawImage(image, 0, 0, sample.width, sample.height);
      const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
      const red = color >> 16, green = (color >> 8) & 255, blue = color & 255;
      const matches: number[] = [];
      for (let i = 0; i < data.length; i += 4) {
        if (Math.abs(data[i] - red) < 14 && Math.abs(data[i + 1] - green) < 14 && Math.abs(data[i + 2] - blue) < 14)
          matches.push(i / 4);
      }
      return matches;
    }, { png, color });
  }

  let daylight: number[] = [];
  for (const floor of ['studio', 'engineering', 'lab', 'executive'] as const) {
    await page.locator(`[data-floor-choice="${floor}"]`).click();
    await expectFloor(page, floor);
    daylight = await matching(floorMaterials[floor].wool);
    expect(daylight.length / (160 * 120), `Expected visible ${floor} workspace material`).toBeGreaterThan(0.025);
  }
  await map.getByRole('button', { name: 'Switch to evening' }).click();
  await expect.poll(async () => {
    const evening = new Set(await matching(floorMaterials.executive.wool));
    return daylight.filter((pixel) => evening.has(pixel)).length / daylight.length;
  }).toBeLessThan(0.3);
});
