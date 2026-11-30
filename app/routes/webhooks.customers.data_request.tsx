import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // GDPR customers/data_request: Shopify notifies the app that a customer
  // has requested their personal data from the shop, and the app must tell
  // the shop what data it holds for that customer.
  // This app stores no customer personal data (it only reads and writes
  // product content and keeps shop sessions), so there is nothing to
  // export. Acknowledging with a 200 response is all that is required.
  return new Response();
};
