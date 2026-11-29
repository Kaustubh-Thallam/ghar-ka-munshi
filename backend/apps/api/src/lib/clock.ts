export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export function fixedClock(isoOrDate: string | Date): Clock {
  const fixedMs = (typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate).getTime();
  if (Number.isNaN(fixedMs)) {
    throw new RangeError('Invalid fixedClock date');
  }
  return {
    now: () => new Date(fixedMs),
  };
}
