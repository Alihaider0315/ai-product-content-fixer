import type { LoaderFunctionArgs } from "@remix-run/node";
import { BlockStack, Card, Layout, Link, Page, Text } from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return null;
};

export default function Index() {
  return (
    <Page>
      <TitleBar title="AI Product Content Fixer" />
      <BlockStack gap="500">
        <Layout>
          <Layout.Section>
            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">Fix thin product content in one click</Text>
                <Text as="p" variant="bodyMd">
                  This app audits your products for missing or short descriptions,
                  missing image alt text and missing SEO title / meta description -
                  then generates and writes back complete content for each product.
                </Text>
                <Text as="p" variant="bodyMd">
                  Open the <Link url="/app/content-fixer" removeUnderline>Content Fixer</Link> page
                  to see every product&apos;s issues and fix them. It works with no AI key
                  (built-in template generator) and gets smarter when you add your own
                  OPENAI_API_KEY or ANTHROPIC_API_KEY.
                </Text>
              </BlockStack>
            </Card>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
