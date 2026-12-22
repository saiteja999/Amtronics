import { pipeline } from "@xenova/transformers";

const MODEL = "Xenova/all-MiniLM-L6-v2";

let extractorPromise = null;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", MODEL);
  }
  return extractorPromise;
}

/** Mean-pool + L2-normalize → 384-dim vector compatible with existing Supabase schema. */
export async function embedTexts(texts) {
  const extractor = await getExtractor();
  const vectors = [];

  for (const text of texts) {
    const output = await extractor(text, { pooling: "mean", normalize: true });
    vectors.push(Array.from(output.data));
  }

  return vectors;
}
