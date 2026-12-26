export const PRODUCT = {
  brand: 'SEVEN GREENS',
  name: 'reCharge PROTEIN Flour',
  shortName: 'Seven Greens reCharge Protein Flour',
  category: 'High-Protein Fitness Food',
  packagingTagline: 'High Protein Fitness Fuel',
  packageSize: '1KG',
  unitPrice: 15000,
  proteinClaim: '70% High Protein',
  businessPhoneDisplay: '08033746034',
  businessPhoneIntl: '2348033746034',
  businessPhoneTel: '+2348033746034',
  imageUrl: '/assets/aistudio/IMG-20261226-WA0009_4b00f762.jpg',
  imageAlt: 'Seven Greens reCharge Protein Flour 1KG stand-up burgundy pouch with 70% High Protein label',
  highlights: [
    'Rich in Fiber & Protein',
    'Boost Energy & Strength',
    'Provides Healthy Fat',
    'Supports Appetite',
  ],
  packagingLabels: ['DRY', 'HEALTHY', 'Best Seller'],
} as const;

export const NIGERIAN_STATES = [
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'FCT - Abuja',
  'Gombe',
  'Imo',
  'Jigawa',
  'Kaduna',
  'Kano',
  'Katsina',
  'Kebbi',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Sokoto',
  'Taraba',
  'Yobe',
  'Zamfara',
] as const;

export interface OrderFormData {
  fullName: string;
  phoneNumber: string;
  whatsappNumber: string;
  sameAsPhone: boolean;
  deliveryAddress: string;
  state: string;
  city: string;
  quantity: number;
}

export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
}

export function sanitizeQuantity(qty: number): number {
  if (!Number.isFinite(qty) || qty < 1) return 1;
  if (qty > 99) return 99;
  return Math.floor(qty);
}

export function buildWhatsAppOrderMessage(order: OrderFormData): string {
  const quantity = sanitizeQuantity(order.quantity);
  const subtotal = quantity * PRODUCT.unitPrice;
  const effectiveWhatsApp = order.sameAsPhone
    ? order.phoneNumber.trim()
    : order.whatsappNumber.trim();

  const lines = [
    `Hello Seven Greens, I would like to place an order:`,
    ``,
    `Customer Name: ${order.fullName.trim()}`,
    `Phone Number: ${order.phoneNumber.trim()}`,
    `WhatsApp Number: ${effectiveWhatsApp}`,
    ``,
    `Product: ${PRODUCT.shortName} (${PRODUCT.packageSize})`,
    `Quantity: ${quantity} ${quantity === 1 ? 'pack' : 'packs'}`,
    `Unit Price: ${formatNaira(PRODUCT.unitPrice)}`,
    `Subtotal: ${formatNaira(subtotal)}`,
    `Delivery Fee: To be confirmed based on location`,
    `Total Amount: ${formatNaira(subtotal)} + delivery fee`,
    ``,
    `Delivery Address: ${order.deliveryAddress.trim()}`,
    `City: ${order.city.trim()}`,
    `State: ${order.state}`,
    ``,
    `Please confirm availability, delivery fee, and payment details. Thank you.`,
  ];

  return lines.join('\n');
}

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${PRODUCT.businessPhoneIntl}?text=${encodeURIComponent(message)}`;
}

export function buildGeneralWhatsAppUrl(): string {
  const msg = `Hello Seven Greens, I have a question about ${PRODUCT.shortName} (${PRODUCT.packageSize}, ${formatNaira(PRODUCT.unitPrice)}).`;
  return buildWhatsAppUrl(msg);
}
