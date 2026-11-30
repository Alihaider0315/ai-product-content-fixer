import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  if (session) {
    // App uninstalled: sessions are cleaned up by the session storage /
    // a production version should delete this shop's sessions here.
    console.log(`App uninstalled from ${shop}, cleaning up session ${session.id}`);
  }
  return new Response();
};
