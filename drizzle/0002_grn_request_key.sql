ALTER TABLE "goods_receipts" ADD COLUMN "request_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "goods_receipt_request_uq" ON "goods_receipts" USING btree ("business_id","request_key");