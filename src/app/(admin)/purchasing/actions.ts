"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  createPurchaseOrder,
  CreatePOInput,
  receiveGoods,
  ReceiveGoodsInput,
  transitionPOStatus,
  createPurchaseInvoice,
  CreatePurchaseInvoiceInput,
  recordSupplierPayment,
  RecordSupplierPaymentInput,
  createPurchaseReturn,
  PurchaseReturnInput,
} from "@/server/services/purchasing";

export const createPOAction = action(
  { schema: CreatePOInput, permission: "purchasing.manage" },
  async (i, actor) => createPurchaseOrder(db, actor, i),
);

export const transitionPOAction = action(
  {
    schema: z.object({
      poId: z.uuid(),
      status: z.enum(["pending_approval", "approved", "sent", "closed", "cancelled"]),
    }),
    permission: "purchasing.manage",
  },
  async (i, actor) => transitionPOStatus(db, actor, i.poId, i.status),
);

export const receiveGoodsAction = action(
  { schema: ReceiveGoodsInput, permission: "purchasing.manage" },
  async (i, actor) => receiveGoods(db, actor, i),
);

export const createPurchaseInvoiceAction = action(
  { schema: CreatePurchaseInvoiceInput, permission: "purchasing.manage" },
  async (i, actor) => createPurchaseInvoice(db, actor, i),
);

export const recordSupplierPaymentAction = action(
  { schema: RecordSupplierPaymentInput, permission: "purchasing.manage" },
  async (i, actor) => recordSupplierPayment(db, actor, i),
);


export const purchaseReturnAction = action(
  { schema: PurchaseReturnInput, permission: "purchasing.manage" },
  async (i, actor) => createPurchaseReturn(db, actor, i),
);
