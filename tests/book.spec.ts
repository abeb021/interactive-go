import { test, expect, type Page } from '@playwright/test';

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    body: document.body.scrollWidth - window.innerWidth,
  }));
  expect(overflow.doc, 'document horizontal overflow').toBeLessThanOrEqual(1);
  expect(overflow.body, 'body horizontal overflow').toBeLessThanOrEqual(1);
}

async function focusPage(page: Page) {
  // Clicking the active section title leaves keyboard focus on the page.
  await page.locator('.section.is-active .section-title').click();
}

async function storedProgress(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('study-progress-go') ?? '{}'));
}

test.describe('interactive Go study book', () => {
  test('cover is a minimal centered column; Get started opens a chapter', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/');
    await expect(page.locator('.topbar-brand')).toHaveText('Go');
    await expect(page.locator('canvas.wave-field')).toBeVisible();
    await expect(page.locator('.cover-intro-title')).toHaveText('Short, semi-interactive Go lessons');
    await expect(page.locator('.cover-intro-sub')).toContainText('saved locally in your browser');
    await expect(page.locator('.chapter-row')).toHaveCount(16);
    await expect(page.locator('.cover-level-group')).toHaveCount(3);
    await expect(page.locator('.progress-ring')).toHaveCount(16);
    await expect(page.getByTestId('continue-link')).toContainText('Get started');
    const continueHref = await page.getByTestId('continue-link').getAttribute('href');
    expect(continueHref).toMatch(/^#\/lesson\/go-01-toolchain\//);

    // No inherited hero chrome: no badge, KPI stats, typewriter, or color swatches.
    await expect(page.locator('.go-badge')).toBeVisible();
    await expect(page.locator('.hero-name')).toHaveCount(0);
    await expect(page.locator('.color-picker')).toHaveCount(0);
    await expect(page.locator('.hero-stats')).toHaveCount(0);
    await expect(page.locator('.cover-hero canvas.dot-grid')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await page.getByTestId('continue-link').click();
    await expect(page).toHaveURL(/#\/lesson\/go-01-toolchain\/packages-are-the-unit-of-compilation$/);
    await expect(page.locator('.chapter-bar-title')).toHaveText('Toolchain, modules and packages');
    await expect(page.locator('.section.is-active')).toHaveAttribute(
      'data-section-id',
      'packages-are-the-unit-of-compilation',
    );
    const progress = await storedProgress(page);
    expect(progress.last).toBe('go-01-toolchain');
    expect(progress.resume['go-01-toolchain'].sectionId).toBe('packages-are-the-unit-of-compilation');
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });

  test('chapter renders highlighted code, focused steps and word progress', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-01-toolchain/packages-are-the-unit-of-compilation');
    await expect(page.locator('.chapter-bar-title')).toHaveText('Toolchain, modules and packages');
    await expect(page.locator('.code-panel .tok-kw').first()).toHaveText('package');
    await expect(page.locator('.code-panel .tok-str').filter({ hasText: '"fmt"' })).toHaveCount(1);
    await expect(page.locator('.section.is-active .tx-word.is-active')).toHaveCount(1);
    await expect(page.getByTestId('step-label')).toHaveText('step 1/4');
    await expect(page.locator('.code-status')).toContainText('Scroll the text to read along');

    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 2/4');
    await expect(page.getByTestId('step-back')).toBeEnabled();
    await expect(page.locator('.code-line.is-focused')).not.toHaveCount(0);
    await expect(page.locator('.code-line.is-dimmed')).not.toHaveCount(0);

    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 3/4');
    await expect(page.locator('.code-panel')).toContainText('greet/greet.go');
    await expect(page.locator('.code-status')).toContainText('A library package');
    await expect(page.locator('.code-line.is-focused')).not.toHaveCount(0);

    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 4/4');
    await expect(page.locator('.code-status')).toContainText('Message is exported');

    await page.getByTestId('step-back').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 3/4');
    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 4/4');

    // Scrubber seeks instantly and pauses any playback.
    await page.getByTestId('timeline').fill('2000');
    await expect(page.getByTestId('time-current')).toHaveText('0:02');

    // r restarts the section and starts playback; Space pauses.
    await focusPage(page);
    await page.keyboard.press('r');
    await expect(page.getByTestId('step-label')).toHaveText('step 1/4');
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Pause');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Play');
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });

  test('autoplay runs on the reading timer, pauses and advances blocks', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-01-toolchain/packages-are-the-unit-of-compilation');

    await page.getByTestId('play-toggle').click();
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Pause');
    await expect
      .poll(async () => page.locator('.section.is-active .tx-word.is-past').count(), {
        timeout: 8000,
      })
      .toBeGreaterThan(1);
    await expect(page.locator('.section.is-active .tx-word.is-active')).toHaveCount(1);

    await page.getByTestId('play-toggle').click();
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Play');
    const frozen = await page.getByTestId('timeline').inputValue();
    await page.waitForTimeout(700);
    expect(await page.getByTestId('timeline').inputValue()).toBe(frozen);

    // Jump near the end of the block, then let autoplay roll into the next one.
    const max = Number(await page.getByTestId('timeline').getAttribute('max'));
    await page.getByTestId('timeline').fill(String(max - 250));
    await page.getByTestId('play-toggle').click();
    await expect(page.getByTestId('section-count')).toHaveText('02 / 06', { timeout: 6000 });
    await expect(page.locator('.section.is-active')).toHaveAttribute(
      'data-section-id',
      'go-build-compiles-and-links-a-binary',
    );
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Pause');
    await page.getByTestId('play-toggle').click();
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Play');

    // Space toggles playback as well.
    await focusPage(page);
    await page.keyboard.press('Space');
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Pause');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Play');
    expect(errors).toEqual([]);
  });

  test('outline and keyboard shortcuts: ←/→ step, ↑/↓ block', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-03-slices/the-slice-header');
    await expect(page.getByTestId('section-count')).toHaveText('01 / 08');

    // Outline drawer.
    await page.locator('.bar-icon-btn[aria-label="Outline"]').click();
    await expect(page.locator('.outline-panel')).toBeVisible();
    await expect(page.locator('.outline-item')).toHaveCount(8);
    await page.locator('.outline-item').nth(3).click();
    await expect(page.getByTestId('section-count')).toHaveText('04 / 08');
    await expect(page.locator('.outline-panel')).toHaveCount(0);
    await expect(page.locator('.section.is-active')).toHaveAttribute(
      'data-section-id',
      'copy-and-three-index-slices',
    );

    // j/k and up/down arrows move between blocks.
    await focusPage(page);
    await page.keyboard.press('k');
    await expect(page.getByTestId('section-count')).toHaveText('03 / 08');
    await page.keyboard.press('j');
    await expect(page.getByTestId('section-count')).toHaveText('04 / 08');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('section-count')).toHaveText('05 / 08');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('section-count')).toHaveText('04 / 08');

    // Left/right arrows iterate animation steps inside the current block.
    await expect(page.getByTestId('step-label')).toHaveText('step 1/5');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('step-label')).toHaveText('step 2/5');
    await expect(page.getByTestId('section-count')).toHaveText('04 / 08');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('step-label')).toHaveText('step 1/5');

    // G jumps to the checkpoint, gg returns to the first block.
    await page.keyboard.press('G');
    await expect(page.getByTestId('section-count')).toHaveText('08 / 08');
    await expect(page.locator('.checkpoint-panel')).toBeVisible();
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    await expect(page.getByTestId('section-count')).toHaveText('01 / 08');

    // Shortcut sheet opens with ? and closes with Escape.
    await page.keyboard.press('?');
    await expect(page.locator('.shortcuts-panel')).toBeVisible();
    await expect(page.locator('.shortcuts-panel')).toContainText('Keyboard');
    await page.keyboard.press('Escape');
    await expect(page.locator('.shortcuts-overlay')).toHaveCount(0);

    // gh goes home.
    await page.keyboard.press('g');
    await page.keyboard.press('h');
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('canvas.wave-field')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('embedded labs are interactive and standalone lab pages link back', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-03-slices/lab-slice');
    const slice = page.locator('.stage-body .lab-shell.lab-slice');
    await expect(slice).toBeVisible();
    await expect(page.locator('.section.is-active')).toHaveAttribute('data-section-id', 'lab-slice');
    const readout = page.locator('.stage-body .lab-slice-readout');
    await expect(readout).toContainText('s1 := a[1 : 4]');
    await expect(slice.locator('.lab-slice-header.is-primary .lab-slice-header-vals')).toHaveText('[ 20  30  40 ]');
    await slice.getByRole('button', { name: /append\(s1, 42\)/ }).click();
    await expect(readout).toContainText('append(s1, 42)');
    await expect(slice.locator('.lab-slice-header.is-primary .lab-slice-header-vals')).toHaveText(
      '[ 20  30  40  42 ]',
    );

    // Defer lab: switch scenario and step the interpreter.
    await page.goto('/#/lesson/go-06-defer/lab-defer');
    const defer = page.locator('.stage-body .lab-shell.lab-defer');
    await expect(defer).toBeVisible();
    const scenario = defer.getByRole('button', { name: 'Named return modified by closure' });
    await scenario.click();
    await expect(scenario).toHaveAttribute('aria-pressed', 'true');
    const stepDefer = defer.getByRole('button', { name: 'Step', exact: true });
    await stepDefer.click();
    const currentLine = defer.locator('.lab-defer-line.is-pc');
    await expect(currentLine).toHaveCount(1);
    const before = await currentLine.innerText();
    await stepDefer.click();
    await expect.poll(async () => currentLine.innerText()).not.toBe(before);

    // GMP lab: spawning a goroutine updates the simulation counters.
    await page.goto('/#/lesson/go-07-gmp/lab-gmp');
    const gmp = page.locator('.stage-body .lab-shell.lab-gmp');
    await expect(gmp).toBeVisible();
    const beforeSpawn = await gmp.locator('.lab-gmp-stats').innerText();
    await gmp.getByRole('button', { name: 'Spawn goroutine', exact: true }).click();
    await expect.poll(async () => gmp.locator('.lab-gmp-stats').innerText()).not.toBe(beforeSpawn);

    // Standalone labs page still offers full-page simulators and links back to chapters.
    await page.goto('/#/labs');
    await expect(page.locator('.cover-chapters .chapter-row')).toHaveCount(7);
    await page.locator('.cover-chapters .chapter-row', { hasText: 'Slice Lab' }).click();
    await expect(page).toHaveURL(/#\/labs\/slice$/);
    await expect(page.locator('.lab-page .lab-shell.lab-slice')).toBeVisible();
    await page.locator('.lab-page-related a').first().click();
    await expect(page).toHaveURL(/#\/lesson\/go-03-slices\/lab-slice$/);
    await expect(page.locator('.stage-body .lab-shell.lab-slice')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('checkpoint completion celebrates, updates progress and persists', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-03-slices/checkpoint');
    await expect(page.getByTestId('section-count')).toHaveText('08 / 08');
    const radios = page.locator('.checkpoint-panel input[type=radio]');
    await expect(radios).toHaveCount(4);
    await radios.nth(1).check();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(page.locator('.checkpoint-badge')).toHaveText('chapter complete');
    await expect(page.locator('.checkpoint-panel-title')).toHaveText('Passed ✓');
    await expect(page.locator('.quiz-explanation')).toBeVisible();
    await expect(page.getByTestId('celebration')).toBeVisible({ timeout: 2000 });
    const progress = await storedProgress(page);
    expect(progress.completed['go-03-slices']).toBe(true);
    expect(progress.quiz['go-03-slices']).toBe(1);

    // Reload: the checkpoint stays passed.
    await page.reload();
    await expect(page.locator('.checkpoint-badge')).toHaveText('chapter complete');
    await expect(page.locator('.quiz-explanation')).toBeVisible();
    await expect(radios.nth(1)).toBeChecked();
    await expect(radios.nth(1)).toBeDisabled();

    // Cover reflects completion and Continue moves on to the next chapter.
    await page.goto('/#/');
    const row = page.locator('[data-chapter-id="go-03-slices"]');
    await expect(row).toHaveClass(/is-done/);
    await expect(row.locator('.progress-ring')).toHaveClass(/is-complete/);
    await expect(page.getByTestId('continue-link')).toContainText('Continue');
    await expect(page.getByTestId('continue-link')).toHaveAttribute(
      'href',
      '#/lesson/go-04-interfaces/satisfaction-is-structural',
    );
    expect(errors).toEqual([]);
  });

  test('current block is remembered and Continue resumes it', async ({ page }) => {
    await page.goto('/#/lesson/go-01-toolchain');
    await expect(page.getByTestId('section-count')).toHaveText('01 / 06');
    await page.getByRole('button', { name: 'Next section' }).click();
    await expect(page.getByTestId('section-count')).toHaveText('02 / 06');
    await expect(page.locator('.section.is-active')).toHaveAttribute(
      'data-section-id',
      'go-build-compiles-and-links-a-binary',
    );
    await expect(page).toHaveURL(/#\/lesson\/go-01-toolchain\/go-build-compiles-and-links-a-binary$/);

    await page.reload();
    await expect(page.getByTestId('section-count')).toHaveText('02 / 06');
    await expect(page.locator('.section.is-active')).toHaveAttribute(
      'data-section-id',
      'go-build-compiles-and-links-a-binary',
    );

    await page.goto('/#/');
    const row = page.locator('[data-chapter-id="go-01-toolchain"]');
    await expect(row).toHaveAttribute(
      'href',
      '#/lesson/go-01-toolchain/go-build-compiles-and-links-a-binary',
    );
    await expect(row).toContainText('2 of 6 sections visited');
    const continueLink = page.getByTestId('continue-link');
    await expect(continueLink).toContainText('Continue');
    await expect(continueLink).toHaveAttribute(
      'href',
      '#/lesson/go-01-toolchain/go-build-compiles-and-links-a-binary',
    );
  });

  test('layout stays inside the viewport with no console or page errors', async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const mobile = testInfo.project.name.startsWith('mobile');
    const viewport = page.viewportSize()!;
    const pages = [
      '/#/',
      '/#/lesson/go-01-toolchain/modules-pin-dependency-versions',
      '/#/lesson/go-03-slices/lab-slice',
      '/#/lesson/go-03-slices/checkpoint',
      '/#/labs',
      '/#/labs/memory',
    ];
    for (const path of pages) {
      await page.goto(path);
      await page.waitForTimeout(160);
      await expectNoHorizontalOverflow(page);
    }

    // Split-screen on desktop, stacked stage-over-prose on mobile, transport always in view.
    await page.goto('/#/lesson/go-02-types/value-and-pointer-receivers');
    await expect(page.locator('.chapter-stage')).toBeVisible();
    await expect(page.locator('.chapter-prose')).toBeVisible();
    const stage = (await page.locator('.chapter-stage').boundingBox())!;
    const prose = (await page.locator('.chapter-prose').boundingBox())!;
    if (mobile) {
      expect(stage.y + stage.height).toBeLessThanOrEqual(prose.y + 1);
    } else {
      expect(stage.x).toBeGreaterThanOrEqual(prose.x + prose.width - 1);
    }
    const transport = (await page.locator('.transport').boundingBox())!;
    expect(transport.y + transport.height).toBeLessThanOrEqual(viewport.height + 1);
    await expect(page.getByTestId('play-toggle')).toBeInViewport();
    await expect(page.getByTestId('step-forward')).toBeInViewport();
    await expect(page.getByTestId('timeline')).toBeInViewport();
    expect(errors).toEqual([]);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('autoplay timers stay off while manual stepping still works', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-01-toolchain/packages-are-the-unit-of-compilation');
    await expect(page.getByTestId('play-toggle')).toBeDisabled();
    await focusPage(page);
    await page.keyboard.press('Space');
    await page.waitForTimeout(600);
    expect(await page.getByTestId('timeline').inputValue()).toBe('0');
    await expect(page.locator('.section.is-active .tx-word.is-past')).toHaveCount(0);
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Play');

    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 2/4');
    await expect(page.locator('.section.is-active .tx-word.is-active')).toHaveCount(1);
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('step-label')).toHaveText('step 3/4');
    expect(errors).toEqual([]);
  });
});
