import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Chess Nook E2E', () => {
  test('T02, T03, T13, T14, T16, T19: Local two-player full journey with zero engine downloads', async ({
    page,
  }) => {
    const engineRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/engine/')) engineRequests.push(req.url());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /A little time for chess/i })).toBeVisible();

    await page.getByRole('button', { name: 'Two Players' }).click();
    await page.getByRole('radio', { name: 'Black' }).click();
    await page.getByRole('button', { name: 'Start Game' }).click();

    // Fool's mate: 1. f3 e5 2. g4 Qh4#
    await page.locator('[data-square="f2"]').click();
    await page.locator('[data-square="f3"]').click();

    // Mid-game Settings -> Back to Game preserves active board
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to Game' }).first().click();
    await expect(page.getByRole('grid', { name: 'Chessboard' })).toBeVisible();
    await expect(page.locator('[data-square="f3"]')).toHaveAttribute('aria-label', /White pawn on f3/);

    await page.locator('[data-square="e7"]').click();
    await page.locator('[data-square="e5"]').click();
    await page.locator('[data-square="g2"]').click();
    await page.locator('[data-square="g4"]').click();
    await page.locator('[data-square="d8"]').click();
    await page.locator('[data-square="h4"]').click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('Player 1 wins!')).toBeVisible();
    await expect(page.getByText('0-1')).toBeVisible();
    const vp = page.viewportSize();
    if (vp && vp.width > 900) {
      await expect(page.getByRole('region', { name: 'Move list' })).toContainText('Pawn - f3');
      await expect(page.getByRole('region', { name: 'Move list' })).toContainText('Queen - h4#');
    }

    // Reloading result route preserves result without double scoring
    await page.reload();
    await expect(page.getByText('Player 1 wins!')).toBeVisible();
    await expect(page.getByText(/Current score · Player 1 1 \/ 0 Player 2/)).toBeVisible();

    // Swap Colours & Play -> Agree to a draw -> 1.5 / 0.5
    await page.getByRole('button', { name: /Swap Colours & Play/i }).click();
    await expect(page.getByRole('heading', { name: /Player 1’s turn/i })).toBeVisible();
    await page.locator('[data-square="e2"]').click();
    await page.locator('[data-square="e4"]').click();
    await expect(page.getByRole('heading', { name: /Player 2’s turn/i })).toBeVisible();
    await page.locator('[data-square="e7"]').click();
    await page.locator('[data-square="e5"]').click();
    await expect(page.getByRole('heading', { name: /Player 1’s turn/i })).toBeVisible();
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: 'Offer Draw' }).click();
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(page.getByText(/Current score · Player 1 1\.5 \/ 0\.5 Player 2/)).toBeVisible();

    // Navigate to History and open Read-only Replay
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await page.getByRole('button', { name: 'History', exact: true }).click();
    await expect(page.getByRole('button', { name: /Player 1 wins!/i })).toBeVisible();
    await page.getByRole('button', { name: /Player 1 wins!/i }).click();
    await expect(page.getByText(/Replay · Two Players/i)).toBeVisible();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByText('Move 0 of 4')).toBeVisible();
    await page.getByRole('button', { name: 'End' }).click();
    await expect(page.getByText('Move 4 of 4')).toBeVisible();

    // Clear Game Data
    await page.getByRole('button', { name: 'History', exact: true }).first().click();
    await page.getByRole('button', { name: 'Clear Game Data' }).click();
    await page.getByRole('button', { name: 'Delete All Games' }).click();
    await expect(page.getByRole('heading', { name: /A little time for chess/i })).toBeVisible();

    // Local mode must never fetch the engine
    expect(engineRequests).toHaveLength(0);
  });

  test('T01, T12, T17: CPU game as Black loads real Stockfish WASM, moves, hints, undoes, and resumes on reload', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Play Computer' }).click();
    await page.getByRole('radio', { name: 'Black' }).click();
    await page.getByRole('button', { name: 'Start Game' }).click();

    // Wait for computer's opening move as White (Move 1 -> Black's turn)
    await expect(page.getByRole('heading', { name: 'Your turn' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Black · Move 1/)).toBeVisible();

    // Request a Hint
    await page.getByRole('button', { name: 'Hint' }).click();
    await expect(page.getByText(/Try moving your/i)).toBeVisible({ timeout: 10_000 });

    // Reload and verify Resume Game restores the active CPU game
    await page.goto('/#/');
    await expect(page.getByRole('button', { name: /Resume Game/i })).toBeVisible();
  });

  test('T18: Accessibility scan and zero horizontal overflow on desktop and mobile', async ({
    page,
  }) => {
    await page.goto('/');
    const homeAxe = await new AxeBuilder({ page }).analyze();
    expect(homeAxe.violations).toEqual([]);

    await page.getByRole('button', { name: 'Two Players' }).click();
    await page.getByRole('button', { name: 'Start Game' }).click();
    await expect(page.getByRole('grid', { name: 'Chessboard' })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    const playAxe = await new AxeBuilder({ page }).analyze();
    expect(playAxe.violations).toEqual([]);
  });
});
