import { getFeatureRegistry } from "../services/featureRegistryStore.js";

export const buildLicenseFeaturesForUI = (licenseType) => {
  if (!licenseType?.productId) return [];

  const registry = getFeatureRegistry(licenseType.productId);

  if (!registry) return [];

  const registryMap = Object.fromEntries(
    (registry.features || []).map((f) => [f.featureSlug, f])
  );

  const featureEntries =
    licenseType.features instanceof Map
      ? Array.from(licenseType.features.entries())
      : Object.entries(licenseType.features || {});

  return featureEntries
    .map(([slug, value]) => {
      const meta = registryMap[slug];
      if (!meta) return null;

      // Skip false boolean features
      if (meta.featureType === "boolean" && value !== true) {
        return null;
      }

      let uiLabel = meta.displayName;

      if (meta.featureType === "limit") {
        uiLabel = meta.uiTemplate
          ? meta.uiTemplate.replace("{value}", value)
          : `${value} ${meta.unit}`;
      }

      if (meta.featureType === "boolean") {
        uiLabel = meta.uiTemplate;
      }

      return {
        featureSlug: slug,
        displayName: meta.displayName,
        featureType: meta.featureType,
        unit: meta.unit,
        description: meta.description,
        value: meta.featureType === "limit" ? value : undefined,
        uiLabel,
      };
    })
    .filter(Boolean);
};