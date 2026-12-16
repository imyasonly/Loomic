import type { Database } from "@loomic/shared";

import { getServerBaseUrl } from "./env";
import type { HomeExampleCategory, InputMention } from "./home-example-seeds";
import { homeExampleSeedCategories } from "./home-example-seeds";

type HomeExampleCategoryRow =
  Database["public"]["Tables"]["home_example_categories"]["Row"];
type HomeExampleExampleRow =
  Database["public"]["Tables"]["home_example_examples"]["Row"];

export function mapHomeExampleRows(
  categories: HomeExampleCategoryRow[],
  examples: HomeExampleExampleRow[],
): HomeExampleCategory[] {
  const examplesByCategory = new Map<string, HomeExampleExampleRow[]>();

  for (const example of examples) {
    const group = examplesByCategory.get(example.category_key) ?? [];
    group.push(example);
    examplesByCategory.set(example.category_key, group);
  }

  return [...categories]
    .sort((left, right) => left.sort_order - right.sort_order)
    .map((category) => ({
      key: category.key,
      label: category.label,
      dataType: category.data_type,
      ...(category.accent === "special"
        ? { accent: "special" as const }
        : {}),
      examples: [...(examplesByCategory.get(category.key) ?? [])]
        .sort((left, right) => left.sort_order - right.sort_order)
        .map((example) => ({
          title: example.title,
          prompt: example.prompt,
          previewImages: Array.isArray(example.image_urls) ? example.image_urls : [],
          inputMentions: (Array.isArray(example.input_mentions)
            ? example.input_mentions
            : []) as InputMention[],
        })),
    }));
}

export async function loadHomeExampleCategories(): Promise<HomeExampleCategory[]> {
  try {
    const res = await fetch(`${getServerBaseUrl()}/api/home/examples`);
    if (!res.ok) return homeExampleSeedCategories;
    const data = (await res.json()) as {
      categories?: HomeExampleCategoryRow[];
      examples?: HomeExampleExampleRow[];
    };
    const mapped = mapHomeExampleRows(data.categories ?? [], data.examples ?? []);
    const hasAnyExample = mapped.some((c) => c.examples.length > 0);
    return hasAnyExample ? mapped : homeExampleSeedCategories;
  } catch {
    return homeExampleSeedCategories;
  }
}
