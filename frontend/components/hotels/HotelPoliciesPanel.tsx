import type { HotelDetailsCancellationTier } from "@/lib/api";
import { describeCancellationTiers } from "@/lib/hotels/booking";

export interface HotelPoliciesPanelProps {
  checkInTime: string | null;
  checkOutTime: string | null;
  tiers: HotelDetailsCancellationTier[];
}

export function HotelPoliciesPanel({ checkInTime, checkOutTime, tiers }: HotelPoliciesPanelProps) {
  const lines = describeCancellationTiers(tiers);
  let checkInLabel = "Ask the hotel";
  if (checkInTime) {
    checkInLabel = `From ${checkInTime}`;
  }
  let checkOutLabel = "Ask the hotel";
  if (checkOutTime) {
    checkOutLabel = `By ${checkOutTime}`;
  }

  return (
    <section className="hotel-policies" aria-labelledby="hotel-policies-heading">
      <h2 id="hotel-policies-heading" className="hotel-section-title">
        Policies
      </h2>

      <dl className="hotel-policy-times">
        <div>
          <dt>Check-in</dt>
          <dd>{checkInLabel}</dd>
        </div>
        <div>
          <dt>Check-out</dt>
          <dd>{checkOutLabel}</dd>
        </div>
      </dl>

      <h3 className="hotel-section-label">Cancellation</h3>
      <table className="hotel-tier-table">
        <caption className="sr-only">Refund by how early you cancel</caption>
        <thead>
          <tr>
            <th scope="col">When you cancel</th>
            <th scope="col">Refund</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.label}>
              <th scope="row">{line.label}</th>
              <td>{line.percent}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hotel-policies-note">
        Cancelling cancels the whole reservation. If no tier applies, the refund
        is 0%. Days are counted to the check-in date.
      </p>
    </section>
  );
}
