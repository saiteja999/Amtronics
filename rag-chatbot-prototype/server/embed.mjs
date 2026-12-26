/**
 * Local embeddings with all-MiniLM-L6-v2.
 *
 * How a vector is made:
 * 1. Tokenize the text
 * 2. Run tokens through the transformer so each token gets a 384-dim vector
 * 3. Mean-pool those token vectors into one sentence vector
 * 4. L2-normalize so cosine search compares directions
 *
 * Closer vectors (higher cosine similarity, smaller distance) mean more similar
 * meaning. We embed chunks at ingest and the question at chat time, then keep
 * the nearest chunk vectors. The chat LLM (Groq) writes the answer later;
 * this file only builds the search vectors.
 */

import { pipeline } from "@xenova/transformers";

const MODEL = "Xenova/all-MiniLM-L6-v2";

// Cache the model load. The first call downloads weights and can take 1-2 minutes.
let extractorPromise = null;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", MODEL);
  }
  return extractorPromise;
}

/**
 * Mean-pool token vectors, then L2-normalize, so cosine search works as expected.
 * Returns one 384-dim array per input string, in the same order as `texts`.
 */
export async function embedTexts(texts) {
  const extractor = await getExtractor();
  const vectors = [];

  for (const text of texts) {
    const output = await extractor(text, { pooling: "mean", normalize: true });
    vectors.push(Array.from(output.data));
  }

  return vectors;
}
