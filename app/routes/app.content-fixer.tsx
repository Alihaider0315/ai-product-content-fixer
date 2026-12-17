import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { useFetcher, useLoaderData } from "@remix-run/react";
import {
  Badge,
  BlockStack,
  Button,
  Card,
  InlineStack,
  Layout,
  Page,
  Text,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import {
  auditProduct,
  generateProductContent,
  type ProductInput,
} from "../lib/ai-content.server";

const PRODUCTS_QUERY = `#graphql
  query ContentFixerProducts {
    products(first: 50) {
      nodes {
        id
        title
        descriptionHtml
        vendor
        productType
        tags
        seo { title description }
        images(first: 10) { nodes { id altText url } }
      }
    }
  }`;

function toProductInput(node: any): ProductInput {
  return {
    id: node.id,
    title: node.title,
    descriptionHtml: node.descriptionHtml,
    vendor: node.vendor,
    productType: node.productType,
    tags: node.tags ?? [],
    seo: node.seo ?? null,
    images: (node.images?.nodes ?? []).map((i: any) => ({
      id: i.id,
      altText: i.altText,
      url: i.url,
    })),
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const response = await admin.graphql(PRODUCTS_QUERY);
  const json: any = await response.json();
  const products = (json?.data?.products?.nodes ?? [])
    .map((node: any) => {
      const product = toProductInput(node);
      return { ...product, issues: auditProduct(product) };
    })
    // Worst content first, so the merchant fixes what matters most.
    .sort((a: any, b: any) => b.issues.length - a.issues.length);
  const issueCounts = new Map<string, number>();
  for (const p of products) {
    for (const issue of p.issues) issueCounts.set(issue, (issueCounts.get(issue) ?? 0) + 1);
  }
  const topIssue = [...issueCounts.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const summary = {
    checked: products.length,
    needFixes: products.filter((p: any) => p.issues.length > 0).length,
    totalIssues: products.reduce((n: number, p: any) => n + p.issues.length, 0),
    topIssue: topIssue ? { label: topIssue[0], count: topIssue[1] } : null,
  };
  return {
    products,
    summary,
    aiConfigured: Boolean(process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const productId = String(form.get("productId") ?? "");
  if (!productId) return { ok: false, error: "Missing productId" };

  // Re-fetch the single product so the fix always uses fresh data.
  const response = await admin.graphql(
    `#graphql
    query ContentFixerProduct($id: ID!) {
      product(id: $id) {
        id title descriptionHtml vendor productType tags
        seo { title description }
        images(first: 10) { nodes { id altText url } }
      }
    }`,
    { variables: { id: productId } },
  );
  const json: any = await response.json();
  if (!json?.data?.product) return { ok: false, error: "Product not found" };

  const product = toProductInput(json.data.product);
  const generated = await generateProductContent(product);

  // 1) Description + SEO in one productUpdate (Admin GraphQL 2025-01:
  //    ProductInput supports descriptionHtml and seo).
  const update = await admin.graphql(
    `#graphql
    mutation ContentFixerProductUpdate($product: ProductUpdateInput!) {
      productUpdate(product: $product) {
        product { id title }
        userErrors { field message }
      }
    }`,
    {
      variables: {
        product: {
          id: product.id,
          descriptionHtml: generated.descriptionHtml,
          seo: { title: generated.seoTitle, description: generated.seoDescription },
        },
      },
    },
  );
  const updateJson: any = await update.json();
  const userErrors = updateJson?.data?.productUpdate?.userErrors ?? [];
  if (userErrors.length) {
    return { ok: false, error: userErrors.map((e: any) => e.message).join("; ") };
  }

  // 2) Image alt text. Alt text lives on the product's media/files, not on
  //    ProductInput, so it is written with fileUpdate (one entry per image
  //    file id). Product images returned above are MediaImage ids in
  //    current API versions; on versions where `images` returns legacy
  //    Image ids, fileUpdate rejects them - in that case we skip alt text
  //    and report the suggestions back to the UI instead of failing the fix.
  let altTextApplied = 0;
  if (generated.imageAltTexts.length) {
    try {
      const fileUpdate = await admin.graphql(
        `#graphql
        mutation ContentFixerFileUpdate($files: [FileUpdateInput!]!) {
          fileUpdate(files: $files) {
            files { id }
            userErrors { field message }
          }
        }`,
        {
          variables: {
            files: generated.imageAltTexts.map((a) => ({ id: a.imageId, alt: a.altText })),
          },
        },
      );
      const fileJson: any = await fileUpdate.json();
      const fileErrors = fileJson?.data?.fileUpdate?.userErrors ?? [];
      if (!fileErrors.length) altTextApplied = generated.imageAltTexts.length;
    } catch {
      altTextApplied = 0; // suggestions still returned below
    }
  }

  // 3) Record what was fixed in a metafield (write_metafields scope),
  //    useful for reporting / App Store review demo.
  await admin.graphql(
    `#graphql
    mutation ContentFixerMetafields($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id }
        userErrors { field message }
      }
    }`,
    {
      variables: {
        metafields: [
          {
            ownerId: product.id,
            namespace: "content_fixer",
            key: "last_fix",
            type: "single_line_text_field",
            value: `${new Date().toISOString()} via ${generated.source}`,
          },
        ],
      },
    },
  );

  return {
    ok: true,
    productId: product.id,
    source: generated.source,
    altTextApplied,
    altTextSuggestions: generated.imageAltTexts,
    seoTitle: generated.seoTitle,
    seoDescription: generated.seoDescription,
  };
};

export default function ContentFixerPage() {
  const { products, summary, aiConfigured } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const busyId = fetcher.state !== "idle" ? String(fetcher.formData?.get("productId") ?? "") : "";

  return (
    <Page>
      <TitleBar title="AI Product Content Fixer" />
      <Layout>
        <Layout.Section>
          <BlockStack gap="400">
            <Card>
              <BlockStack gap="200">
                <Text as="h2" variant="headingMd">Product content quality</Text>
                <Text as="p" variant="bodyMd">
                  {aiConfigured
                    ? "AI mode is on (your own API key). Fix writes a new description, SEO title/meta and image alt text."
                    : "Fallback template mode (no AI key set). Fix still writes a complete description, SEO title/meta and image alt text using built-in rules - add OPENAI_API_KEY or ANTHROPIC_API_KEY for AI copy."}
                </Text>
                <Text as="p" variant="bodyMd">
                  {summary.checked === 0
                    ? "No products checked yet."
                    : summary.needFixes === 0
                      ? `All ${summary.checked} checked products look good — no content issues found.`
                      : `${summary.needFixes} of ${summary.checked} checked products need fixes (${summary.totalIssues} issue${summary.totalIssues > 1 ? "s" : ""} total${summary.topIssue ? `; most common: ${summary.topIssue.label.toLowerCase()} on ${summary.topIssue.count}` : ""}). Worst first below.`}
                </Text>
                {fetcher.data?.ok ? (
                  <Text as="p" variant="bodyMd">
                    Fixed via {fetcher.data.source}. Alt text applied: {fetcher.data.altTextApplied}.
                  </Text>
                ) : null}
                {fetcher.data && !fetcher.data.ok ? (
                  <Text as="p" variant="bodyMd" tone="critical">{fetcher.data.error}</Text>
                ) : null}
              </BlockStack>
            </Card>

            {products.length === 0 ? (
              <Card><Text as="p" variant="bodyMd">No products found in this store yet.</Text></Card>
            ) : (
              products.map((product: any) => (
                <Card key={product.id}>
                  <BlockStack gap="300">
                    <InlineStack align="space-between" blockAlign="center">
                      <Text as="h3" variant="headingMd">{product.title}</Text>
                      {product.issues.length === 0 ? (
                        <Badge tone="success">Looks good</Badge>
                      ) : (
                        <Badge tone="attention">{`${product.issues.length} issue${product.issues.length > 1 ? "s" : ""}`}</Badge>
                      )}
                    </InlineStack>
                    {product.vendor ? <Text as="p" variant="bodySm">{product.vendor}{product.productType ? ` - ${product.productType}` : ""}</Text> : null}
                    <InlineStack gap="200">
                      {product.issues.map((issue: string) => (
                        <Badge key={issue} tone="warning">{issue}</Badge>
                      ))}
                    </InlineStack>
                    <InlineStack>
                      <Button
                        variant="primary"
                        loading={busyId === product.id}
                        disabled={product.issues.length === 0}
                        onClick={() => fetcher.submit({ productId: product.id }, { method: "POST" })}
                      >
                        Fix content
                      </Button>
                    </InlineStack>
                  </BlockStack>
                </Card>
              ))
            )}
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
