import type {
  BusinessState,
  CustomerOrder,
  InventoryItem,
  OrderLine,
  Product,
  ProductId,
} from "@/types/domain";

const PRODUCTS: Product[] = [
  { id: "lamp", name: "Desk lamp", priceCents: 4800 },
  { id: "bottle", name: "Water bottle", priceCents: 2200 },
  { id: "backpack", name: "Backpack", priceCents: 6500 },
  { id: "notebook", name: "Notebook set", priceCents: 1400 },
];

const stock = (productId: ProductId, onHand: number): InventoryItem => ({
  productId,
  onHand,
  reserved: 0,
  opening: onHand,
  received: 0,
  shipped: 0,
  damaged: 0,
});

export function makeOrder(
  id: string,
  customer: string,
  dueAtHour: number,
  lines: OrderLine[],
): CustomerOrder {
  const valueCents = lines.reduce((sum, line) => {
    const product = PRODUCTS.find((p) => p.id === line.productId)!;
    return sum + product.priceCents * line.quantity;
  }, 0);
  return { id, customer, lines, valueCents, dueAtHour, status: "pending" };
}

/**
 * The healthy shop. Stock plus two deliveries already on the way cover every
 * open order, so nothing is at risk until something is disrupted.
 */
export function createInitialState(): BusinessState {
  return {
    clockHour: 0,
    cashCents: 82_600,
    revenueCents: 0,
    budget: { limitCents: 45_000, spentCents: 0 },
    products: structuredClone(PRODUCTS),
    inventory: [
      stock("lamp", 6),
      stock("bottle", 30),
      stock("backpack", 4),
      stock("notebook", 40),
    ],
    suppliers: [
      {
        id: "northwind",
        name: "Northwind Supply",
        status: "active",
        offers: [
          { productId: "lamp", unitCostCents: 2000, leadTimeHours: 24, availableUnits: 12 },
          { productId: "bottle", unitCostCents: 800, leadTimeHours: 24, availableUnits: 40 },
          { productId: "backpack", unitCostCents: 2900, leadTimeHours: 24, availableUnits: 8 },
          { productId: "notebook", unitCostCents: 500, leadTimeHours: 24, availableUnits: 60 },
        ],
      },
      {
        id: "brightline",
        name: "Brightline Wholesale",
        status: "active",
        offers: [
          { productId: "lamp", unitCostCents: 2300, leadTimeHours: 36, availableUnits: 20 },
          { productId: "backpack", unitCostCents: 3300, leadTimeHours: 36, availableUnits: 10 },
        ],
      },
      {
        id: "harbor",
        name: "Harbor Express",
        status: "active",
        offers: [
          { productId: "lamp", unitCostCents: 3100, leadTimeHours: 8, availableUnits: 10 },
          { productId: "bottle", unitCostCents: 1300, leadTimeHours: 8, availableUnits: 20 },
          { productId: "backpack", unitCostCents: 4300, leadTimeHours: 8, availableUnits: 6 },
        ],
      },
      {
        id: "paperco",
        name: "Paper & Co",
        status: "active",
        offers: [
          { productId: "notebook", unitCostCents: 650, leadTimeHours: 24, availableUnits: 80 },
          { productId: "bottle", unitCostCents: 950, leadTimeHours: 30, availableUnits: 30 },
        ],
      },
    ],
    orders: [
      makeOrder("ORD-1001", "Maple Street Cafe", 30, [
        { productId: "lamp", quantity: 2 },
        { productId: "notebook", quantity: 5 },
      ]),
      makeOrder("ORD-1002", "Trailhead Club", 24, [{ productId: "backpack", quantity: 3 }]),
      makeOrder("ORD-1003", "Corner Gym", 36, [{ productId: "bottle", quantity: 8 }]),
      makeOrder("ORD-1004", "Oak & Pine Studio", 40, [{ productId: "lamp", quantity: 6 }]),
      makeOrder("ORD-1005", "City Hikers", 32, [
        { productId: "backpack", quantity: 4 },
        { productId: "bottle", quantity: 4 },
      ]),
      makeOrder("ORD-1006", "Elm School", 48, [{ productId: "notebook", quantity: 12 }]),
      makeOrder("ORD-1007", "Riverside Library", 72, [
        { productId: "lamp", quantity: 6 },
        { productId: "notebook", quantity: 8 },
      ]),
      makeOrder("ORD-1008", "Summit Camp", 72, [
        { productId: "backpack", quantity: 2 },
        { productId: "bottle", quantity: 6 },
      ]),
    ],
    purchaseOrders: [
      {
        id: "PO-1",
        supplierId: "northwind",
        productId: "lamp",
        quantity: 10,
        costCents: 20_000,
        leadTimeHours: 24,
        status: "ordered",
        arrivesAtHour: 24,
        recovery: false,
      },
      {
        id: "PO-2",
        supplierId: "northwind",
        productId: "backpack",
        quantity: 6,
        costCents: 17_400,
        leadTimeHours: 24,
        status: "ordered",
        arrivesAtHour: 24,
        recovery: false,
      },
    ],
    authorizations: [],
    transactions: [
      { id: "TX-1", reference: "opening", kind: "opening", amountCents: 120_000, atHour: 0, memo: "Opening balance" },
      { id: "TX-2", reference: "purchase:PO-1", kind: "purchase", amountCents: -20_000, atHour: 0, memo: "10 × Desk lamp from Northwind Supply" },
      { id: "TX-3", reference: "purchase:PO-2", kind: "purchase", amountCents: -17_400, atHour: 0, memo: "6 × Backpack from Northwind Supply" },
    ],
    faults: [],
    nextId: 3,
  };
}
