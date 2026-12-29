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
  // Clicking a non-interactive piece of the active transcript leaves keyboard focus on the page.
  await page.locator('.transcript-section.is-active .transcript-title').click();
}

async function storedProgress(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('study-progress-go') ?? '{}'));
}

test.describe('interactive Go study book', () => {
  test('cover lists chapters, labs and progress; Continue opens a chapter', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/');
    await expect(page.locator('.hero-name')).toHaveText('Go');
    await expect(page.getByTestId('continue-link')).toBeVisible();
    await expect(page.locator('.chapter-row')).toHaveCount(16);
    await expect(page.locator('.level-block')).toHaveCount(3);
    await expect(page.locator('.lab-card')).toHaveCount(7);
    await expect(page.locator('.hero-progress')).toContainText('0/16');
    await expect(page.locator('.hero-stats')).toContainText('110');
    await expectNoHorizontalOverflow(page);

    await page.getByTestId('continue-link').click();
    await expect(page).toHaveURL(/#\/lesson\/go-01-toolchain\/packages-are-the-unit-of-compilation$/);
    await expect(page.locator('.chapter-head-title h1')).toHaveText('Toolchain, modules and packages');
    await expect(page.locator('.transcript-section.is-active')).toHaveAttribute(
      'data-section-id',
      'packages-are-the-unit-of-compilation',
    );
    const progress = await storedProgress(page);
    expect(progress.last).toBe('go-01-toolchain');
    expect(progress.resume['go-01-toolchain'].sectionId).toBe('packages-are-the-unit-of-compilation');
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });

  test('accent defaults to #4F8BFF and persists when changed', async ({ page }, testInfo) => {
    await page.goto('/#/');
    const accent = () =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--link').trim());
    expect(await accent()).toBe('#4F8BFF');
    if (testInfo.project.name.startsWith('mobile')) {
      await page.locator('.top-picker-btn').click();
      await page.locator('.top-picker-pop [aria-label="Accent #C5F037"]').click();
    } else {
      await page.locator('.color-picker [aria-label="Accent #C5F037"]').click();
    }
    expect(await accent()).toBe('#C5F037');
    await page.reload();
    expect(await accent()).toBe('#C5F037');
  });

  test('chapter renders highlighted code, steps, focus and word progress', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-01-toolchain/packages-are-the-unit-of-compilation');
    await expect(page.locator('.chapter-head-title h1')).toHaveText('Toolchain, modules and packages');
    await expect(page.locator('.code-panel .tok-kw').first()).toHaveText('package');
    await expect(page.locator('.code-panel .tok-str').filter({ hasText: '"fmt"' })).toHaveCount(1);
    await expect(page.locator('.code-panel .tok-fn').first()).toBeVisible();
    await expect(page.locator('.transcript-section.is-active .tx-word.is-active')).toHaveCount(1);
    await expect(page.getByTestId('step-label')).toHaveText('step 1/7');
    await expect(page.locator('.stage-step-pill')).toHaveText('frame 1/7');

    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 2/7');
    await expect(page.getByTestId('step-back')).toBeEnabled();
    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 3/7');
    await expect(page.locator('.stage-step-pill')).toHaveText('frame 3/7');
    await expect(page.locator('.code-line.is-focused')).not.toHaveCount(0);
    await expect(page.locator('.code-line.is-dimmed')).not.toHaveCount(0);
    await expect(page.locator('.code-status')).toContainText('entry point');
    await expect(page.locator('.code-status')).toContainText('step 3/7');

    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 4/7');
    await expect(page.locator('.code-panel')).toContainText('greet/greet.go');
    await expect(page.locator('.code-status')).toContainText('Library packages expose');

    await page.getByTestId('step-back').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 3/7');
    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 4/7');

    // Scrubber seeks instantly and pauses any playback.
    await page.getByTestId('timeline').fill('2000');
    await expect(page.getByTestId('time-current')).toHaveText('0:02');

    // r restarts the section and starts playback; Space pauses.
    await focusPage(page);
    await page.keyboard.press('r');
    await expect(page.getByTestId('step-label')).toHaveText('step 1/7');
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Pause');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Play');
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });

  test('autoplay runs on the pseudo timer, pauses and advances sections', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-01-toolchain/packages-are-the-unit-of-compilation');

    await page.getByTestId('play-toggle').click();
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Pause');
    await expect
      .poll(async () => page.locator('.transcript-section.is-active .tx-word.is-past').count(), {
        timeout: 8000,
      })
      .toBeGreaterThan(1);
    const activeWords = await page.locator('.transcript-section.is-active .tx-word.is-active').count();
    expect(activeWords).toBe(1);

    await page.getByTestId('play-toggle').click();
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Play');
    const frozen = await page.getByTestId('timeline').inputValue();
    await page.waitForTimeout(700);
    expect(await page.getByTestId('timeline').inputValue()).toBe(frozen);

    // Jump near the end of the section, then let autoplay roll into the next one.
    const max = Number(await page.getByTestId('timeline').getAttribute('max'));
    await page.getByTestId('timeline').fill(String(max - 250));
    await page.getByTestId('play-toggle').click();
    await expect(page.getByTestId('section-count')).toHaveText('02 / 06', { timeout: 6000 });
    await expect(page.locator('.transcript-section.is-active')).toHaveAttribute(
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

  test('outline and keyboard shortcuts navigate sections, steps and home', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-03-slices/the-slice-header');
    await expect(page.getByTestId('section-count')).toHaveText('01 / 08');

    // Outline drawer.
    await page.getByRole('button', { name: /Outline/ }).click();
    await expect(page.locator('.outline-panel')).toBeVisible();
    await expect(page.locator('.outline-item')).toHaveCount(8);
    await page.locator('.outline-item').nth(3).click();
    await expect(page.getByTestId('section-count')).toHaveText('04 / 08');
    await expect(page.locator('.outline-panel')).toHaveCount(0);
    await expect(page.locator('.transcript-section.is-active')).toHaveAttribute(
      'data-section-id',
      'copy-and-three-index-slices',
    );

    // j/k and arrow keys move between sections.
    await focusPage(page);
    await page.keyboard.press('k');
    await expect(page.getByTestId('section-count')).toHaveText('03 / 08');
    await page.keyboard.press('j');
    await expect(page.getByTestId('section-count')).toHaveText('04 / 08');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('section-count')).toHaveText('05 / 08');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('section-count')).toHaveText('04 / 08');

    // Left/right iterate the code animation inside the current block.
    await expect(page.getByTestId('step-label')).toHaveText('step 1/7');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('step-label')).toHaveText('step 2/7');
    await expect(page.getByTestId('section-count')).toHaveText('04 / 08');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('step-label')).toHaveText('step 1/7');

    // G jumps to the checkpoint, gg returns to the first section.
    await page.keyboard.press('G');
    await expect(page.getByTestId('section-count')).toHaveText('08 / 08');
    await expect(page.locator('.checkpoint-panel')).toBeVisible();
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    await expect(page.getByTestId('section-count')).toHaveText('01 / 08');

    // Shortcut sheet opens with ? and closes with Escape.
    await page.keyboard.press('?');
    await expect(page.locator('.shortcuts-panel')).toBeVisible();
    await expect(page.locator('.shortcuts-panel')).toContainText('Keyboard shortcuts');
    await page.keyboard.press('Escape');
    await expect(page.locator('.shortcuts-overlay')).toHaveCount(0);

    // gh goes home.
    await page.keyboard.press('g');
    await page.keyboard.press('h');
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('.hero-name')).toHaveText('Go');
    expect(errors).toEqual([]);
  });

  test('embedded labs are interactive and standalone lab pages link back', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-03-slices/lab-slice');
    const slice = page.locator('.stage-body .lab-shell.lab-slice');
    await expect(slice).toBeVisible();
    await expect(page.locator('.transcript-section.is-active')).toHaveAttribute('data-section-id', 'lab-slice');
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
    await expect(page.locator('.lab-card')).toHaveCount(7);
    await page.locator('.lab-card', { hasText: 'Slice Lab' }).click();
    await expect(page).toHaveURL(/#\/labs\/slice$/);
    await expect(page.locator('.lab-shell.lab-slice')).toBeVisible();
    await page.locator('.lab-related a').first().click();
    await expect(page).toHaveURL(/#\/lesson\/go-03-slices\/lab-slice$/);
    await expect(page.locator('.stage-body .lab-shell.lab-slice')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('checkpoint completion updates progress and persists across reloads', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-03-slices/checkpoint');
    await expect(page.getByTestId('section-count')).toHaveText('08 / 08');
    const radios = page.locator('.checkpoint-panel input[type=radio]');
    await expect(radios).toHaveCount(4);
    await radios.nth(1).check();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(page.locator('.checkpoint-badge')).toHaveText('chapter complete');
    await expect(page.locator('.quiz-explanation')).toBeVisible();
    await expect(page.locator('.chapter-complete-badge')).toHaveText('Completed ✓');
    const progress = await storedProgress(page);
    expect(progress.completed['go-03-slices']).toBe(true);
    expect(progress.quiz['go-03-slices']).toBe(1);

    // Reload: the checkpoint stays passed.
    await page.reload();
    await expect(page.locator('.checkpoint-badge')).toHaveText('chapter complete');
    await expect(page.locator('.quiz-explanation')).toBeVisible();
    await expect(radios.nth(1)).toBeChecked();
    await expect(radios.nth(1)).toBeDisabled();

    // Cover reflects completion and Continue moves to the next chapter.
    await page.goto('/#/');
    await expect(page.locator('.hero-progress')).toContainText('1/16');
    const row = page.locator('[data-chapter-id="go-03-slices"]');
    await expect(row.locator('.chapter-row-progress-text')).toHaveText('Completed');
    await expect(row).toHaveAttribute('href', '#/lesson/go-03-slices');
    await expect(page.getByTestId('continue-link')).toHaveAttribute(
      'href',
      '#/lesson/go-04-interfaces/satisfaction-is-structural',
    );
    await expect(page.getByTestId('continue-link')).toContainText('Interfaces and the type system');
    expect(errors).toEqual([]);
  });

  test('current section is remembered and Continue resumes it', async ({ page }) => {
    await page.goto('/#/lesson/go-01-toolchain');
    await expect(page.getByTestId('section-count')).toHaveText('01 / 06');
    await page.getByRole('button', { name: 'Next section' }).click();
    await expect(page.getByTestId('section-count')).toHaveText('02 / 06');
    await expect(page.locator('.transcript-section.is-active')).toHaveAttribute(
      'data-section-id',
      'go-build-compiles-and-links-a-binary',
    );
    await expect(page).toHaveURL(/#\/lesson\/go-01-toolchain\/go-build-compiles-and-links-a-binary$/);

    await page.reload();
    await expect(page.getByTestId('section-count')).toHaveText('02 / 06');
    await expect(page.locator('.transcript-section.is-active')).toHaveAttribute(
      'data-section-id',
      'go-build-compiles-and-links-a-binary',
    );

    await page.goto('/#/');
    const row = page.locator('[data-chapter-id="go-01-toolchain"]');
    await expect(row.locator('.chapter-row-progress-text')).toContainText('2/6');
    await expect(row).toHaveAttribute(
      'href',
      '#/lesson/go-01-toolchain/go-build-compiles-and-links-a-binary',
    );
    const continueLink = page.getByTestId('continue-link');
    await expect(continueLink).toContainText('Continue · Toolchain, modules and packages');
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
      await page.waitForTimeout(150);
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

  test('autoplay timers stay off while manual steps still work', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/#/lesson/go-01-toolchain/packages-are-the-unit-of-compilation');
    await expect(page.getByTestId('play-toggle')).toBeDisabled();
    await focusPage(page);
    await page.keyboard.press('Space');
    await page.waitForTimeout(600);
    expect(await page.getByTestId('timeline').inputValue()).toBe('0');
    await expect(page.locator('.transcript-section.is-active .tx-word.is-past')).toHaveCount(0);
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Play');

    await page.getByTestId('step-forward').click();
    await expect(page.getByTestId('step-label')).toHaveText('step 2/7');
    await expect(page.locator('.transcript-section.is-active .tx-word.is-active')).toHaveCount(1);
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('step-label')).toHaveText('step 3/7');
    expect(errors).toEqual([]);
  });
});
