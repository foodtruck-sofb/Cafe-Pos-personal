"use client";

import { useState } from "react";
import {
  BookOpen,
  Clock,
  HelpCircle,
  Keyboard,
  Zap,
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";

type HelpTab = "shortcuts" | "sop" | "integrations" | "troubleshooting";

export function HelpCenter() {
  const [activeTab, setActiveTab] = useState<HelpTab>("shortcuts");

  const shortcuts = [
    { key: "Ctrl + K", action: "Global Command Palette", desc: "Instantly navigate to any page, product, or order" },
    { key: "Space", action: "Search Menu in POS", desc: "Focuses the item search bar on the POS screen" },
    { key: "Enter", action: "Complete Tender / Print", desc: "Confirms order and dispatches to kitchen & printer" },
    { key: "Esc", action: "Clear / Dismiss", desc: "Clears the active item modal or current cart draft" },
    { key: "1 - 9", action: "Category Quick Select", desc: "Jump to the corresponding menu category tab in POS" },
    { key: "C", action: "Cash Payment Tender", desc: "Selects Cash and focuses the exact tender amount field" },
    { key: "U", action: "UPI Dynamic QR Tender", desc: "Selects UPI and immediately renders payment QR code" },
    { key: "K", action: "Kitchen Display Mode", desc: "Switches current tablet into full-screen Kitchen KDS view" },
  ];

  const openingSop = [
    { step: "1. Food Truck Power & Battery Check", desc: "Turn on inverter/generator, verify 230V voltage output, and confirm battery reserves before powering POS tablets." },
    { step: "2. Morning Sanitization & Temperatures", desc: "Complete the Morning HACCP Checklist in Safety (/safety). Record fridge temps (<4°C) and water tank levels." },
    { step: "3. Cash Drawer Opening Count", desc: "Open Cash Session in Finance (/finance). Count the physical float (typically ₹2,000 in ₹10/₹20/₹50/₹100 denominations) and submit opening count." },
    { step: "4. Thermal Receipt & Kitchen Printer Test", desc: "Power on thermal receipt printer. Verify Bluetooth / local LAN connection and feed paper." },
    { step: "5. Inventory 86 Check", desc: "Check prep station ingredients in Menu & Inventory. Mark any 86d (sold-out) items unavailable before lunch rush." },
  ];

  const closingSop = [
    { step: "1. Stop Online Orders", desc: "Under Connect > Delivery Integrations (/integrations), set store status to Offline on Swiggy and Zomato." },
    { step: "2. Night Waste Recording", desc: "Weigh and record expired prep items, unused chopped veggies, and cooked sauces under Inventory > Waste (/inventory)." },
    { step: "3. Cash Drawer Reconciliation", desc: "Count cash drawer physically. Open Finance > Cash Sessions, enter closing cash count, explain any variance, and close session." },
    { step: "4. Closing Food Safety Checklist", desc: "Complete Closing HACCP Checklist: surfaces bleached, gas lines shut off, waste disposed." },
    { step: "5. Backup & Power Off", desc: "Export a quick JSON snapshot under Admin > Backup & Recovery (/backup) to your backup USB, then safely shut down mini-server." },
  ];

  const faqs = [
    {
      q: "What should we do if our mobile cellular hotspot drops during rush hour?",
      a: "The food truck POS runs 100% locally on your on-truck mini-server. Even with zero internet, local WiFi keeps the POS, Kitchen Board, and thermal printers talking seamlessly. Continue taking orders and accepting cash or UPI static QR. Any online delivery marketplace orders will queue and sync when signal returns.",
    },
    {
      q: "A customer says their UPI payment went through, but POS hasn't updated.",
      a: "On the payment screen, click 'Verify Payment'. If bank networks are delayed, check the customer's UPI app for the 12-digit UTR / Bank Reference Number. Record the tender with reference, or click 'Manual Verification' to prevent holding up the food truck queue.",
    },
    {
      q: "How do I mark an ingredient or menu item 86 (sold out) across all channels?",
      a: "Go to Menu & Products (/menu). Find the product or variant, and toggle 'Available'. If you turn off an item, it automatically stops appearing in your POS, Self-Service Kiosks, and Customer QR menus.",
    },
    {
      q: "The thermal printer is printing blank paper.",
      a: "Thermal paper is heat-sensitive only on one side. If it prints blank, the paper roll was inserted upside-down. Open the printer lid, flip the roll so the paper feeds from the bottom-up, and test again.",
    },
    {
      q: "How do we handle discounts or complimentary food for festival organizers?",
      a: "Use Promotions (/promotions) to create an authorized coupon code (e.g. VIP100 for 100% discount, or FEST20 for 20% off). In the POS screen, click 'Apply Promo/Coupon' and enter the code. All discounts are tracked in audit reports.",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm">
              <BookOpen className="size-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-brand-900">Food Truck Operations &amp; POS Guide</h2>
              <p className="text-xs text-brand-700">
                Quick reference for staff, kitchen crew, cashiers, and managers.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="green">v1.0 Production</Badge>
            <Badge tone="neutral">Offline Capable</Badge>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-line pb-2 [scrollbar-width:none]">
        <button
          type="button"
          onClick={() => setActiveTab("shortcuts")}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold transition ${
            activeTab === "shortcuts"
              ? "bg-brand-50 text-brand-800"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Keyboard className="size-4" />
          POS Keyboard Shortcuts
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("sop")}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold transition ${
            activeTab === "sop"
              ? "bg-brand-50 text-brand-800"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Clock className="size-4" />
          Opening &amp; Closing SOP
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("integrations")}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold transition ${
            activeTab === "integrations"
              ? "bg-brand-50 text-brand-800"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Zap className="size-4" />
          Marketplaces &amp; UPI
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("troubleshooting")}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold transition ${
            activeTab === "troubleshooting"
              ? "bg-brand-50 text-brand-800"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <HelpCircle className="size-4" />
          Troubleshooting FAQ
        </button>
      </div>

      {/* Tab 1: Shortcuts */}
      {activeTab === "shortcuts" ? (
        <Card>
          <CardHeader
            title="Cashier &amp; Counter Keyboard Shortcuts"
            description="Use physical or Bluetooth keyboard shortcuts on your POS terminal to ring up orders faster than touchscreens."
          />
          <CardBody className="p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {shortcuts.map((sc) => (
                <div
                  key={sc.key}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/60 p-4 transition hover:bg-slate-100/60"
                >
                  <div className="space-y-1">
                    <span className="text-sm font-semibold text-slate-900">{sc.action}</span>
                    <p className="text-xs text-slate-500">{sc.desc}</p>
                  </div>
                  <kbd className="rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-700 shadow-sm">
                    {sc.key}
                  </kbd>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Tab 2: SOP */}
      {activeTab === "sop" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Morning Opening */}
          <Card>
            <CardHeader
              title="Morning Truck Opening Checklist"
              description="Complete before unlocking the serving window."
            />
            <CardBody className="p-6">
              <div className="space-y-4">
                {openingSop.map((item, idx) => (
                  <div key={idx} className="flex gap-3">
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
                      {idx + 1}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">{item.step}</h4>
                      <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>

          {/* Night Closing */}
          <Card>
            <CardHeader
              title="Night Truck Closing &amp; Cash Balancing"
              description="Daily financial settlement and truck pack-up procedure."
            />
            <CardBody className="p-6">
              <div className="space-y-4">
                {closingSop.map((item, idx) => (
                  <div key={idx} className="flex gap-3">
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800">
                      {idx + 1}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">{item.step}</h4>
                      <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {/* Tab 3: Integrations */}
      {activeTab === "integrations" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Swiggy, Zomato &amp; Razorpay Architecture"
              description="How your food truck connects with online delivery aggregators and payment gateways."
            />
            <CardBody className="p-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <h4 className="font-semibold text-slate-900 text-sm">1. Secure Encrypted Credentials</h4>
                  <p className="mt-1 text-xs text-slate-600">
                    API keys and webhook secrets are stored using AES-256-GCM authenticated encryption. They are never logged or exposed in plaintext.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <h4 className="font-semibold text-slate-900 text-sm">2. SKU Mapping Layer</h4>
                  <p className="mt-1 text-xs text-slate-600">
                    Map each external aggregator Item ID to your internal product variant. Orders received from Swiggy/Zomato automatically deduct your true ingredient inventory.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <h4 className="font-semibold text-slate-900 text-sm">3. Webhook Idempotency</h4>
                  <p className="mt-1 text-xs text-slate-600">
                    Every webhook event from Razorpay, Swiggy, or Zomato is cryptographically verified and deduplicated by signature, preventing double billing or ghost orders.
                  </p>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {/* Tab 4: Troubleshooting FAQ */}
      {activeTab === "troubleshooting" ? (
        <Card>
          <CardHeader
            title="Operational Troubleshooting &amp; FAQs"
            description="Solutions for common food truck operational questions."
          />
          <CardBody className="p-6">
            <div className="divide-y divide-slate-200 space-y-4">
              {faqs.map((faq, idx) => (
                <div key={idx} className={idx === 0 ? "" : "pt-4"}>
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <HelpCircle className="size-4 text-brand-700" />
                    {faq.q}
                  </h4>
                  <p className="mt-1.5 pl-6 text-xs text-slate-600 leading-relaxed">
                    {faq.a}
                  </p>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
