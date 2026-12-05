import dns from 'node:dns';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import referenceData from '../src/database/seed/reference-data.json' with { type: 'json' };
import mockData from '../src/database/seed/mock-data.json' with { type: 'json' };
import seedData from '../src/database/seed/seed-data.json' with { type: 'json' };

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

function utcDateOffset(daysFromNow, hour = 0, minute = 0) {
    const now = new Date();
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
            const type =
                i === 0 || i === columns.length - 1
                    ? SeatType.WINDOW
                    : columns.length === 6 && (i === 1 || i === 4)
                      ? SeatType.MIDDLE
                      : SeatType.AISLE;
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
    connection = await mongoose.createConnection(uri).asPromise();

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

    // 1. Currencies & Countries (reference-data.json)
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
                            if (!id) throw new Error(`Missing seeded currency ${c}.`);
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

    // 2. Cities, Airports & Tourist Attractions (mock-data.json + seed-data.json)
    const allCities = [...mockData.cities, ...seedData.extraCities];
    const allAirports = [...mockData.airports, ...seedData.extraAirports];
    const allAttractions = [...mockData.attractions, ...seedData.extraAttractions];

    await City.bulkWrite(
        allCities.map(({ name, countryCode, timeZone }) => {
            const countryId = countryIds.get(countryCode);
            if (!countryId) throw new Error(`Unknown country code: ${countryCode}`);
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
        if (!id) throw new Error(`Missing seeded city: ${cityName} (${countryCode})`);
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

    // 3. Admin & Demo Accounts (idempotent)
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
        if (existing) return existing._id;

        const doc = {
            fullName: spec.fullName,
            emailAddress: email,
            username: spec.username.trim().toLowerCase(),
            passwordHash: demoPasswordHash,
            role,
            status: UserActivityStatus.ACTIVE,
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

    // 4. Airlines & Scheduled Flights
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

            await Flight.create({
                status: FlightStatus.SCHEDULED,
                airlineId,
                number: flightSpec.number,
                departure: { airportId: departureAirportId, timestamp: departureTime },
                arrival: { airportId: arrivalAirportId, timestamp: arrivalTime },
                maxBagWeight: flightSpec.maxBagWeight,
                cabins: [
                    {
                        name: CabinType.ECONOMY,
                        freeBagWeight: 23,
                        freeBagCount: 1,
                        seatPrice: flightSpec.economyPrice,
                        seats: buildSeatMap(6, ['A', 'B', 'C', 'D', 'E', 'F']),
                    },
                    {
                        name: CabinType.BUSINESS,
                        freeBagWeight: 30,
                        freeBagCount: 2,
                        seatPrice: flightSpec.businessPrice,
                        seats: buildSeatMap(3, ['A', 'C', 'D', 'F']),
                    },
                ],
            });
            flightsCreated += 1;
        }
    }

    // 5. Independent Hotels, Room Types & Active Rooms (180-day availability window)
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
                averageRating: hotelSpec.averageRating,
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
                { upsert: true, new: true },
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
                        blockedDates: [],
                        status: RoomStatus.ACTIVE,
                    },
                },
                { upsert: true },
            );
            roomsUpserted += 1;
        }
    }

    // 6. Public Itineraries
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
                    imageUrls: [],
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

            const created = await Itinerary.create({
                userId,
                title: itinSpec.title,
                countries: itinSpec.countries,
                startDate: utcDateOffset(itinSpec.daysFromNow),
                visibility: ItineraryVisibility.PUBLIC,
                days,
                transportCosts,
                clonedFrom: null,
                isHidden: false,
            });
            existing = { _id: created._id };
        }
        itineraryIdsByTitle.set(itinSpec.title, existing._id);
    }

    // 7. Travel Journal Posts, Tags, Comments & Likes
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
    for (const postSpec of seedData.posts) {
        const userId = userIdsByEmail.get(postSpec.authorEmail.toLowerCase());
        let post = await BlogPost.findOne({ userId, title: postSpec.title }).select('_id').lean();
        if (!post) {
            const payload = {
                userId,
                title: postSpec.title,
                body: postSpec.body,
                status: PostStatus.PUBLISHED,
                tagIds: postSpec.tags.map((t) => tagIdsByName.get(t.toLowerCase())).filter(Boolean),
                imageUrls: [],
            };
            if (postSpec.itineraryTitle && itineraryIdsByTitle.has(postSpec.itineraryTitle)) {
                payload.itineraryId = itineraryIdsByTitle.get(postSpec.itineraryTitle);
            }
            const created = await BlogPost.create(payload);
            post = { _id: created._id };
            postsCreated += 1;
        }

        for (const likerEmail of postSpec.likedBy ?? []) {
            const likerId = userIdsByEmail.get(likerEmail.toLowerCase());
            if (!likerId) continue;
            await PostLike.updateOne(
                { userId: likerId, postId: post._id },
                { $setOnInsert: { userId: likerId, postId: post._id } },
                { upsert: true },
            );
        }

        for (const commentSpec of postSpec.comments ?? []) {
            const authorId = userIdsByEmail.get(commentSpec.authorEmail.toLowerCase());
            if (!authorId) continue;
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

    console.log(
        [
            'Database seed complete:',
            `  - Reference: ${referenceData.currencies.length} currencies, ${referenceData.countries.length} countries`,
            `  - Geography: ${allCities.length} cities, ${allAirports.length} airports, ${allAttractions.length} attractions`,
            `  - Accounts: 1 admin (${ADMIN_EMAIL}), ${seedData.travellers.length} travellers, ${seedData.airlines.length} airline moderators, ${seedData.hotels.length} hotel moderators`,
            `  - Inventory: ${seedData.airlines.length} airlines, ${seedData.flights.length} flights (${flightsCreated} new), ${seedData.hotels.length} hotels, ${roomsUpserted} rooms`,
            `  - Community: ${seedData.itineraries.length} public itineraries, ${seedData.posts.length} journal posts (${postsCreated} new)`,
            `  - Demo password for seeded travellers & moderators: ${DEMO_USER_PASSWORD}`,
        ].join('\n'),
    );
} catch (error) {
    console.error('Database seeding failed:', error);
    process.exitCode = 1;
} finally {
    await connection?.close();
}
