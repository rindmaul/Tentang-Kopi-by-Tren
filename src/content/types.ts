export type MenuPhoto = { src: string; tile?: number };

export type MenuItem = {
  id: string;
  name: string;
  price: number;
  maxPrice?: number;
  description?: string;
  tags: string[];
  photo?: MenuPhoto;
  categoryId: string;
};

export type MenuCategory = {
  id: string;
  label: string;
  description: string;
  items: MenuItem[];
};

export type MenuResponse = { count: number; categories: MenuCategory[] };

export type OpeningHours = { day: string; time: string };

export type Site = {
  name: string;
  address: string;
  instagram: string;
  whatsapp: string | null;
  maps: string | null;
  hours: OpeningHours[];
  featuredIds: string[];
};

export type ContentResult<T> =
  { data: T; error: null } | { data: null; error: string };
