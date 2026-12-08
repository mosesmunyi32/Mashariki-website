import { OrderLookup } from "@/components/order-access";
export const metadata = { title: "Find your food order" };
export default function ManageFoodOrder() {
  return (
    <main id="main-content" className="order-access-page container">
      <div className="checkout-panel">
        <span className="eyebrow">YOUR MASHARIKI DELIVERY</span>
        <h1>Find your food order.</h1>
        <p>
          Enter the order reference and email address used at checkout to see
          your delivery details, payment status, and receipt.
        </p>
        <OrderLookup />
      </div>
    </main>
  );
}
