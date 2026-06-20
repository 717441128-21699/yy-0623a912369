import fs from 'fs';
import path from 'path';
import { DatabaseData, ModelName, ClinicData, ProductData, InventoryData, OrderData, OrderItemData, DeliveryData } from '../types/models';

const DATA_DIR = path.join(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

export type WhereCondition<T> = Partial<T> | ((item: T) => boolean);

export interface IncludeOption {
  model: ModelName;
  as: string;
  foreignKey?: string;
  include?: IncludeOption[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getEmptyDatabase(): DatabaseData {
  return {
    clinics: [],
    products: [],
    inventories: [],
    orders: [],
    orderItems: [],
    deliveries: [],
  };
}

function readDatabase(): DatabaseData {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const empty = getEmptyDatabase();
    writeDatabase(empty);
    return empty;
  }
  try {
    const content = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(content) as DatabaseData;
  } catch {
    const empty = getEmptyDatabase();
    writeDatabase(empty);
    return empty;
  }
}

function writeDatabase(data: DatabaseData): void {
  ensureDataDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function matchCondition<T>(item: T, condition?: WhereCondition<T>): boolean {
  if (!condition) return true;
  if (typeof condition === 'function') {
    return (condition as (item: T) => boolean)(item);
  }
  const cond = condition as Record<string, any>;
  for (const key of Object.keys(cond)) {
    if (cond[key] !== undefined && (item as any)[key] !== cond[key]) {
      return false;
    }
  }
  return true;
}

function nowString(): string {
  return new Date().toISOString();
}

function applyInclude(
  item: any,
  parentModel: ModelName,
  includes: IncludeOption[],
  db: DatabaseData
): any {
  const result: any = { ...item };
  for (const inc of includes) {
    const relatedData = db[inc.model] as any[];
    let related: any;

    if (inc.model === 'orderItems' && parentModel === 'orders') {
      related = relatedData.filter((r: any) => r.orderId === item.id);
    } else if (inc.model === 'deliveries' && parentModel === 'orders') {
      related = relatedData.find((r: any) => r.orderId === item.id) || null;
    } else if (inc.model === 'products' && (inc.as === 'product' || inc.as === 'substituteProduct')) {
      const pidKey = inc.as === 'substituteProduct' ? 'substituteProductId' : 'productId';
      related = relatedData.find((r: any) => r.id === item[pidKey]) || null;
    } else if (inc.model === 'clinics' && inc.as === 'clinic') {
      related = relatedData.find((r: any) => r.id === item.clinicId) || null;
    } else if (inc.model === 'inventories' && inc.as === 'inventory') {
      related = relatedData.find((r: any) => r.productId === item.id) || null;
    } else if (inc.model === 'orders' && inc.as === 'order') {
      related = relatedData.find((r: any) => r.id === item.orderId) || null;
    } else {
      const fk = inc.foreignKey || `${parentModel.slice(0, -1)}Id`;
      related = relatedData.filter((r: any) => r[fk] === item.id);
    }

    if (inc.include && inc.include.length > 0) {
      if (Array.isArray(related)) {
        related = related.map((r: any) => applyInclude(r, inc.model, inc.include!, db));
      } else if (related !== null && related !== undefined) {
        related = applyInclude(related, inc.model, inc.include, db);
      }
    }

    result[inc.as] = related;
  }
  return result;
}

class Database {
  public reset(): void {
    writeDatabase(getEmptyDatabase());
  }

  public sync(): Promise<void> {
    ensureDataDir();
    if (!fs.existsSync(DB_FILE)) {
      writeDatabase(getEmptyDatabase());
    }
    return Promise.resolve();
  }

  public authenticate(): Promise<void> {
    try {
      readDatabase();
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  }

  public findAll<T extends ModelName>(
    modelName: T,
    options?: {
      where?: WhereCondition<DatabaseData[T][number]>;
      order?: [keyof DatabaseData[T][number], 'ASC' | 'DESC'][];
      limit?: number;
      include?: IncludeOption[];
    }
  ): any[] {
    const db = readDatabase();
    let items = [...db[modelName]] as any[];

    if (options?.where) {
      items = items.filter((item) => matchCondition(item, options.where as any));
    }

    if (options?.order) {
      for (const [key, direction] of [...options.order].reverse()) {
        items.sort((a, b) => {
          const aVal = a[key as string];
          const bVal = b[key as string];
          if (aVal === bVal) return 0;
          const compare = aVal > bVal ? 1 : -1;
          return direction === 'ASC' ? compare : -compare;
        });
      }
    }

    if (options?.limit) {
      items = items.slice(0, options.limit);
    }

    if (options?.include && options.include.length > 0) {
      items = items.map((item) => applyInclude(item, modelName, options.include!, db));
    }

    return items;
  }

  public findByPk<T extends ModelName>(
    modelName: T,
    id: string,
    options?: {
      include?: IncludeOption[];
    }
  ): any | null {
    const db = readDatabase();
    const item = (db[modelName] as any[]).find((i) => i.id === id);
    if (!item) return null;

    if (options?.include && options.include.length > 0) {
      return applyInclude(item, modelName, options.include, db);
    }
    return item;
  }

  public findOne<T extends ModelName>(
    modelName: T,
    options?: {
      where?: WhereCondition<DatabaseData[T][number]>;
      include?: IncludeOption[];
    }
  ): any | null {
    const results = this.findAll(modelName, { ...options, limit: 1 });
    return results.length > 0 ? results[0] : null;
  }

  public create<T extends ModelName>(modelName: T, data: Omit<DatabaseData[T][number], 'createdAt' | 'updatedAt'>): any {
    const db = readDatabase();
    const now = nowString();
    const newItem: any = {
      ...data,
      createdAt: now,
      updatedAt: now,
    };
    (db[modelName] as any[]).push(newItem);
    writeDatabase(db);
    return { ...newItem };
  }

  public bulkCreate<T extends ModelName>(modelName: T, data: Array<Omit<DatabaseData[T][number], 'createdAt' | 'updatedAt'>>): any[] {
    const db = readDatabase();
    const now = nowString();
    const createdItems: any[] = [];
    for (const item of data) {
      const newItem: any = {
        ...item,
        createdAt: now,
        updatedAt: now,
      };
      (db[modelName] as any[]).push(newItem);
      createdItems.push(newItem);
    }
    writeDatabase(db);
    return createdItems;
  }

  public update<T extends ModelName>(
    modelName: T,
    id: string,
    updates: Partial<DatabaseData[T][number]>
  ): any | null {
    const db = readDatabase();
    const items = db[modelName] as any[];
    const index = items.findIndex((i) => i.id === id);
    if (index === -1) return null;

    items[index] = {
      ...items[index],
      ...updates,
      updatedAt: nowString(),
    };
    writeDatabase(db);
    return items[index];
  }

  public destroy<T extends ModelName>(
    modelName: T,
    options?: { where?: WhereCondition<DatabaseData[T][number]> }
  ): number {
    const db = readDatabase();
    const items = db[modelName] as any[];
    const originalLength = items.length;

    if (options?.where) {
      const filtered = items.filter((item) => !matchCondition(item, options.where as any));
      (db[modelName] as any) = filtered;
    } else {
      (db[modelName] as any) = [];
    }

    writeDatabase(db);
    return originalLength - (db[modelName] as any[]).length;
  }
}

export const db = new Database();

export const ClinicRepo = {
  findAll: (opts?: any) => db.findAll('clinics', opts),
  findByPk: (id: string, opts?: any) => db.findByPk('clinics', id, opts),
  findOne: (opts?: any) => db.findOne('clinics', opts),
  create: (data: Omit<ClinicData, 'createdAt' | 'updatedAt'>) => db.create('clinics', data),
  bulkCreate: (data: Array<Omit<ClinicData, 'createdAt' | 'updatedAt'>>) => db.bulkCreate('clinics', data),
  update: (id: string, updates: Partial<ClinicData>) => db.update('clinics', id, updates),
  destroy: (opts?: any) => db.destroy('clinics', opts),
};

export const ProductRepo = {
  findAll: (opts?: any) => db.findAll('products', opts),
  findByPk: (id: string, opts?: any) => db.findByPk('products', id, opts),
  findOne: (opts?: any) => db.findOne('products', opts),
  create: (data: Omit<ProductData, 'createdAt' | 'updatedAt'>) => db.create('products', data),
  bulkCreate: (data: Array<Omit<ProductData, 'createdAt' | 'updatedAt'>>) => db.bulkCreate('products', data),
  update: (id: string, updates: Partial<ProductData>) => db.update('products', id, updates),
  destroy: (opts?: any) => db.destroy('products', opts),
};

export const InventoryRepo = {
  findAll: (opts?: any) => db.findAll('inventories', opts),
  findByPk: (id: string, opts?: any) => db.findByPk('inventories', id, opts),
  findOne: (opts?: any) => db.findOne('inventories', opts),
  create: (data: Omit<InventoryData, 'createdAt' | 'updatedAt'>) => db.create('inventories', data),
  bulkCreate: (data: Array<Omit<InventoryData, 'createdAt' | 'updatedAt'>>) => db.bulkCreate('inventories', data),
  update: (id: string, updates: Partial<InventoryData>) => db.update('inventories', id, updates),
  destroy: (opts?: any) => db.destroy('inventories', opts),
};

export const OrderRepo = {
  findAll: (opts?: any) => db.findAll('orders', opts),
  findByPk: (id: string, opts?: any) => db.findByPk('orders', id, opts),
  findOne: (opts?: any) => db.findOne('orders', opts),
  create: (data: Omit<OrderData, 'createdAt' | 'updatedAt'>) => db.create('orders', data),
  bulkCreate: (data: Array<Omit<OrderData, 'createdAt' | 'updatedAt'>>) => db.bulkCreate('orders', data),
  update: (id: string, updates: Partial<OrderData>) => db.update('orders', id, updates),
  destroy: (opts?: any) => db.destroy('orders', opts),
};

export const OrderItemRepo = {
  findAll: (opts?: any) => db.findAll('orderItems', opts),
  findByPk: (id: string, opts?: any) => db.findByPk('orderItems', id, opts),
  findOne: (opts?: any) => db.findOne('orderItems', opts),
  create: (data: Omit<OrderItemData, 'createdAt' | 'updatedAt'>) => db.create('orderItems', data),
  bulkCreate: (data: Array<Omit<OrderItemData, 'createdAt' | 'updatedAt'>>) => db.bulkCreate('orderItems', data),
  update: (id: string, updates: Partial<OrderItemData>) => db.update('orderItems', id, updates),
  destroy: (opts?: any) => db.destroy('orderItems', opts),
};

export const DeliveryRepo = {
  findAll: (opts?: any) => db.findAll('deliveries', opts),
  findByPk: (id: string, opts?: any) => db.findByPk('deliveries', id, opts),
  findOne: (opts?: any) => db.findOne('deliveries', opts),
  create: (data: Omit<DeliveryData, 'createdAt' | 'updatedAt'>) => db.create('deliveries', data),
  bulkCreate: (data: Array<Omit<DeliveryData, 'createdAt' | 'updatedAt'>>) => db.bulkCreate('deliveries', data),
  update: (id: string, updates: Partial<DeliveryData>) => db.update('deliveries', id, updates),
  destroy: (opts?: any) => db.destroy('deliveries', opts),
};
