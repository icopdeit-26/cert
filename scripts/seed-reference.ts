import { asSystem, closeDb } from "@/db/client";
import { seedReference } from "@/lib/reference-data";

asSystem(seedReference).then(() => console.log("Data referensi, peran, dan izin tersimpan.")).finally(closeDb);
