import { NotFoundException, StreamableFile } from '@nestjs/common';
import request from 'supertest';
import { BudgetCategory } from '../database/schemas/itinerary.schema.js';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
  VALID_ID_2,
  VALID_ID_3,
} from '../test-utils/route-test-harness.js';
import { BudgetSummaryService } from './budget-summary.service.js';
import { ItinerariesController } from './itineraries.controller.js';
import { ItinerariesService } from './itineraries.service.js';
import { ItineraryPdfService } from './itinerary-pdf.service.js';
import { ItinerarySearchService } from './itinerary-search.service.js';
import {
  ActivitiesController,
  BudgetsController,
  TransportCostsController,
} from './itinerary-items.controller.js';
import { PublicItinerariesService } from './public-itineraries.service.js';

const validItineraryBody = {
  title: 'Egypt Trip',
  countries: ['EG'],
  startDate: '2026-12-01',
};

describe('Section 9: Itineraries & Items Endpoints', () => {
  let harness: RouteTestHarness;

  const itinerariesService = {
    create: vi.fn(),
    listMine: vi.fn(),
    getMine: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    addDay: vi.fn(),
    reorderDays: vi.fn(),
    updateDay: vi.fn(),
    deleteDay: vi.fn(),
    addActivity: vi.fn(),
    addBudget: vi.fn(),
    addTransportCost: vi.fn(),
    linkBooking: vi.fn(),
    unlinkBooking: vi.fn(),
    findOwned: vi.fn(),
    updateActivity: vi.fn(),
    deleteActivity: vi.fn(),
    addActivityImage: vi.fn(),
    deleteActivityImage: vi.fn(),
    updateBudget: vi.fn(),
    deleteBudget: vi.fn(),
    updateTransportCost: vi.fn(),
    deleteTransportCost: vi.fn(),
  };
  const publicService = { search: vi.fn(), view: vi.fn(), clone: vi.fn(), currencies: vi.fn() };
  const budgetSummaryService = { resolveCurrency: vi.fn(), summarize: vi.fn() };
  const searchService = { hotels: vi.fn(), flights: vi.fn() };
  const pdfService = { export: vi.fn() };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [
        ItinerariesController,
        ActivitiesController,
        BudgetsController,
        TransportCostsController,
      ],
      providers: [
        { provide: ItinerariesService, useValue: itinerariesService },
        { provide: PublicItinerariesService, useValue: publicService },
        { provide: BudgetSummaryService, useValue: budgetSummaryService },
        { provide: ItinerarySearchService, useValue: searchService },
        { provide: ItineraryPdfService, useValue: pdfService },
      ],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    itinerariesService.create.mockResolvedValue({ id: VALID_ID });
    itinerariesService.listMine.mockResolvedValue({ items: [], page: 1, total: 0 });
    itinerariesService.getMine.mockResolvedValue({ id: VALID_ID });
    itinerariesService.update.mockResolvedValue({ id: VALID_ID });
    itinerariesService.remove.mockResolvedValue(undefined);
    itinerariesService.addDay.mockResolvedValue({ id: VALID_ID });
    itinerariesService.reorderDays.mockResolvedValue({ id: VALID_ID });
    itinerariesService.updateDay.mockResolvedValue({ id: VALID_ID });
    itinerariesService.deleteDay.mockResolvedValue({ id: VALID_ID });
    itinerariesService.addActivity.mockResolvedValue({ id: VALID_ID });
    itinerariesService.addBudget.mockResolvedValue({ id: VALID_ID });
    itinerariesService.addTransportCost.mockResolvedValue({ id: VALID_ID });
    itinerariesService.linkBooking.mockResolvedValue({ id: VALID_ID });
    itinerariesService.unlinkBooking.mockResolvedValue({ id: VALID_ID });
    itinerariesService.findOwned.mockResolvedValue({ _id: VALID_ID, title: 'Egypt Trip' });
    itinerariesService.updateActivity.mockResolvedValue({ id: VALID_ID });
    itinerariesService.deleteActivity.mockResolvedValue({ id: VALID_ID });
    itinerariesService.addActivityImage.mockResolvedValue({ id: VALID_ID });
    itinerariesService.deleteActivityImage.mockResolvedValue({ id: VALID_ID });
    itinerariesService.updateBudget.mockResolvedValue({ id: VALID_ID });
    itinerariesService.deleteBudget.mockResolvedValue({ id: VALID_ID });
    itinerariesService.updateTransportCost.mockResolvedValue({ id: VALID_ID });
    itinerariesService.deleteTransportCost.mockResolvedValue({ id: VALID_ID });
    publicService.search.mockResolvedValue({ items: [], page: 1, total: 0 });
    publicService.view.mockResolvedValue({ id: VALID_ID });
    publicService.clone.mockResolvedValue({ id: VALID_ID_2 });
    budgetSummaryService.resolveCurrency.mockResolvedValue('USD');
    budgetSummaryService.summarize.mockResolvedValue({ currency: 'USD', grandTotal: 0 });
    searchService.hotels.mockResolvedValue({ results: [] });
    searchService.flights.mockResolvedValue({ results: [] });
    pdfService.export.mockResolvedValue({
      filename: 'itinerary.pdf',
      file: new StreamableFile(Buffer.from('%PDF-1.4')),
    });
  });

  afterAll(async () => harness?.app.close());

  describe('Itinerary CRUD (ITN-01, ITN-03, ITN-20)', () => {
    it('Normal & Boundary: creates, lists, reads, updates, deletes itinerary; title len 100 vs 101', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).post('/api/itineraries').set('Cookie', cookie).send(validItineraryBody).expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/itineraries')
        .set('Cookie', cookie)
        .send({ title: 'A'.repeat(100), countries: ['eg', 'ae'], startDate: '2026-12-01' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/itineraries')
        .set('Cookie', cookie)
        .send({ ...validItineraryBody, title: 'A'.repeat(101) })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/itineraries')
        .set('Cookie', cookie)
        .send({ ...validItineraryBody, countries: [] })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/itineraries')
        .set('Cookie', cookie)
        .send({ ...validItineraryBody, countries: ['EG', 'EG'] })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/itineraries')
        .set('Cookie', cookie)
        .send({ ...validItineraryBody, startDate: 'not-a-date' })
        .expect(400);

      await request(harness.app.getHttpServer()).get('/api/itineraries?page=1').set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get('/api/itineraries?page=0').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get(`/api/itineraries/${VALID_ID}`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/itineraries/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ title: 'Updated', visibility: 'public' })
        .expect(200);
      await request(harness.app.getHttpServer()).delete(`/api/itineraries/${VALID_ID}`).set('Cookie', cookie).expect(204);
    });

    it('Abnormal: rejects unauthenticated and non-USER roles', async () => {
      await request(harness.app.getHttpServer()).post('/api/itineraries').send(validItineraryBody).expect(401);
      await request(harness.app.getHttpServer())
        .post('/api/itineraries')
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send(validItineraryBody)
        .expect(403);
    });
  });

  describe('Days CRUD & Reorder (ITN-05, ITN-07, ITN-08)', () => {
    it('Normal & Boundary: adds, updates, reorders, deletes day; notes len 2000 vs 2001; newPosition 1 vs 0', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/days`)
        .set('Cookie', cookie)
        .send({ cityId: VALID_ID_2, notes: 'A'.repeat(2000) })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/days`)
        .set('Cookie', cookie)
        .send({ cityId: VALID_ID_2, notes: 'A'.repeat(2001) })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/itineraries/${VALID_ID}/days/${VALID_ID_3}`)
        .set('Cookie', cookie)
        .send({ notes: 'Updated' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/itineraries/${VALID_ID}/days/reorder`)
        .set('Cookie', cookie)
        .send({ dayId: VALID_ID_3, newPosition: 1 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/itineraries/${VALID_ID}/days/reorder`)
        .set('Cookie', cookie)
        .send({ dayId: VALID_ID_3, newPosition: 0 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .delete(`/api/itineraries/${VALID_ID}/days/${VALID_ID_3}`)
        .set('Cookie', cookie)
        .expect(200);
    });
  });

  describe('Activities & Activity Images (ITN-10, ITN-12, GEN-08)', () => {
    it('Normal & Boundary: creates, updates, deletes activity; uploads & deletes image', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/days/${VALID_ID_2}/activities`)
        .set('Cookie', cookie)
        .send({ name: 'A'.repeat(100), description: 'B'.repeat(1000), time: '09:30', cost: 25.5, currency: 'USD' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/days/${VALID_ID_2}/activities`)
        .set('Cookie', cookie)
        .send({ name: 'A'.repeat(101) })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/days/${VALID_ID_2}/activities`)
        .set('Cookie', cookie)
        .send({ name: 'Walk', time: '25:00' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/days/${VALID_ID_2}/activities`)
        .set('Cookie', cookie)
        .send({ name: 'Walk', cost: -1, currency: 'USD' })
        .expect(400);

      await request(harness.app.getHttpServer())
        .patch(`/api/activities/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ name: 'Museum', cost: 0, currency: 'USD' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .post(`/api/activities/${VALID_ID}/images`)
        .set('Cookie', cookie)
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), { filename: 'a.png', contentType: 'image/png' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/activities/${VALID_ID}/images`)
        .set('Cookie', cookie)
        .expect(400);
      await request(harness.app.getHttpServer())
        .delete(`/api/activities/${VALID_ID}/images/${VALID_ID_2}`)
        .set('Cookie', cookie)
        .expect(200);
      await request(harness.app.getHttpServer()).delete(`/api/activities/${VALID_ID}`).set('Cookie', cookie).expect(200);
    });
  });

  describe('Budgets, Budget Summary & Transport Costs (ITN-14, ITN-16, ITN-18)', () => {
    it('Normal & Boundary: budgets CRUD, budget-summary, transport-costs CRUD', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/days/${VALID_ID_2}/budgets`)
        .set('Cookie', cookie)
        .send({ category: BudgetCategory.FOOD, amount: 45.5, currency: 'USD', note: 'A'.repeat(200) })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/days/${VALID_ID_2}/budgets`)
        .set('Cookie', cookie)
        .send({ category: BudgetCategory.FOOD, amount: -1, currency: 'USD' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/budgets/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ amount: 0, note: 'Updated' })
        .expect(200);
      await request(harness.app.getHttpServer()).delete(`/api/budgets/${VALID_ID}`).set('Cookie', cookie).expect(200);

      await request(harness.app.getHttpServer()).get(`/api/itineraries/${VALID_ID}/budget-summary?currency=EUR`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/itineraries/${VALID_ID}/budget-summary?currency=EURO`).set('Cookie', cookie).expect(400);

      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/transport-costs`)
        .set('Cookie', cookie)
        .send({ mode: 'train', fromCityId: VALID_ID, toCityId: VALID_ID_2, amount: 30, currency: 'USD', dayId: VALID_ID_3 })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/transport-costs`)
        .set('Cookie', cookie)
        .send({ mode: 'A'.repeat(51), fromCityId: VALID_ID, toCityId: VALID_ID_2, amount: 30, currency: 'USD', dayId: VALID_ID_3 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/transport-costs/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ mode: 'bus', amount: 15 })
        .expect(200);
      await request(harness.app.getHttpServer()).delete(`/api/transport-costs/${VALID_ID}`).set('Cookie', cookie).expect(200);
    });
  });

  describe('Supported currencies (ITN-14, ITN-16, ITN-18)', () => {
    it('Normal: guests read the currency list; the static route is not read as an itinerary id', async () => {
      publicService.currencies.mockResolvedValue([{ code: 'EGP', name: 'Egyptian Pound' }]);
      const response = await request(harness.app.getHttpServer()).get('/api/itineraries/currencies').expect(200);
      expect(response.body).toEqual([{ code: 'EGP', name: 'Egyptian Pound' }]);
      expect(itinerariesService.getMine).not.toHaveBeenCalled();
    });
  });

  describe('Public Search, View, Clone, Hotels, Flights, Bookings Link, PDF (ITN-20..ITN-28)', () => {
    it('Normal & Boundary: public search/view, clone, hotels/flights search, link/unlink booking, PDF export', async () => {
      await request(harness.app.getHttpServer())
        .get('/api/itineraries/public/search?q=Cairo&country=EG&minDays=0&maxDays=60&page=1')
        .expect(200);
      await request(harness.app.getHttpServer()).get('/api/itineraries/public/search?maxDays=61').expect(400);
      await request(harness.app.getHttpServer()).get(`/api/itineraries/public/${VALID_ID}?currency=USD`).expect(200);
      publicService.view.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).get(`/api/itineraries/public/${VALID_ID}`).expect(404);

      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).post(`/api/itineraries/${VALID_ID}/clone`).set('Cookie', cookie).expect(201);
      await request(harness.app.getHttpServer()).post(`/api/itineraries/${VALID_ID}/clone`).expect(401);

      await request(harness.app.getHttpServer())
        .get(`/api/itineraries/${VALID_ID}/hotels?groupIndex=0&guests=2&rooms=1`)
        .set('Cookie', cookie)
        .expect(200);
      await request(harness.app.getHttpServer())
        .get(`/api/itineraries/${VALID_ID}/hotels?groupIndex=-1&guests=2&rooms=1`)
        .set('Cookie', cookie)
        .expect(400);

      await request(harness.app.getHttpServer())
        .get(`/api/itineraries/${VALID_ID}/flights?origin=CAI&tripType=round-trip&adults=1`)
        .set('Cookie', cookie)
        .expect(200);
      await request(harness.app.getHttpServer())
        .get(`/api/itineraries/${VALID_ID}/flights?origin=INVALID`)
        .set('Cookie', cookie)
        .expect(400);

      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/bookings`)
        .set('Cookie', cookie)
        .send({ bookingId: VALID_ID_2, dayId: VALID_ID_3 })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/itineraries/${VALID_ID}/bookings`)
        .set('Cookie', cookie)
        .send({ bookingId: INVALID_ID, dayId: VALID_ID_3 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .delete(`/api/itineraries/${VALID_ID}/bookings/${VALID_ID_2}`)
        .set('Cookie', cookie)
        .expect(200);

      await request(harness.app.getHttpServer()).get(`/api/itineraries/${VALID_ID}/pdf`).set('Cookie', cookie).expect(200);
    });
  });
});
