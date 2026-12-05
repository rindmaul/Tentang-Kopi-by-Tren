import type {
  MenuCategory,
  MenuItem,
  MenuPhoto,
  MenuResponse,
  OpeningHours,
  Site,
} from "./types";

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string";
const integer = (value: unknown): value is number => Number.isInteger(value);
const textList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(text);

function isPhoto(value: unknown): value is MenuPhoto {
  return (
    record(value) &&
    text(value.src) &&
    (value.tile === undefined || (integer(value.tile) && value.tile >= 0))
  );
}

function isItem(value: unknown): value is MenuItem {
  return (
    record(value) &&
    text(value.id) &&
    text(value.name) &&
    integer(value.price) &&
    value.price > 0 &&
    (value.maxPrice === undefined ||
      (integer(value.maxPrice) && value.maxPrice >= value.price)) &&
    (value.description === undefined || text(value.description)) &&
    textList(value.tags) &&
    (value.photo === undefined || isPhoto(value.photo)) &&
    text(value.categoryId)
  );
}

function isCategory(value: unknown): value is MenuCategory {
  return (
    record(value) &&
    text(value.id) &&
    text(value.label) &&
    text(value.description) &&
    Array.isArray(value.items) &&
    value.items.every(isItem) &&
    value.items.every((item) => item.categoryId === value.id)
  );
}

export function parseMenuResponse(value: unknown): MenuResponse | null {
  if (
    !record(value) ||
    !integer(value.count) ||
    !Array.isArray(value.categories) ||
    !value.categories.every(isCategory)
  )
    return null;
  const items = value.categories.flatMap((category) => category.items);
  const ids = new Set(items.map((item) => item.id));
  return value.count === items.length && ids.size === items.length
    ? (value as MenuResponse)
    : null;
}

function isHours(value: unknown): value is OpeningHours {
  return record(value) && text(value.day) && text(value.time);
}

export function parseSite(value: unknown): Site | null {
  if (!record(value)) return null;
  const nullableText = (entry: unknown) => entry === null || text(entry);
  return text(value.name) &&
    text(value.address) &&
    text(value.instagram) &&
    nullableText(value.whatsapp) &&
    nullableText(value.maps) &&
    Array.isArray(value.hours) &&
    value.hours.every(isHours) &&
    textList(value.featuredIds)
    ? (value as Site)
    : null;
}
