import Link from "next/link";
export const metadata = { title: "Food delivery terms" };
export default function DeliveryTerms() {
  return (
    <main id="main-content" className="delivery-policy container">
      <span className="eyebrow">FOOD DELIVERY</span>
      <h1>Before you order.</h1>
      <h2>Where we deliver</h2>
      <p>
        We deliver to your chosen address within Ruai, Utawala, Nairobi, and
        Ruiru. Enter your building or house, street or estate, and a nearby
        landmark so the team can locate you. Provide a reachable phone number.
      </p>
      <h2>Prices and payment</h2>
      <p>
        Food orders are charged in USD. Delivery is USD 2 per order. The final
        food subtotal, delivery fee, and total are shown before you continue to
        our payment partner’s secure hosted checkout (Pesapal). Your bank or
        mobile money provider may apply its own conversion fees. We do not
        collect or store your card number or mobile money PIN.
      </p>
      <h2>Order confirmation</h2>
      <p>
        A saved basket or a return from the payment page does not confirm an
        order. We confirm your order only after verifying successful payment.
        Delivery timing is coordinated by the team; the website does not
        guarantee a fixed arrival time.
      </p>
      <h2>Changes or problems</h2>
      <p>
        Contact Mashariki Pavilion promptly with your reference if your address
        is wrong or you need to amend or cancel an order. The team will review
        the order and any applicable cancellation or refund before making a
        change.
      </p>
      <h2>Your details</h2>
      <p>
        We use your name, email, phone number, delivery address, and order notes
        to process payment, communicate about your order, and arrange delivery.
        Your order details are accessible through a private session or with the
        order reference and matching email address.
      </p>
      <Link href="/order-food" className="button">
        Back to the menu ↗
      </Link>
    </main>
  );
}
