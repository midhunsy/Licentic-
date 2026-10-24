import { getFeatureRegistry } from "../services/featureRegistryStore.js";

function resolveFeatureMeta(slug, productId) {
  if (productId) {
    const productFeatures = getFeatureRegistry(productId);
    const match = (productFeatures?.features || []).find(
      (f) => f.featureSlug === slug
    );
    if (match) {
      return {
        displayName: match.displayName,
        featureType: match.featureType,
        unit: match.unit ?? null,
        uiTemplate: match.uiTemplate ?? null,
        description: match.description ?? null,
      };
    }
  }

  return {
    displayName: slug,
    featureType: "limit",
    unit: null,
    uiTemplate: null,
    description: null,
  };
}

export function buildDashboardResponse(license) {
  const productId = license.productId?._id ?? license.productId ?? null;

  const limits =
    license.maxLimits instanceof Map
      ? license.maxLimits
      : new Map(Object.entries(license.maxLimits ?? {}));

  const usage =
    license.usage instanceof Map
      ? license.usage
      : new Map(Object.entries(license.usage ?? {}));

  const dashboard = {};

  for (const [slug, max] of limits.entries()) {
    const meta      = resolveFeatureMeta(slug, productId);
    const used      = usage.get(slug) ?? 0;
    const remaining = Math.max(0, max - used);

    if (meta.featureType !== "limit") continue;

    const uiLabel = meta.uiTemplate
      ? meta.uiTemplate.replace("{value}", max)
      : `${max} ${meta.unit ?? ""}`.trim();

    dashboard[slug] = {
      displayName:  meta.displayName,
      unit:         meta.unit,
      used,
      max,
      remaining,
      limitReached: used >= max,
    };
  }

  return dashboard;
}