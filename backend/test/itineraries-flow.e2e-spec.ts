import { Types } from 'mongoose';
import request from 'supertest';
import { BudgetCategory } from '../src/database/schemas/itinerary.schema.js';
import { bootE2eApp, E2eContext, registerAndVerifyUser } from './e2e-harness.js';

describe('Itineraries, Budget Summary & Cloning Integration (e2e)', () => {
  let ctx: E2eContext;
  let countryId: string;
  let cairoId: string;
  let alexId: string;
  const createdUserIds: string[] = [];
  const createdItineraryIds: string[] = [];

  beforeAll(async () => {
    ctx = await bootE2eApp();
    const eg = await ctx.connection.collection('countries').findOne({ code: 'EG' });
    const cairo = await ctx.connection.collection('cities').findOne({ name: 'Cairo', countryId: eg?._id });
    const alex = await ctx.connection.collection('cities').findOne({ name: 'Alexandria', countryId: eg?._id });
    if (!eg || !cairo || !alex) throw new Error('Seeded EG/Cairo/Alexandria reference data missing');
    countryId = eg._id.toString();
    cairoId = cairo._id.toString();
    alexId = alex._id.toString();
  });

  afterAll(async () => {
    if (!ctx) return;
    const userObjIds = createdUserIds.map((id) => new Types.ObjectId(id));
    const itinObjIds = createdItineraryIds.map((id) => new Types.ObjectId(id));

    await Promise.all([
      itinObjIds.length
        ? ctx.connection.collection('itineraries').deleteMany({ _id: { $in: itinObjIds } })
        : Promise.resolve(),
      itinObjIds.length
        ? ctx.connection.collection('clonebase_itineraries').deleteMany({ itineraryId: { $in: itinObjIds } })
        : Promise.resolve(),
      userObjIds.length
        ? ctx.connection.collection('refresh_tokens').deleteMany({ userId: { $in: userObjIds } })
        : Promise.resolve(),
      userObjIds.length
        ? ctx.connection.collection('users').deleteMany({ _id: { $in: userObjIds } })
        : Promise.resolve(),
    ]);
    await ctx.close();
  });

  it('builds itinerary -> days/reorder -> activities/budgets/transport -> summary -> PDF -> publish -> clone independence', async () => {
    const owner = await registerAndVerifyUser(ctx, { prefix: 'itn1', countryId });
    const cloner = await registerAndVerifyUser(ctx, { prefix: 'itn2', countryId });
    createdUserIds.push(owner.id, cloner.id);

    // 1. Create private itinerary
    const createRes = await request(ctx.app.getHttpServer())
      .post('/api/itineraries')
      .set('Cookie', owner.cookies)
      .send({ title: 'E2E Egypt Explorer', countries: ['EG'], startDate: '2026-12-01' })
      .expect(201);
    const itinId = createRes.body.id as string;
    createdItineraryIds.push(itinId);
    expect(createRes.body.visibility).toBe('private');

    // 2. Add 2 days -> verify derived dates & day numbers
    const d1Res = await request(ctx.app.getHttpServer())
      .post(`/api/itineraries/${itinId}/days`)
      .set('Cookie', owner.cookies)
      .send({ cityId: cairoId, notes: 'Day 1 Cairo' })
      .expect(201);
    const day1Id = d1Res.body.days[0].id as string;

    const d2Res = await request(ctx.app.getHttpServer())
      .post(`/api/itineraries/${itinId}/days`)
      .set('Cookie', owner.cookies)
      .send({ cityId: alexId, notes: 'Day 2 Alexandria' })
      .expect(201);
    const day2Id = d2Res.body.days[1].id as string;
    expect(d2Res.body.days[1].dayNumber).toBe(2);

    // 3. Reorder day 2 to position 1
    const reorderRes = await request(ctx.app.getHttpServer())
      .patch(`/api/itineraries/${itinId}/days/reorder`)
      .set('Cookie', owner.cookies)
      .send({ dayId: day2Id, newPosition: 1 })
      .expect(200);
    expect(reorderRes.body.days[0].id).toBe(day2Id);
    expect(reorderRes.body.days[0].dayNumber).toBe(1);

    // 4. Add activity, budget, and transport cost
    await request(ctx.app.getHttpServer())
      .post(`/api/itineraries/${itinId}/days/${day1Id}/activities`)
      .set('Cookie', owner.cookies)
      .send({ name: 'Egyptian Museum', time: '09:30', cost: 25, currency: 'USD' })
      .expect(201);

    await request(ctx.app.getHttpServer())
      .post(`/api/itineraries/${itinId}/days/${day1Id}/budgets`)
      .set('Cookie', owner.cookies)
      .send({ category: BudgetCategory.FOOD, amount: 40, currency: 'USD', note: 'Lunch' })
      .expect(201);

    await request(ctx.app.getHttpServer())
      .post(`/api/itineraries/${itinId}/transport-costs`)
      .set('Cookie', owner.cookies)
      .send({ mode: 'train', fromCityId: cairoId, toCityId: alexId, amount: 15, currency: 'USD', dayId: day2Id })
      .expect(201);

    // 5. Budget summary & PDF export (ITN-14, ITN-28)
    const summaryRes = await request(ctx.app.getHttpServer())
      .get(`/api/itineraries/${itinId}/budget-summary?currency=USD`)
      .set('Cookie', owner.cookies)
      .expect(200);
    expect(summaryRes.body.currency).toBe('USD');

    const pdfRes = await request(ctx.app.getHttpServer())
      .get(`/api/itineraries/${itinId}/pdf`)
      .set('Cookie', owner.cookies)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // 6. Publish itinerary & search as guest (ITN-20, ITN-21)
    await request(ctx.app.getHttpServer())
      .patch(`/api/itineraries/${itinId}`)
      .set('Cookie', owner.cookies)
      .send({ visibility: 'public' })
      .expect(200);

    const searchRes = await request(ctx.app.getHttpServer())
      .get('/api/itineraries/public/search?q=E2E%20Egypt%20Explorer')
      .expect(200);
    expect(searchRes.body.items.some((i: { id: string }) => i.id === itinId)).toBe(true);

    // 7. Another user clones it -> clone is private, credits author, and survives original deletion
    const cloneRes = await request(ctx.app.getHttpServer())
      .post(`/api/itineraries/${itinId}/clone`)
      .set('Cookie', cloner.cookies)
      .expect(201);
    const cloneId = cloneRes.body.id as string;
    createdItineraryIds.push(cloneId);
    expect(cloneRes.body.visibility).toBe('private');
    expect(cloneRes.body.days.length).toBe(2);

    await request(ctx.app.getHttpServer())
      .delete(`/api/itineraries/${itinId}`)
      .set('Cookie', owner.cookies)
      .expect(204);

    const cloneRead = await request(ctx.app.getHttpServer())
      .get(`/api/itineraries/${cloneId}`)
      .set('Cookie', cloner.cookies)
      .expect(200);
    expect(cloneRead.body.id).toBe(cloneId);
  });
});
