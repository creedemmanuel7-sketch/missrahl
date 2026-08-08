import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/** Une conversation = le fil de ta amie avec Miss Rahl. */
export const conversations = pgTable("conversations", {
  id: text("id").primaryKey(),
  friendName: text("friend_name").notNull().default("Amie"),
  accessCode: text("access_code").notNull(),
  serie: text("serie"),
  city: text("city"),
  budget: text("budget"),
  docsCount: integer("docs_count").notNull().default(0),
  /** Ce qu’elle dit vouloir / avoir choisi à la fin. */
  statedChoice: text("stated_choice"),
  identityUserId: text("identity_user_id"),
  /** Empreinte HMAC du code secret perso (jamais le PIN en clair). */
  pinLookup: text("pin_lookup"),
  /** Jeton de session appareil (privé). */
  sessionToken: text("session_token"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: text("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Notes / analyses que TOI tu déclenches pour la conseiller. */
export const adviceNotes = pgTable("advice_notes", {
  id: serial("id").primaryKey(),
  conversationId: text("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type AdviceNote = typeof adviceNotes.$inferSelect;
