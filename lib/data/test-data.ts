/**
 * Test Data — Centralized input data for all tests.
 *
 * Credentials come from .env (plain text for local dev, encrypted with enc: prefix for CI).
 * Business data comes from test-data/test-data.xlsx (Excel workbook).
 *
 * Target application: duvallapp (rating)
 *   URL: https://subdomain.duvallapp.com/directory/
 *
 * The Excel workbook has one sheet per data category:
 *   // TODO: add app test data rows once sheets are defined
 *   - (future) "appp-orders" : app order scenarios
 *
 * Business/QA team maintains data in Excel — no code changes needed.
 */

import dotenv from 'dotenv';
// import fs from 'fs';    // re-enable when API service URL resolution is restored
// import path from 'path'; // re-enable when API service URL resolution is restored
import { resolveSecret } from '../utils/crypto';
// import { randomDigits } from '../utils/generators'; // re-enable for TL order random IDs
// import { readSheet, readSheetFromFile } from './data-loader'; // re-enable when sheets are defined
dotenv.config();

// ── Credentials (from .env — supports encrypted values) ──

export const credentials = {
  username: resolveSecret(process.env.TEST_USERNAME || ''),
  password: resolveSecret(process.env.TEST_PASSWORD || ''),
};

// ── LPS / GTZmanage Credentials (from .env) ──────────────────────────────────

export const duvallCredentials = {
  username: resolveSecret(process.env.DUVALL_TEST_USERNAME || ''),
  password: resolveSecret(process.env.DUVALL_TEST_PASSWORD || ''),
};

// ── ltl Order Row — NOT IN SCOPE for duvallapp; kept for reference ──
// TODO: replace with duvallapp-specific row types once sheets are defined

/* eslint-disable @typescript-eslint/no-unused-vars */
export interface LtlOrderRow {
  customer_search: string;
  customer_option: string;
  origin_zip: string;
  origin_option: string;
  destination_zip: string;
  destination_option: string;
  commodity: string;
  hu_count: string;
  piece_count: string;
  class: string;
  nmfc: string;
  weight: string;
  height: string;
}

/**
 * Load all LTL order rows from the "ltl-orders" sheet.
 * NOT IN SCOPE for duvallapp— commented out until data sheet is defined.
 */
// export function getLtlOrders(): LtlOrderRow[] {
//   return readSheet<LtlOrderRow>('ltl-orders');
// }

// ── TL Order Row — NOT IN SCOPE for duvallapp; kept for reference ──

export interface TlOrderRow {
  customer_search: string;
  customer_option: string;
  service_type: string;
  shipment_type: string;
  eqipment_type: string;
  equipment_length: string;
  origin_zip: string;
  origin_option: string;
  destination_zip: string;
  destination_option: string;
  commodity: string;
  pallet_count: string;
  piece_count: string;
  length: string;
  width: string;
  weight: string;
  height: string;
  identifier_type: string;
  identifier_value: string;
  cost: string;
  revenue: string;
}

/**
 * Load all TL order rows — NOT IN SCOPE for duvallapp.
 */
// export function getTlOrders(): TlOrderRow[] {
//   const filePath = require('path').resolve(__dirname, '..', '..', 'test-data', 'test-data-tl.xlsx');
//   const rows = readSheetFromFile<TlOrderRow>(filePath, 'tl-orders');
//   return rows.map(row => ({ ...row, identifier_value: randomDigits(10) }));
// }

// ── Legacy single-object export — NOT IN SCOPE for duvallapp ──
// Uncomment and restore once duvallapp data sheets are defined.
// const firstRow = getLtlOrders()[0];
// export const ltlOrder = { ... };

// ────────────────────────────────────────────────────────────────────────
// API Testing — NOT IN SCOPE for duvallapp
// Archived: PythonTests/environmentVariables.json moved to archive/
// Restore via archive/api-tests when API scope is re-added.
// ────────────────────────────────────────────────────────────────────────

// export type ServiceName = 'quote' | 'order' | 'address' | ...;
// export function getServiceBaseUrl(service: ServiceName): string { ... }

// ────────────────────────────────────────────────────────────────────────
// API Testing — Test Customer Registry — NOT IN SCOPE for duvallapp
// Restore from archive/api-tests when API scope is re-added.
// ────────────────────────────────────────────────────────────────────────

// export interface TestCustomer { ... }
// export const TEST_CUSTOMERS = { ... };
// export const DEFAULT_CUSTOMER = TEST_CUSTOMERS.duvallCustomer;

// ── Known test carriers — NOT IN SCOPE for duvallapp ──────────────────────────
// export const TEST_CARRIERS = { ... };
