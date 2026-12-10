export function getTestStripePublishableKey(
  key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
): string | null {
  return key?.startsWith("pk_test_") ? key : null;
}
