"use client";

import { useState } from "react";
import {
  Database,
  Download,
  FileSpreadsheet,
  FileUp,
  Package,
  ShoppingBag,
  Trash2,
  Truck,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Notice } from "@/components/ui/layout";
import { Dialog } from "@/components/ui/client";
import {
  exportAllJSONAction,
  exportCSVAction,
  importCSVAction,
  purgeDemoDataAction,
} from "./actions";

type DataType = "ingredients" | "catalog" | "suppliers";

interface ImportResult {
  created: number;
  updated: number;
  errors: string[];
}

export function DataManager({
  ingredientCount,
  productCount,
  supplierCount,
  orderCount,
}: {
  ingredientCount: number;
  productCount: number;
  supplierCount: number;
  orderCount: number;
}) {
  const [activeTab, setActiveTab] = useState<DataType>("ingredients");
  const [csvInput, setCsvInput] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // JSON Snapshot state
  const [isExportingJson, setIsExportingJson] = useState(false);

  // Purge modal state
  const [isPurgeOpen, setIsPurgeOpen] = useState(false);
  const [purgeConfirmation, setPurgeConfirmation] = useState("");
  const [isPurging, setIsPurging] = useState(false);
  const [purgeSuccess, setPurgeSuccess] = useState<{ deletedOrders: number } | null>(null);
  const [purgeError, setPurgeError] = useState<string | null>(null);

  const handleExportCSV = async (type: DataType) => {
    setIsExporting(true);
    setImportResult(null);
    setImportError(null);
    try {
      const res = await exportCSVAction({ type });
      if (res.ok) {
        const blob = new Blob([res.data.csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `${type}_export_${new Date().toISOString().split("T")[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        setImportError(res.error);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) setCsvInput(content);
    };
    reader.readAsText(file);
  };

  const handleImportCSV = async () => {
    if (!csvInput.trim()) {
      setImportError("Please upload or paste CSV text first.");
      return;
    }
    setIsImporting(true);
    setImportResult(null);
    setImportError(null);
    try {
      const res = await importCSVAction({ type: activeTab, csvText: csvInput });
      if (res.ok) {
        setImportResult(res.data);
        if (res.data.created > 0 || res.data.updated > 0) {
          setCsvInput("");
        }
      } else {
        setImportError(res.error);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsImporting(false);
    }
  };

  const handleExportFullJSON = async () => {
    setIsExportingJson(true);
    try {
      const res = await exportAllJSONAction({});
      if (res.ok) {
        const jsonStr = JSON.stringify(res.data, null, 2);
        const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `foodtruck_full_backup_${new Date().toISOString().split("T")[0]}.json`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        alert(`Export failed: ${res.error}`);
      }
    } catch (err) {
      alert(`Export error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsExportingJson(false);
    }
  };

  const handlePurge = async () => {
    if (purgeConfirmation !== "PURGE_DEMO_DATA") return;
    setIsPurging(true);
    setPurgeError(null);
    try {
      const res = await purgeDemoDataAction({ confirmation: "PURGE_DEMO_DATA" });
      if (res.ok) {
        setPurgeSuccess({ deletedOrders: res.data.deletedOrders });
        setIsPurgeOpen(false);
        setPurgeConfirmation("");
      } else {
        setPurgeError(res.error);
      }
    } catch (err) {
      setPurgeError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsPurging(false);
    }
  };

  const sampleTemplates: Record<DataType, string> = {
    ingredients: `Name,SKU,Kind,Base Unit,Category,Avg Cost (INR),Reorder Level,Reorder Quantity
Arabica Coffee Beans,ING-COF-01,ingredient,g,Beverage,0.85,2000,5000
Full Cream Milk,ING-MLK-01,ingredient,ml,Dairy,0.06,5000,10000
Brioche Burger Bun,ING-BUN-01,ingredient,pc,Bakery,15.00,40,100
Paper Coffee Cup 250ml,PKG-CUP-250,packaging,pc,Packaging,3.50,100,500`,
    catalog: `Category,Product Name,Description,Variant Name,SKU,Base Price (INR),Dietary Labels,Prep Minutes
Hot Beverages,Artisan Flat White,Double shot espresso with silky microfoam,Regular,VAR-FW-REG,180.00,Vegetarian,3
Gourmet Burgers,Smash Cheeseburger,Double smashed patty with aged cheddar,Regular,VAR-SCB-REG,260.00,Non-Veg,6
Healthy Bowls,Quinoa Power Salad,Avocado and lemon tahini dressing,Regular,VAR-QPS-REG,220.00,Vegan; Gluten-Free,4`,
    suppliers: `Supplier Name,Contact Person,Phone,Email,GSTIN,Payment Terms Days,Address
Blue Tokai Coffee Roasters,Rohan Patel,+91 98765 43210,orders@bluetokai.com,27ABCDE1234F1Z5,15,Okhla Phase 3, New Delhi
Country Delight Dairy,Amit Kumar,+91 98111 22233,b2b@countrydelight.in,07AAACC4567M1Z2,7,Sector 18, Gurugram
Bakers Pride Breads,Sunita Rao,+91 99887 76655,sales@bakerspride.com,29XYZAB7890C1Z8,30,Koramangala, Bengaluru`,
  };

  return (
    <div className="space-y-6">
      {purgeSuccess ? (
        <Notice tone="green" title="Demo Data Cleared Successfully">
          Purged {purgeSuccess.deletedOrders} demo orders and demo expenses. Real orders, payments, cash sessions and stock history were kept.
        </Notice>
      ) : null}

      {/* Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Ingredients</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{ingredientCount}</p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-lime-50 text-lime-700">
                <Package className="size-5" />
              </div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Menu Products</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{productCount}</p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <ShoppingBag className="size-5" />
              </div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Suppliers</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{supplierCount}</p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                <Truck className="size-5" />
              </div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Orders</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{orderCount}</p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                <Database className="size-5" />
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* CSV Section */}
      <Card>
        <CardHeader
          title="CSV Bulk Import & Export"
          description="Download existing operational data or import bulk updates using standard CSV spreadsheets."
          actions={
            <Button
              variant="secondary"
              onClick={() => handleExportCSV(activeTab)}
              disabled={isExporting}
            >
              <Download className="mr-2 size-4" />
              {isExporting ? "Exporting..." : `Export ${activeTab.toUpperCase()} CSV`}
            </Button>
          }
        />
        <CardBody>
          {/* Sub tabs */}
          <div className="mb-6 flex gap-2 overflow-x-auto border-b border-line pb-2 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => {
                setActiveTab("ingredients");
                setImportResult(null);
                setImportError(null);
              }}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold transition ${
                activeTab === "ingredients"
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Package className="size-4" />
              Raw Ingredients ({ingredientCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("catalog");
                setImportResult(null);
                setImportError(null);
              }}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold transition ${
                activeTab === "catalog"
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ShoppingBag className="size-4" />
              Menu Catalog ({productCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("suppliers");
                setImportResult(null);
                setImportError(null);
              }}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold transition ${
                activeTab === "suppliers"
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Truck className="size-4" />
              Suppliers ({supplierCount})
            </button>
          </div>

          {importError ? (
            <div className="mb-4">
              <Notice tone="red" title="Import Error">
                {importError}
              </Notice>
            </div>
          ) : null}

          {importResult ? (
            <div className="mb-4">
              <Notice
                tone={importResult.errors.length > 0 ? "amber" : "green"}
                title="CSV Processing Complete"
              >
                Successfully created <strong>{importResult.created}</strong> new records and updated{" "}
                <strong>{importResult.updated}</strong> existing records.
                {importResult.errors.length > 0 ? (
                  <div className="mt-2 text-xs">
                    <p className="font-semibold text-rose-700">Encountered errors on {importResult.errors.length} rows:</p>
                    <ul className="list-disc pl-4 text-slate-700">
                      {importResult.errors.slice(0, 5).map((e, idx) => (
                        <li key={idx}>{e}</li>
                      ))}
                      {importResult.errors.length > 5 ? (
                        <li>...and {importResult.errors.length - 5} more.</li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}
              </Notice>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left: Input area */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-900">
                  Import {activeTab.toUpperCase()}
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50">
                    <Upload className="mr-1 size-3.5" />
                    Choose File (.csv)
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setCsvInput(sampleTemplates[activeTab])}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                  >
                    Load Sample
                  </button>
                </div>
              </div>

              <textarea
                rows={12}
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                placeholder="Paste CSV lines here or choose a file above..."
                className="w-full rounded-md border border-slate-300 p-3 font-mono text-xs shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="min-w-0 flex-1 text-xs text-slate-500">
                  Existing items matched by name will be updated. New items will be created.
                </p>
                <Button
                  onClick={handleImportCSV}
                  disabled={isImporting || !csvInput.trim()}
                  className="shrink-0 whitespace-nowrap"
                >
                  <FileUp className="size-4" />
                  {isImporting ? "Processing CSV..." : `Import ${activeTab}`}
                </Button>
              </div>
            </div>

            {/* Right: Format Guide */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileSpreadsheet className="size-4 text-brand-700" />
                Required CSV Column Layout ({activeTab})
              </h4>
              <p className="mt-1 text-xs text-slate-600">
                Ensure the first row of your CSV contains these exact header names:
              </p>

              <pre className="mt-3 overflow-x-auto rounded bg-slate-900 p-3 font-mono text-xs text-lime-400">
                {sampleTemplates[activeTab]}
              </pre>

              <div className="mt-4 space-y-2 text-xs text-slate-600">
                <p>
                  <strong>Tips:</strong>
                </p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Prices and costs are formatted in standard Indian Rupees (e.g. 185.00).</li>
                  <li>Base units must be one of: <code>g</code>, <code>ml</code>, or <code>pc</code>.</li>
                  <li>Categories are automatically created if they do not exist.</li>
                  <li>Quotes are properly escaped when downloading from Excel or Google Sheets.</li>
                </ul>
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* JSON Full System Export */}
      <Card>
        <CardHeader
          title="Full Business JSON Snapshot"
          description="Download an exact, complete JSON snapshot of all business configurations, catalog items, pricing rules, and suppliers for migration or offline inspection."
          actions={
            <Button
              variant="secondary"
              onClick={handleExportFullJSON}
              disabled={isExportingJson}
              className="shrink-0 whitespace-nowrap"
            >
              <Database className="size-4" />
              {isExportingJson ? "Generating..." : "Download JSON Snapshot"}
            </Button>
          }
        />
        <CardBody>
          <p className="text-sm text-slate-600">
            This export produces a self-contained JSON document containing your complete food truck structure:
            business profile, categories, dishes and modifier options, ingredient specs, suppliers, delivery channel configurations, and pricing matrices.
          </p>
        </CardBody>
      </Card>

      {/* Danger Zone: Purge Demo Data */}
      <Card className="border-rose-200">
        <CardHeader
          title="Danger Zone: Purge Test & Demo Transactions"
          description="Prepare for live operations by permanently deleting orders and expenses marked as demo data."
        />
        <CardBody>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1 max-w-2xl text-sm text-slate-700">
              <p>
                When you are ready to open your food truck for real customers, purge the sample orders and expenses
                created by the demo data seeder.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <strong>What gets removed:</strong> Demo-flagged orders (with their payments, stock usage, coupon and loyalty entries) and demo expenses.
                <br />
                <strong>What remains intact:</strong> Every real order, payment, cash session, stock and purchasing record, plus your menu, recipes, prices, suppliers and staff logins.
              </p>
            </div>
            <Button
              variant="danger"
              className="shrink-0 whitespace-nowrap"
              onClick={() => {
                setPurgeError(null);
                setPurgeConfirmation("");
                setIsPurgeOpen(true);
              }}
            >
              <Trash2 className="size-4" />
              Purge Demo Data
            </Button>
          </div>
        </CardBody>
      </Card>

      {/* Purge Confirmation Dialog */}
      <Dialog
        open={isPurgeOpen}
        onClose={() => setIsPurgeOpen(false)}
        title="Confirm Demo Data Purge"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setIsPurgeOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handlePurge}
              disabled={isPurging || purgeConfirmation !== "PURGE_DEMO_DATA"}
            >
              {isPurging ? "Purging..." : "Confirm & Purge Everything"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-rose-50 p-4 text-rose-800">
            <p className="text-sm font-semibold">This action cannot be undone.</p>
            <p className="mt-1 text-xs">
              All {orderCount} orders and associated payments, cash drawer balances, and test stock deductions
              will be permanently deleted.
            </p>
          </div>

          {purgeError ? (
            <Notice tone="red" title="Error">
              {purgeError}
            </Notice>
          ) : null}

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-700">
              Type <span className="font-mono text-rose-600">PURGE_DEMO_DATA</span> to confirm:
            </label>
            <input
              type="text"
              value={purgeConfirmation}
              onChange={(e) => setPurgeConfirmation(e.target.value)}
              placeholder="PURGE_DEMO_DATA"
              className="mt-1.5 w-full rounded-md border border-slate-300 p-2 font-mono text-sm uppercase focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
