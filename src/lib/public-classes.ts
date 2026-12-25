import "server-only";
import { and, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { asPublic } from "@/db/client";
import { trainingBatches, trainingCategories, trainingPrograms, trainingSyllabuses } from "@/db/schema";
import { today } from "./labels";

/** Harga sengaja tidak disertakan karena kebijakan tampilannya dikelola rtiinstitute.id. */
export const openClasses = (id?: string) => asPublic((db) => db.select({ id: trainingBatches.id, batchNo: trainingBatches.batchNo, programCode: trainingPrograms.code, programId: trainingPrograms.id, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})`, category: trainingCategories.name, method: trainingBatches.method, startsOn: trainingBatches.startsOn, endsOn: trainingBatches.endsOn, hours: trainingPrograms.durationHours, description: trainingPrograms.description, objectives: trainingPrograms.objectives, audience: trainingPrograms.audience, prerequisites: trainingPrograms.prerequisites })
  .from(trainingBatches).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).leftJoin(trainingCategories, eq(trainingCategories.id, trainingPrograms.categoryId))
  .where(and(id ? eq(trainingBatches.id, id) : undefined, gte(trainingBatches.startsOn, today()), inArray(trainingBatches.status, ["planned", "open"]), isNull(trainingBatches.deletedAt))).orderBy(trainingBatches.startsOn).limit(100));
export const syllabus = (programId: string) => asPublic((db) => db.select().from(trainingSyllabuses).where(eq(trainingSyllabuses.programId, programId)).orderBy(trainingSyllabuses.sequence));
