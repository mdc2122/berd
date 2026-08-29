import type { RuntimeConfig, RuntimeGooseConfig } from "./schema";
import { normalizeConcreteModelId } from "@/shared/lib/modelIdentity";

export interface GooseProviderSelection {
  providerId?: string | null;
  modelId?: string | null;
}

export interface ManagedGooseProviderSelection {
  providerId: string;
  modelId: string | undefined;
}

export interface ManagedGooseProviderResolutionContext {
  /** Raw, refreshed model ids for the resolved target provider. */
  targetModelIds?: ReadonlySet<string>;
  /** True only when targetModelIds came from a successful provider refresh. */
  targetInventoryValidated?: boolean;
}

const DATABRICKS_V2_PROVIDER_ID = "databricks_v2";

/**
 * Runtime model providers define provider policy and curated model metadata.
 * An empty list is the public/BYO contract: Berd does not own provider
 * selection. A non-empty list is a provider allowlist; its model inventory is
 * advisory and must not constrain models discovered from upstream providers.
 */
export function hasManagedGooseProviderPolicy(
  config: Pick<RuntimeConfig, "goose">,
): boolean {
  return config.goose.modelProviders.length > 0;
}

function defaultManagedProviderId(goose: RuntimeGooseConfig): string {
  const providerId = goose.defaultModelProviderId;
  if (!providerId) {
    throw new Error(
      "Managed Goose provider policy has no declared default provider.",
    );
  }
  return providerId;
}

/**
 * Resolve a Goose provider/model against runtime policy.
 *
 * - `null` means policy is unrestricted; the caller must preserve its values.
 * - Allowed providers and all of their upstream-discovered models stay selected.
 * - Disallowed/missing providers move to the runtime default provider.
 * - Existing model selections survive provider migration only when the
 *   migration target declares them (curated metadata or validated upstream
 *   inventory). Foreign ids fall back to the configured default, whose
 *   inventory entry is recommendation metadata.
 */
export function resolveManagedGooseProviderSelection(
  config: Pick<RuntimeConfig, "goose">,
  selection: GooseProviderSelection,
  context: ManagedGooseProviderResolutionContext = {},
): ManagedGooseProviderSelection | null {
  const { goose } = config;
  if (goose.modelProviders.length === 0) {
    return null;
  }

  const configuredProviderId = goose.modelProviders.find(
    (provider) => provider.id === selection.providerId,
  )?.id;
  const providerId = configuredProviderId ?? defaultManagedProviderId(goose);
  const selectionModelId = normalizeConcreteModelId(selection.modelId);
  const defaultModelId = normalizeConcreteModelId(goose.defaultModelId);

  // Model ids are provider-scoped. Preserve the selected model only when the
  // provider stays selected, or when the migration target declares it
  // (curated metadata or validated upstream inventory). Otherwise fall back
  // to the configured default: carrying a foreign model id into the default
  // provider persists unusable goose defaults (e.g. cursor-acp +
  // zai-glm53flash-max, which cursor-agent rejects with "Invalid model
  // value", surfacing as "Provider not set" on every subsequent session).
  let modelId: string | undefined;
  if (configuredProviderId != null) {
    modelId = selectionModelId ?? defaultModelId;
  } else {
    const targetProvider = goose.modelProviders.find(
      (provider) => provider.id === providerId,
    );
    const modelDeclaredForTarget =
      selectionModelId != null &&
      (targetProvider?.models.some((model) => model.id === selectionModelId) ??
        false);
    const modelValidatedForTarget =
      selectionModelId != null &&
      context.targetInventoryValidated === true &&
      (context.targetModelIds?.has(selectionModelId) ?? false);
    modelId =
      modelDeclaredForTarget || modelValidatedForTarget
        ? selectionModelId
        : defaultModelId;
  }

  if (
    providerId === DATABRICKS_V2_PROVIDER_ID &&
    modelId &&
    context.targetInventoryValidated === true &&
    !context.targetModelIds?.has(modelId)
  ) {
    modelId = goose.defaultModelId;
  }

  return { providerId, modelId: modelId ?? undefined };
}

export function managedGooseSelectionChanged(
  current: GooseProviderSelection,
  resolved: ManagedGooseProviderSelection | null,
): boolean {
  if (!resolved) {
    return false;
  }
  return (
    current.providerId !== resolved.providerId ||
    current.modelId !== resolved.modelId
  );
}
