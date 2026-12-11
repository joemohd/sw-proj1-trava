import { Transform } from 'class-transformer';

export const TrimString = () =>
  Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.trim();
    }
    return value;
  });

export const UpperCode = () =>
  Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.trim().toUpperCase();
    }
    return value;
  });

export const UpperCodes = () =>
  Transform(({ value }) => {
    if (Array.isArray(value)) {
      return value.map((item) => {
        if (typeof item === 'string') {
          return item.trim().toUpperCase();
        }
        return item;
      });
    }
    return value;
  });
