import dns from 'node:dns';
import mongoose from 'mongoose';
import mockData from '../src/database/seed/mock-data.json' with { type: 'json' };
import { AirportSchema } from '../dist/database/schemas/airport.schema.js';
import { CitySchema } from '../dist/database/schemas/city.schema.js';
import { CountrySchema } from '../dist/database/schemas/country.schema.js';
import { TouristAttractionSchema } from '../dist/database/schemas/tourist-attraction.schema.js';

const uri = process.env.MONGODB_URI;
if (!uri) {
    throw new Error('MONGODB_URI is required to seed mock data.');
}

if (uri.startsWith('mongodb+srv://')) {
    dns.setServers(['1.1.1.1', '8.8.8.8']);
}

const { cities: cityRows, airports: airportRows, attractions: attractionRows } = mockData;

let connection;
try {
    connection = await mongoose.createConnection(uri).asPromise();
    const Country = connection.model('Country', CountrySchema);
    const City = connection.model('City', CitySchema);
    const Airport = connection.model('Airport', AirportSchema);
    const TouristAttraction = connection.model('TouristAttraction', TouristAttractionSchema);

    await Promise.all([
        Country.init(),
        City.init(),
        Airport.init(),
        TouristAttraction.init()
    ]);

    const countryDocuments = await Country.find({ code: { $in: cityRows.map(({ countryCode }) => countryCode) } })
        .select('_id code')
        .lean();
    const countryIds = new Map(countryDocuments.map(({ _id, code }) => [code, _id]));
    const missingCountryCodes = [...new Set(cityRows.map(({ countryCode }) => countryCode))]
        .filter((code) => !countryIds.has(code));
    if (missingCountryCodes.length) {
        throw new Error(`Countries are missing from the database: ${missingCountryCodes.join(', ')}. Run seed:reference-data first.`);
    }

    await City.bulkWrite(cityRows.map(({ name, countryCode, timeZone }) => ({
        updateOne: {
            filter: { name, countryId: countryIds.get(countryCode) },
            update: {
                $set: { name, countryId: countryIds.get(countryCode), timeZone },
                $setOnInsert: { imageUrls: [] }
            },
            upsert: true
        }
    })));

    const cityCountryCodes = [...new Set([
        ...airportRows.map(({ cityName, countryCode }) => `${cityName}|${countryCode}`),
        ...attractionRows.map(({ cityName, countryCode }) => `${cityName}|${countryCode}`)
    ])];
    const cityIds = new Map();
    for (const key of cityCountryCodes) {
        const [cityName, countryCode] = key.split('|');
        const countryId = countryIds.get(countryCode);
        const city = await City.findOne({ name: cityName, countryId }).select('_id').lean();
        if (city) {
            cityIds.set(key, city._id);
        }
    }
    const missingCityKeys = cityCountryCodes.filter((key) => !cityIds.has(key));
    if (missingCityKeys.length) {
        throw new Error(`Cities are missing from the database: ${missingCityKeys.join(', ')}.`);
    }

    await Airport.bulkWrite(airportRows.map(({ iataCode, name, cityName, countryCode }) => ({
        updateOne: {
            filter: { iataCode },
            update: {
                $set: { iataCode, name, cityId: cityIds.get(`${cityName}|${countryCode}`) },
                $setOnInsert: { imageUrls: [] }
            },
            upsert: true
        }
    })));

    await TouristAttraction.bulkWrite(attractionRows.map(({ name, cityName, countryCode }) => ({
        updateOne: {
            filter: { name, cityId: cityIds.get(`${cityName}|${countryCode}`) },
            update: {
                $set: { name, cityId: cityIds.get(`${cityName}|${countryCode}`) },
                $setOnInsert: { imageUrls: [] }
            },
            upsert: true
        }
    })));

    console.log(`Seeded ${cityRows.length} cities (with IANA timeZones), ${airportRows.length} airports, and ${attractionRows.length} tourist attractions.`);
} catch (error) {
    console.error('Mock data seeding failed:', error);
    process.exitCode = 1;
} finally {
    await connection?.close();
}
