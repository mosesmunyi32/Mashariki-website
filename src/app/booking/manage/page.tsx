import { OrderLookup } from "@/components/order-access";
export const metadata = { title: "Manage your booking" };
export default function ManageFoodOrder() {
  return (
    <main id="main-content" className="order-access-page container">
      <div className="checkout-panel">
        <span className="eyebrow">YOUR MASHARIKI BOOKING</span>
        <h1>Find your booking.</h1>
        <p>
          Enter the reference (MPR- for rooms, MPF- for food orders) and the
          email address used at checkout to see your details and payment status.
        </p>
        <OrderLookup />
      </div>
    </main>
  );
}
