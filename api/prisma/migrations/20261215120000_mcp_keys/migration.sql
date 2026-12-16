-- CreateTable
CREATE TABLE "mcp_keys" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "last_used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mcp_keys_key_hash_key" ON "mcp_keys"("key_hash");

-- CreateIndex
CREATE INDEX "mcp_keys_user_id_idx" ON "mcp_keys"("user_id");

-- AddForeignKey
ALTER TABLE "mcp_keys" ADD CONSTRAINT "mcp_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
