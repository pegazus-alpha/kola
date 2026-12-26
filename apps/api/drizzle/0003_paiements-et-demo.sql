DROP INDEX "payments_ref_key";--> statement-breakpoint
ALTER TABLE "organizations" ALTER COLUMN "settings" SET DEFAULT '{"autoReply":true,"autoFollowUp":false,"briefingHour":7,"thresholdMultiplier":2,"manualThreshold":null,"weeklyReport":true,"lastReportAt":null,"lastAutoFollowUpDay":null,"handoff":{"topics":{"paiement":true,"rendez_vous":true,"reclamation":true,"negociation":true,"humain":true},"custom":[]},"demoMode":false}'::jsonb;--> statement-breakpoint
ALTER TABLE "ai_settings" ADD COLUMN "key_rejected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "ref";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "operator";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "paid_at";