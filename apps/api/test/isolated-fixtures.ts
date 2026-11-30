// Deterministic, synthetic rows only. Order follows the actual foreign-key graph.
export type FixtureRow = Record<string, string | number | boolean | null>;
export const fixtureId = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`;
const at = '2026-01-01T00:00:00Z';
const id = fixtureId;
const base = (n: number) => ({ id: id(n), updated_at: at });
export const fixtures: [string, FixtureRow][] = [
  ['user', { ...base(1), auth_id: id(101), email: 'customer@isolated.invalid', role: 'CUSTOMER' }],
  ['address', { ...base(2), user_id: id(1), recipient_name: 'Synthetic Customer', line1: '1 Test Street', city: 'Test City', postal_code: '00000', country_code: 'US' }],
  ['brand', { ...base(3), name: 'Test Brand', slug: 'test-brand' }],
  ['category', { ...base(4), name: 'Test Category', slug: 'test-category', status: 'DRAFT' }],
  ['product', { ...base(5), name: 'Synthetic Product', slug: 'test-product', status: 'DRAFT', brand_id: id(3) }],
  ['product_category', { product_id: id(5), category_id: id(4) }],
  ['product_image', { ...base(6), product_id: id(5), storage_path: 'synthetic/image.png', alt_text: 'Synthetic image', position: 0 }],
  ['product_option', { ...base(7), product_id: id(5), name: 'Color', position: 0 }],
  ['product_option_value', { ...base(8), option_id: id(7), value: 'Blue', position: 0 }],
  ['product_variant', { ...base(9), product_id: id(5), sku: 'SYNTHETIC-SKU', price: '10.00', currency: 'USD', status: 'ACTIVE', is_default: true, option_signature: 'synthetic-v1' }],
  ['variant_option_value', { variant_id: id(9), option_value_id: id(8) }],
  ['inventory_item', { ...base(10), variant_id: id(9), quantity_on_hand: 10, quantity_reserved: 1 }],
  ['cart', { ...base(11), user_id: id(1), status: 'ACTIVE' }],
  ['cart_item', { ...base(12), cart_id: id(11), variant_id: id(9), quantity: 1 }],
  ['checkout_attempt', { ...base(13), user_id: id(1), cart_id: id(11), cart_revision: 0, idempotency_key: 'synthetic-checkout', request_fingerprint: 'a'.repeat(64), fingerprint_version: 1, request_snapshot: '{}', status: 'RECEIVED' }],
  ['order', { ...base(14), order_number: 'TEST-0001', user_id: id(1), source_cart_id: id(11), status: 'PENDING_PAYMENT', currency: 'USD', subtotal: '10.00', discount_total: '0.00', grand_total: '10.00' }],
  ['inventory_reservation', { ...base(15), inventory_item_id: id(10), checkout_attempt_id: id(13), order_id: id(14), quantity: 1, status: 'ACTIVE', expires_at: '2026-01-01T00:30:00Z' }],
  ['inventory_movement', { id: id(16), inventory_item_id: id(10), quantity_delta: 10, reason: 'RECEIPT', order_id: id(14), reservation_id: id(15), actor_user_id: id(1) }],
  ['order_item', { id: id(17), order_id: id(14), variant_id: id(9), product_name_snapshot: 'Synthetic Product', sku_snapshot: 'SYNTHETIC-SKU', options_snapshot: '{}', unit_price: '10.00', quantity: 1, line_total: '10.00', currency: 'USD' }],
  ['order_address', { id: id(18), order_id: id(14), recipient_name: 'Synthetic Customer', line1: '1 Test Street', city: 'Test City', postal_code: '00000', country_code: 'US' }],
  ['payment', { ...base(19), order_id: id(14), provider: 'STRIPE', amount: '10.00', currency: 'USD', status: 'PENDING' }],
  ['payment_event', { id: id(20), provider: 'STRIPE', provider_event_id: 'evt_synthetic_1', provider_object_id: 'pi_synthetic', payment_id: id(19), event_type: 'synthetic.receipt', processing_status: 'RECEIVED' }],
];

// Independent graph prefixes give denied API inserts valid, non-conflicting parents.
export function fixtureGraph(offset: number): [string, FixtureRow][] {
  return fixtures.map(([table, row]) => [table, Object.fromEntries(Object.entries(row).map(([column, value]) => {
    if (typeof value === 'string' && /^00000000-0000-4000-8000-\d{12}$/.test(value)) return [column, fixtureId(Number(value.slice(-12)) + offset)];
    if (['slug', 'sku', 'order_number', 'idempotency_key', 'provider_event_id'].includes(column)) return [column, `${value}-${offset}`];
    return [column, value];
  }))]);
}
