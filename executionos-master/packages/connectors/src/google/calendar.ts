import type { PrismaClient } from "@prisma/client";
import { google } from "googleapis";
import { getGoogleOAuth2Client } from "./googleClient";

export interface CalendarEventInput {
  summary: string;
  description?: string;
  start: { dateTime: string; timeZone?: string };
  end: { dateTime: string; timeZone?: string };
  attendees?: { email: string }[];
}

/**
 * Create a calendar event. Returns event id.
 */
export async function createEvent(
  prisma: PrismaClient,
  userId: string,
  event: CalendarEventInput
): Promise<string> {
  const { oauth2Client } = await getGoogleOAuth2Client(prisma, userId);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });
  const res = await calendar.events.insert({
    calendarId: "primary",
    requestBody: {
      summary: event.summary,
      description: event.description,
      start: event.start,
      end: event.end,
      attendees: event.attendees,
    },
  });
  return res.data.id ?? "";
}
