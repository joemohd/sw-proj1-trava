// Stable evaluation labels correspond to the supplied Seed List.
export const evaluationEmail = (id) => `qa.${id.toLowerCase()}@trava.local`;

const account = (id, fullName) => ({
    emailAddress: evaluationEmail(id), username: `qa.${id.toLowerCase()}`,
    fullName, countryCode: 'EG', preferredCurrency: 'EGP',
});

export function evaluationFixtures(demo) {
    const names = ['Mariam Hassan', 'Omar Nasser', 'Salma Adel', 'Karim Amin', 'Farida Soliman',
        'Yassin Ali', 'Nour Hatem', 'Layla Said', 'Amr Mahmoud', 'Hana Khaled', 'Mina Samir', 'Sara Fawzy'];
    const travellers = names.map((name, index) => account(`U${index + 1}`, name));
    travellers[2].suspended = true;
    const image = demo.hotels[3].imageUrls[0];
    const images = [image, demo.hotels[0].imageUrls[0], demo.hotels[2].imageUrls[0]];
    const tiers = [
        { daysBeforeService: { startDay: 7, endDay: null }, refundPercentage: 100 },
        { daysBeforeService: { startDay: 3, endDay: 7 }, refundPercentage: 50 },
        { daysBeforeService: { startDay: 1, endDay: 3 }, refundPercentage: 20 },
        { daysBeforeService: { startDay: 0, endDay: 1 }, refundPercentage: 0 },
    ];
    const airlines = ['QX', 'QY', 'QZ'].map((iataCode, index) => ({
        ...demo.airlines[2], iataCode, averageRating: 0,
        name: ['Nile Evaluation Air', 'Delta Evaluation Air', 'Sphinx Evaluation Air'][index],
        moderator: account(['M1', 'M2', 'M5'][index], ['Amal Salem', 'Ayman Ibrahim', 'Adel Said'][index]),
        cancellationPolicies: tiers, bagPolicy: { priceExtraBag: 20000, maxExtraBagCount: 2 },
    }));
    const flight = (id, airlineIata, from, to, daysFromNow, options = {}) => ({
        number: `${900 + id}`, airlineIata, from, to, daysFromNow,
        departureHourUtc: 10, departureMinuteUtc: 0, durationMinutes: 75,
        maxBagWeight: 32, economyPrice: 100000, businessPrice: 200000, ...options,
    });
    const flights = [
        flight(1, 'QX', 'CAI', 'LXR', 5), flight(2, 'QX', 'LXR', 'CAI', 9),
        flight(3, 'QX', 'CAI', 'HBE', 6, { economyOnly: true, lastSeat: true }),
        flight(4, 'QX', 'CAI', 'HBE', 5), flight(5, 'QX', 'HBE', 'CAI', 7),
        flight(6, 'QX', 'CAI', 'HBE', -4),
        flight(7, 'QY', 'LHR', 'CAI', 6, { durationMinutes: 285 }),
        flight(8, 'QY', 'HBE', 'CAI', 6), flight(9, 'QZ', 'CAI', 'HBE', 8),
        flight(10, 'QY', 'HBE', 'CAI', 5), flight(11, 'QY', 'CAI', 'HBE', 8),
        flight(12, 'QX', 'CAI', 'LXR', 6, { economyPrice: 120000 }),
    ];
    const room = (number, price, options = {}) => ({
        number, type: 'Double Room', bedCount: 1, maxOccupancy: 2, pricePerNight: price * 100, ...options,
    });
    const hotel = (id, moderatorId, name, cityName, rooms) => ({
        ...demo.hotels[3], name, cityName, rooms, imageUrls: images,
        address: `${id} Evaluation Square, ${cityName}`, averageRating: 0,
        moderator: account(`M${moderatorId}`, `${cityName} Hotel Manager ${id}`),
        cancellationPolicies: tiers,
    });
    const hotels = [
        hotel(1, 3, 'Cairo Evaluation Hotel', 'Cairo', [1000, 1500, 1200, 1300, 1100, 2000, 2000, 900]
            .map((price, index) => room(101 + index, price, { blocked: index === 4 }))),
        hotel(2, 4, 'Cairo Evaluation Annex', 'Cairo', [room(201, 800), room(202, 800)]),
        hotel(4, 6, 'Luxor Evaluation Hotel', 'Luxor', [room(401, 1200), room(402, 1400)]),
    ];

    const day = (cityName, activity) => ({ cityName, countryCode: 'EG', notes: `Explore ${cityName}.`,
        activities: activity ? [activity] : [] });
    const walk = (city) => ({ name: `${city} walking tour`, time: '09:00' });
    const egyptDays = ['Cairo', 'Cairo', 'Luxor', 'Luxor'].map((city) => day(city, walk(city)));
    const itinerary = (id, title, days, options = {}) => ({
        authorEmail: evaluationEmail('U1'), title: `${id} · ${title}`, countries: ['EG'], daysFromNow: 5,
        days, visibility: 'private', ...options,
    });
    const budget = (category, amount) => ({ category, amount, currency: 'EGP' });
    const train = { mode: 'train', fromCityName: 'Cairo', fromCountryCode: 'EG', toCityName: 'Luxor',
        toCountryCode: 'EG', amount: 1000, currency: 'EGP', dayIndex: 1 };
    const longTrip = itinerary('I3', 'Sixty days by the Nile',
        Array.from({ length: 60 }, (_, index) => day(index < 30 ? 'Cairo' : 'Luxor')), { visibility: 'public' });
    const itineraries = [
        itinerary('I1', 'Cairo and Luxor plans', egyptDays),
        itinerary('I2', 'Five days along the Nile', [
            { ...day('Cairo', { ...walk('Cairo'), imageUrls: [image] }), budgets: [budget('food', 500)] },
            ...egyptDays,
        ], { visibility: 'public', transportCosts: [train] }),
        longTrip,
        itinerary('I3c', 'Sixty days by the Nile', longTrip.days, { authorEmail: evaluationEmail('U2'), cloneOf: longTrip.title }),
        itinerary('I4', 'Exactly 4,500 EGP', [
            { ...day('Cairo', { name: 'Museum visit', cost: 700, currency: 'EGP' }),
                budgets: [budget('food', 500), budget('accommodation', 2000), budget('inCityTransport', 300)] },
            day('Luxor'),
        ], { transportCosts: [train] }),
        itinerary('I5', 'Mixed EGP and USD', [{ ...day('Cairo', { name: 'Guided tour', cost: 50, currency: 'USD' }),
            budgets: [budget('food', 1000)] }]),
        itinerary('I6', 'A weekend in Cairo', [day('Cairo', walk('Cairo'))],
            { authorEmail: evaluationEmail('U5'), visibility: 'public' }),
        itinerary('I7', 'Luxor temple circuit', [day('Luxor', walk('Luxor'))],
            { authorEmail: evaluationEmail('U2'), visibility: 'public' }),
    ];

    const post = (id, user, title, body, options = {}) => ({
        title: `${id} · ${title}`, authorEmail: evaluationEmail(user), body, tags: ['egypt'], ...options,
    });
    const luxorTopics = ['Sunrise at Karnak', 'West Bank by Bicycle', 'Winter Market', 'Temple Courtyards',
        'A Ferry Crossing', 'Walking the Corniche', 'Valley of the Kings', 'Early Breakfast',
        'Museum Afternoon', 'A Garden by the Nile', 'After the Crowds'];
    const posts = [
        post('P1', 'U1', 'Nile journal draft', 'Packing notes for the first morning in Cairo.',
            { status: 'draft', tags: ['egypt', 'planning'], imageUrls: [image] }),
        post('P2', 'U1', 'Two stops along the Nile', 'We spent two days in Cairo before taking the train south.',
            { tags: ['egypt', 'nile'], imageUrls: images.slice(0, 2), itineraryTitle: itineraries[1].title,
                likedBy: [evaluationEmail('U2')], comments: [
                    { authorEmail: evaluationEmail('U2'), text: 'C1 · Taking the early train sounds ideal.' },
                    { authorEmail: evaluationEmail('U5'), text: 'C2 · I saved this route for next month.' },
                    { authorEmail: evaluationEmail('U8'), text: 'C3 · The station is easy to reach by taxi.' },
                ] }),
        post('P3', 'U2', 'A morning at the station', 'A short walk and coffee before the train.'),
        ...luxorTopics.map((topic, index) => post(`P${index + 4}`, `U${index + 2}`, `Luxor: ${topic}`,
            `Notes from Luxor on ${topic.toLowerCase()}, with time to explore before the afternoon heat.`,
            { tags: ['egypt', 'luxor'], daysFromNow: index - 15,
                likedBy: travellers.slice(0, Math.min(index, 9)).map(({ emailAddress }) => emailAddress) })),
        post('P15', 'U5', 'A quiet Cairo weekend', 'An itinerary for two slow mornings and one museum.'),
        post('P16', 'U6', 'Three walks in Cairo', 'Walks along the river, through the garden, and back to the hotel.'),
    ];
    return { travellers, airlines, flights, hotels, itineraries, posts };
}
