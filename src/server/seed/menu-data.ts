/**
 * Source: ../menu/Food_Truck_Final_Menu.pdf ("Updated Internal Menu").
 * Prices are NOT in the source document and are intentionally absent.
 * Protein/kcal are preliminary (source note: recalculate after recipes are locked) → nutritionVerified=false.
 * General-menu nutrition is TBD in the source → null.
 */
export type SeedItem = {
  name: string;
  serving: string;
  protein: number | null;
  kcal: number | null;
  ingredients: string;
  allergens: string[];
  dietary: string[];
};

export type SeedCategory = { name: string; group: "Healthy" | "General"; station: string; items: SeedItem[] };

const egg = ["egg"];
const dairy = ["dairy"];

export const MENU: SeedCategory[] = [
  {
    name: "Eggs",
    group: "Healthy",
    station: "grill",
    items: [
      { name: "Steamed Omelette", serving: "2 eggs / ~120g", protein: 13, kcal: 150, ingredients: "Eggs, onion, tomato, capsicum, coriander, green chilli, black pepper, salt", allergens: egg, dietary: ["eggetarian", "high-protein"] },
      { name: "Omelette Salad", serving: "2 eggs + ~150g salad", protein: 15, kcal: 220, ingredients: "Eggs, cucumber, tomato, onion, cabbage/lettuce, lemon dressing, herbs, salt", allergens: egg, dietary: ["eggetarian"] },
      { name: "Masala Steamed Omelette", serving: "2 eggs / ~140g", protein: 13, kcal: 175, ingredients: "Eggs, onion, tomato, capsicum, green chilli, coriander, Indian masala, black pepper, salt", allergens: egg, dietary: ["eggetarian"] },
    ],
  },
  {
    name: "Chicken Drumsticks",
    group: "Healthy",
    station: "grill",
    items: [
      { name: "Peri Peri Drumsticks", serving: "2 pcs / ~220g", protein: 38, kcal: 330, ingredients: "Chicken drumsticks, yogurt/light marinade, peri-peri spice, garlic, ginger, lemon, black pepper, salt, coriander", allergens: dairy, dietary: ["non-veg", "high-protein"] },
      { name: "Lemon Pepper Drumsticks", serving: "2 pcs / ~220g", protein: 38, kcal: 320, ingredients: "Chicken drumsticks, lemon juice/zest, black pepper, garlic, mixed herbs, salt, coriander", allergens: [], dietary: ["non-veg", "high-protein"] },
      { name: "Malai Drumsticks", serving: "2 pcs / ~230g", protein: 37, kcal: 370, ingredients: "Chicken drumsticks, yogurt, light cream/malai, ginger-garlic, green chilli, cardamom, garam masala, lemon, salt", allergens: dairy, dietary: ["non-veg", "high-protein"] },
      { name: "Pepper Herb Drumsticks", serving: "2 pcs / ~220g", protein: 38, kcal: 325, ingredients: "Chicken drumsticks, black pepper, garlic, mixed herbs, lemon, ginger, salt, coriander", allergens: [], dietary: ["non-veg", "high-protein"] },
      { name: "Spicy Tikka Drumsticks", serving: "2 pcs / ~230g", protein: 38, kcal: 350, ingredients: "Chicken drumsticks, yogurt, ginger-garlic, Kashmiri chilli, cumin, coriander, garam masala, lemon, salt", allergens: dairy, dietary: ["non-veg", "high-protein"] },
    ],
  },
  {
    name: "Chicken Thighs",
    group: "Healthy",
    station: "grill",
    items: [
      { name: "Peri Peri Chicken Thighs", serving: "1 thigh / ~200g", protein: 36, kcal: 330, ingredients: "Chicken thigh, yogurt/light marinade, peri-peri spice, garlic, ginger, lemon, herbs", allergens: dairy, dietary: ["non-veg", "high-protein"] },
      { name: "Lemon Pepper Chicken Thighs", serving: "1 thigh / ~200g", protein: 36, kcal: 320, ingredients: "Chicken thigh, lemon, black pepper, garlic, mixed herbs, salt", allergens: [], dietary: ["non-veg", "high-protein"] },
      { name: "Malai Tikka Chicken Thighs", serving: "1 thigh / ~210g", protein: 35, kcal: 365, ingredients: "Chicken thigh, yogurt, malai/cream, ginger-garlic, cardamom, garam masala, green chilli, lemon, salt", allergens: dairy, dietary: ["non-veg", "high-protein"] },
      { name: "Pepper Herb Chicken Thighs", serving: "1 thigh / ~200g", protein: 36, kcal: 325, ingredients: "Chicken thigh, black pepper, rosemary/oregano/mixed herbs, garlic, lemon, salt", allergens: [], dietary: ["non-veg", "high-protein"] },
      { name: "Spicy Tikka Chicken Thighs", serving: "1 thigh / ~210g", protein: 35, kcal: 345, ingredients: "Chicken thigh, yogurt, ginger-garlic, Kashmiri chilli, cumin, coriander, garam masala, lemon, salt", allergens: dairy, dietary: ["non-veg", "high-protein"] },
    ],
  },
  {
    name: "Protein Bowls",
    group: "Healthy",
    station: "assembly",
    items: [
      { name: "Chicken Protein Bowl", serving: "~250g", protein: 38, kcal: 330, ingredients: "Steamed chicken, mixed vegetables, sweet corn, lemon, house herbs, black pepper, salt", allergens: [], dietary: ["non-veg", "high-protein"] },
      { name: "Chicken & Egg Protein Bowl", serving: "~300g", protein: 48, kcal: 410, ingredients: "Steamed chicken, 2 boiled eggs, mixed vegetables, sweet corn, herbs, lemon, black pepper, salt", allergens: egg, dietary: ["non-veg", "high-protein"] },
      { name: "Paneer Protein Bowl", serving: "~280g", protein: 25, kcal: 390, ingredients: "Paneer, mixed vegetables, sweet corn, coriander, Indian spices, lemon, salt", allergens: dairy, dietary: ["vegetarian", "high-protein"] },
      { name: "Chicken Rice Protein Bowl", serving: "~350g", protein: 36, kcal: 430, ingredients: "Steamed chicken, cooked rice, mixed vegetables, herbs, lemon, black pepper, salt", allergens: [], dietary: ["non-veg"] },
      { name: "Chicken Egg Rice Bowl", serving: "~380g", protein: 43, kcal: 500, ingredients: "Steamed chicken, 1 egg, cooked rice, mixed vegetables, herbs, lemon, salt", allergens: egg, dietary: ["non-veg"] },
    ],
  },
  {
    name: "Salads",
    group: "Healthy",
    station: "assembly",
    items: [
      { name: "Chicken Salad", serving: "~300g", protein: 34, kcal: 300, ingredients: "Steamed chicken, cucumber, tomato, onion, cabbage/lettuce, sweet corn, lemon-herb dressing", allergens: [], dietary: ["non-veg", "high-protein"] },
      { name: "Peri Peri Chicken Salad", serving: "~300g", protein: 34, kcal: 315, ingredients: "Steamed chicken, cucumber, tomato, onion, cabbage/lettuce, corn, peri-peri seasoning, lemon dressing", allergens: [], dietary: ["non-veg", "high-protein"] },
      { name: "Lemon Pepper Chicken Salad", serving: "~300g", protein: 34, kcal: 305, ingredients: "Steamed chicken, cucumber, tomato, onion, cabbage/lettuce, corn, lemon, black pepper, herbs", allergens: [], dietary: ["non-veg", "high-protein"] },
      { name: "Paneer Salad", serving: "~280g", protein: 22, kcal: 340, ingredients: "Paneer, cucumber, tomato, onion, cabbage/lettuce, corn, lemon-herb dressing", allergens: dairy, dietary: ["vegetarian"] },
      { name: "Garden Salad", serving: "~220g", protein: 5, kcal: 150, ingredients: "Cucumber, tomato, onion, cabbage/lettuce, carrot, corn, lemon, herbs, salt", allergens: [], dietary: ["vegan"] },
    ],
  },
  {
    name: "Sides",
    group: "Healthy",
    station: "assembly",
    items: [
      { name: "Corn Cup", serving: "~150g", protein: 5, kcal: 145, ingredients: "Sweet corn, lemon, black pepper, herbs, salt", allergens: [], dietary: ["vegan"] },
      { name: "Boiled Egg", serving: "1 egg / ~50g", protein: 6, kcal: 75, ingredients: "Egg, black pepper, salt", allergens: egg, dietary: ["eggetarian"] },
      { name: "Steamed Vegetables", serving: "~180g", protein: 5, kcal: 100, ingredients: "Broccoli, carrot, cauliflower, beans, cabbage/zucchini, herbs, salt", allergens: [], dietary: ["vegan"] },
      { name: "Cucumber Lemon Salad", serving: "~150g", protein: 1, kcal: 35, ingredients: "Cucumber, lemon juice, herbs, black pepper, salt", allergens: [], dietary: ["vegan"] },
    ],
  },
  {
    name: "Drinks",
    group: "Healthy",
    station: "drinks",
    items: [
      { name: "Lemon Mint Cooler", serving: "~300ml", protein: 0, kcal: 45, ingredients: "Lemon, mint, water, ice, optional controlled sweetener", allergens: [], dietary: ["vegan"] },
      { name: "Jaljeera", serving: "~300ml", protein: 0, kcal: 35, ingredients: "Water, roasted cumin, mint, lemon, black salt, ginger, spices", allergens: [], dietary: ["vegan"] },
      { name: "Buttermilk", serving: "~300ml", protein: 4, kcal: 80, ingredients: "Curd, water, roasted cumin, coriander, mint, black salt", allergens: dairy, dietary: ["vegetarian"] },
      { name: "Unsweetened Iced Tea", serving: "~300ml", protein: 0, kcal: 5, ingredients: "Tea, water, lemon, ice, no added sugar", allergens: [], dietary: ["vegan"] },
    ],
  },
  {
    name: "Maggi",
    group: "General",
    station: "stove",
    items: [
      { name: "Cheese Chilli Maggi", serving: "1 serving", protein: null, kcal: null, ingredients: "Maggi noodles, tastemaker, cheese, green chilli, garlic, onion, capsicum, chilli flakes", allergens: ["wheat", "dairy"], dietary: ["vegetarian"] },
      { name: "Masala Maggi", serving: "1 serving", protein: null, kcal: null, ingredients: "Maggi noodles, tastemaker, onion, tomato, green chilli, coriander, spices", allergens: ["wheat"], dietary: ["vegetarian"] },
      { name: "All Mix Veggie Maggi", serving: "1 serving", protein: null, kcal: null, ingredients: "Maggi noodles, tastemaker, carrot, peas, capsicum, corn, onion, tomato", allergens: ["wheat"], dietary: ["vegetarian"] },
      { name: "Garlic Maggi", serving: "1 serving", protein: null, kcal: null, ingredients: "Maggi noodles, tastemaker, fresh garlic, garlic flakes, black pepper, spring onion, chilli flakes", allergens: ["wheat"], dietary: ["vegetarian"] },
    ],
  },
  {
    name: "Fries",
    group: "General",
    station: "fryer",
    items: [
      { name: "Salty Fries", serving: "1 serving", protein: null, kcal: null, ingredients: "Potato fries, frying oil, salt", allergens: [], dietary: ["vegan"] },
      { name: "Cheese Fries", serving: "1 serving", protein: null, kcal: null, ingredients: "Potato fries, frying oil, cheese/cheese sauce, spring onion, seasoning", allergens: dairy, dietary: ["vegetarian"] },
      { name: "Chicken Cheese Fries", serving: "1 serving", protein: null, kcal: null, ingredients: "Potato fries, frying oil, cooked chicken, cheese/cheese sauce, peri-peri/house seasoning", allergens: dairy, dietary: ["non-veg"] },
      { name: "Peri Peri Fries", serving: "1 serving", protein: null, kcal: null, ingredients: "Potato fries, frying oil, peri-peri seasoning, salt, herbs", allergens: [], dietary: ["vegan"] },
    ],
  },
  {
    name: "Rolls",
    group: "General",
    station: "grill",
    items: [
      { name: "Double Egg Roll", serving: "1 roll", protein: null, kcal: null, ingredients: "Roll/paratha, 2 eggs, onion, green chilli, coriander, spices, sauce", allergens: ["wheat", "egg"], dietary: ["eggetarian"] },
      { name: "Chicken Roll", serving: "1 roll", protein: null, kcal: null, ingredients: "Roll/paratha, cooked chicken, onion, capsicum, spices, house sauce", allergens: ["wheat"], dietary: ["non-veg"] },
      { name: "Cheese Chicken Roll", serving: "1 roll", protein: null, kcal: null, ingredients: "Roll/paratha, cooked chicken, cheese, onion, capsicum, spices, house sauce", allergens: ["wheat", "dairy"], dietary: ["non-veg"] },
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
