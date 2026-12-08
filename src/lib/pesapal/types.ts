import { z } from "zod";
// Shapes checked against the Pesapal API 3.0 docs and a live sandbox run on
// 2026-12-08. Pesapal returns `status` as a string ("200"/"500") and amounts as
// decimal major units.
const pesapalError = z
  .object({
    error_type: z.string().nullish(),
    type: z.string().nullish(),
    code: z.string().nullish(),
    message: z.string().nullish(),
  })
  .passthrough()
  .nullish();
export const tokenResponse = z.object({
  token: z.string().nullish(),
  expiryDate: z.string().nullish(),
  error: pesapalError,
  status: z.string().nullish(),
});
export const registerIpnResponse = z.object({
  url: z.string().nullish(),
  ipn_id: z.string().nullish(),
  ipn_status: z.number().nullish(),
  error: pesapalError,
  status: z.string().nullish(),
});
export const ipnListResponse = z.array(
  z.object({ url: z.string(), ipn_id: z.string() }).passthrough(),
);
export const submitOrderResponse = z.object({
  order_tracking_id: z.string().nullish(),
  merchant_reference: z.string().nullish(),
  redirect_url: z.string().nullish(),
  error: pesapalError,
  status: z.string().nullish(),
});
export const transactionStatusResponse = z.object({
  payment_method: z.string().nullish(),
  amount: z.number().nullish(),
  created_date: z.string().nullish(),
  confirmation_code: z.string().nullish(),
  order_tracking_id: z.string().nullish(),
  payment_status_description: z.string().nullish(),
  description: z.string().nullish(),
  message: z.string().nullish(),
  payment_account: z.string().nullish(),
  status_code: z.number().nullish(),
  merchant_reference: z.string().nullish(),
  currency: z.string().nullish(),
  error: pesapalError,
  status: z.string().nullish(),
});
export type TransactionStatusResponse = z.infer<
  typeof transactionStatusResponse
>;
export const refundResponse = z
  .object({
    status: z.union([z.string(), z.number()]).nullish(),
    message: z.string().nullish(),
    error: z.unknown().optional(),
  })
  .passthrough();
export const cancelOrderResponse = z
  .object({
    status: z.union([z.string(), z.number()]).nullish(),
    message: z.string().nullish(),
  })
  .passthrough();
export type SubmitOrderInput = {
  id: string;
  currency: "KES" | "USD";
  amount: number;
  description: string;
  callback_url: string;
  cancellation_url?: string;
  notification_id: string;
  redirect_mode?: "TOP_WINDOW" | "PARENT_WINDOW";
  billing_address: {
    email_address?: string;
    phone_number?: string;
    country_code?: string;
    first_name?: string;
    last_name?: string;
  };
};
