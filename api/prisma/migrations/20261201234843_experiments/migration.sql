-- CreateTable
CREATE TABLE "experiments" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hypothesis" TEXT,
    "stage" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "experiments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "variants" (
    "id" SERIAL NOT NULL,
    "experiment_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_variants" (
    "application_id" INTEGER NOT NULL,
    "experiment_id" INTEGER NOT NULL,
    "variant_id" INTEGER NOT NULL,
    "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_variants_pkey" PRIMARY KEY ("application_id","experiment_id")
);

-- CreateIndex
CREATE INDEX "experiments_user_id_idx" ON "experiments"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "variants_id_experiment_id_key" ON "variants"("id", "experiment_id");

-- CreateIndex
CREATE UNIQUE INDEX "variants_experiment_id_name_key" ON "variants"("experiment_id", "name");

-- CreateIndex
CREATE INDEX "application_variants_experiment_id_variant_id_idx" ON "application_variants"("experiment_id", "variant_id");

-- AddForeignKey
ALTER TABLE "experiments" ADD CONSTRAINT "experiments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "variants" ADD CONSTRAINT "variants_experiment_id_fkey" FOREIGN KEY ("experiment_id") REFERENCES "experiments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_variants" ADD CONSTRAINT "application_variants_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_variants" ADD CONSTRAINT "application_variants_experiment_id_fkey" FOREIGN KEY ("experiment_id") REFERENCES "experiments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_variants" ADD CONSTRAINT "application_variants_variant_id_experiment_id_fkey" FOREIGN KEY ("variant_id", "experiment_id") REFERENCES "variants"("id", "experiment_id") ON DELETE CASCADE ON UPDATE CASCADE;
