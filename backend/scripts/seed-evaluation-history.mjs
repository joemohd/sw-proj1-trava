import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { Types } from 'mongoose';
import Stripe from 'stripe';
import { ConfigService } from '@nestjs/config';
import { AdminAction, AuditLogSchema, AuditTargetType } from '../dist/database/schemas/audit-log.schema.js';
import { BookingStatus, ExpenseSchema, FlightBookingSchema, HotelBookingSchema } from '../dist/database/schemas/expense.schema.js';
import { CabinType } from '../dist/database/schemas/flight.schema.js';
import { NotificationSchema, NotificationType } from '../dist/database/schemas/notification.schema.js';
import { ModeratedContentType, ReportSchema, ReportStatus } from '../dist/database/schemas/report.schema.js';
import { ExchangeRateService } from '../dist/itineraries/exchange-rate.service.js';
import { ExchangeRateSchema } from '../dist/itineraries/schemas/exchange-rate.schema.js';
import { evaluationEmail } from './evaluation-fixtures.mjs';

const idFor = (key) => new Types.ObjectId(createHash('sha256').update(`trava-evaluation:${key}`).digest('hex').slice(0, 24));

// Do not overwrite a fixture a tester has edited. Rebuild in a fresh evaluation DB for a clean run.
async function insertOnce(model, key, fields) {
    const _id = idFor(key);
    if (!(await model.exists({ _id }))) {
        await model.create({ _id, ...fields });
    }
    return _id;
}

export async function seedEvaluationHistory(context) {
    const { connection, Hotel, Room, Flight, Comment, adminId, userIdsByEmail,
        postIdsByTitle, itineraryIdsByTitle, utcDateOffset, airlineIdsByIata } = context;
    const Expense = connection.model('Expense', ExpenseSchema);
    const HotelBooking = Expense.discriminator('HotelBooking', HotelBookingSchema, 'hotel_booking');
    const FlightBooking = Expense.discriminator('FlightBooking', FlightBookingSchema, 'flight_booking');
    const Report = connection.model('Report', ReportSchema);
    const AuditLog = connection.model('AuditLog', AuditLogSchema);
    const Notification = connection.model('Notification', NotificationSchema);
    const user = (label) => userIdsByEmail.get(evaluationEmail(label));
    const findLabel = (map, label) => [...map].find(([title]) => title.startsWith(`${label} · `))?.[1];
    const hotel = await Hotel.findOne({ name: 'Cairo Evaluation Hotel' }).select('_id').lean().orFail();
    const rooms = await Room.find({ hotelId: hotel._id }).select('_id number pricePerNight').lean();
    const roomByNumber = new Map(rooms.map((room) => [room.number, room]));
    const flightId = async (airline, label) => (await Flight.findOne({
        airlineId: airlineIdsByIata.get(airline), number: `${900 + label}`,
    }).select('_id').lean().orFail())._id;

    async function hotelHistory(label, owner, number, daysAgo, status, review) {
        const room = roomByNumber.get(number);
        const startDate = utcDateOffset(-daysAgo);
        await insertOnce(HotelBooking, label, {
            userId: user(owner), name: `Cairo Evaluation Hotel · ${label}`, cost: room.pricePerNight,
            startDate, nightsCount: 1, status, review, createdAt: startDate,
            rooms: [{ roomId: room._id, pricePerNight: room.pricePerNight, guestAges: [32] }],
        });
    }
    await hotelHistory('HB1', 'U1', 107, 4, BookingStatus.COMPLETED);
    await hotelHistory('HB3', 'U2', 103, 3, BookingStatus.EXPIRED);
    await hotelHistory('HB6', 'U1', 108, 5, BookingStatus.CANCELLED);
    const reviews = ['Breakfast before sunrise worked well.', 'Quiet room facing the courtyard.', 'Helpful directions to the metro.',
        'The river walk starts nearby.', 'Easy check-in after a late train.', 'Plenty of room for our bags.',
        'The terrace was our favorite spot.', 'Excellent coffee in the morning.', 'A practical base for the museums.',
        'The room was clean and bright.', 'We would book this location again.'];
    for (const [index, comment] of reviews.entries()) {
        const date = utcDateOffset(-8 - index);
        await hotelHistory(`RV${index + 1}`, `U${index + 2}`, 107, 10 + index, BookingStatus.COMPLETED, {
            _id: idFor(`review-${index + 1}`), rating: 3 + index % 3, comment, createdAt: date, updatedAt: date,
        });
    }
    const [ratingSummary] = await HotelBooking.aggregate([
        { $match: { 'rooms.roomId': { $in: rooms.map(({ _id }) => _id) }, 'review.rating': { $type: 'number' } } },
        { $group: { _id: null, average: { $avg: '$review.rating' } } },
    ]);
    if (ratingSummary) {
        await Hotel.updateOne({ _id: hotel._id }, { $set: { averageRating: Math.round(ratingSummary.average * 10) / 10 } });
    }

    const departed = await flightId('QX', 6);
    for (const [label, owner, status] of [['FB2', 'U1', BookingStatus.CANCELLED],
        ['FB6', 'U1', BookingStatus.COMPLETED], ['FB7', 'U2', BookingStatus.EXPIRED]]) {
        await insertOnce(FlightBooking, label, {
            userId: user(owner), name: `Nile Evaluation Air · ${label}`, reference: label, cost: 100000, fareTotal: 100000,
            segments: [{ flightId: departed, cabinName: CabinType.ECONOMY, seatPrice: 100000 }],
            passengers: [{ fullName: 'Evaluation Traveler', type: 'adult', dateOfBirth: new Date('1990-01-01'), passportNumber: 'QAFIXTURE' }],
            status, createdAt: utcDateOffset(-6),
        });
    }

    const p2 = findLabel(postIdsByTitle, 'P2');
    const c2 = await Comment.findOne({ postId: p2, text: /^C2 · / }).select('_id').lean().orFail();
    const reports = [
        [ModeratedContentType.POST, findLabel(postIdsByTitle, 'P5'), 'Exercise post report resolution.'],
        [ModeratedContentType.COMMENT, c2._id, 'Exercise comment report resolution.'],
        [ModeratedContentType.REVIEW, idFor('review-4'), 'Exercise review report resolution.'],
        [ModeratedContentType.ITINERARY, findLabel(itineraryIdsByTitle, 'I7'), 'Exercise itinerary report resolution.'],
    ];
    for (const [index, [targetType, targetId, reason]] of reports.entries()) {
        await insertOnce(Report, `REP${index + 1}`, {
            reporterId: user(`U${index + 8}`), targetType, targetId, reason, status: ReportStatus.OPEN,
        });
    }

    const actions = [
        [AdminAction.SUSPEND_USER, AuditTargetType.USER, user('U3')],
        [AdminAction.CREATE_MODERATOR, AuditTargetType.USER, (await context.User.findOne({ emailAddress: evaluationEmail('M1') }).select('_id').lean().orFail())._id],
        [AdminAction.REACTIVATE_PROVIDER, AuditTargetType.AIRLINE, airlineIdsByIata.get('QZ')],
    ];
    for (const [index, [action, targetType, targetId]] of actions.entries()) {
        await insertOnce(AuditLog, `LOG${index + 1}`, { adminId, action, targetType, targetId,
            reason: 'Evaluation fixture', createdAt: utcDateOffset(-index - 1) });
    }

    const notifications = [
        [NotificationType.BOOKING_CONFIRMED, 'Booking confirmation example'],
        [NotificationType.BOOKING_CANCELLED, 'Booking cancellation example'],
        [NotificationType.REFUND_ISSUED, 'Refund notification example'],
        [NotificationType.FLIGHT_SCHEDULE_CHANGED, 'Schedule change example'],
    ];
    for (const [index, [type, title]] of notifications.entries()) {
        await insertOnce(Notification, `NOT${index + 1}`, {
            userId: user('U1'), type, title, message: 'Sample notification for the evaluation inbox.', isRead: false,
        });
    }

    const paymentMode = process.env.SEED_EVALUATION_PAYMENTS;
    if (paymentMode === '1' || paymentMode === 'hold') {
        await seedLiveBookings({ FlightBooking, HotelBooking, user, flightId, roomByNumber, hotel,
            utcDateOffset, paymentMode, User: context.User, demoPassword: context.demoPassword });
    }
    if (process.env.SEED_EVALUATION_FX === '1') {
        const rates = connection.model('ExchangeRate', ExchangeRateSchema);
        await rates.init();
        const table = await new ExchangeRateService(rates, new ConfigService()).getRates();
        if (!table.rates.EGP || !table.rates.USD) {
            throw new Error('The FX response did not contain both EGP and USD.');
        }
        console.log(`FX rates available (${table.source}, rate date ${table.rateDate.toISOString().slice(0, 10)}).`);
    }
}

async function seedLiveBookings({ FlightBooking, HotelBooking, user, flightId, roomByNumber, hotel,
    utcDateOffset, paymentMode, User, demoPassword }) {
    let stripe;
    if (paymentMode === '1') {
        if (!/^sk_test_/.test(process.env.STRIPE_SECRET_KEY ?? '')) {
            throw new Error('Paid fixtures require a Stripe test secret.');
        }
        stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
        try {
            const balance = await stripe.balance.retrieve();
            if (balance.livemode) {
                throw new Error('Live Stripe account mode.');
            }
        } catch {
            throw new Error('Stripe test credentials could not be verified; no payment fixtures were started.');
        }
    }
    const origin = new URL(process.env.SEED_EVALUATION_API ?? 'http://localhost:3000');
    if (!['http:', 'https:'].includes(origin.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) {
        throw new Error('Run the evaluation API locally; remote seed API origins are not supported.');
    }
    async function session(owner) {
        const emailAddress = evaluationEmail(owner);
        async function request(path, body, cookie) {
            const response = await fetch(new URL(`/api/${path}`, origin), {
                method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(25_000),
                headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
                body: body === undefined ? undefined : JSON.stringify(body),
            });
            if (!response.ok) {
                throw new Error(`Evaluation API ${path} returned ${response.status}.`);
            }
            return response;
        }
        const login = await request('auth/login', { emailAddress, password: demoPassword });
        const cookie = login.headers.getSetCookie().map((entry) => entry.split(';', 1)[0]).join('; ');
        const current = await (await request('auth/me', undefined, cookie)).json();
        if (String(current.id ?? current._id ?? current.user?.id) !== String(user(owner))) {
            throw new Error('Evaluation API is not using this evaluation database. No booking was created.');
        }
        return async (path, body) => (await request(path, body, cookie)).json();
    }
    async function pay(label, api, type, bookingId) {
        await api(`bookings/${type}/${bookingId}/accept-policies`, { accepted: true });
        const payment = await api('payments', { bookingType: type, bookingId, testPaymentMethod: 'pm_card_visa' });
        const intent = await stripe.paymentIntents.retrieve(payment.id);
        if (intent.livemode || intent.status !== 'succeeded' || intent.metadata.bookingId !== bookingId) {
            throw new Error(`${label}: Stripe did not report a successful test PaymentIntent for this booking.`);
        }
        const model = type === 'flight' ? FlightBooking : HotelBooking;
        for (let attempt = 0; attempt < 15; attempt += 1) {
            const booking = await model.findById(bookingId).select('status payment').lean().orFail();
            if (booking.status === BookingStatus.CONFIRMED && booking.payment?.paymentIntentId === payment.id &&
                payment.id.startsWith('pi_') && payment.status === 'succeeded') {
                console.log(`${label}: confirmed Stripe test booking ${bookingId}`);
                return;
            }
            await setTimeout(1000);
        }
        throw new Error(`${label}: booking ${bookingId} was not confirmed by the payment service.`);
    }
    async function bookFlight(label, owner, airline, flightNumber, holdOnly = false, refundExample = false) {
        const targetFlight = await flightId(airline, flightNumber);
        const passport = `QASEED${label.replaceAll('-', '')}`;
        const existing = await FlightBooking.findOne({ userId: user(owner), 'segments.flightId': targetFlight,
            'passengers.passportNumber': passport, status: { $in: [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED,
                ...(refundExample ? [BookingStatus.CANCELLED] : [])] } }).lean();
        if (existing?.status === BookingStatus.CANCELLED || (!refundExample && existing?.status === BookingStatus.CONFIRMED) ||
            (holdOnly && existing && existing.holdExpiresAt > new Date())) {
            return;
        }
        const api = await session(owner);
        if (refundExample && existing?.status === BookingStatus.CONFIRMED) {
            await api(`flight-bookings/${existing._id}/cancel`, {});
            return;
        }
        const traveller = await User.findById(user(owner)).select('fullName').lean().orFail();
        let bookingId;
        if (existing && existing.holdExpiresAt > new Date()) {
            bookingId = existing._id.toString();
        } else {
            const booking = await api('flight-bookings', { segments: [{ flightId: targetFlight, cabinName: CabinType.ECONOMY }],
                passengers: [{ fullName: traveller.fullName, dateOfBirth: '1990-01-01', passportNumber: passport }] });
            bookingId = booking.id;
        }
        if (holdOnly) {
            console.log(`${label}: Pending Payment ${bookingId} (10-minute hold)`);
        } else {
            await pay(label, api, 'flight', bookingId);
            if (refundExample) {
                await api(`flight-bookings/${bookingId}/cancel`, {});
            }
        }
    }
    if (paymentMode === 'hold') {
        await bookFlight('HOLD-F5', 'U7', 'QX', 5, true);
        return;
    }
    for (const [label, owner, airline, number] of [['FB1', 'U1', 'QX', 4], ['FB3', 'U2', 'QX', 4],
        ['FB4', 'U6', 'QZ', 9], ['FB5', 'U2', 'QX', 5]]) {
        await bookFlight(label, owner, airline, number);
    }
    await bookFlight('STR', 'U2', 'QX', 12, false, true);
    for (const [label, owner, number, offset, nights] of [['HB2', 'U1', 101, 20, 2],
        ['HB4', 'U2', 108, 5, 1], ['HB5', 'U2', 104, 6, 1]]) {
        const roomId = roomByNumber.get(number)._id;
        const startDate = utcDateOffset(offset);
        const existing = await HotelBooking.findOne({ userId: user(owner), 'rooms.roomId': roomId, startDate,
            status: { $in: [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED] } }).lean();
        if (existing?.status === BookingStatus.CONFIRMED) {
            continue;
        }
        const api = await session(owner);
        let bookingId;
        if (existing && existing.holdExpiresAt > new Date()) {
            bookingId = existing._id.toString();
        } else {
            const booking = await api('hotel-bookings', { hotelId: hotel._id, rooms: [{ roomId, adults: 1 }],
                checkIn: startDate.toISOString().slice(0, 10), checkOut: utcDateOffset(offset + nights).toISOString().slice(0, 10) });
            bookingId = booking.id;
        }
        await pay(label, api, 'hotel', bookingId);
    }
}
