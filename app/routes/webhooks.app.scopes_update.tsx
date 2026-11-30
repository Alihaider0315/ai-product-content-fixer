import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import db from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  const current = (payload as any)?.current as string[] | undefined;
  if (session && current) {
    await db.session.update({
      where: { id: session.id },
      data: { scope: current.join(",") },
    });
  }
  return new Response();
};
