import dns from 'node:dns';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import referenceData from '../src/database/seed/reference-data.json' with { type: 'json' };
import { CountrySchema } from '../dist/database/schemas/country.schema.js';
import { CurrencySchema } from '../dist/database/schemas/currency.schema.js';
import { UserActivityStatus, UserRole, UserSchema } from '../dist/database/schemas/user.schema.js';

const uri = process.env.MONGODB_URI;

if (!uri) {
    throw new Error('MONGODB_URI is required to seed reference data.');
}

if (uri.startsWith('mongodb+srv://')) {
    dns.setServers(['1.1.1.1', '8.8.8.8']);
}

const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@trava.local').trim().toLowerCase();
const adminUsername = (process.env.SEED_ADMIN_USERNAME || 'admin').trim().toLowerCase();
const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'AdminPass123';
const adminName = (process.env.SEED_ADMIN_NAME || 'Platform Admin').trim();

let connection;
try {
    connection = await mongoose.createConnection(uri).asPromise();
    const Currency = connection.model('Currency', CurrencySchema);
    const Country = connection.model('Country', CountrySchema);
    const User = connection.model('User', UserSchema);

    await Promise.all([Currency.init(), Country.init(), User.init()]);

    await Currency.bulkWrite(
        referenceData.currencies.map(({ currency, name }) => ({
            updateOne: {
                filter: { currency },
                update: { $set: { currency, name } },
                upsert: true
            }
        }))
    );

    const currencyDocuments = await Currency.find({
        currency: { $in: referenceData.currencies.map(({ currency }) => currency) }
    })
        .select('_id currency')
        .lean();
    const currencyIds = new Map(
        currencyDocuments.map(({ _id, currency }) => [currency, _id])
    );

    await Country.bulkWrite(
        referenceData.countries.map(({ code, name, currencies }) => ({
            updateOne: {
                filter: { code },
                update: {
                    $set: {
                        code,
                        name,
                        currencyIds: currencies.map((currency) => {
                            const id = currencyIds.get(currency);
                            if (!id) {
                                throw new Error(`Missing seeded currency ${currency}.`);
                            }
                            return id;
                        })
                    },
                    $setOnInsert: { imageUrls: [] }
                },
                upsert: true
            }
        }))
    );

    // Clean up legacy fields from older schemas if any exist
    await Country.collection.updateMany(
        {
            $or: [{ currencyId: { $exists: true } }, { timeZones: { $exists: true } }]
        },
        { $unset: { currencyId: '', timeZones: '' } }
    );

    // ACC-18: Seed default administrator account idempotently
    const defaultCountry =
        (await Country.findOne({ code: 'EG' }).select('_id').lean()) ??
        (await Country.findOne({ code: 'US' }).select('_id').lean()) ??
        (await Country.findOne().select('_id').lean());

    if (!defaultCountry) {
        throw new Error('No country available to link the seeded admin account.');
    }

    const existingAdmin = await User.findOne({ emailAddress: adminEmail }).select('_id').lean();
    if (!existingAdmin) {
        const passwordHash = await bcrypt.hash(adminPassword, 12);
        await User.create({
            fullName: adminName,
            emailAddress: adminEmail,
            username: adminUsername,
            passwordHash,
            role: UserRole.ADMIN,
            status: UserActivityStatus.ACTIVE,
            isVerified: true,
            mustChangePassword: false,
            countryOfOriginId: defaultCountry._id
        });
    }

    console.log(
        `Seeded ${referenceData.currencies.length} currencies, ${referenceData.countries.length} countries, and admin (${adminEmail}).`
    );
} catch (error) {
    console.error('Reference data seeding failed:', error);
    process.exitCode = 1;
} finally {
    await connection?.close();
}
