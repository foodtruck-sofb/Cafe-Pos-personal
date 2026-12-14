/**
 * Approved ASH & FLAMES Menu (10 categories, 41 menu entries + 1 draft Signature Platter).
 * Only Beverages have confirmed prices (₹10 / ₹20).
 * All unpriced items are created as draft/unpublished (status="inactive", isAvailable=false)
 * until confirmed prices are entered by the admin.
 */
export type SeedItem = {
  name: string;
  serving: string;
  shortDescription?: string;
  description?: string;
  kind?: "standard" | "combo";
  pricePaise?: number;
  isSignature?: boolean;
  isBestseller?: boolean;
  status?: "active" | "inactive";
  protein: number | null;
  kcal: number | null;
  ingredients: string;
  allergens: string[];
  dietary: string[];
};

export type SeedCategory = {
  name: string;
  group: string;
  station: string;
  isFeatured?: boolean;
  description?: string;
  items: SeedItem[];
};

const dairy = ["dairy"];
const wheat = ["wheat"];

export const MENU: SeedCategory[] = [
  {
    name: "Chicken Charcoal Specials",
    group: "Charcoal Grill",
    station: "grill",
    isFeatured: true,
    description: "Juicy charcoal-grilled chicken tikkas and kebabs cooked over live embers.",
    items: [
      { name: "Ash & Flames Malai Tikka", serving: "", isSignature: true, protein: null, kcal: null, ingredients: "", allergens: dairy, dietary: ["non-veg"] },
      { name: "Classic Charcoal Tikka", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["non-veg"] },
      { name: "Inferno Peri Peri Tikka", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["non-veg"] },
      { name: "Lehsuni Flame Kebab", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["non-veg"] },
      { name: "Royal Charcoal Seekh", serving: "", isSignature: true, protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["non-veg"] },
      {
        name: "The Ash & Flames Signature Platter",
        serving: "",
        shortDescription: "Charcoal chicken · Royal Charcoal Seekh · Rumali Roti · Mint chutney · Garden salad",
        description: "Proposed signature platter featuring charcoal chicken, Royal Charcoal Seekh, Rumali Roti, mint chutney, and garden salad.",
        isSignature: true,
        status: "inactive",
        protein: null,
        kcal: null,
        ingredients: "",
        allergens: [],
        dietary: ["non-veg"],
      },
    ],
  },
  {
    name: "Veg Charcoal Specials",
    group: "Charcoal Grill",
    station: "grill",
    isFeatured: true,
    description: "Smoky vegetarian kebabs and paneer tikkas charred over charcoal.",
    items: [
      { name: "Green Ember Kebab", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Charcoal Paneer Tikka", serving: "", protein: null, kcal: null, ingredients: "", allergens: dairy, dietary: ["vegetarian"] },
      { name: "Achari Ember Paneer", serving: "", protein: null, kcal: null, ingredients: "", allergens: dairy, dietary: ["vegetarian"] },
    ],
  },
  {
    name: "Signature Wraps",
    group: "Wraps",
    station: "grill",
    isFeatured: true,
    description: "Hand-rolled wraps packed with charcoal-grilled fillings and house sauces.",
    items: [
      { name: "Inferno Chicken Wrap", serving: "", protein: null, kcal: null, ingredients: "", allergens: wheat, dietary: ["non-veg"] },
      { name: "Ash & Flames Cheese Tikka Wrap", serving: "", protein: null, kcal: null, ingredients: "", allergens: [...wheat, ...dairy], dietary: ["non-veg"] },
      { name: "Creamy Flame Chicken Wrap", serving: "", protein: null, kcal: null, ingredients: "", allergens: [...wheat, ...dairy], dietary: ["non-veg"] },
      { name: "Lehsuni Chicken Wrap", serving: "", protein: null, kcal: null, ingredients: "", allergens: wheat, dietary: ["non-veg"] },
      { name: "Paneer Cheese Ember Wrap", serving: "", protein: null, kcal: null, ingredients: "", allergens: [...wheat, ...dairy], dietary: ["vegetarian"] },
    ],
  },
  {
    name: "Fries & Loaded Fries",
    group: "Fries",
    station: "fryer",
    isFeatured: true,
    description: "Golden crispy fries and loaded ember bowls topped with sauces and grilled chicken.",
    items: [
      { name: "Classic Crispy Fries", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Inferno Fries", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Inferno Cheese Fries", serving: "", protein: null, kcal: null, ingredients: "", allergens: dairy, dietary: ["vegetarian"] },
      { name: "Cheesy Ember Fries", serving: "", protein: null, kcal: null, ingredients: "", allergens: dairy, dietary: ["vegetarian"] },
      { name: "Ash & Flames Chicken Loaded Fries", serving: "", isSignature: true, protein: null, kcal: null, ingredients: "", allergens: dairy, dietary: ["non-veg"] },
      { name: "Smoky BBQ Chicken Fries", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["non-veg"] },
      { name: "Tandoori Ember Fries", serving: "", protein: null, kcal: null, ingredients: "", allergens: dairy, dietary: ["vegetarian"] },
    ],
  },
  {
    name: "Signature Dips & Sauces",
    group: "Sides",
    station: "assembly",
    description: "House-crafted chutneys and signature creamy dips.",
    items: [
      { name: "Ash & Flames Signature Mint Chutney", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Classic Mayo", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Roasted Garlic Mayo", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Inferno Peri-Peri Mayo", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
    ],
  },
  {
    name: "Fresh Salads",
    group: "Sides",
    station: "assembly",
    description: "Crisp garden-fresh accompaniments.",
    items: [
      { name: "Fresh Garden Salad", serving: "", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
    ],
  },
  {
    name: "Breads",
    group: "Sides",
    station: "grill",
    description: "Freshly prepared breads to pair with your grill.",
    items: [
      { name: "Classic Rumali Roti", serving: "", protein: null, kcal: null, ingredients: "", allergens: wheat, dietary: ["vegetarian"] },
    ],
  },
  {
    name: "Chicken Barbeque",
    group: "Charcoal Grill",
    station: "grill",
    isFeatured: true,
    description: "Whole and half charcoal barbeque chicken served with Rumali Roti and garlic sauce.",
    items: [
      {
        name: "Ash & Flames Full Chicken Barbeque",
        serving: "One whole chicken · Includes 2 Rumali Rotis and Garlic Sauce",
        shortDescription: "One whole chicken · Includes 2 Rumali Rotis & Garlic Sauce",
        description: "Smoky, juicy and packed with barbeque flavour. Served with fresh Rumali Roti and our signature garlic sauce.",
        isSignature: true,
        protein: null,
        kcal: null,
        ingredients: "",
        allergens: wheat,
        dietary: ["non-veg"],
      },
      {
        name: "Ash & Flames Half Chicken Barbeque",
        serving: "Half chicken · Includes 1 Rumali Roti and Garlic Sauce",
        shortDescription: "Half chicken · Includes 1 Rumali Roti & Garlic Sauce",
        description: "Smoky, juicy and packed with barbeque flavour. Served with fresh Rumali Roti and our signature garlic sauce.",
        protein: null,
        kcal: null,
        ingredients: "",
        allergens: wheat,
        dietary: ["non-veg"],
      },
    ],
  },
  {
    name: "Beverages",
    group: "Drinks",
    station: "drinks",
    description: "Chilled bottled water and refreshing beverages.",
    items: [
      { name: "Water Bottle Small", serving: "", pricePaise: 1000, status: "active", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Water Bottle Large", serving: "", pricePaise: 2000, status: "active", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Campa Cola", serving: "", pricePaise: 2000, status: "active", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Campa Orange", serving: "", pricePaise: 2000, status: "active", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Campa Lemon", serving: "", pricePaise: 2000, status: "active", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Campa Energy (Bottle)", serving: "", pricePaise: 2000, status: "active", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Sprite", serving: "", pricePaise: 2000, status: "active", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
      { name: "Thums Up", serving: "", pricePaise: 2000, status: "active", protein: null, kcal: null, ingredients: "", allergens: [], dietary: ["vegetarian"] },
    ],
  },
  {
    name: "Signature Combos",
    group: "Combos",
    station: "assembly",
    isFeatured: true,
    description: "Curated Ash & Flames meal boxes.",
    items: [
      { name: "Ash & Flames Solo Box", serving: "", kind: "combo", shortDescription: "Chicken wrap · Fries · One drink", description: "Includes Chicken wrap, Fries, and One drink.", protein: null, kcal: null, ingredients: "", allergens: wheat, dietary: ["non-veg"] },
      { name: "Royal Kebab Box", serving: "", kind: "combo", shortDescription: "Chicken tikka · Rumali Roti · Signature dip", description: "Includes Chicken tikka, Rumali Roti, and Signature dip.", protein: null, kcal: null, ingredients: "", allergens: wheat, dietary: ["non-veg"] },
      { name: "Inferno Loaded Box", serving: "", kind: "combo", shortDescription: "Loaded chicken fries · One drink", description: "Includes Loaded chicken fries and One drink.", protein: null, kcal: null, ingredients: "", allergens: dairy, dietary: ["non-veg"] },
      { name: "Green Ember Box", serving: "", kind: "combo", shortDescription: "Paneer wrap · Fries · One drink", description: "Includes Paneer wrap, Fries, and One drink.", protein: null, kcal: null, ingredients: "", allergens: [...wheat, ...dairy], dietary: ["vegetarian"] },
      { name: "Ash & Flames Duo Box", serving: "", kind: "combo", shortDescription: "Two wraps · Large fries · Two drinks", description: "Includes Two wraps, Large fries, and Two drinks.", protein: null, kcal: null, ingredients: "", allergens: wheat, dietary: ["non-veg"] },
    ],
  },
];

/** Core stock items from the "Master Protein System" plus staple produce. Base units only; no costs. */
export const SEED_INGREDIENTS: { name: string; baseUnit: "g" | "ml" | "pc"; kind: "ingredient" | "packaging"; category: string; units?: { name: string; factor: number }[] }[] = [
  { name: "Chicken drumsticks (raw)", baseUnit: "g", kind: "ingredient", category: "Protein", units: [{ name: "kg", factor: 1000 }] },
  { name: "Chicken thigh (raw)", baseUnit: "g", kind: "ingredient", category: "Protein", units: [{ name: "kg", factor: 1000 }] },
  { name: "Chicken breast (for steaming)", baseUnit: "g", kind: "ingredient", category: "Protein", units: [{ name: "kg", factor: 1000 }] },
  { name: "Eggs", baseUnit: "pc", kind: "ingredient", category: "Protein", units: [{ name: "tray (30)", factor: 30 }] },
  { name: "Paneer", baseUnit: "g", kind: "ingredient", category: "Dairy", units: [{ name: "kg", factor: 1000 }] },
  { name: "Yogurt / curd", baseUnit: "g", kind: "ingredient", category: "Dairy", units: [{ name: "kg", factor: 1000 }] },
  { name: "Cream / malai", baseUnit: "ml", kind: "ingredient", category: "Dairy", units: [{ name: "litre", factor: 1000 }] },
  { name: "Cheese", baseUnit: "g", kind: "ingredient", category: "Dairy", units: [{ name: "kg", factor: 1000 }] },
  { name: "Maggi noodles (with tastemaker)", baseUnit: "pc", kind: "ingredient", category: "Dry goods", units: [{ name: "box (48)", factor: 48 }] },
  { name: "Frozen potato fries", baseUnit: "g", kind: "ingredient", category: "Frozen", units: [{ name: "kg", factor: 1000 }] },
  { name: "Frying oil", baseUnit: "ml", kind: "ingredient", category: "Oils", units: [{ name: "litre", factor: 1000 }] },
  { name: "Roll / paratha", baseUnit: "pc", kind: "ingredient", category: "Bakery", units: [{ name: "pack (10)", factor: 10 }] },
  { name: "Rice (raw)", baseUnit: "g", kind: "ingredient", category: "Dry goods", units: [{ name: "kg", factor: 1000 }] },
  { name: "Sweet corn", baseUnit: "g", kind: "ingredient", category: "Produce", units: [{ name: "kg", factor: 1000 }] },
  { name: "Mixed vegetables", baseUnit: "g", kind: "ingredient", category: "Produce", units: [{ name: "kg", factor: 1000 }] },
  { name: "Onion", baseUnit: "g", kind: "ingredient", category: "Produce", units: [{ name: "kg", factor: 1000 }] },
  { name: "Tomato", baseUnit: "g", kind: "ingredient", category: "Produce", units: [{ name: "kg", factor: 1000 }] },
  { name: "Cucumber", baseUnit: "g", kind: "ingredient", category: "Produce", units: [{ name: "kg", factor: 1000 }] },
  { name: "Capsicum", baseUnit: "g", kind: "ingredient", category: "Produce", units: [{ name: "kg", factor: 1000 }] },
  { name: "Cabbage / lettuce", baseUnit: "g", kind: "ingredient", category: "Produce", units: [{ name: "kg", factor: 1000 }] },
  { name: "Lemon", baseUnit: "pc", kind: "ingredient", category: "Produce" },
  { name: "Peri-peri seasoning", baseUnit: "g", kind: "ingredient", category: "Spices", units: [{ name: "kg", factor: 1000 }] },
  { name: "Tea (leaves)", baseUnit: "g", kind: "ingredient", category: "Beverage", units: [{ name: "kg", factor: 1000 }] },
  { name: "Bowl with lid (packaging)", baseUnit: "pc", kind: "packaging", category: "Packaging", units: [{ name: "pack (50)", factor: 50 }] },
  { name: "Paper box (packaging)", baseUnit: "pc", kind: "packaging", category: "Packaging", units: [{ name: "pack (100)", factor: 100 }] },
  { name: "Cup 300ml with lid (packaging)", baseUnit: "pc", kind: "packaging", category: "Packaging", units: [{ name: "pack (50)", factor: 50 }] },
  { name: "Carry bag (packaging)", baseUnit: "pc", kind: "packaging", category: "Packaging", units: [{ name: "pack (100)", factor: 100 }] },
];

export const EXPENSE_CATEGORIES: { name: string; classification: "operating" | "inventory_purchase" | "labor" | "platform_fee" }[] = [
  { name: "Ingredients (direct purchase)", classification: "inventory_purchase" },
  { name: "Packaging (direct purchase)", classification: "inventory_purchase" },
  { name: "Fuel", classification: "operating" },
  { name: "Gas / LPG", classification: "operating" },
  { name: "Vehicle maintenance", classification: "operating" },
  { name: "Staff wages", classification: "labor" },
  { name: "Event fees", classification: "operating" },
  { name: "Rent & parking", classification: "operating" },
  { name: "Utilities", classification: "operating" },
  { name: "Cleaning supplies", classification: "operating" },
  { name: "Repairs", classification: "operating" },
  { name: "Licenses & permits", classification: "operating" },
  { name: "Marketing", classification: "operating" },
  { name: "Payment fees", classification: "platform_fee" },
  { name: "Marketplace commissions", classification: "platform_fee" },
  { name: "Other", classification: "operating" },
];

export const CHECKLIST_TEMPLATES: {
  name: string;
  category: string;
  frequency: "per_shift" | "daily" | "weekly" | "monthly" | "on_demand";
  items: { label: string; kind?: "check" | "temperature" | "number" | "text"; min?: number; max?: number; unit?: string }[];
}[] = [
  {
    name: "Opening checklist",
    category: "Opening",
    frequency: "daily",
    items: [
      { label: "Truck exterior and serving window clean" },
      { label: "Hand-wash station stocked (soap, water, paper towels)" },
      { label: "Gas lines and burners checked for leaks" },
      { label: "Fire extinguisher present and in date" },
      { label: "Refrigerator temperature", kind: "temperature", min: 0, max: 5, unit: "°C" },
      { label: "Freezer temperature", kind: "temperature", max: -15, min: -30, unit: "°C" },
      { label: "Raw chicken stored below ready-to-eat items" },
      { label: "POS, printer and kiosk switched on and online" },
    ],
  },
  {
    name: "Ingredient receiving",
    category: "Receiving",
    frequency: "on_demand",
    items: [
      { label: "Chilled delivery temperature", kind: "temperature", min: 0, max: 5, unit: "°C" },
      { label: "Packaging intact, no damage or leaks" },
      { label: "Expiry / use-by dates checked" },
      { label: "Supplier and invoice recorded" },
    ],
  },
  {
    name: "Cooking & hot holding",
    category: "Temperature checks",
    frequency: "per_shift",
    items: [
      { label: "Chicken core temperature (cooked)", kind: "temperature", min: 75, max: 100, unit: "°C" },
      { label: "Hot-holding temperature", kind: "temperature", min: 63, max: 100, unit: "°C" },
    ],
  },
  {
    name: "Closing checklist",
    category: "Closing",
    frequency: "daily",
    items: [
      { label: "All surfaces cleaned and sanitised" },
      { label: "Leftover cooked food discarded or recorded as waste" },
      { label: "Fridge temperature at close", kind: "temperature", min: 0, max: 5, unit: "°C" },
      { label: "Gas supply turned off" },
      { label: "Cash counted and drawer closed in the app" },
      { label: "Waste bins emptied" },
    ],
  },
  {
    name: "Weekly equipment & truck",
    category: "Maintenance",
    frequency: "weekly",
    items: [
      { label: "Generator / power checked" },
      { label: "Tyres and lights checked" },
      { label: "Fryer oil quality checked / changed" },
      { label: "Deep clean of fridge and freezer" },
      { label: "Pest control inspection" },
    ],
  },
];
