import dns from 'node:dns';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import referenceData from '../src/database/seed/reference-data.json' with { type: 'json' };
import mockData from '../src/database/seed/mock-data.json' with { type: 'json' };
import demoData from '../src/database/seed/seed-data.json' with { type: 'json' };
import { evaluationEmail, evaluationFixtures } from './evaluation-fixtures.mjs';
import { seedEvaluationHistory } from './seed-evaluation-history.mjs';

import { AirportSchema } from '../dist/database/schemas/airport.schema.js';
import {
    BlogPostSchema,
    PostLikeSchema,
    PostStatus,
    TagSchema,
} from '../dist/database/schemas/blog-post.schema.js';
import { CitySchema } from '../dist/database/schemas/city.schema.js';
import { CommentSchema } from '../dist/database/schemas/comment.schema.js';
import { CountrySchema } from '../dist/database/schemas/country.schema.js';
import { CurrencySchema } from '../dist/database/schemas/currency.schema.js';
import {
    CabinType,
    FlightSchema,
    FlightStatus,
    SeatAvailability,
    SeatType,
} from '../dist/database/schemas/flight.schema.js';
import {
    ItinerarySchema,
    ItineraryVisibility,
} from '../dist/database/schemas/itinerary.schema.js';
import {
    AirlineSchema,
    HotelSchema,
    ProviderSchema,
    ProviderStatus,
    RoomSchema,
    RoomStatus,
    RoomTypeSchema,
} from '../dist/database/schemas/provider.schema.js';
import { TouristAttractionSchema } from '../dist/database/schemas/tourist-attraction.schema.js';
import {
    UserActivityStatus,
    UserRole,
    UserSchema,
} from '../dist/database/schemas/user.schema.js';

const uri = process.env.MONGODB_URI;
if (!uri) {
    throw new Error('MONGODB_URI is required to run the database seed.');
}

if (uri.startsWith('mongodb+srv://')) {
    dns.setServers(['1.1.1.1', '8.8.8.8']);
}

const ADMIN_EMAIL = (process.env.SEED_ADMIN_EMAIL || 'admin@trava.local').trim().toLowerCase();
const ADMIN_USERNAME = (process.env.SEED_ADMIN_USERNAME || 'admin').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'AdminPass123';
const ADMIN_NAME = (process.env.SEED_ADMIN_NAME || 'Platform Admin').trim();
const DEMO_USER_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'SeedPass123!';
const evaluationDate = process.env.SEED_EVALUATION_DATE;
const evaluationDay = evaluationDate ? new Date(`${evaluationDate}T00:00:00Z`) : null;
if (evaluationDay && (!/^\d{4}-\d{2}-\d{2}$/.test(evaluationDate) ||
    !Number.isFinite(evaluationDay.getTime()) || evaluationDay.toISOString().slice(0, 10) !== evaluationDate)) {
    throw new Error('SEED_EVALUATION_DATE must be a valid YYYY-MM-DD date.');
}
const evaluationSlot = process.env.SEED_EVALUATION_SLOT;
if (evaluationSlot && (!evaluationDay || !/^[a-z0-9]{1,20}$/.test(evaluationSlot))) {
    throw new Error('SEED_EVALUATION_SLOT requires a date and 1–20 lowercase letters or digits.');
}
let evaluationDb = null;
if (evaluationDay) {
    evaluationDb = `trava_evaluation_${evaluationDate.replaceAll('-', '')}`;
    if (evaluationSlot) {
        evaluationDb += `_${evaluationSlot}`;
    }
}
const seedData = { ...demoData };
if (evaluationDay) {
    for (const [key, entries] of Object.entries(evaluationFixtures(demoData))) {
        seedData[key] = [...demoData[key], ...entries];
    }
}

function utcDateOffset(daysFromNow, hour = 0, minute = 0) {
    const now = evaluationDay ?? new Date();
    return new Date(
        Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate() + daysFromNow,
            hour,
            minute,
            0,
            0,
        ),
    );
}

function buildSeatMap(rows, columns) {
    const seats = [];
    for (let row = 1; row <= rows; row += 1) {
        for (let i = 0; i < columns.length; i += 1) {
            const column = columns[i];
            let type;
            if (i === 0 || i === columns.length - 1) {
                type = SeatType.WINDOW;
            } else if (columns.length === 6 && (i === 1 || i === 4)) {
                type = SeatType.MIDDLE;
            } else {
                type = SeatType.AISLE;
            }
            seats.push({
                row,
                column,
                type,
                availability: SeatAvailability.AVAILABLE,
            });
        }
    }
    return seats;
}

let connection;
try {
    connection = await mongoose.createConnection(uri, evaluationDb ? { dbName: evaluationDb } : {}).asPromise();

    const Currency = connection.model('Currency', CurrencySchema);
    const Country = connection.model('Country', CountrySchema);
    const City = connection.model('City', CitySchema);
    const Airport = connection.model('Airport', AirportSchema);
    const TouristAttraction = connection.model('TouristAttraction', TouristAttractionSchema);
    const User = connection.model('User', UserSchema);

    const Provider = connection.model('Provider', ProviderSchema);
    const Airline = Provider.discriminator('airline', AirlineSchema);
    const Hotel = Provider.discriminator('hotel', HotelSchema);
    const RoomType = connection.model('RoomType', RoomTypeSchema);
    const Room = connection.model('Room', RoomSchema);
    const Flight = connection.model('Flight', FlightSchema);

    const Itinerary = connection.model('Itinerary', ItinerarySchema);
    const Tag = connection.model('Tag', TagSchema);
    const BlogPost = connection.model('BlogPost', BlogPostSchema);
    const PostLike = connection.model('PostLike', PostLikeSchema);
    const Comment = connection.model('Comment', CommentSchema);

    await Promise.all([
        Currency.init(),
        Country.init(),
        City.init(),
        Airport.init(),
        TouristAttraction.init(),
        User.init(),
        Provider.init(),
        RoomType.init(),
        Room.init(),
        Flight.init(),
        Itinerary.init(),
        Tag.init(),
        BlogPost.init(),
        PostLike.init(),
        Comment.init(),
    ]);

    await Currency.bulkWrite(
        referenceData.currencies.map(({ currency, name }) => ({
            updateOne: {
                filter: { currency },
                update: { $set: { currency, name } },
                upsert: true,
            },
        })),
    );

    const currencyDocs = await Currency.find({
        currency: { $in: referenceData.currencies.map(({ currency }) => currency) },
    })
        .select('_id currency')
        .lean();
    const currencyIds = new Map(currencyDocs.map(({ _id, currency }) => [currency, _id]));

    await Country.bulkWrite(
        referenceData.countries.map(({ code, name, currencies }) => ({
            updateOne: {
                filter: { code },
                update: {
                    $set: {
                        code,
                        name,
                        currencyIds: currencies.map((c) => {
                            const id = currencyIds.get(c);
                            if (!id) {
                              throw new Error(`Missing seeded currency ${c}.`);
                            }
                            return id;
                        }),
                    },
                    $setOnInsert: { imageUrls: [] },
                },
                upsert: true,
            },
        })),
    );

    const countryDocs = await Country.find().select('_id code').lean();
    const countryIds = new Map(countryDocs.map(({ _id, code }) => [code, _id]));

    const allCities = [...mockData.cities, ...seedData.extraCities];
    const allAirports = [...mockData.airports, ...seedData.extraAirports];
    const allAttractions = [...mockData.attractions, ...seedData.extraAttractions];
    if (evaluationDay) {
        // Real place names/codes; these are fallback records, not an official ID import.
        allCities.push({ name: 'Luxor', countryCode: 'EG', timeZone: 'Africa/Cairo' });
        allAirports.push({ iataCode: 'LXR', name: 'Luxor International Airport', cityName: 'Luxor', countryCode: 'EG' });
    }

    await City.bulkWrite(
        allCities.map(({ name, countryCode, timeZone }) => {
            const countryId = countryIds.get(countryCode);
            if (!countryId) {
              throw new Error(`Unknown country code: ${countryCode}`);
            }
            return {
                updateOne: {
                    filter: { name, countryId },
                    update: {
                        $set: { name, countryId, timeZone },
                        $setOnInsert: { imageUrls: [] },
                    },
                    upsert: true,
                },
            };
        }),
    );

    const cityDocs = await City.find().select('_id name countryId').lean();
    const countryCodeById = new Map(countryDocs.map(({ _id, code }) => [_id.toString(), code]));
    const cityIds = new Map(
        cityDocs.map(({ _id, name, countryId }) => [
            `${name}|${countryCodeById.get(countryId.toString())}`,
            _id,
        ]),
    );

    const requireCityId = (cityName, countryCode) => {
        const id = cityIds.get(`${cityName}|${countryCode}`);
        if (!id) {
          throw new Error(`Missing seeded city: ${cityName} (${countryCode})`);
        }
        return id;
    };

    await Airport.bulkWrite(
        allAirports.map(({ iataCode, name, cityName, countryCode }) => ({
            updateOne: {
                filter: { iataCode },
                update: {
                    $set: { iataCode, name, cityId: requireCityId(cityName, countryCode) },
                    $setOnInsert: { imageUrls: [] },
                },
                upsert: true,
            },
        })),
    );

    await TouristAttraction.bulkWrite(
        allAttractions.map(({ name, cityName, countryCode }) => ({
            updateOne: {
                filter: { name, cityId: requireCityId(cityName, countryCode) },
                update: {
                    $set: { name, cityId: requireCityId(cityName, countryCode) },
                    $setOnInsert: { imageUrls: [] },
                },
                upsert: true,
            },
        })),
    );

    const airportDocs = await Airport.find().select('_id iataCode').lean();
    const airportIds = new Map(airportDocs.map(({ _id, iataCode }) => [iataCode, _id]));

    const defaultCountryId = countryIds.get('EG') ?? countryIds.get('US') ?? countryDocs[0]?._id;
    let adminUser = await User.findOne({ emailAddress: ADMIN_EMAIL }).select('_id').lean();
    if (!adminUser) {
        const adminHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
        const created = await User.create({
            fullName: ADMIN_NAME,
            emailAddress: ADMIN_EMAIL,
            username: ADMIN_USERNAME,
            passwordHash: adminHash,
            role: UserRole.ADMIN,
            status: UserActivityStatus.ACTIVE,
            isVerified: true,
            mustChangePassword: false,
            countryOfOriginId: defaultCountryId,
        });
        adminUser = { _id: created._id };
    }

    const demoPasswordHash = await bcrypt.hash(DEMO_USER_PASSWORD, 12);

    const ensureUser = async (spec, role) => {
        const email = spec.emailAddress.trim().toLowerCase();
        const existing = await User.findOne({ emailAddress: email }).select('_id').lean();
        if (existing) {
          return existing._id;
        }

        const doc = {
            fullName: spec.fullName,
            emailAddress: email,
            username: spec.username.trim().toLowerCase(),
            passwordHash: demoPasswordHash,
            role,
            status: spec.suspended ? UserActivityStatus.SUSPENDED : UserActivityStatus.ACTIVE,
            isVerified: true,
            mustChangePassword: false,
            countryOfOriginId: countryIds.get(spec.countryCode) ?? defaultCountryId,
            preferredCurrency: spec.preferredCurrency ?? null,
        };

        if (role === UserRole.USER) {
            doc.termsAcceptedAt = new Date();
        } else if (role === UserRole.AIRLINE_MODERATOR || role === UserRole.HOTEL_MODERATOR) {
            doc.adminId = adminUser._id;
        }

        const created = await User.create(doc);
        return created._id;
    };

    const userIdsByEmail = new Map();
    for (const traveller of seedData.travellers) {
        const id = await ensureUser(traveller, UserRole.USER);
        userIdsByEmail.set(traveller.emailAddress.toLowerCase(), id);
    }
    if (evaluationDay) {
        await User.updateOne({ _id: userIdsByEmail.get(evaluationEmail('U4')) }, {
            $set: { loginAttempts: 5, loginAttemptsResetAt: new Date(Date.now() + 15 * 60_000) },
        });
    }

    const airlineIdsByIata = new Map();
    for (const airlineSpec of seedData.airlines) {
        const moderatorId = await ensureUser(airlineSpec.moderator, UserRole.AIRLINE_MODERATOR);
        let airline = await Airline.findOne({ iataCode: airlineSpec.iataCode }).select('_id').lean();
        if (!airline) {
            const created = await Airline.create({
                status: ProviderStatus.ACTIVE,
                moderatorId,
                name: airlineSpec.name,
                iataCode: airlineSpec.iataCode,
                description: airlineSpec.description,
                logoUrl: airlineSpec.logoUrl,
                averageRating: airlineSpec.averageRating,
                bagPolicy: airlineSpec.bagPolicy,
                cancellationPolicies: airlineSpec.cancellationPolicies,
            });
            airline = { _id: created._id };
        }
        airlineIdsByIata.set(airlineSpec.iataCode, airline._id);
    }

    let flightsCreated = 0;
    for (const flightSpec of seedData.flights) {
        const airlineId = airlineIdsByIata.get(flightSpec.airlineIata);
        const departureAirportId = airportIds.get(flightSpec.from);
        const arrivalAirportId = airportIds.get(flightSpec.to);
        if (!airlineId || !departureAirportId || !arrivalAirportId) {
            throw new Error(`Invalid flight reference for ${flightSpec.airlineIata}${flightSpec.number}`);
        }

        const existingFlight = await Flight.findOne({
            airlineId,
            number: flightSpec.number,
        })
            .select('_id')
            .lean();

        if (!existingFlight) {
            const departureTime = utcDateOffset(
                flightSpec.daysFromNow,
                flightSpec.departureHourUtc,
                flightSpec.departureMinuteUtc,
            );
            const arrivalTime = new Date(
                departureTime.getTime() + flightSpec.durationMinutes * 60 * 1000,
            );

            const cabins = [{
                name: CabinType.ECONOMY, freeBagWeight: 23, freeBagCount: 1, seatPrice: flightSpec.economyPrice,
                seats: flightSpec.lastSeat ? buildSeatMap(1, ['A']) : buildSeatMap(6, ['A', 'B', 'C', 'D', 'E', 'F']),
            }];
            if (!flightSpec.economyOnly) {
                cabins.push({ name: CabinType.BUSINESS, freeBagWeight: 30, freeBagCount: 2,
                    seatPrice: flightSpec.businessPrice, seats: buildSeatMap(3, ['A', 'C', 'D', 'F']) });
            }
            await Flight.create({
                status: departureTime < new Date() ? FlightStatus.DEPARTED : FlightStatus.SCHEDULED,
                airlineId,
                number: flightSpec.number,
                departure: { airportId: departureAirportId, timestamp: departureTime },
                arrival: { airportId: arrivalAirportId, timestamp: arrivalTime },
                maxBagWeight: flightSpec.maxBagWeight,
                cabins,
            });
            flightsCreated += 1;
        }
    }

    const availabilityWindow = [
        {
            startDate: utcDateOffset(0),
            endDate: utcDateOffset(180),
        },
    ];

    let roomsUpserted = 0;
    for (const hotelSpec of seedData.hotels) {
        const moderatorId = await ensureUser(hotelSpec.moderator, UserRole.HOTEL_MODERATOR);
        const cityId = requireCityId(hotelSpec.cityName, hotelSpec.countryCode);

        let hotel = await Hotel.findOne({ moderatorId }).select('_id').lean();
        if (!hotel) {
            const created = await Hotel.create({
                status: ProviderStatus.ACTIVE,
                moderatorId,
                name: hotelSpec.name,
                cityId,
                address: hotelSpec.address,
                description: hotelSpec.description,
                starClass: hotelSpec.starClass,
                imageUrls: hotelSpec.imageUrls,
                amenities: hotelSpec.amenities,
                checkingPolicy: {
                    checkInTime: hotelSpec.checkInTime,
                    checkOutTime: hotelSpec.checkOutTime,
                },
                cancellationPolicies: hotelSpec.cancellationPolicies,
            });
            hotel = { _id: created._id };
        }

        for (const roomSpec of hotelSpec.rooms) {
            const roomType = await RoomType.findOneAndUpdate(
                { hotelId: hotel._id, name: roomSpec.type },
                { $setOnInsert: { hotelId: hotel._id, name: roomSpec.type } },
                { upsert: true, returnDocument: 'after' },
            ).lean();

            await Room.findOneAndUpdate(
                { hotelId: hotel._id, number: roomSpec.number },
                {
                    $setOnInsert: {
                        hotelId: hotel._id,
                        number: roomSpec.number,
                        roomTypeId: roomType._id,
                        bedCount: roomSpec.bedCount,
                        maxOccupancy: roomSpec.maxOccupancy,
                        pricePerNight: roomSpec.pricePerNight,
                        availability: availabilityWindow,
                        blockedDates: roomSpec.blocked ? [{ startDate: utcDateOffset(5), endDate: utcDateOffset(8) }] : [],
                        status: RoomStatus.ACTIVE,
                    },
                },
                { upsert: true },
            );
            roomsUpserted += 1;
        }
    }

    const itineraryIdsByTitle = new Map();
    for (const itinSpec of seedData.itineraries) {
        const userId = userIdsByEmail.get(itinSpec.authorEmail.toLowerCase());
        let existing = await Itinerary.findOne({ userId, title: itinSpec.title }).select('_id').lean();
        if (!existing) {
            const days = itinSpec.days.map((day) => ({
                _id: new mongoose.Types.ObjectId(),
                cityId: requireCityId(day.cityName, day.countryCode),
                notes: day.notes,
                activities: (day.activities ?? []).map((act) => ({
                    name: act.name,
                    description: act.description ?? '',
                    time: act.time ?? null,
                    cost: act.cost ?? null,
                    currency: act.currency ?? null,
                    imageUrls: act.imageUrls ?? [],
                })),
                budgets: (day.budgets ?? []).map((b) => ({
                    category: b.category,
                    amount: b.amount,
                    currency: b.currency,
                    note: b.note ?? '',
                })),
                bookingIds: [],
            }));

            const transportCosts = (itinSpec.transportCosts ?? []).map((tc) => ({
                mode: tc.mode,
                fromCityId: requireCityId(tc.fromCityName, tc.fromCountryCode),
                toCityId: requireCityId(tc.toCityName, tc.toCountryCode),
                amount: tc.amount,
                currency: tc.currency,
                dayId: days[tc.dayIndex]._id,
            }));

            let clonedFrom = null;
            if (itinSpec.cloneOf) {
                const original = seedData.itineraries.find(({ title }) => title === itinSpec.cloneOf);
                const author = seedData.travellers.find(({ emailAddress }) => emailAddress === original.authorEmail);
                clonedFrom = { itineraryId: itineraryIdsByTitle.get(original.title),
                    authorId: userIdsByEmail.get(author.emailAddress), authorName: author.fullName, title: original.title };
            }
            const created = await Itinerary.create({
                userId,
                title: itinSpec.title,
                countries: itinSpec.countries,
                startDate: utcDateOffset(itinSpec.daysFromNow),
                visibility: itinSpec.visibility ?? ItineraryVisibility.PUBLIC,
                days,
                transportCosts,
                clonedFrom,
                isHidden: false,
            });
            existing = { _id: created._id };
        }
        itineraryIdsByTitle.set(itinSpec.title, existing._id);
    }

    const allTagNames = [...new Set(seedData.posts.flatMap((p) => p.tags.map((t) => t.toLowerCase())))];
    await Tag.bulkWrite(
        allTagNames.map((name) => ({
            updateOne: {
                filter: { name },
                update: { $setOnInsert: { name } },
                upsert: true,
            },
        })),
    );
    const tagDocs = await Tag.find({ name: { $in: allTagNames } }).select('_id name').lean();
    const tagIdsByName = new Map(tagDocs.map(({ _id, name }) => [name, _id]));

    let postsCreated = 0;
    const postIdsByTitle = new Map();
    for (const postSpec of seedData.posts) {
        const userId = userIdsByEmail.get(postSpec.authorEmail.toLowerCase());
        let post = await BlogPost.findOne({ userId, title: postSpec.title }).select('_id').lean();
        if (!post) {
            const payload = {
                userId,
                title: postSpec.title,
                body: postSpec.body,
                status: postSpec.status ?? PostStatus.PUBLISHED,
                tagIds: postSpec.tags.map((t) => tagIdsByName.get(t.toLowerCase())).filter(Boolean),
                imageUrls: postSpec.imageUrls ?? [],
            };
            if (postSpec.daysFromNow !== undefined) {
                payload.createdAt = utcDateOffset(postSpec.daysFromNow);
            }
            if (postSpec.itineraryTitle && itineraryIdsByTitle.has(postSpec.itineraryTitle)) {
                payload.itineraryId = itineraryIdsByTitle.get(postSpec.itineraryTitle);
            }
            const created = await BlogPost.create(payload);
            post = { _id: created._id };
            postsCreated += 1;
        }
        postIdsByTitle.set(postSpec.title, post._id);

        for (const likerEmail of postSpec.likedBy ?? []) {
            const likerId = userIdsByEmail.get(likerEmail.toLowerCase());
            if (!likerId) {
              continue;
            }
            await PostLike.updateOne(
                { userId: likerId, postId: post._id },
                { $setOnInsert: { userId: likerId, postId: post._id } },
                { upsert: true },
            );
        }

        for (const commentSpec of postSpec.comments ?? []) {
            const authorId = userIdsByEmail.get(commentSpec.authorEmail.toLowerCase());
            if (!authorId) {
              continue;
            }
            const exists = await Comment.findOne({
                postId: post._id,
                userId: authorId,
                text: commentSpec.text,
            })
                .select('_id')
                .lean();
            if (!exists) {
                await Comment.create({
                    postId: post._id,
                    userId: authorId,
                    text: commentSpec.text,
                    parentCommentId: null,
                    isHidden: false,
                });
            }
        }
    }

    if (evaluationDay) {
        await seedEvaluationHistory({ connection, User, Hotel, Room, Flight, Comment, adminId: adminUser._id,
            userIdsByEmail, postIdsByTitle, itineraryIdsByTitle, utcDateOffset, airlineIdsByIata,
            demoPassword: DEMO_USER_PASSWORD });
        console.log(`Evaluation database: ${evaluationDb} (D = ${evaluationDate}).`);
    }

    console.log(
        [
            'Database seed complete:',
            `  - Reference: ${referenceData.currencies.length} currencies, ${referenceData.countries.length} countries`,
            `  - Geography: ${allCities.length} cities, ${allAirports.length} airports, ${allAttractions.length} attractions`,
            `  - Accounts: 1 admin (${ADMIN_EMAIL}), ${seedData.travellers.length} travellers, ${seedData.airlines.length} airline moderators, ${seedData.hotels.length} hotel moderators`,
            `  - Inventory: ${seedData.airlines.length} airlines, ${seedData.flights.length} flights (${flightsCreated} new), ${seedData.hotels.length} hotels, ${roomsUpserted} rooms`,
            `  - Community: ${seedData.itineraries.length} itineraries, ${seedData.posts.length} journal posts (${postsCreated} new)`,
        ].join('\n'),
    );
} catch (error) {
    console.error('Database seeding failed:', error);
    process.exitCode = 1;
} finally {
    await connection?.close();
}
