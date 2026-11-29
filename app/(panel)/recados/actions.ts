"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBusiness } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ id: z.uuid(), handled: z.enum(["true", "false"]) });

export async function toggleMessage(form: FormData) {
  const { business } = await requireBusiness();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const handled = parsed.data.handled === "true";
  const supabase = await createClient();
  await supabase
    .from("messages_taken")
    .update({ handled, handled_at: handled ? new Date().toISOString() : null })
    .eq("business_id", business.id)
    .eq("id", parsed.data.id);
  revalidatePath("/recados");
  revalidatePath("/dashboard");
}
