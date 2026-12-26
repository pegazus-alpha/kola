-- Les anciens liens de paiement ne correspondent plus à rien : Kola note désormais les paiements reçus.
DELETE FROM "payments";--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "method" text NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "paid_at" timestamp with time zone NOT NULL;
