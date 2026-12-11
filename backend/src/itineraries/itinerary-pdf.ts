import PDFDocument from 'pdfkit';
import type { BudgetSummaryDto, ItineraryDetailDto } from './dto/itinerary-response.dto.js';

interface PdfLineOptions {
  indent?: number;
  muted?: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  food: 'Food',
  accommodation: 'Accommodation',
  inCityTransport: 'In-city transport',
  activities: 'Activities',
  intercityTransport: 'Intercity transport',
};

const money = (amount: number, currency: string) =>
  `${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

export function buildItineraryPdf(
  itinerary: ItineraryDetailDto,
  budget: BudgetSummaryDto | null,
  generatedAt: Date = new Date(),
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: { Title: itinerary.title, Author: itinerary.author.name },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const heading = (text: string) => {
      doc.moveDown(0.8).font('Helvetica-Bold').fontSize(14).fillColor('#1f2937').text(text);
      doc.moveDown(0.2).font('Helvetica').fontSize(10.5).fillColor('#111827');
    };
    const line = (text: string, options: PdfLineOptions = {}) => {
      let color = '#111827';
      if (options.muted) {
        color = '#6b7280';
      }
      doc
        .font('Helvetica')
        .fontSize(10.5)
        .fillColor(color)
        .text(text, { indent: options.indent ?? 0 });
    };

    doc.font('Helvetica-Bold').fontSize(20).fillColor('#111827').text(itinerary.title);
    doc.moveDown(0.3);
    let dates = `Starts ${itinerary.startDate}`;
    if (itinerary.endDate) {
      dates = `${itinerary.startDate} to ${itinerary.endDate}`;
    }
    line(`${dates}  ·  ${itinerary.dayCount} day(s)  ·  Countries: ${itinerary.countries.join(', ')}`);
    let visibilityLabel = 'Private';
    if (itinerary.visibility === 'public') {
      visibilityLabel = 'Public';
    }
    line(`By ${itinerary.author.name || 'unknown'}  ·  ${visibilityLabel}`, { muted: true });
    if (itinerary.clonedFrom) {
      line(`Based on "${itinerary.clonedFrom.title}" by ${itinerary.clonedFrom.author.name}`, { muted: true });
    }

    if (itinerary.cityGroups.length) {
      heading('Route');
      for (const group of itinerary.cityGroups) {
        let daySuffix = 's';
        if (group.dayCount === 1) {
          daySuffix = '';
        }
        line(`${group.city.name}: ${group.startDate} to ${group.endDate} (${group.dayCount} day${daySuffix})`);
      }
    }

    heading('Day by day');
    if (!itinerary.days.length) {
      line('No days added yet.', { muted: true });
    }
    for (const day of itinerary.days) {
      doc.moveDown(0.4).font('Helvetica-Bold').fontSize(11.5).fillColor('#111827').text(`Day ${day.dayNumber}  ·  ${day.date}  ·  ${day.city.name}`);
      if (day.notes) {
        line(day.notes, { indent: 12, muted: true });
      }
      for (const activity of day.activities) {
        let cost = '';
        if (activity.cost !== null && activity.currency) {
          cost = `  (${money(activity.cost, activity.currency)})`;
        }
        let timePrefix = '';
        if (activity.time) {
          timePrefix = activity.time + '  ';
        }
        line(`${timePrefix}${activity.name}${cost}`, { indent: 12 });
        if (activity.description) {
          line(activity.description, { indent: 24, muted: true });
        }
      }
      for (const entry of day.budgets) {
        let noteSuffix = '';
        if (entry.note) {
          noteSuffix = ` (${entry.note})`;
        }
        line(`Budget, ${CATEGORY_LABELS[entry.category] ?? entry.category}: ${money(entry.amount, entry.currency)}${noteSuffix}`, { indent: 12 });
      }
      for (const booking of day.bookings ?? []) {
        let label = 'Hotel booking';
        if (booking.type === 'flight') {
          label = 'Flight booking';
        }
        let referenceSuffix = '';
        if (booking.reference) {
          referenceSuffix = ` [${booking.reference}]`;
        }
        line(`${label}: ${booking.name}${referenceSuffix}  ${money(booking.amount, booking.currency)}`, { indent: 12 });
      }
      for (const cost of itinerary.transportCosts.filter((entry) => entry.dayId === day.id)) {
        line(`Transport (${cost.mode}): ${cost.fromCity.name} to ${cost.toCity.name}  ${money(cost.amount, cost.currency)}`, { indent: 12 });
      }
    }

    heading('Budget');
    if (!budget) {
      line('Exchange rates were unavailable, so the converted budget could not be included.', { muted: true });
    } else {
      for (const [category, label] of Object.entries(CATEGORY_LABELS)) {
        line(`${label}: ${money(budget.byCategory[category as keyof typeof budget.byCategory], budget.currency)}`);
      }
      doc.font('Helvetica-Bold').text(`Total: ${money(budget.total, budget.currency)}`);
      let rateSourceSuffix = '';
      if (budget.rateSource === 'cached') {
        rateSourceSuffix = ' (cached)';
      }
      line(`Exchange rates of ${new Date(budget.rateDate).toISOString().slice(0, 10)}${rateSourceSuffix}`, { muted: true });
      if (budget.bookings.total > 0) {
        line(`Linked bookings: ${money(budget.bookings.total, budget.bookings.currency)} (platform currency, not converted)`);
      }
    }

    doc.moveDown(1.5);
    line(`Generated ${generatedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`, { muted: true });
    doc.end();
  });
}

export function pdfFileName(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60)
    .toLowerCase();
  return `${slug || 'itinerary'}.pdf`;
}
