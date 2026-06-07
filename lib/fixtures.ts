import { test as base } from '@playwright/test';
import { LoginPage } from './pages/LoginPage';
import { LtlShipPage } from './pages/LtlShipPage';
import { DuvallPage } from './pages/DuvallPage';
import { DuvallLtlPage } from './pages/DuvallLtlPage';
import { ShipmentBoardPage } from './pages/ShipmentBoardPage';
import { TlShipPage } from './pages/TlShipPage';

type PageFixtures = {
  loginPage: LoginPage;
  ltlShipPage: LtlShipPage;
  duvallPage: DuvallPage;
  duvallLtlPage: DuvallLtlPage;
  shipmentBoardPage: ShipmentBoardPage;
  tlShipPage: TlShipPage;
};

export const test = base.extend<PageFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  ltlShipPage: async ({ page }, use) => {
    await use(new LtlShipPage(page));
  },

  duvallPage: async ({ page }, use) => {
    await use(new LpsPage(page));
  },

  duvallLtlPage: async ({ page }, use) => {
    await use(new LpsLtlPage(page));
  },

  shipmentBoardPage: async ({ page }, use) => {
    await use(new ShipmentBoardPage(page));
  },

  tlShipPage: async ({ page }, use) => {
    await use(new TlShipPage(page));
  },

  // ── Framework hooks (via page fixture override) ──
  page: async ({ page, context }, use) => {
    // beforeEach: page is already created by Playwright
    await use(page);

    // afterEach: close the page to release resources
    await page.close();
  },
});

export { expect } from '@playwright/test';
