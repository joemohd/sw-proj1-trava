import { BadRequestException } from '@nestjs/common';
import { DateTime } from 'luxon';
import { LOCAL_TIME_FORMAT } from './flights.constants.js';

export function localToUtc(localTime: string, timeZone: string, label: string): Date {
  const local = DateTime.fromISO(localTime, { zone: timeZone });
  if (!local.isValid) {
    throw new BadRequestException(`${label} "${localTime}" is not a valid date and time.`);
  }
  if (local.toFormat(LOCAL_TIME_FORMAT) !== localTime) {
    throw new BadRequestException(`${label} "${localTime}" does not exist in ${timeZone} (daylight-saving change).`);
  }
  return local.toUTC().toJSDate();
}

export function utcToLocal(utc: Date, timeZone: string): string {
  return DateTime.fromJSDate(utc, { zone: timeZone }).toFormat(LOCAL_TIME_FORMAT);
}

export interface UtcDayBounds {
  start: Date;
  end: Date;
}

export function localDayBoundsUtc(utc: Date, timeZone: string): UtcDayBounds {
  const start = DateTime.fromJSDate(utc, { zone: timeZone }).startOf('day');
  return { start: start.toUTC().toJSDate(), end: start.plus({ days: 1 }).toUTC().toJSDate() };
}
