"use client";

import { useId, type ReactNode } from "react";
import {
  CheckIcon,
  ChoiceCard,
  EmptyState,
  FieldError,
  HotelIcon,
  PlaneIcon,
} from "@/components/ui";
import { PLATFORM_CURRENCY, type ProviderPolicies } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  SERVICE_START_LABEL,
  describeTierWindow,
  formatPaymentAmount,
  formatTimestamp,
  sortTiersForDisplay,
} from "./payment-helpers";

interface PolicyAcceptance {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  error?: string;
  disabled?: boolean;
  id?: string;
}

export interface ProviderPoliciesCardProps {
  providers: ProviderPolicies[];
  currency?: string;
  acceptedAt?: string | null;
  acceptance?: PolicyAcceptance;
  heading?: ReactNode;
  className?: string;
}

const ACCEPT_LABEL = "I have read and accept the provider policies above";

export function ProviderPoliciesCard({
  providers,
  currency = PLATFORM_CURRENCY,
  acceptedAt,
  acceptance,
  heading,
  className,
}: ProviderPoliciesCardProps) {
  const errorId = useId();

  let policyListContent: ReactNode;
  if (providers.length === 0) {
    policyListContent = (
      <EmptyState
        title="No provider policies on file"
        description="The provider hasn't published cancellation or stay rules for this booking. Standard platform terms apply."
      />
    );
  } else {
    policyListContent = (
      <div className="pay-policy-list">
        {providers.map((provider) => (
          <ProviderPolicyBlock
            key={`${provider.providerType}-${provider.providerId}`}
            provider={provider}
            currency={currency}
          />
        ))}
      </div>
    );
  }

  let acceptanceSection: ReactNode = null;
  if (acceptedAt) {
    acceptanceSection = (
      <p className="pay-accepted" role="status">
        <CheckIcon size={16} aria-hidden="true" />
        <span>
          Policies accepted on{" "}
          <time dateTime={acceptedAt} className="tabular-val">
            {formatTimestamp(acceptedAt)}
          </time>
        </span>
      </p>
    );
  } else if (acceptance) {
    let ariaInvalid: "true" | undefined;
    let ariaDescribedBy: string | undefined;
    if (acceptance.error) {
      ariaInvalid = "true";
      ariaDescribedBy = errorId;
    }
    acceptanceSection = (
      <div className="pay-accept">
        <ChoiceCard
          id={acceptance.id}
          type="checkbox"
          title={ACCEPT_LABEL}
          description="Required before payment. We store the time you accept."
          checked={acceptance.checked}
          disabled={acceptance.disabled}
          required
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          onChange={(event) => acceptance.onCheckedChange(event.currentTarget.checked)}
        />
        <FieldError id={errorId} message={acceptance.error} />
      </div>
    );
  }

  return (
    <div className={cn("pay-policies", className)}>
      {heading}
      {policyListContent}
      {acceptanceSection}
    </div>
  );
}

interface ProviderPolicyBlockProps {
  provider: ProviderPolicies;
  currency: string;
}

function ProviderPolicyBlock({
  provider,
  currency,
}: ProviderPolicyBlockProps) {
  const serviceStart = SERVICE_START_LABEL[provider.providerType];
  const tiers = sortTiersForDisplay(provider.cancellationTiers);
  let Icon = HotelIcon;
  let providerTypeLabel = "Hotel";
  if (provider.providerType === "airline") {
    Icon = PlaneIcon;
    providerTypeLabel = "Airline";
  }

  let tiersContent: ReactNode;
  if (tiers.length > 0) {
    tiersContent = (
      <dl className="pay-tier-list">
        {tiers.map((tier) => (
          <div key={tier.daysBefore} className="pay-tier-row">
            <dt>{describeTierWindow(tier, serviceStart)}</dt>
            <dd className="tabular-val">{tier.refundPercentage}% back</dd>
          </div>
        ))}
      </dl>
    );
  } else {
    tiersContent = <p className="pay-policy-note">No refund on cancellation.</p>;
  }

  let extraBagCountText = "";
  if (provider.baggage) {
    if (provider.baggage.maxExtraBagCount > 0) {
      extraBagCountText = `Up to ${provider.baggage.maxExtraBagCount}`;
    } else {
      extraBagCountText = "Not offered";
    }
  }

  return (
    <section className="pay-policy" aria-label={`${provider.name} policies`}>
      <header className="pay-policy-head">
        <Icon size={16} aria-hidden="true" className="pay-policy-icon" />
        <h3 className="pay-policy-name">{provider.name}</h3>
        <span className="meta-text">
          {providerTypeLabel}
        </span>
      </header>

      <div className="pay-policy-groups">
        <div className="pay-policy-group">
          <h4 className="pay-policy-label">Cancellation refunds</h4>
          {tiersContent}
          {tiers.length > 0 && (
            <p className="pay-policy-note">
              When you cancel, the highest threshold that doesn&apos;t exceed the
              days left before {serviceStart} applies. If none applies, the
              refund is 0%.
            </p>
          )}
        </div>

        {provider.providerType === "airline" && provider.baggage && (
          <div className="pay-policy-group">
            <h4 className="pay-policy-label">Baggage</h4>
            <dl className="pay-tier-list">
              <div className="pay-tier-row">
                <dt>Extra bag</dt>
                <dd className="tabular-val">
                  {formatPaymentAmount(provider.baggage.priceExtraBag, currency)} each
                </dd>
              </div>
              <div className="pay-tier-row">
                <dt>Extra bags per passenger</dt>
                <dd className="tabular-val">
                  {extraBagCountText}
                </dd>
              </div>
              {provider.baggage.maxBagWeightKg !== null && (
                <div className="pay-tier-row">
                  <dt>Maximum weight per bag</dt>
                  <dd className="tabular-val">{provider.baggage.maxBagWeightKg} kg</dd>
                </div>
              )}
            </dl>
          </div>
        )}

        {provider.providerType === "hotel" && (
          <div className="pay-policy-group">
            <h4 className="pay-policy-label">Check-in and check-out</h4>
            <dl className="pay-tier-list">
              <div className="pay-tier-row">
                <dt>Check-in from</dt>
                <dd className="tabular-val">{provider.checkInTime ?? "Ask the hotel"}</dd>
              </div>
              <div className="pay-tier-row">
                <dt>Check-out by</dt>
                <dd className="tabular-val">{provider.checkOutTime ?? "Ask the hotel"}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </section>
  );
}
